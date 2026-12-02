import { officialExternalURL } from '../src/external-links.js';
const pages = new Map([
  ['pages/gatestein-log.html', 'https://mybook.to/DrownedFjord'],
  ['pages/the-third-night.html', 'https://amzn.eu/d/0iArX1Pv'],
]);
function once(source, pattern, replacement) {
  const matches = [...source.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g'))];
  if (matches.length !== 1) throw Error('Public excerpt integration changed: ' + pattern.source);
  return source.replace(pattern, replacement);
}
export function isPublicExcerpt(path) { return pages.has(path); }
export function projectPublicExcerpt(path, html) {
  const external = pages.get(path);
  if (!external || !officialExternalURL(external)) throw Error('Unknown public excerpt');
  for (const name of ['header', 'styles', 'site-polish']) {
    html = once(html, new RegExp('<link\\b[^>]*href="/css/' + name + '\\.css\\?[^" ]+"[^>]*>'), '');
  }
  for (const name of ['analytics-consent', 'header']) {
    html = once(html, new RegExp('<script\\b[^>]*src="/js/' + name + '\\.js\\?[^" ]+"[^>]*>\\s*</script>'), '');
  }
  html = once(html, /<div id="header-placeholder"><\/div>/, '');
  html = once(html, /<div id="footer-placeholder"><\/div>/, '');
  html = once(html, /<script>\s*window\.addEventListener\("load", async \(\) => \{[\s\S]*?\}\);\s*<\/script>/, '');
  html = once(html, /href="\/pages\/recovered-files\.html"/, 'href="/index.html"');
  html = once(html, /Return to Recovered Files/, 'Return to Sgeul');
  // Preserve the existing public retail destination while routing it through the external browser.
  const anchor = 'href="' + external + '"';
  if (html.split(anchor).length !== 2) throw Error('Public excerpt external link changed');
  html = html.replace(anchor, anchor + ' data-public-external');
  html = once(html, /<\/head>/, '<link rel="stylesheet" href="/sgeul.css"><link rel="stylesheet" href="/public-excerpt.css"></head>');
  return once(html, /<\/body>/, '<p id="excerpt-link-status" role="status"></p><script type="module" src="/public-excerpt.js"></script></body>');
}
