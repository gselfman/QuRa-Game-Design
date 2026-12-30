import fs from "node:fs";
import path from "node:path";
const folder = path.resolve(process.argv[2] || "dist");
const files = [];
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.isFile())
      files.push({
        path: path.relative(folder, p).replaceAll(path.sep, "/"),
        bytes: fs.statSync(p).size,
      });
    else throw Error("Package contains a symlink or unsupported entry: " + p);
  }
}
walk(folder);
const failures = [];
const bytes = files.reduce((sum, f) => sum + f.bytes, 0);
if (!files.some((f) => f.path === "index.html"))
  failures.push("index.html must be at the archive root");
if (bytes > 100000000)
  failures.push(
    "Uncompressed package exceeds conservative 100 MB Yandex budget",
  );
for (const f of files)
  if (/[\s\u0400-\u04ff]/u.test(f.path))
    failures.push("Filename contains spaces or Cyrillic: " + f.path);
const html = fs.readFileSync(path.join(folder, "index.html"), "utf8");
for (const match of html.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
  const value = match[1];
  if (/^(?:https?:|data:|#)/.test(value) || value === "/sdk.js") continue;
  if (value.startsWith("/")) {
    failures.push(
      "Root-absolute asset path is not a portable upload: " + value,
    );
    continue;
  }
  const file = value.split(/[?#]/)[0];
  if (file && !fs.existsSync(path.resolve(folder, file)))
    failures.push("Missing entry asset: " + value);
}
const result = {
  directory: folder,
  files: files.length,
  uncompressedBytes: bytes,
  uncompressedMiB: Number((bytes / 1048576).toFixed(2)),
  yandexArchiveBudgetBytes: 100000000,
  passed: failures.length === 0,
  failures,
  platformModerationTested: false,
};
console.log(JSON.stringify(result, null, 2));
if (failures.length) process.exitCode = 1;
