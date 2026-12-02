/* Synthetic bundle only. The Playwright route is the outer deny-by-default boundary. */
(() => {
  'use strict';
  const app = 'https://wp002-app.invalid', api = 'https://wp002-api.invalid';
  const active = location.origin === app && window.__SGEUL_WP002_SYNTHETIC_TEST__ === true;
  function allowed(value) {
    if (!active) return false;
    try {
      const url = new URL(value instanceof Request ? value.url : String(value), location.href);
      return !url.username && !url.password && (url.origin === app || url.origin === api ||
        url.protocol === 'blob:' || url.protocol === 'data:');
    } catch { return false; }
  }
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init) => allowed(input)
    ? originalFetch(input, { ...init, redirect: 'error' })
    : Promise.reject(Error('WP002 fixture destination denied'));
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...args) {
    if (!allowed(url)) throw Error('WP002 fixture destination denied');
    return originalOpen.call(this, method, url, ...args);
  };
  const deny = function() { throw Error('WP002 fixture operation denied'); };
  window.WebSocket = deny;
  window.EventSource = deny;
  window.open = deny;
  document.addEventListener('click', event => {
    const anchor = event.target?.closest?.('a[href]');
    if (anchor && !allowed(anchor.href)) event.preventDefault();
  }, true);
  document.addEventListener('submit', event => {
    if (!active) event.preventDefault();
  }, true);
})();
