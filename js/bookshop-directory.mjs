// Public discovery helpers shared by the website and Sgeul.
export function safeWebsite(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
      ? url.href : null;
  } catch {
    return null;
  }
}

export function validShop(shop) {
  return Boolean(shop && typeof shop.name === "string" && shop.name.trim() &&
    Number.isFinite(shop.lat) && Number.isFinite(shop.lng) &&
    shop.lat >= 49 && shop.lat <= 61.5 && shop.lng >= -9 && shop.lng <= 2.5);
}

function normalise(value) {
  return String(value || "").toLocaleLowerCase("en-GB").trim();
}

export function searchDirectory(shops, query) {
  const text = normalise(query);
  if (!text) return { matches: shops, kind: "all" };
  const towns = shops.filter(shop => normalise(shop.town) === text);
  if (towns.length) return { matches: towns, kind: "town" };
  const names = shops.filter(shop => normalise(shop.name).includes(text));
  if (names.length) return { matches: names, kind: "name" };
  return {
    matches: shops.filter(shop => normalise([shop.town, shop.address].join(" ")).includes(text)),
    kind: "address",
  };
}

export function filterWebsites(shops, onlyWebsites) {
  return onlyWebsites ? shops.filter(shop => safeWebsite(shop.website)) : shops;
}

export function nearbyShops(shops, { lat, lng }, radius) {
  const rad = value => value * Math.PI / 180;
  return shops.map(shop => {
    const h = Math.sin(rad(shop.lat - lat) / 2) ** 2 +
      Math.cos(rad(lat)) * Math.cos(rad(shop.lat)) * Math.sin(rad(shop.lng - lng) / 2) ** 2;
    const metres = 12742000 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
    return { shop, metres };
  }).filter(entry => entry.metres <= radius).sort((a, b) => a.metres - b.metres)
    .map(entry => entry.shop);
}

export function directionsUrl(shop) {
  if (!validShop(shop)) return null;
  const params = new URLSearchParams({ api: "1", destination: shop.lat + "," + shop.lng });
  return "https://www.google.com/maps/dir/?" + params;
}
