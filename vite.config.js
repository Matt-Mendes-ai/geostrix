import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { workerNoDictionaries } from "./scripts/worker-no-dictionaries.mjs";
import { writeThirdPartyLicenses } from "./scripts/third-party-licenses.mjs"; // TASKS.csv #639

// TASKS.csv #633 — PDF.js (lazy-loaded for PDF section images) fetches its image decoders (JBIG2 / JPEG 2000 /
// colour profiles — common in scanned report PDFs) and the 14 standard PDF fonts at run time. They are copied
// from node_modules into public/pdfjs/ (gitignored) so the dev server and the build both serve them from the
// app itself. quickjs-eval (PDF.js's JavaScript engine for scripts inside PDFs) is NOT copied: scripting stays off.
function copyPdfjsAssets() {
  const root = fileURLToPath(new URL(".", import.meta.url)); // the project folder, wherever Vite was started from
  const src = `${root}node_modules/pdfjs-dist`, out = `${root}public/pdfjs`;
  if (!existsSync(src)) return;
  for (const dir of ["wasm", "standard_fonts", "iccs"]) {
    mkdirSync(`${out}/${dir}`, { recursive: true });
    for (const f of readdirSync(`${src}/${dir}`)) {
      if (/quickjs/i.test(f)) continue;
      cpSync(`${src}/${dir}/${f}`, `${out}/${dir}/${f}`);
    }
  }
  cpSync(`${src}/LICENSE`, `${out}/LICENSE-pdfjs.txt`); // Apache-2.0 notice ships with the bundled PDF.js
}

