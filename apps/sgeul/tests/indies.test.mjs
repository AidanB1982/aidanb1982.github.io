import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  directionsUrl, filterWebsites, nearbyShops, safeWebsite, searchDirectory, validShop,
} from "../../../js/bookshop-directory.mjs";

const read = (file, encoding) => readFile(new URL("../" + file, import.meta.url), encoding);
const city = { name: "Other Books", town: "Edinburgh", lat: 55.95, lng: -3.19 };
const shop = { name: "Edinburgh Books", address: "Castle Road", lat: 55.96, lng: -3.19,
  website: "https://books.example/" };
const outside = { name: "Far Books", lat: 56.1, lng: -3.19 };

test("shared search prioritises exact towns, then names, with an address fallback", () => {
  const shops = [shop, city, outside];
  assert.deepEqual(searchDirectory(shops, " Edinburgh "), { matches: [city], kind: "town" });
  assert.deepEqual(searchDirectory(shops, "edinburgh books").matches, [shop]);
  assert.deepEqual(searchDirectory(shops, "castle").matches, [shop]);
  assert.deepEqual(searchDirectory(shops, "").matches, shops);
  assert.deepEqual(filterWebsites(shops, true), [shop]);
});

test("nearby search sorts by distance and respects radius boundaries", () => {
  assert.deepEqual(nearbyShops([outside, shop, city], city, 0), [city]);
  assert.deepEqual(nearbyShops([outside, shop, city], city, 1200), [city, shop]);
  assert.deepEqual(nearbyShops([outside, shop, city], city, 1000), [city]);
});

test("links allow HTTP(S) shop sites without embedded credentials and directions only use the destination", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,x", "https://x:y@example.com", "//example.com"]) {
    assert.equal(safeWebsite(url), null);
  }
  assert.equal(safeWebsite(shop.website), shop.website);
  const directions = new URL(directionsUrl(shop));
  assert.equal(directions.searchParams.get("destination"), "55.96,-3.19");
  assert.equal(directions.searchParams.has("origin"), false);
  assert.equal(directionsUrl({ ...shop, lat: Infinity }), null);
});

test("native build bundles the authoritative public feed and local Leaflet assets", async () => {
  const authoritative = await read("../../data/public-bookshops.json");
  assert.deepEqual(await read("dist/data/public-bookshops.json"), authoritative);
  const { shops, count } = JSON.parse(authoritative);
  assert.equal(shops.length, count);
  for (const shop of shops) {
    assert(validShop(shop));
    assert.deepEqual(Object.keys(shop).sort(), ["address", "lat", "lng", "name", "source", "town", "website"]);
  }
  assert.match(await read("dist/vendor/leaflet/LICENSE", "utf8"), /Redistribution and use/);
  assert((await read("dist/vendor/leaflet/images/marker-icon.png")).length > 0);
  const html = await read("dist/index.html", "utf8");
  assert.deepEqual([...html.matchAll(/data-view="([^"]+)"/g)].map(match => match[1]),
    ["home", "shop", "indies", "authors", "account"]);
  assert.match(html, /href="\/vendor\/leaflet\/leaflet.css"/);
  const app = await read("dist/app.js", "utf8");
  assert.doesNotMatch(app, /unpkg\.com|nominatim\.openstreetmap\.org|tile\.openstreetmap\.org/);
});
