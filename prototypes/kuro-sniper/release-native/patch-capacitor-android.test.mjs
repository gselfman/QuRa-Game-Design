import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'patch-capacitor-android.mjs');
const scriptSource = await readFile(script, 'utf8');
const original = scriptSource.match(/const original = `([^`]*)`;/s)[1];
const patched = scriptSource.match(/const patched = `([^`]*)`;/s)[1];
const fixture = await mkdtemp('/private/tmp/qura-capacitor-patch-test-');
const sdk = join(fixture, 'node_modules/@capacitor/android');
const java = join(sdk, 'capacitor/src/main/java/com/getcapacitor/plugin/SystemBars.java');
const run = (...args) => spawnSync(process.execPath, [script, '--root', fixture, ...args], { encoding: 'utf8' });
try {
  await mkdir(dirname(java), { recursive: true });
  await writeFile(join(sdk, 'package.json'), '{"version":"8.7.2"}');
  await writeFile(java, original);
  assert.equal(run('--check').status, 1, 'check must reject an unpatched SDK');
  assert.equal(await readFile(java, 'utf8'), original, 'check must not modify source');
  assert.equal(run().status, 0, 'exact pinned SDK must patch');
  assert.equal(await readFile(java, 'utf8'), patched);
  assert.equal(run().status, 0, 'second application must be idempotent');
  assert.equal(run('--check').status, 0);
  const writes = [];
  const execute = new Function('document', patched.replaceAll('%d', '0'));
  assert.doesNotThrow(() => execute({ documentElement: null }), 'early document must be skipped');
  execute({ documentElement: { style: { setProperty: (...args) => writes.push(args) } } });
  assert.equal(writes.length, 4, 'loaded document must still receive every inset');
  await writeFile(java, original.replace('inset-top', 'changed-upstream'));
  const rejected = run();
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /exact source snippet changed/);
  await writeFile(join(sdk, 'package.json'), '{"version":"8.7.3"}');
  assert.match(run().stderr, /expected @capacitor\/android 8.7.2/);
  console.log('PASS: exact source, read-only check, idempotence, null DOM, four loaded-DOM writes, changed source, SDK version.');
} finally {
  await rm(fixture, { recursive: true, force: true });
}
