import { build } from "esbuild";
import { readFile, writeFile, mkdir, rm, copyFile, cp, mkdtemp } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { isPublicExcerpt, projectPublicExcerpt } from "./public-excerpt.mjs";
import { tmpdir } from "node:os";
import { integrateReader, integrateShell, integrateHtml, syntheticSource, assertSyntheticBundle } from "./display-integration.mjs";
import { integrateTypography, integrateTypographyHtml } from "./typography-integration.mjs";
import { integrateRefresh } from "./refresh-integration.mjs";
import { integrateLifecycle } from "./lifecycle-integration.mjs";
import { integrateAccessibility } from "./accessibility-integration.mjs";
const fixture = process.argv.includes("--wp002-fixture");
if (fixture && process.env.SGEUL_WP002_SYNTHETIC !== "1") throw Error("Explicit WP002 synthetic activation required");
if (process.argv.slice(2).some(arg => arg !== "--wp002-fixture")) throw Error("Unexpected build argument");
const prepareSource = source => fixture ? syntheticSource(source) : source;
const prepareHtml = source => {
  const html = integrateHtml(source);
  if (!fixture) return html;
  const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' blob:; img-src 'self' blob: data:; font-src 'self' blob: data:; connect-src 'self' https://wp002-api.invalid blob: data:; frame-src 'self' blob: data:; object-src 'none'; form-action 'none'; worker-src 'none'";
  return html.replace("<head>", `<head><meta http-equiv="Content-Security-Policy" content="${policy}"><script src="/wp002-fixture-network.js"></script>`);
};

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  repo = path.resolve(app, "../.."),
  out = fixture ? await mkdtemp(path.join(tmpdir(), "sgeul-wp002-fixture-")) : path.join(app, "dist");
