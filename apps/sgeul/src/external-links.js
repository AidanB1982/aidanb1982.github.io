// Fixed app destinations are not a general WebView navigation authority.
const fixed = new Set([
  'https://blackwoodpublishing.co.uk/pages/members.html?reset-password=1',
  'https://blackwoodpublishing.co.uk/pages/author-charter.html',
  'https://blackwoodpublishing.co.uk/pages/privacy-policy.html',
  'https://blackwoodpublishing.co.uk/pages/privacy-policy.html#sgeul-author-induction-privacy',
  'https://blackwoodpublishing.co.uk/pages/contact.html',
  'https://www.facebook.com/1236290872910367',
  'https://www.instagram.com/aidan.blackwood',
  'https://www.tiktok.com/@aidanblackwood',
  'https://www.openstreetmap.org/copyright',
  // Existing public recovered-file references; not new native checkout routes.
  'https://mybook.to/DrownedFjord',
  'https://amzn.eu/d/0iArX1Pv',
]);
export function officialExternalURL(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (fixed.has(url.href)) return url.href;
    // Existing physical-only shop action; shop.js independently checks requiresShipping.
    if (url.origin === 'https://vmbd0z-c6.myshopify.com' && /^\/cart\/\d+:1$/.test(url.pathname) && !url.search && !url.hash) return url.href;
  } catch {}
  return null;
}
export async function openExternalWith(value, { native, browser, windowOpen }) {
  const url = officialExternalURL(value);
  if (!url) throw Error('This link is unavailable.');
  if (native) await browser({ url });
  else windowOpen(url, '_blank', 'noopener,noreferrer');
}
