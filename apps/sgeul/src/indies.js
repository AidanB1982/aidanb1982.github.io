import L from "leaflet";
import { indiesBasemap } from "./indies-basemap.js";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import "../../../js/bookshop-cluster-grid.js";
import {
  directionsUrl, filterWebsites, nearbyShops, safeWebsite, searchDirectory, validShop,
} from "../../../js/bookshop-directory.mjs";

const PAGE_SIZE = 12;
const METRES_PER_MILE = 1609.344;
const UK_BOUNDS = [[49, -9], [61.5, 2.5]];

async function foregroundLocation() {
  if (Capacitor.isNativePlatform()) {
    const current = await Geolocation.checkPermissions();
    const permission = current.coarseLocation === "granted" ? current :
      await Geolocation.requestPermissions({ permissions: ["coarseLocation"] });
    if (permission.coarseLocation !== "granted") throw Error("Location permission unavailable");
    return Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000 });
  }
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(Error("Location unavailable"));
    navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10000 });
  });
}

export function createIndies(root, openExternal) {
  const select = id => root.querySelector("#indies-" + id);
  const search = select("search");
  const status = select("status");
  const websites = select("websites");
  const results = select("results");
  const mapPanel = select("map-panel");
  const mapArea = select("map-area");
  const locate = select("locate");
  const previous = select("previous");
  const next = select("next");
  let directory, loading, map, markers, locationStatus;
  let fitRequested = true;
  let matches = [], filtered = [], page = 0, locationRequest = 0;

  function link(label, url) {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.textContent = label;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.addEventListener("click", event => {
      event.preventDefault();
      void openExternal(url).catch(() => {
        status.textContent = "This link could not open. Please try again.";
      });
    });
    return anchor;
  }

  function profile(shop) {
    const card = document.createElement("li");
    const heading = document.createElement("div");
    heading.className = "indies-card-heading";
    heading.append(select("shop-icon").content.cloneNode(true));
    const body = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = shop.name;
    body.append(title);

    const address = shop.address?.trim();
    const town = shop.town?.trim();
    const normalise = value => value.toLocaleLowerCase("en-GB").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const includesTown = address && town &&
      (" " + normalise(address) + " ").includes(" " + normalise(town) + " ");
    const location = address && town && !includesTown ? address + " · " + town : address || town;
    if (location) {
      const detail = document.createElement("p");
      detail.textContent = location;
      body.append(detail);
    }
    heading.append(body);
    card.append(heading);
    const actions = document.createElement("div");
    actions.className = "indies-actions";
    const website = safeWebsite(shop.website);
    if (website) actions.append(link("Website", website));
    actions.append(link("Directions", directionsUrl(shop)));
    card.append(actions);
    return card;
  }

  function drawMap() {
    if (!map || !mapPanel.open || root.hidden) return;
    markers.clearLayers();
    const clusters = window.BlackwoodBookshopGrid.groupShops(
      filtered, (lat, lng, zoom) => map.project([lat, lng], zoom), map.getZoom(),
      { revealZoom: 19 },
    );
    for (const cluster of clusters) {
      const coordinates = [cluster.lat, cluster.lng];
      if (cluster.count > 1) {
        const marker = L.marker(coordinates, {
          icon: L.divIcon({ className: "indies-cluster", html: String(cluster.count), iconSize: [34, 34] }),
          title: cluster.count + " bookshops",
          alt: cluster.count + " bookshops",
        }).addTo(markers);
        const list = document.createElement("ul");
        list.className = "indies-results";
        list.append(...cluster.shops.map(profile));
        marker.bindPopup(list, { maxHeight: 260, maxWidth: 280 });
        marker.on("click", () => {
          if (map.getZoom() < map.getMaxZoom()) {
            marker.closePopup();
            map.setView(coordinates, Math.min(map.getZoom() + 3, map.getMaxZoom()), { animate: false });
          }
        });
        marker.getElement()?.setAttribute("aria-label", cluster.count + " bookshops");
      } else {
        const shop = cluster.shops[0];
        const detail = document.createElement("div");
        const list = document.createElement("ul");
        list.className = "indies-results";
        list.append(profile(shop));
        detail.append(list);
        const marker = L.marker(coordinates, {
          title: shop.name, alt: shop.name,
          icon: L.divIcon({className: "indies-pin", html: "", iconSize: [18,18], iconAnchor: [9,9]}),
        }).bindPopup(detail, { maxHeight: 260, maxWidth: 280 }).addTo(markers);
        marker.getElement()?.setAttribute("aria-label", shop.name);
      }
    }
  }

  function showMap() {
    if (!mapPanel.open || root.hidden) return;
    if (!map) {
      map = L.map(select("map"), {
        minZoom: 4, maxZoom: 18, zoomAnimation: false, fadeAnimation: false,
        maxBounds: [[44,-15],[64,12]], maxBoundsViscosity: 0.8,
      });
      L.geoJSON(indiesBasemap, { interactive: false,
        style: { className: "indies-land", color: "#83917e", weight: 1,
          fillColor: "#dce0ce", fillOpacity: 1 },
      }).addTo(map);
      map.attributionControl.addAttribution("Natural Earth · overview");
      if ("ResizeObserver" in window) {
        new ResizeObserver(() => {
          if (mapPanel.open && !root.hidden) map.invalidateSize({ pan: false, debounceMoveend: true });
        }).observe(map.getContainer());
      }
      map.attributionControl.addAttribution(
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
      );
      map.getContainer().addEventListener("click", event => {
        const attribution = event.target.closest?.('a[href="https://www.openstreetmap.org/copyright"]');
        if (!attribution) return;
        event.preventDefault();
        void openExternal(attribution.href).catch(() => { status.textContent = "This link could not open. Please try again."; });
      });
      markers = L.layerGroup().addTo(map);
      map.fitBounds(UK_BOUNDS, { animate: false });
      map.on("zoomend", drawMap);
    }
    map.invalidateSize({ pan: false });
    if (fitRequested) {
      fitRequested = false;
      if (!filtered.length || matches === directory && !websites.checked) {
        map.fitBounds(UK_BOUNDS, { animate: false });
      } else {
        map.fitBounds(L.latLngBounds(filtered.map(shop => [shop.lat, shop.lng])),
          { padding: [24, 24], maxZoom: 13, animate: false });
      }
    }
    drawMap();
  }

  function renderPage() {
    const start = page * PAGE_SIZE;
    results.replaceChildren(...filtered.slice(start, start + PAGE_SIZE).map(profile));
    select("count").textContent = filtered.length
      ? (start + 1) + "–" + Math.min(start + PAGE_SIZE, filtered.length) + " of " + filtered.length + " listings"
      : "No matching bookshops.";
    previous.disabled = page === 0;
    next.disabled = start + PAGE_SIZE >= filtered.length;
  }

  function applyFilter(refit = true) {
    filtered = filterWebsites(matches, websites.checked);
    page = 0;
    renderPage();
    if (refit) fitRequested = true;
    showMap();
  }

  function cancelLocation() {
    locationRequest++;
    if (locationStatus !== undefined) status.textContent = locationStatus;
    locationStatus = undefined;
    locate.disabled = !directory;
  }

  function showMatches(shops, message, refit = true) {
    matches = shops;
    status.textContent = message;
    applyFilter(refit);
  }

  select("form").addEventListener("submit", event => {
    event.preventDefault();
    if (!directory) return;
    cancelLocation();
    showMatches(searchDirectory(directory, search.value).matches, "Directory search results.");
  });
  select("reset").addEventListener("click", () => {
    if (!directory) { void open(); return; }
    cancelLocation();
    search.value = "";
    websites.checked = false;
    showMatches(directory, "Showing all listings.");
  });
  websites.addEventListener("change", () => applyFilter());
  mapPanel.addEventListener("toggle", showMap);
  mapArea.addEventListener("click", () => {
    if (!directory || !map) return;
    cancelLocation();
    const bounds = map.getBounds();
    search.value = "";
    showMatches(directory.filter(shop => bounds.contains([shop.lat, shop.lng])), "Listings in this map area.", false);
  });
  locate.addEventListener("click", async () => {
    if (!directory) return;
    const request = ++locationRequest;
    locate.disabled = true;
    locationStatus = status.textContent;
    status.textContent = "Looking for bookshops near you…";
    try {
      const { coords } = await foregroundLocation();
      if (request !== locationRequest) return;
      search.value = "";
      const miles = Number(select("radius").value);
      showMatches(nearbyShops(directory, { lat: coords.latitude, lng: coords.longitude }, miles * METRES_PER_MILE),
        "Listings within " + miles + " miles of your location.");
    } catch {
      if (request === locationRequest)
        status.textContent = "Location is unavailable. You can still search by town or bookshop.";
    } finally {
      if (request === locationRequest) {
        locationStatus = undefined;
        locate.disabled = false;
      }
    }
  });
  for (const [button, step] of [[previous, -1], [next, 1]]) {
    button.addEventListener("click", () => {
      page += step;
      renderPage();
      select("count").focus();
    });
  }

  async function open() {
    if (!directory && !loading) {
      loading = (async () => {
        try {
          const response = await fetch("/data/public-bookshops.json");
          if (!response.ok) throw Error("Directory unavailable");
          const data = await response.json();
          directory = data.shops.filter(validShop);
          locate.disabled = false;
          showMatches(directory, "Showing all listings.");
        } catch {
          status.textContent = "The directory could not load. Select Show all to retry.";
        } finally {
          loading = null;
        }
      })();
    }
    await loading;
    showMap();
  }

  return { open, close: cancelLocation };
}