if (!fixture) await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, "pages"), { recursive: true });
const readText = async (file) => (await readFile(file, "utf8")).replace(/\r\n/g, "\n");
// Preserve exact source text for public excerpt projection and raw asset checks.
const read = (relative) => readFile(path.join(repo, relative), "utf8");
function required(source, from, to) {
  if (!source.includes(from))
    throw Error("Shared integration changed: " + from.slice(0, 70));
  return source.replace(from, to);
}
function useNativeConnectivity(source) {
  return source.includes("navigator.onLine")
    ? 'import {isOnline as sgeulOnline} from "sgeul-connectivity";\n' +
        source.replaceAll("navigator.onLine", "sgeulOnline()")
    : source;
}
function nativeReader(source) {
  const start = source.indexOf(
      "$('reading-reconcile-form').onsubmit=async event=>{",
    ),
    end = source.indexOf("setInterval(()=>{", start);
  if (start < 0 || end < 0) throw Error("Shared admin block changed");
  source = source.slice(0, start) + source.slice(end);
  source = source.replaceAll("'Subscribe to read'", "'Access required'");
  for (const id of [
    "check-reading-setup",
    "preview-reading-checkout",
    "reading-reconcile-form",
  ])
    source = required(
      source,
      `$("${id}").hidden = !user.isAdmin;`,
      `$("${id}").hidden = true;`,
    );
  return required(
    source,
    'checkoutController = initializeReadingCheckout(supabase,{button:$("subscribe-reading"),status:$("reading-payment-status"),retry:$("check-reading-payment")});',
    "checkoutController = null;",
  );
}
const plugin = {
  name: "sgeul-reader",
  setup(b) {
    b.onResolve({ filter: /^sgeul-connectivity$/ }, () => ({
      path: path.join(app, "src/connectivity.js"),
    }));
    b.onResolve({ filter: /^sgeul-shared-reader$/ }, () => ({
      path: path.join(repo, "js/BP-reading.js"),
    }));
    b.onResolve(
      { filter: /^https:\/\/esm.sh\/@supabase\/supabase-js/ },
      () => ({
        path: path.join(
          app,
          "node_modules/@supabase/supabase-js/dist/index.mjs",
        ),
      }),
    );
    b.onResolve({ filter: /BP-reading-checkout\.js/ }, () => ({
      path: "checkout-disabled",
      namespace: "sgeul",
    }));
    b.onLoad({ filter: /.*/, namespace: "sgeul" }, () => ({
      contents: "export function initializeReadingCheckout(){return null;}",
    }));
    b.onResolve({ filter: /^\/js\// }, (args) => ({
      path: path.join(repo, args.path.split("?")[0]),
    }));
    b.onResolve({ filter: /\.js\?v=/ }, (args) => ({
      path: path.resolve(args.resolveDir, args.path.split("?")[0]),
    }));
    if (fixture) b.onLoad({ filter: /[\\/]src[\\/]connectivity\.js$/ }, () => ({
      contents: 'import {Capacitor} from "@capacitor/core"; export const isOnline=()=>Capacitor.isNativePlatform()?window.__SGEUL_WP002_SYNTHETIC_TEST__===true:navigator.onLine; export const initialiseConnectivity=async()=>{};',
      resolveDir: path.join(app, "src"), loader: "js",
    }));
    b.onLoad({ filter: /[\\/]src[\\/](app|client|shop|external-browser|external-links|indies)\.js$/ }, async (args) => {
      const name = path.basename(args.path);
      let contents = await readFile(args.path, "utf8");
      if (name === "app.js") {
        contents = integrateShell(contents);
        // Native synthetic shells must not escape to the system browser.
        if (fixture) contents = required(contents,
          'if (Capacitor.isNativePlatform()) await Browser.open({ url });',
          'if (Capacitor.isNativePlatform()) throw Error("External navigation disabled in WP002 fixture");');
      }
      if (fixture && name === "external-browser.js") contents = 'export async function openExternal(){throw Error("External navigation disabled in WP002 fixture");}';
      return { contents: prepareSource(contents), resolveDir: path.dirname(args.path), loader: "js" };
    });
    b.onLoad({ filter: /[\\/]js[\\/]BP-reading\.js$/ }, async (args) => ({
      contents: useNativeConnectivity(
        prepareSource(integrateAccessibility(integrateLifecycle(integrateRefresh(integrateTypography(integrateReader(nativeReader(await readText(args.path)))))))),
      ),
      resolveDir: path.dirname(args.path),
      loader: "js",
    }));
    b.onLoad({ filter: /[\\/]js[\\/]BP-reading-offline\.js$/ }, async (args) => ({
      contents:
        (await readFile(args.path, "utf8")).split(
          "export async function prepareOfflineShell()",
        )[0] +
        `export async function prepareOfflineShell(){if(!window.__SGEUL_BUNDLED_READER__)throw Error('The bundled reader is unavailable.');}`,
      resolveDir: path.dirname(args.path),
      loader: "js",
    }));
    b.onLoad({ filter: /[\\/]js[\\/]BP-reading[^\\/]*\.js$/ }, async (args) => ({
      contents: useNativeConnectivity(prepareSource(await readFile(args.path, "utf8"))),
      resolveDir: path.dirname(args.path),
      loader: "js",
    }));
  },
};
await build({
  entryPoints: {
    app: path.join(app, "src/app.js"),
    reader: path.join(app, "src/reader-entry.js"),
    ...(!fixture ? {"public-excerpt": path.join(app, "src/public-excerpt-entry.js")} : {}),
  },
  outdir: out,
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  plugins: [plugin],
});
const { version } = JSON.parse(await readFile(path.join(app, "package.json"), "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Invalid Sgeul release version");
const appHtml = await readFile(path.join(app, "src/index.html"), "utf8");
await writeFile(path.join(out, "index.html"), prepareHtml(required(appHtml, "{{SGEUL_VERSION}}", version)));
for (const file of ["display-mode.js", "eink.css"]) await copyFile(path.join(app, "src", file), path.join(out, file));
await copyFile(path.join(app, "src/sgeul.css"), path.join(out, "sgeul.css"));
await copyFile(path.join(app, "src/public-excerpt.css"), path.join(out, "public-excerpt.css"));
await mkdir(path.join(out, "assets"), { recursive: true });
await copyFile(
  path.join(repo, "assets/Sgeul Icon Square.png"),
  path.join(out, "assets/sgeul-icon.png"),
);
let html = await read("pages/bp-reading.html");
html = html
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<link[^>]*stylesheet[^>]*>/gi, "")
  .replace(
    "<title>BP Reading | Blackwood Publishing</title>",
    "<title>Sgeul · Your library</title>",
  );
html = html
  .replaceAll('href="/pages/members.html"', 'href="/index.html"')
  .replaceAll('href="/pages/publications.html"', 'href="/index.html"')
  .replace("BLACKWOOD</div>", "Sgeul</div>")
  .replace("Return to The Archivists", "Return to Sgeul");
