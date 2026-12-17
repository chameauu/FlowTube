(() => {
  'use strict';

  const WATCH_LATER_URL = 'https://www.youtube.com/playlist?list=WL';
  const REDIRECT_RETRY_MS = 1000;
  const HOME_WAIT_TIMEOUT_MS = 20000;
  const POLL_MS = 250;

  let redirectPending = false;
  let homeSince = 0;

  function isHome() {
    const path = location.pathname;
    return path === '/' || path === '';
  }

  function isWatchLaterPage() {
    if (location.pathname !== '/playlist') return false;
    try {
      return new URLSearchParams(location.search).get('list') === 'WL';
    } catch {
      return false;
    }
  }

  function redirectToWatchLater() {
    if (redirectPending) return;
    redirectPending = true;
    location.replace(WATCH_LATER_URL);
    // If navigation was blocked for some reason, let a later tick retry.
    setTimeout(() => {
      if (isHome()) redirectPending = false;
    }, REDIRECT_RETRY_MS);
  }

  function sync() {
    const root = document.documentElement;
    if (!root) return;
    const home = isHome();

    root.classList.toggle('wlh-home', home);
    root.classList.toggle('wlh-on-wl', isWatchLaterPage());

    if (!home) {
      root.classList.remove('wlh-ready');
      root.classList.remove('wlh-fallback');
      homeSince = 0;
      redirectPending = false;
      return;
    }

    if (!homeSince) homeSince = Date.now();

    if (root.classList.contains('wlh-fallback')) {
      redirectToWatchLater();
      return;
    }

    // If the main-world feed script never became ready, do not leave the home
    // page hidden forever: fall back to the Watch Later playlist page.
    if (
      !root.classList.contains('wlh-ready') &&
      Date.now() - homeSince >= HOME_WAIT_TIMEOUT_MS
    ) {
      root.classList.add('wlh-fallback');
      redirectToWatchLater();
    }
  }

  // YouTube is a single-page app: the content script is only injected on a
  // full page load, so we need to react to in-app navigation ourselves.
  window.addEventListener('yt-navigate-start', sync);
  window.addEventListener('yt-navigate-finish', sync);
  window.addEventListener('yt-page-data-updated', sync);
  window.addEventListener('popstate', sync);
  window.addEventListener('hashchange', sync);

  setInterval(sync, POLL_MS);

  if (document.documentElement) {
    sync();
  } else {
    document.addEventListener('DOMContentLoaded', sync, { once: true });
  }
})();
