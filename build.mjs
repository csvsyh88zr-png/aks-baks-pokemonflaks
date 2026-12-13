import { build } from "esbuild";
import {
  cpSync as cp,
  readFileSync as read,
  writeFileSync as write,
  readdirSync,
} from "node:fs";
import { createHash } from "node:crypto";
cp("public", "dist", { recursive: true });
const icons = Object.fromEntries(
  "house scan-line swords users round-pokeball star sun moon download share-2 upload plus trophy calendar-days chevron-right shield-check zap heart trash-2 pencil x arrow-right image settings menu layers list-filter shield clock lock-keyhole circle-help search"
    .split(" ")
    .filter((i) => i != "round-pokeball")
    .map((i) => [
      i,
      read("node_modules/lucide-static/icons/" + i + ".svg", "utf8"),
    ]),
);
await build({
  entryPoints: ["app.js"],
  bundle: true,
  outfile: "dist/app.js",
  define: { ICONS: JSON.stringify(icons) },
  minify: true,
});
for (let [source, target] of [
  ["tesseract.js/dist/worker.min.js", "worker.js"],
  ["tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "fast.wasm.js"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "core.wasm.js"],
  [
    "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    "eng.traineddata.gz",
  ],
  ["lucide-static/LICENSE", "lucide.txt"],
  ["tesseract.js/LICENSE.md", "tesseract.txt"],
  ["idb-keyval/LICENCE", "idb.txt"],
])
  cp("node_modules/" + source, "dist/" + target);
const files = readdirSync("dist").filter((f) => f != "sw.js");
const hash = createHash("sha256").update(read("sw.js"));
files.forEach((f) => hash.update(read("dist/" + f)));
write(
  "dist/sw.js",
  'const version="flaks-' +
    hash.digest("hex").slice(0, 14) +
    '",files=' +
    JSON.stringify(["./", ...files]) +
    ";" +
    read("sw.js"),
);
