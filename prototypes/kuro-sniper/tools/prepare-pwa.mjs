import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
const dir = process.argv[2] || "dist";
const files = [];
function walk(folder) {
  for (const e of fs.readdirSync(folder, { withFileTypes: true })) {
    const p = path.join(folder, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(path.relative(dir, p).split(path.sep).join("/"));
  }
}
walk(dir);
const precache = files.filter(
  (p) =>
    !p.startsWith("landing/") &&
    !p.startsWith("renders/") &&
    !p.endsWith(".map") &&
    !p.endsWith(".dat") &&
    !["precache-manifest.json", "sw.js"].includes(p),
);
fs.writeFileSync(
  path.join(dir, "precache-manifest.json"),
  JSON.stringify(precache),
);
const cacheHash = createHash("sha256");
for (const file of [...precache].sort()) {
  cacheHash.update(file + "\0");
  cacheHash.update(fs.readFileSync(path.join(dir, file)));
}
const revision = cacheHash.digest("hex").slice(0, 12);
const swPath = path.join(dir, "sw.js");
let sw = fs
  .readFileSync(swPath, "utf8")
  .replace(/qura-sniper-v050(?:-[a-f0-9]+)?/, "qura-sniper-v050-" + revision);
fs.writeFileSync(swPath, sw);
console.log(
  "PWA complete game cache:",
  precache.length,
  "files; revision",
  revision,
);
