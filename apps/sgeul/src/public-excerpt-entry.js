import { openExternal } from './external-browser.js';
for (const link of document.querySelectorAll('a[data-public-external]')) {
  link.addEventListener('click', event => {
    event.preventDefault();
    void openExternal(link.href).catch(() => {
      document.getElementById('excerpt-link-status').textContent = 'This link could not open. Please try again online.';
    });
  });
}
