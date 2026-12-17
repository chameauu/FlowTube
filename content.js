(() => {
  'use strict';

  const WATCH_LATER_URL = 'https://www.youtube.com/playlist?list=WL';
  const REDIRECT_RETRY_MS = 1000;
  const POLL_MS = 250;

  let redirectPending = false;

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
    const home = isHome();

    if (root) {
      root.classList.toggle('wlh-home', home);
      root.classList.toggle('wlh-on-wl', isWatchLaterPage());
    }

    if (home) redirectToWatchLater();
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
