(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.WLHFeedCore = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CACHE_KEY = 'wlh:watch-later:v1';
  // Version 2 stores videos per signed-in account/channel instead of a single
  // flat list, so two accounts in one browser never share cards.
  const CACHE_VERSION = 2;
  const MAX_CACHE_ACCOUNTS = 4;
  const MAX_PAGES = 10;
  const MAX_VIDEOS = 500;

  const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
  const DURATION_RE = /^\d{1,2}(?::\d{2}){1,2}$/;
  const FALLBACK_THUMBNAIL_WIDTH = 480;
  const FALLBACK_THUMBNAIL_HEIGHT = 360;

  function isVideoId(value) {
    return typeof value === 'string' && VIDEO_ID_RE.test(value);
  }

  function textOf(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    if (Array.isArray(value)) {
      return value.map(textOf).filter(Boolean).join('');
    }
    if (typeof value === 'object') {
      if (typeof value.simpleText === 'string') return value.simpleText;
      if (typeof value.content === 'string') return value.content;
      if (Array.isArray(value.runs)) {
        return value.runs
          .map((run) => (run && typeof run.text === 'string' ? run.text : ''))
          .join('');
      }
    }
    return '';
  }

  function clampPercent(value) {
    return Math.max(0, Math.min(100, value));
  }

  function cleanThumbnails(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((thumbnail) => thumbnail && typeof thumbnail.url === 'string' && thumbnail.url)
      .map((thumbnail) => ({
        url: thumbnail.url,
        width: Number(thumbnail.width) || 0,
        height: Number(thumbnail.height) || 0,
      }));
  }

  function findDurationOverlays(node) {
    let found = '';
    function walk(value) {
      if (found || !value || typeof value !== 'object') return;
      if (Array.isArray(value)) {
        for (const item of value) {
          walk(item);
          if (found) return;
        }
        return;
      }
      if (value.thumbnailBadgeViewModel) {
        const text = textOf(value.thumbnailBadgeViewModel.text).trim();
        if (DURATION_RE.test(text)) {
          found = text;
          return;
        }
      }
      for (const child of Object.values(value)) {
        walk(child);
        if (found) return;
      }
    }
    walk(node);
    return found;
  }

  function findProgress(node) {
    let found = null;
    function walk(value) {
      if (found !== null || !value || typeof value !== 'object') return;
      if (Array.isArray(value)) {
        for (const item of value) {
          walk(item);
          if (found !== null) return;
        }
        return;
      }
      if (
        typeof value.percentDurationWatched === 'number' &&
        Number.isFinite(value.percentDurationWatched)
      ) {
        found = clampPercent(value.percentDurationWatched);
        return;
      }
      const bar = value.thumbnailOverlayProgressBarViewModel;
      if (bar && typeof bar.startPercent === 'number' && Number.isFinite(bar.startPercent)) {
        found = clampPercent(bar.startPercent);
        return;
      }
      for (const child of Object.values(value)) {
        walk(child);
        if (found !== null) return;
      }
    }
    walk(node);
    return found;
  }

  function normalizeLockup(lockup) {
    if (!lockup || typeof lockup !== 'object') return null;
    if (!isVideoId(lockup.contentId)) return null;
    if (lockup.contentType && lockup.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') return null;

    const metadata = lockup.metadata && lockup.metadata.lockupMetadataViewModel;
    if (!metadata) return null;
    const title = textOf(metadata.title).trim();
    if (!title) return null;

    const thumbnailViewModel =
      lockup.contentImage && lockup.contentImage.thumbnailViewModel;
    const image = thumbnailViewModel && thumbnailViewModel.image;
    const overlays = thumbnailViewModel && thumbnailViewModel.overlays;
    const thumbnails = cleanThumbnails(image && image.sources);
    const durationText = findDurationOverlays(overlays);

    const contentMetadata =
      metadata.metadata && metadata.metadata.contentMetadataViewModel;
    const rows =
      contentMetadata && Array.isArray(contentMetadata.metadataRows)
        ? contentMetadata.metadataRows
        : [];
    let channelName = '';
    const statsParts = [];
    rows.forEach((row, index) => {
      const parts =
        row && Array.isArray(row.metadataParts)
          ? row.metadataParts
              .map((part) => textOf(part && part.text).trim())
              .filter(Boolean)
          : [];
      if (index === 0) {
        channelName = parts.join(' ');
      } else {
        statsParts.push(...parts);
      }
    });

    return {
      id: lockup.contentId,
      title,
      thumbnails,
      durationText,
      channelName,
      statsParts,
      progressPercent: findProgress(lockup),
    };
  }

  function normalizePlaylistVideo(renderer) {
    if (!renderer || typeof renderer !== 'object') return null;
    if (!isVideoId(renderer.videoId)) return null;

    const title = textOf(renderer.title).trim();
    if (!title) return null;

    const thumbnails = cleanThumbnails(
      renderer.thumbnail && renderer.thumbnail.thumbnails,
    );
    const channelName = textOf(
      renderer.shortBylineText || renderer.ownerText || renderer.longBylineText,
    ).trim();
    const statsParts = [];
    const views = textOf(renderer.videoInfo).trim();
    const published = textOf(renderer.publishedTimeText).trim();
    if (views) statsParts.push(views);
    if (published) statsParts.push(published);

    return {
      id: renderer.videoId,
      title,
      thumbnails,
      durationText: textOf(renderer.lengthText).trim(),
      channelName,
      statsParts,
      progressPercent: findProgress(renderer),
    };
  }

  function findTokenDeep(node) {
    if (!node || typeof node !== 'object') return '';
    if (Array.isArray(node)) {
      for (const item of node) {
        const token = findTokenDeep(item);
        if (token) return token;
      }
      return '';
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'continuationCommand' && value && typeof value === 'object') {
        if (typeof value.token === 'string' && value.token) return value.token;
      }
      if (key === 'nextContinuationData' && value && typeof value.continuation === 'string') {
        if (value.continuation) return value.continuation;
      }
      if (key === 'reloadContinuationData' && value && typeof value.continuation === 'string') {
        if (value.continuation) return value.continuation;
      }
    }
    for (const value of Object.values(node)) {
      const token = findTokenDeep(value);
      if (token) return token;
    }
    return '';
  }

  function continuationTokenFromItem(item) {
    if (!item || typeof item !== 'object') return '';
    for (const key of [
      'continuationItemViewModel',
      'continuationItemRenderer',
      'continuationCommand',
      'nextContinuationData',
      'reloadContinuationData',
    ]) {
      if (item[key]) {
        const token = findTokenDeep(item[key]);
        if (token) return token;
      }
    }
    return '';
  }

  function isErrorResponse(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.alerts)) return false;
    return data.alerts.some(
      (alert) => alert && alert.alertRenderer && alert.alertRenderer.type === 'ERROR',
    );
  }

  function extractWatchLaterPage(data) {
    let best = null;

    function visit(node) {
      if (Array.isArray(node)) {
        const videos = [];
        for (const item of node) {
          if (!item || typeof item !== 'object') continue;
          if (item.lockupViewModel) {
            const video = normalizeLockup(item.lockupViewModel);
            if (video) videos.push(video);
          } else if (item.playlistVideoRenderer) {
            const video = normalizePlaylistVideo(item.playlistVideoRenderer);
            if (video) videos.push(video);
          }
        }
        if (videos.length > (best ? best.videos.length : 0)) {
          best = { videos, items: node };
        }
        for (const item of node) visit(item);
      } else if (node && typeof node === 'object') {
        for (const value of Object.values(node)) visit(value);
      }
    }

    visit(data);

    let continuation = '';
    if (best) {
      for (const item of best.items) {
        const token = continuationTokenFromItem(item);
        if (token) {
          continuation = token;
          break;
        }
      }
    }

    return {
      videos: best ? best.videos : [],
      continuation: continuation || null,
      error: isErrorResponse(data),
    };
  }

  function mergeVideos(existing, incoming) {
    const merged = [];
    const seen = new Set();
    for (const video of [...(existing || []), ...(incoming || [])]) {
      if (!video || typeof video.id !== 'string' || seen.has(video.id)) continue;
      seen.add(video.id);
      merged.push(video);
    }
    return merged;
  }

  function buildWatchCommand(videoId) {
    return {
      commandMetadata: {
        webCommandMetadata: {
          url: `/watch?v=${videoId}`,
          webPageType: 'WEB_PAGE_TYPE_WATCH',
          rootVe: 3832,
        },
      },
      watchEndpoint: {
        videoId,
      },
    };
  }

  function buildCard(video) {
    const id = video.id;
    const title = video.title || id;
    const thumbnails =
      Array.isArray(video.thumbnails) && video.thumbnails.length
        ? cleanThumbnails(video.thumbnails)
        : [];
    const sources = thumbnails.length
      ? thumbnails
      : [
          {
            url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
            width: FALLBACK_THUMBNAIL_WIDTH,
            height: FALLBACK_THUMBNAIL_HEIGHT,
          },
        ];

    const overlays = [];
    const bottomOverlay = {};
    if (
      typeof video.progressPercent === 'number' &&
      Number.isFinite(video.progressPercent) &&
      video.progressPercent > 0
    ) {
      bottomOverlay.progressBar = {
        thumbnailOverlayProgressBarViewModel: {
          startPercent: clampPercent(video.progressPercent),
        },
      };
    }
    if (video.durationText) {
      bottomOverlay.badges = [
        {
          thumbnailBadgeViewModel: {
            text: video.durationText,
            badgeStyle: 'THUMBNAIL_OVERLAY_BADGE_STYLE_DEFAULT',
          },
        },
      ];
    }
    if (Object.keys(bottomOverlay).length) {
      overlays.push({ thumbnailBottomOverlayViewModel: bottomOverlay });
    }

    const metadataRows = [];
    if (video.channelName) {
      metadataRows.push({
        metadataParts: [{ text: { content: video.channelName } }],
      });
    }
    const statsParts = Array.isArray(video.statsParts) ? video.statsParts : [];
    if (statsParts.length) {
      metadataRows.push({
        metadataParts: statsParts.map((part) => ({ text: { content: part } })),
      });
    }

    const lockupMetadata = {
      title: { content: title },
    };
    if (metadataRows.length) {
      lockupMetadata.metadata = {
        contentMetadataViewModel: {
          metadataRows,
          delimiter: ' • ',
        },
      };
    }

    return {
      richItemRenderer: {
        content: {
          lockupViewModel: {
            contentImage: {
              thumbnailViewModel: {
                image: { sources },
                overlays,
              },
            },
            metadata: {
              lockupMetadataViewModel: lockupMetadata,
            },
            contentId: id,
            contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
            rendererContext: {
              accessibilityContext: {
                label: video.durationText ? `${title} ${video.durationText}` : title,
              },
              commandContext: {
                onTap: {
                  innertubeCommand: buildWatchCommand(id),
                },
              },
            },
          },
        },
      },
    };
  }

  function buildFeedItems(videos) {
    return (Array.isArray(videos) ? videos : [])
      .filter((video) => video && isVideoId(video.id))
      .map((video) => buildCard(video));
  }

  function findRichGrid(node) {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const found = findRichGrid(item);
        if (found) return found;
      }
      return null;
    }
    if (node.richGridRenderer && typeof node.richGridRenderer === 'object') {
      return node.richGridRenderer;
    }
    for (const value of Object.values(node)) {
      const found = findRichGrid(value);
      if (found) return found;
    }
    return null;
  }

  function replaceHomeFeed(data, videos) {
    if (!data || typeof data !== 'object' || !Array.isArray(videos)) return false;
    const grid = findRichGrid(data);
    if (!grid) return false;
    const cards = buildFeedItems(videos);
    if (Array.isArray(grid.contents)) {
      grid.contents.splice(0, grid.contents.length, ...cards);
    } else {
      grid.contents = cards;
    }
    return true;
  }

  function hashVideos(videos) {
    const canonical = (Array.isArray(videos) ? videos : []).map((video) => [
      String((video && video.id) || ''),
      String((video && video.title) || ''),
      Array.isArray(video && video.thumbnails)
        ? video.thumbnails.map((thumbnail) => String((thumbnail && thumbnail.url) || ''))
        : [],
      String((video && video.durationText) || ''),
      String((video && video.channelName) || ''),
      Array.isArray(video && video.statsParts)
        ? video.statsParts.map((part) => String(part))
        : [],
    ]);
    const serialized = JSON.stringify(canonical);
    let hash = 0x811c9dc5;
    for (let index = 0; index < serialized.length; index += 1) {
      hash ^= serialized.charCodeAt(index);
      hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
  }

  function sanitizeVideo(video) {
    if (!video || typeof video !== 'object') return null;
    if (!isVideoId(video.id) || typeof video.title !== 'string') return null;
    return {
      id: video.id,
      title: video.title,
      thumbnails: cleanThumbnails(video.thumbnails),
      durationText: typeof video.durationText === 'string' ? video.durationText : '',
      channelName: typeof video.channelName === 'string' ? video.channelName : '',
      statsParts: Array.isArray(video.statsParts)
        ? video.statsParts.filter((part) => typeof part === 'string')
        : [],
      progressPercent:
        typeof video.progressPercent === 'number' && Number.isFinite(video.progressPercent)
          ? clampPercent(video.progressPercent)
          : null,
    };
  }

  function sessionIdentity(config) {
    const source = config && typeof config === 'object' ? config : {};
    const rawIndex = source.sessionIndex;
    let index = 0;
    if (typeof rawIndex === 'number' && Number.isInteger(rawIndex) && rawIndex >= 0) {
      index = rawIndex;
    } else if (typeof rawIndex === 'string' && /^\d+$/.test(rawIndex.trim())) {
      index = Number(rawIndex.trim());
    }
    const rawDelegated = source.delegatedSessionId;
    const delegated = typeof rawDelegated === 'string' ? rawDelegated.trim() : '';
    return {
      index,
      delegated,
      key: delegated ? `u${index}:${delegated}` : `u${index}`,
    };
  }

  // Mirrors what YouTube's own web client sends: X-Goog-AuthUser is
  // SESSION_INDEX (which signed-in Google account the tab is using) and
  // X-Goog-PageId is DELEGATED_SESSION_ID (a brand channel under it).
  function browseHeaders(config, authorization) {
    const identity = sessionIdentity(config);
    const headers = {
      'Content-Type': 'application/json',
      Authorization: authorization,
      'X-Origin': 'https://www.youtube.com',
      'X-Goog-AuthUser': String(identity.index),
    };
    if (identity.delegated) headers['X-Goog-PageId'] = identity.delegated;
    if (config && config.visitorData) {
      headers['X-Goog-Visitor-Id'] = String(config.visitorData);
    }
    if (config && config.clientName !== undefined && config.clientName !== null) {
      headers['X-Youtube-Client-Name'] = String(config.clientName);
    }
    if (config && config.clientVersion) {
      headers['X-Youtube-Client-Version'] = String(config.clientVersion);
    }
    return headers;
  }

  // For a brand channel the innertube body must carry user.onBehalfOfUser as
  // well as X-Goog-PageId. The original context object is left untouched.
  function browseContext(config) {
    const context = config && config.context;
    if (!context || typeof context !== 'object') return context;
    const identity = sessionIdentity(config);
    if (!identity.delegated) return context;
    const user = context.user && typeof context.user === 'object' ? context.user : {};
    return { ...context, user: { ...user, onBehalfOfUser: identity.delegated } };
  }

  function normalizeAccounts(accounts) {
    const normalized = {};
    if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) return normalized;
    for (const [key, videos] of Object.entries(accounts)) {
      if (typeof key !== 'string' || !key || !Array.isArray(videos)) continue;
      normalized[key] = videos.map(sanitizeVideo).filter(Boolean);
    }
    return normalized;
  }

  function serializeCache(state) {
    const source = state && typeof state === 'object' ? state : {};
    const accounts = normalizeAccounts(source.accounts);
    for (const key of Object.keys(accounts)) {
      accounts[key] = accounts[key].slice(0, MAX_VIDEOS);
    }
    const last =
      typeof source.last === 'string' && Object.hasOwn(accounts, source.last) ? source.last : null;
    return JSON.stringify({ version: CACHE_VERSION, last, accounts });
  }

  function parseCache(raw) {
    if (typeof raw !== 'string') return null;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.version !== CACHE_VERSION) return null;
    if (!parsed.accounts || typeof parsed.accounts !== 'object' || Array.isArray(parsed.accounts)) {
      return null;
    }
    const accounts = normalizeAccounts(parsed.accounts);
    const last =
      typeof parsed.last === 'string' && Object.hasOwn(accounts, parsed.last) ? parsed.last : null;
    return { last, accounts };
  }

  // Returns the cached videos for one identity key. Passing null/undefined
  // (ytcfg not available yet) falls back to the most recently saved account;
  // a known identity never sees another account's videos.
  function cacheVideosFor(state, identityKey) {
    if (!state || typeof state !== 'object') return null;
    const accounts = state.accounts && typeof state.accounts === 'object' ? state.accounts : null;
    if (!accounts) return null;
    let key;
    if (identityKey === null || identityKey === undefined) {
      key = typeof state.last === 'string' && state.last ? state.last : null;
    } else if (typeof identityKey === 'string') {
      key = identityKey;
    } else {
      return null;
    }
    if (!key) return null;
    const videos = accounts[key];
    if (!Array.isArray(videos) || !videos.length) return null;
    return videos;
  }

  function putCachedVideos(state, identityKey, videos) {
    const key = typeof identityKey === 'string' && identityKey ? identityKey : null;
    const base = state && typeof state === 'object' ? state : null;
    if (!key) {
      return base
        ? {
            last: typeof base.last === 'string' ? base.last : null,
            accounts: { ...(base.accounts && typeof base.accounts === 'object' ? base.accounts : {}) },
          }
        : { last: null, accounts: {} };
    }
    const accounts = {
      ...(base && base.accounts && typeof base.accounts === 'object' ? base.accounts : {}),
    };
    accounts[key] = Array.isArray(videos) ? videos : [];
    for (const oldKey of Object.keys(accounts)) {
      if (Object.keys(accounts).length <= MAX_CACHE_ACCOUNTS) break;
      if (oldKey === key) continue;
      delete accounts[oldKey];
    }
    return { last: key, accounts };
  }

  return {
    CACHE_KEY,
    CACHE_VERSION,
    MAX_CACHE_ACCOUNTS,
    MAX_PAGES,
    MAX_VIDEOS,
    extractWatchLaterPage,
    mergeVideos,
    buildFeedItems,
    replaceHomeFeed,
    hashVideos,
    sessionIdentity,
    browseHeaders,
    browseContext,
    serializeCache,
    parseCache,
    cacheVideosFor,
    putCachedVideos,
  };
});
