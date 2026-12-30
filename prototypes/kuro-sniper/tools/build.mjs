import { spawnSync } from "node:child_process";
import path from "node:path";
if (Number(process.versions.node.split(".")[0]) < 22) {
  console.error("QuRa build requires Node.js 22 or newer.");
  process.exit(1);
}
const args = process.argv.slice(2);
for (const task of [
  ["node_modules/typescript/lib/_tsc.js", "--noEmit"],
  ["node_modules/vite/bin/vite.js", "build", ...args],
]) {
  const result = spawnSync(process.execPath, task, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status || 1);
}
const index = args.indexOf("--outDir");
const inline = args.find((a) => a.startsWith("--outDir="));
const outDir =
  index >= 0
    ? args[index + 1]
    : inline
      ? inline.slice("--outDir=".length)
      : "dist";
const pwa = spawnSync(
  process.execPath,
  ["tools/prepare-pwa.mjs", path.resolve(outDir)],
  { stdio: "inherit" },
);
process.exit(pwa.status || 0);
