import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { prepareIosStore } from './prepare-ios-store.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const master = resolve(process.argv[2] || resolve(HERE, '../../output/QuRa-Sniper-v0.5.0/StoreKit/icons/qura-apple-1024.png'));
const canonicalIcons = resolve(process.argv[3] || resolve(HERE, '../public/icons'));
const paths = ['ios/App/App.xcodeproj/project.pbxproj', 'ios/App/App/Info.plist', 'ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json', 'ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png'];
const originals = await Promise.all(paths.map(path => readFile(resolve(HERE, path))));
const root = await mkdtemp(resolve(tmpdir(), 'qura-ios-store-fixtures-'));
let cases = 0;
async function fixture(name) {
  const dir = resolve(root, name);
  for (let i = 0; i < paths.length; i++) {
    const path = resolve(dir, paths[i]);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, originals[i]);
  }
  return dir;
}
async function snapshot(dir) { return Promise.all(paths.map(path => readFile(resolve(dir, path)))); }
async function rejectedWithoutWrites(dir, iconPath = master, check = false) {
  const before = await snapshot(dir);
  await assert.rejects(prepareIosStore({ nativeDir: dir, iconPath, check }));
  assert.deepEqual(await snapshot(dir), before);
  cases++;
}
try {
  const valid = await fixture('valid');
  const first = await prepareIosStore({ nativeDir: valid, iconPath: master });
  assert.equal(first.changed, true);
  const [project, info, , icon] = await snapshot(valid);
  const phase = project.toString().match(/504EC3021FED79650016851F \/\* Resources \*\/ = \{[\s\S]*?\n\t\t\};/)[0];
  assert.equal(phase.split('504EC30F1FED79650016851F /* Assets.xcassets in Resources */,').length - 1, 1);
  assert.equal((project.toString().match(/ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;/g) || []).length, 2);
  assert(!phase.includes('AppIcon60x60') && !phase.includes('AppIcon76x76') && !phase.includes('AppIcon83.5'));
  assert(!info.toString().includes('<key>CFBundleIcons'));
  assert(info.toString().includes('<key>UILaunchScreen</key>'));
  assert(icon.equals(await readFile(master)));
  if (process.platform === 'darwin') {
    execFileSync('/usr/bin/plutil', ['-lint', resolve(valid, paths[0]), resolve(valid, paths[1])]);
  }
  cases++;
  const after = await snapshot(valid);
  assert.equal((await prepareIosStore({ nativeDir: valid, iconPath: master })).changed, false);
  assert.deepEqual(await snapshot(valid), after);
  cases++;
  assert.equal((await prepareIosStore({ nativeDir: valid, iconPath: master, check: true })).prepared, true);
  cases++;
  await rejectedWithoutWrites(await fixture('unprepared-check'), master, true);
  const unexpected = await fixture('unexpected-project');
  await writeFile(resolve(unexpected, paths[0]), originals[0].toString().replaceAll('504EC3021FED79650016851F', '000000000000000000000000'));
  await rejectedWithoutWrites(unexpected);
  await rejectedWithoutWrites(await fixture('transparent-master'), resolve(canonicalIcons, 'qura-1024.png'));
  await rejectedWithoutWrites(await fixture('wrong-size'), resolve(canonicalIcons, 'qura-192.png'));
  const catalog = await fixture('unexpected-catalog');
  await writeFile(resolve(catalog, paths[2]), originals[2].toString().replace('AppIcon-1024.png', 'PublisherIcon.png'));
  await rejectedWithoutWrites(catalog);
  const settings = await fixture('unexpected-icon-setting');
  await writeFile(resolve(settings, paths[0]), originals[0].toString().replaceAll('buildSettings = {\n', 'buildSettings = {\n\t\t\t\tASSETCATALOG_COMPILER_APPICON_NAME = PublisherIcon;\n'));
  await rejectedWithoutWrites(settings);
  const damaged = resolve(root, 'damaged.png');
  const bytes = Buffer.from(await readFile(master));
  bytes[bytes.length - 1] ^= 1;
  await writeFile(damaged, bytes);
  await rejectedWithoutWrites(await fixture('bad-png-crc'), damaged);
  // The actual project and its existing icons must never have changed in these tests.
  assert.deepEqual(await Promise.all(paths.map(path => readFile(resolve(HERE, path)))), originals);
  console.log(JSON.stringify({ passed: true, cases, isolatedFixtures: true, actualProjectUnchanged: true, buildsOrSigningPerformed: false }, null, 2));
} finally {
  await rm(root, { recursive: true, force: true });
}