// TASKS.csv #347 — Content-Security-Policy for the packaged renderer. Build-only: the dev server needs
// Vite's inline React-refresh preamble and its HMR websocket, which a strict policy would block, and the
// dev renderer is never shipped. Inline scripts left in the final HTML (the splash) are allowed by
// sha256 hash, computed here from the exact bytes that ship, so editing the splash can't silently break it.
//   script-src  'wasm-unsafe-eval' — sql.js compiles its WebAssembly (GeoPackage / SQL workspace). No
//               'unsafe-eval': the field calculator no longer uses new Function (#344).
//   style-src   'unsafe-inline' — the UI is built from React style={{}} attributes.
//   connect-src the local Python sidecar and the three basemap tile hosts (tileCache.js fetches tiles
//               into IndexedDB); WMS/WFS and SRTM go through the main process (IPC), not the renderer.
//   img-src     data:/blob: for cached tiles, drapes and exports.
// TASKS.csv #645 — the optional add-on takes the first free port of 8766-8775 (electron/addons.js ADDON_PORTS)
const ADDON_ORIGINS = Array.from({ length: 10 }, (_, i) => `http://127.0.0.1:${8766 + i}`).join(" ");
const TILE_HOSTS = "https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://tile.tracestrack.com https://tiles.maps.eox.at";
function cspPlugin() {
  return {
    name: "geostrix-csp",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const hashes = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
          // v0.1.19 hotfix — hash the script with LF line endings. The browser hashes the inline script AFTER
          // the HTML parser has normalised CRLF to LF. A Windows CI checkout (core.autocrlf) gives this hook
          // CRLF text, so the hash never matched, the CSP blocked the splash script, and the installed app
          // stayed on the splash screen forever (the app itself had loaded underneath it).
          .map((m) => `'sha256-${createHash("sha256").update(m[1].replace(/\r\n?/g, "\n"), "utf8").digest("base64")}'`);
        const csp = [
          "default-src 'self'",
          `script-src 'self' 'wasm-unsafe-eval' ${hashes.join(" ")}`,
          "style-src 'self' 'unsafe-inline'",
          `img-src 'self' data: blob: ${TILE_HOSTS}`,
          "font-src 'self' data:",
          `connect-src 'self' data: blob: http://127.0.0.1:8765 ${ADDON_ORIGINS} ${TILE_HOSTS}`,
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'none'",
        ].join("; ");
        return html.replace("<head>", `<head>
    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
      },
    },
  };
}

// TASKS.csv #3897 — the switched-off features (electron/features.json, also read by the main process for the native menu) -> src/lib/features.js
const FEATURES = JSON.parse(readFileSync(fileURLToPath(new URL("./electron/features.json", import.meta.url)), "utf8"));

export default defineConfig({
  define: { __GEOSTRIX_FEATURES__: JSON.stringify({ mineDesign: FEATURES.mineDesign === true }) },
  plugins: [react(), cspPlugin(), { name: "geostrix-pdfjs-assets", config: copyPdfjsAssets }, { name: "geostrix-third-party-licenses", config: () => { try { writeThirdPartyLicenses(); } catch (e) { console.warn(`third-party licences not written: ${e.message}`); } } }],
  base: "./",
  // TASKS.csv #3090 — the dev server watched the whole repo, so the side sessions' worktrees (.claude/worktrees: their builds' dist/index.html)
  // reloaded the dev window again and again while it loaded. Only the app's own sources are watched now; nothing the app imports lives in these.
  // TASKS.csv #3090 — the dependency pre-bundle's scan crawled every .html under the root, the worktrees' dist and release folders too,
  // and the dev window waited on it for minutes at the splash: the app has one page.
  optimizeDeps: { entries: ["index.html"] },
  // TASKS.csv #3188 — workers are built as ES modules (every `new Worker` here already passes { type: "module" }): the GeoTIFF import worker
  // runs geotiff.js, whose decoders load by dynamic import, and the default IIFE worker format cannot split code
  worker: { format: "es", plugins: () => [workerNoDictionaries()] }, // #5555: the dictionaries stay out of the worker builds
  server: { port: 5173, strictPort: true, watch: { ignored: ["**/.claude/**", "**/dist/**", "**/release/**", "**/python-sidecar/**", "**/sample_data/**", "**/docs/**", "**/test/**", "**/TASKS.csv*", "**/*.log"] } },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    // TASKS.csv #35 — the app was shipping as one ~1MB JS chunk, which triggers Vite/Rollup's
    // "chunks larger than 500 kB after minification" warning and means the browser can't cache
    // vendor code separately from app code (every feature commit invalidated the whole bundle).
    // Split heavy, slow-changing third-party deps into their own vendor chunks so they cache
    // independently of app code, and split three.js out on its own since it dominates bundle
    // size and is only exercised by the 3D viewer module (not geochem/geophysics/layout).
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          // TASKS.csv #439 — Vite's dynamic-import preload helper is shared by every lazy import; left to
          // Rollup it landed in vendor-geotiff, so the startup chunk imported geotiff just to get it.
          // vendor-react always loads at startup anyway.
          if (id.includes("vite/preload-helper")) return "vendor-react";
          if (!id.includes("node_modules")) return undefined;
          // TASKS.csv #600 — three's add-ons (examples/jsm: GLTFExporter, used only by the lazily-loaded surface
          // export) stay with their importer instead of the startup three chunk
          if (/three[\/]examples[\/]/.test(id)) return undefined;
          if (id.includes("three")) return "vendor-three";
          if (/geotiff[\/]dist-[a-z]+[\/]compression[\/]/.test(id)) return undefined; // #439 — per-codec, loaded on demand
          if (id.includes("geotiff")) return "vendor-geotiff";
          // TASKS.csv #4084 — proj4 with its WKT parser and MGRS (~131 kB): the coordinate maths (lib/reproject.js) load on use, and the catch-all 'vendor' chunk below is imported by the entry,
          // so left there they were in the startup bundle. Their own chunk: only the chunks that import reproject.js load it.
          if (/node_modules[\/](proj4|wkt-parser|mgrs)[\/]/.test(id)) return "vendor-proj4";
          if (id.includes("papaparse")) return "vendor-papaparse";
          // TASKS.csv #5779 — the icons that came with Layout's side panel load with it, not at startup (7 kB). An icon that components/icons.js also has loads at startup anyway: never on this list.
          if (/lucide-react[\\/].*[\\/]icons[\\/](align-(center|end|start)-(horizontal|vertical)|align-(horizontal|vertical)-space-between|arrow-left-right|box-select|bring-to-front|copy|expand|file-output|lock-open|send-to-back)\.js$/.test(id)) return "layout-icons";
          // #5779 group 17 — and the two that came with Modelling codes and Lithology groups
          if (/lucide-react[\\/].*[\\/]icons[\\/](lightbulb|list-ordered)\.js$/.test(id)) return "pane-icons";
          if (id.includes("lucide-react")) return "vendor-lucide";
          if (id.includes("react-dom") || id.includes("/react/") || id.includes("scheduler")) return "vendor-react";
          // TASKS.csv #439 — packages that only lazily-loaded code uses must NOT be forced into the eager
          // catch-all vendor chunk, or they load at startup anyway: GeoTIFF's compression decoders (zstd
          // 154 KB, LERC, deflate — loaded by geotiff on demand, only for TIFFs that need them) and sql.js
          // (GeoPackage / SQL workspace). Returning undefined lets Rollup place them with their importers.
          // TASKS.csv #633 — and pdfjs-dist (PDF section images): ~460 KB that only a PDF opened in that dialog needs.
          // TASKS.csv #795 — and meshoptimizer (the drawing-copy simplifier: ~120 KB of WebAssembly, used in a worker).
          // TASKS.csv #1994 — and laz-perf (LAZ decoding, ~300 KB with its WebAssembly): only the lidar worker uses it.
          // TASKS.csv #903 — and d3-delaunay with its delaunator / robust-predicates (~19 KB): Voronoi declustering and the
          // explicit surface's hull, both loaded on use since the 3D View's point-in-polygon moved out of geoprocessing.js.
          // TASKS.csv #1993 — and h5wasm (HDF5 as WebAssembly, ~4.7 MB): only a .geoh5 opened in Geophysics > OMF loads it.
          // TASKS.csv #4829 — and the OpenJPEG decoder (Sentinel-2 JPEG 2000 bands, ~56 KB + a 260 KB wasm): only a Sentinel-2 band read loads it.
          if (/node_modules[\/](zstddec|lerc|pako|sql\.js|xml-utils|web-worker|@petamoriken|pdfjs-dist|meshoptimizer|laz-perf|d3-delaunay|delaunator|robust-predicates|h5wasm)[\/]/.test(id) || /node_modules[\/]@cornerstonejs[\/]codec-openjpeg[\/]/.test(id)) return undefined;
          return "vendor";
        },
      },
    },
  },
});
