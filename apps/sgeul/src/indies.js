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
// Approximate offline reference labels, not navigation coordinates.
const REGIONS = [["Scotland",57.1,-4.4],["England",52.6,-1.6],["Wales",52.4,-3.8],["Northern Ireland",54.65,-6.7],["Ireland",53.35,-8.0]];
const CITIES = [["Glasgow",55.864,-4.252],["Edinburgh",55.953,-3.188],["Aberdeen",57.149,-2.094],["Inverness",57.478,-4.224],["Belfast",54.597,-5.930],["Newcastle",54.978,-1.617],["Manchester",53.480,-2.242],["Leeds",53.800,-1.549],["Liverpool",53.408,-2.991],["Birmingham",52.486,-1.890],["Cardiff",51.481,-3.179],["Bristol",51.454,-2.588],["London",51.507,-0.128],["Norwich",52.630,1.297],["Exeter",50.718,-3.533],["Plymouth",50.376,-4.143],["Dundee",56.462,-2.970],["Dublin",53.349,-6.260]];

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
  let directory, loading, map, markers, labels, locationStatus;
  const shopMarkers = new Map();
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

  function profile(shop, inMap = false) {
    const card = document.createElement("li");
    const heading = document.createElement("div");
    heading.className = inMap ? "indies-card-heading indies-popup-heading" : "indies-card-heading";
    if (!inMap) heading.append(select("shop-icon").content.cloneNode(true));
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
    if (!inMap) {
      const reveal = document.createElement("button");
      reveal.type = "button";
      reveal.className = "indies-map-link";
      reveal.textContent = "Show on map";
      reveal.setAttribute("aria-label", "Show " + shop.name + " on map");
      reveal.addEventListener("click", () => revealShop(shop));
      actions.append(reveal);
    }
    card.append(actions);
    return card;
  }

  function popupOptions() {
    const width = Math.max(80, Math.min(260, map.getSize().x - 58));
    return { minWidth: width, maxWidth: width, maxHeight: Math.max(80, Math.min(260, map.getSize().y - 80)), className: "indies-shop-popup" };
  }

  function drawMap() {
    if (!map || !mapPanel.open || root.hidden) return;
    markers.clearLayers();
    shopMarkers.clear();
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
        marker.bindPopup(() => {
          const list = document.createElement("ul");
          list.className = "indies-results";
          list.append(...cluster.shops.map(shop => profile(shop, true)));
          return list;
        }, popupOptions());
        for (const shop of cluster.shops) shopMarkers.set(shop, marker);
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
        list.append(profile(shop, true));
        detail.append(list);
        const marker = L.marker(coordinates, {
          title: shop.name, alt: shop.name,
          icon: L.divIcon({className: "indies-pin", html: "", iconSize: [18,18], iconAnchor: [9,9]}),
        }).bindPopup(detail, popupOptions()).addTo(markers);
        shopMarkers.set(shop, marker);
        marker.getElement()?.setAttribute("aria-label", shop.name);
      }
    }
  }

  function drawLabels() {
    labels.clearLayers();
    const zoom = map.getZoom();
    const entries = zoom <= 6 ? REGIONS : zoom <= 11 ? CITIES : [];
    const occupied = [];
    for (const [name, lat, lng] of entries) {
      const p = map.project([lat,lng],zoom);
      if (occupied.some(q => Math.abs(p.x-q.x)<90 && Math.abs(p.y-q.y)<22)) continue;
      occupied.push(p);
      const text = document.createElement("span");
      text.textContent = name;
      L.marker([lat, lng], {
        pane: "indiesLabels", interactive: false, keyboard: false,
        icon: L.divIcon({className: "indies-reference-label", html: text, iconSize: [100,18], iconAnchor: [50,9]}),
      }).addTo(labels);
    }
  }
  function revealShop(shop) {
    mapPanel.open = true;
    showMap();
    if (!map) return;
    fitRequested = false;
    map.setView([shop.lat, shop.lng], map.getMaxZoom(), { animate: false });
    drawMap();
    shopMarkers.get(shop)?.openPopup();
    const container = map.getContainer();
    container.focus({ preventScroll: true });
    container.scrollIntoView({ block: "center", behavior: "instant" });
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
      const labelPane = map.createPane("indiesLabels");
      labelPane.style.zIndex = "425";
      labelPane.style.pointerEvents = "none";
      labels = L.layerGroup().addTo(map);
      markers = L.layerGroup().addTo(map);
      map.fitBounds(UK_BOUNDS, { animate: false });
      map.on("zoomend", () => { drawLabels(); drawMap(); });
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
    drawLabels();
    drawMap();
  }

  function renderPage() {
    const start = page * PAGE_SIZE;
    results.replaceChildren(...filtered.slice(start, start + PAGE_SIZE).map(shop => profile(shop)));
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
  mapPanel.addEventListener("toggle", () => {
    if (mapPanel.open && map && !fitRequested && !root.hidden) {
      map.invalidateSize({ pan: false });
      return;
    }
    showMap();
  });
  select("overview").addEventListener("click", () => {
    if (!map) return;
    fitRequested = false;
    map.closePopup();
    map.fitBounds(UK_BOUNDS, { animate: false });
  });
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
