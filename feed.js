(() => {
  'use strict';

  // Runs in YouTube's MAIN world. The isolated content script handles the
  // route classes and the fallback redirect; this script fills the home feed
  // from Watch Later before YouTube renders it.
  const core = globalThis.WLHFeedCore;
  if (!core) return;

  const { CACHE_KEY, MAX_PAGES, MAX_VIDEOS } = core;
  const RELOAD_HASH_KEY = 'wlh:last-reload-hash';
  const CONFIG_TIMEOUT_MS = 10000;
  const CONFIG_POLL_MS = 100;
  const FETCH_TIMEOUT_MS = 15000;

  let cacheState = loadCacheState();
  // Identity key ('u0', 'u1:UC…') the in-memory videos belong to. undefined =
  // not resolved yet, null = ytcfg not available yet (fall back to last used).
  let cachedKey;
  let cachedVideos = null;
  let homeVisitActive = false;
  let refreshStarted = false;
  let refreshKey = null;
  const reloadAttempts = new Set();

  function isHome() {
    const path = location.pathname;
    return path === '/' || path === '';
  }

  function currentIdentityKey() {
    const config = readConfig();
    return config ? core.sessionIdentity(config).key : null;
  }

  function loadCacheState() {
    let raw = null;
    try {
      raw = localStorage.getItem(CACHE_KEY);
    } catch {
      return null;
    }
    return core.parseCache(raw);
  }

  // Pick the cached videos for the account/channel the tab is actually using.
  function syncCachedVideos() {
    const key = currentIdentityKey();
    if (cachedKey === key) return;
    cachedKey = key;
    cachedVideos = core.cacheVideosFor(cacheState, key);
  }

  function saveCachedVideos(identityKey, videos) {
    cacheState = core.putCachedVideos(cacheState, identityKey, videos);
    try {
      localStorage.setItem(CACHE_KEY, core.serializeCache(cacheState));
      return true;
    } catch {
      return false;
    }
  }

  function homeIsReady() {
    return !!(
      document.documentElement &&
      document.documentElement.classList.contains('wlh-ready')
    );
  }

  function markReady() {
    const root = document.documentElement;
    if (!root) return;
    root.classList.add('wlh-ready');
    root.classList.remove('wlh-fallback');
  }

  function markFallbackRedirect() {
    const root = document.documentElement;
    if (!root) return;
    root.classList.remove('wlh-ready');
    root.classList.add('wlh-fallback');
  }

  function readYtcfgValue(ytcfg, key) {
    if (!ytcfg) return undefined;
    try {
      if (typeof ytcfg.get === 'function') {
        const value = ytcfg.get(key);
        if (value !== undefined && value !== null) return value;
      }
    } catch {
      // Fall through to the raw config object.
    }
    const data = ytcfg.data_ || ytcfg.data;
    if (data && typeof data === 'object') return data[key];
    return undefined;
  }

  function readConfig() {
    const ytcfg = window.ytcfg;
    if (!ytcfg) return null;
    const apiKey = readYtcfgValue(ytcfg, 'INNERTUBE_API_KEY');
    const context = readYtcfgValue(ytcfg, 'INNERTUBE_CONTEXT');
    if (typeof apiKey !== 'string' || !apiKey || !context || typeof context !== 'object') {
      return null;
    }
    return {
      apiKey,
      context,
      clientName: readYtcfgValue(ytcfg, 'INNERTUBE_CONTEXT_CLIENT_NAME'),
      clientVersion: readYtcfgValue(ytcfg, 'INNERTUBE_CONTEXT_CLIENT_VERSION'),
      visitorData: readYtcfgValue(ytcfg, 'VISITOR_DATA'),
      sessionIndex: readYtcfgValue(ytcfg, 'SESSION_INDEX'),
      delegatedSessionId: readYtcfgValue(ytcfg, 'DELEGATED_SESSION_ID'),
    };
  }

  function waitForConfig() {
    return new Promise((resolve) => {
      const deadline = Date.now() + CONFIG_TIMEOUT_MS;
      (function poll() {
        const config = readConfig();
        if (config) {
          resolve(config);
          return;
        }
        if (Date.now() >= deadline) {
          resolve(null);
          return;
        }
        setTimeout(poll, CONFIG_POLL_MS);
      })();
    });
  }

  function getSapisid() {
    let raw = '';
    try {
      raw = document.cookie || '';
    } catch {
      return '';
    }
    const cookies = new Map();
    for (const part of raw.split(';')) {
      const separator = part.indexOf('=');
      if (separator === -1) continue;
      const name = part.slice(0, separator).trim();
      const value = part.slice(separator + 1).trim();
      if (name) cookies.set(name, value);
    }
    for (const name of ['SAPISID', '__Secure-3PAPISID', '__Secure-1PAPISID']) {
      const value = cookies.get(name);
      if (value) return value;
    }
    return '';
  }

  async function sha1Hex(text) {
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-1', bytes);
    return Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
  }

  async function makeAuthorization(sapisid) {
    const timestamp = Math.floor(Date.now() / 1000);
    const hash = await sha1Hex(`${timestamp} ${sapisid} https://www.youtube.com`);
    return `SAPISIDHASH ${timestamp}_${hash}`;
  }

  async function postBrowse(config, authorization, body) {
    const url = `https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(
      config.apiKey,
    )}&prettyPrint=false`;
    const headers = core.browseHeaders(config, authorization);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Watch Later browse failed (${response.status})`);
      }
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  async function fetchWatchLater() {
    const config = await waitForConfig();
    if (!config) throw new Error('YouTube config is unavailable');
    const sapisid = getSapisid();
    if (!sapisid) throw new Error('YouTube session is not signed in');
    const authorization = await makeAuthorization(sapisid);

    let videos = [];
    let continuation = null;
    let pageCount = 0;
    const context = core.browseContext(config);
    while (true) {
      const body = continuation
        ? { context, continuation }
        : { context, browseId: 'VLWL' };
      const data = await postBrowse(config, authorization, body);
      const page = core.extractWatchLaterPage(data);
      if (pageCount === 0 && page.error) {
        throw new Error('Watch Later playlist is unavailable');
      }
      videos = core.mergeVideos(videos, page.videos);
      pageCount += 1;
      continuation = page.continuation;
      if (!continuation || pageCount >= MAX_PAGES || videos.length >= MAX_VIDEOS) {
        break;
      }
    }
    return {
      videos: videos.slice(0, MAX_VIDEOS),
      identityKey: core.sessionIdentity(config).key,
    };
  }

  function requestReload(identityKey, hash, force) {
    const attemptKey = `${identityKey}:${hash}`;
    if (reloadAttempts.has(attemptKey) && !force) return false;
    reloadAttempts.add(attemptKey);
    try {
      if (!force && sessionStorage.getItem(RELOAD_HASH_KEY) === attemptKey) return false;
      sessionStorage.setItem(RELOAD_HASH_KEY, attemptKey);
    } catch {
      // The in-memory guard still prevents a reload loop per page load.
    }
    location.reload();
    return true;
  }

  function patchHomeData(data) {
    if (!isHome()) return false;
    syncCachedVideos();
    if (!cachedVideos || !cachedVideos.length) return false;
    const patched = core.replaceHomeFeed(data, cachedVideos);
    if (patched) markReady();
    return patched;
  }

  function getEventResponse(event) {
    const detail = event && event.detail;
    if (!detail || typeof detail !== 'object') return null;
    if (detail.pageData && detail.pageData.response) return detail.pageData.response;
    if (detail.response) return detail.response;
    if (
      detail.pageData &&
      (detail.pageData.contents || detail.pageData.onResponseReceivedActions)
    ) {
      return detail.pageData;
    }
    return null;
  }

  async function refreshHomeVisit() {
    syncCachedVideos();
    let hadCache = !!(cachedVideos && cachedVideos.length);
    try {
      const result = await fetchWatchLater();
      if (!isHome()) return;

      // If ytcfg became available (or the account/channel changed) while the
      // fetch was in flight, re-resolve which cached list applies.
      if (cachedKey !== result.identityKey) {
        cachedKey = result.identityKey;
        cachedVideos = core.cacheVideosFor(cacheState, cachedKey);
        hadCache = !!(cachedVideos && cachedVideos.length);
      }

      const fresh = result.videos;
      if (!fresh.length) {
        // Keep an existing cache safe from an unexpected empty response; only
        // an empty result without cache falls back to the playlist page.
        if (!hadCache) markFallbackRedirect();
        return;
      }

      const freshHash = core.hashVideos(fresh);
      const cachedHash = hadCache ? core.hashVideos(cachedVideos) : null;
      const saved = saveCachedVideos(result.identityKey, fresh);
      cachedVideos = fresh;

      if (!hadCache) {
        if (saved && requestReload(result.identityKey, freshHash, true)) return;
        if (!homeIsReady()) markFallbackRedirect();
        return;
      }

      if (freshHash !== cachedHash) {
        if (saved && requestReload(result.identityKey, freshHash, false)) return;
        return;
      }

      // The cached cards are already in the feed (or will be patched when
      // YouTube assigns ytInitialData). content.js still has its wait timeout
      // as a safety net if no cards ever become ready.
    } catch {
      // A signed-in user with cached cards keeps seeing them when a refresh
      // fails. A home visit with no cache falls back to the playlist page.
      if (isHome() && !hadCache) markFallbackRedirect();
    }
  }

  function startRefresh() {
    if (refreshStarted) return;
    refreshKey = currentIdentityKey();
    refreshStarted = true;
    refreshHomeVisit();
  }

  function syncRoute() {
    if (isHome()) {
      if (!homeVisitActive) {
        homeVisitActive = true;
        refreshStarted = false;
      } else {
        const key = currentIdentityKey();
        if (key) {
          if (refreshKey === null) {
            refreshKey = key;
          } else if (key !== refreshKey) {
            // Account or brand channel switched without a full page load.
            refreshStarted = false;
          }
        }
      }
      startRefresh();
    } else {
      homeVisitActive = false;
    }
  }

  function installInitialDataHook() {
    let value = window.ytInitialData;
    if (value) patchHomeData(value);
    try {
      const descriptor = Object.getOwnPropertyDescriptor(window, 'ytInitialData');
      if (descriptor && !descriptor.configurable) return;
      Object.defineProperty(window, 'ytInitialData', {
        configurable: true,
        enumerable: true,
        get() {
          return value;
        },
        set(nextValue) {
          value = nextValue;
          patchHomeData(nextValue);
        },
      });
    } catch {
      // The yt-page-data-fetched listener remains as a fallback path.
    }
  }

  installInitialDataHook();

  window.addEventListener(
    'yt-page-data-fetched',
    (event) => {
      const response = getEventResponse(event);
      if (response) patchHomeData(response);
      syncRoute();
    },
    true,
  );

  for (const eventName of [
    'yt-navigate-finish',
    'yt-page-data-updated',
    'popstate',
    'hashchange',
  ]) {
    window.addEventListener(eventName, syncRoute);
  }

  setInterval(syncRoute, 500);
  syncRoute();

  // Expose nothing; all state is private to this content script.
})();