html = html
  .replace(
    "</head>",
    '<link rel="stylesheet" href="/css/BP-Reading.css"><link rel="stylesheet" href="/sgeul.css"><link rel="stylesheet" href="/css/BP-reading-atmosphere.css"></head>',
  )
  .replace(/<div id="(?:header|footer)-placeholder"><\/div>/g, "")
  .replace(
    "</body>",
    '<script src="/vendor/epub.js"></script><script type="module" src="/reader.js"></script></body>',
  );
await writeFile(path.join(out, "pages/bp-reading.html"), prepareHtml(integrateTypographyHtml(html)));
await mkdir(path.join(out, "vendor"), { recursive: true });
await build({
  entryPoints: [path.join(app, "src/epub-engine.js")],
  outfile: path.join(out, "vendor/epub.js"),
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
});
const leaflet = path.join(app, "node_modules/leaflet");
const leafletOut = path.join(out, "vendor/leaflet");
await mkdir(leafletOut, { recursive: true });
await copyFile(path.join(leaflet, "dist/leaflet.css"), path.join(leafletOut, "leaflet.css"));
await cp(path.join(leaflet, "dist/images"), path.join(leafletOut, "images"), { recursive: true });
await copyFile(path.join(leaflet, "LICENSE"), path.join(leafletOut, "LICENSE"));

const files = [
  ...(!fixture ? ["data/public-bookshops.json"] : []),
  "css/BP-Reading.css",
  "css/auth-loading.css",
  "css/BP-reading-atmosphere.css",
  ...(!fixture ? ["data/book-discovery.json", "pages/the-third-night.html", "pages/gatestein-log.html"] : []),
];
const metadata = fixture ? "[]" : await read("data/book-discovery.json"),
  css = await read("css/BP-Reading.css"),
  store = fixture ? "" : await readText(path.join(repo, "js/store.js")),
  literal = store.match(/const STORE_PRODUCTS = (\[[\s\S]*?\n    \]);/);
if (!fixture && !literal) throw Error("Store product metadata changed");
const products = fixture ? [] : vm
  .runInNewContext("(" + literal[1] + ")")
  .filter(
    (item) =>
      !["writer-resources", "editorial-services"].includes(item.category),
  );
await mkdir(path.join(out, "data"), { recursive: true });
await writeFile(
  path.join(out, "data/physical-books.json"),
  JSON.stringify(products),
);
const paths = new Set(files);
for (const value of (metadata + css + JSON.stringify(products)).matchAll(
  /\/?assets\/[A-Za-z0-9_./ -]+\.(?:png|jpg|jpeg|webp|svg)/gi,
))
  paths.add(value[0].replace(/^\//, ""));
for (const relative of paths) {
  const target = path.join(out, relative);
  await mkdir(path.dirname(target), { recursive: true });
  if (isPublicExcerpt(relative)) await writeFile(target, projectPublicExcerpt(relative, await read(relative)));
  else await copyFile(path.join(repo, relative), target);
}
if (fixture) {
  await copyFile(path.join(app, "tests/wp002-fixture-network.js"), path.join(out, "wp002-fixture-network.js"));
  await writeFile(path.join(out, "data/book-discovery.json"), "[]");
  await writeFile(path.join(out, "data/public-bookshops.json"), JSON.stringify({shops:[],count:0}));
  await writeFile(path.join(out, "assets/fixture-cover.svg"), '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="180"><rect width="120" height="180" fill="white" stroke="black"/><text x="10" y="50">Fixture</text></svg>');
  await writeFile(path.join(out, "WP002-SYNTHETIC-ONLY"), "Never package or release this directory.\n");
  const originalSources = await Promise.all(["apps/sgeul/src/client.js", "apps/sgeul/src/shop.js", "apps/sgeul/src/external-links.js", "js/BP-reading.js"].map(read));
  for (const name of ["app.js", "reader.js"])
    assertSyntheticBundle(await readFile(path.join(out, name), "utf8"), originalSources);
}
const reader = await readFile(path.join(out, "reader.js"), "utf8");
if (
  reader.includes("bp-reading-create-checkout") ||
  reader.includes("bp-reading-reconcile-order")
)
  throw Error("Digital checkout code entered the native build");
await writeFile(
  path.join(out, "build-info.json"),
  JSON.stringify({
    app: "Sgeul",
    version,
    bundledReader: true,
    physicalShop: true,
    ...(fixture ? { syntheticOnly: true } : {}),
  }),
);
console.log(
  "Built Sgeul: bundled protected reader, encrypted offline storage, physical-only bookshop.",
);

if (fixture) console.log("WP002_FIXTURE_DIR=" + out);
