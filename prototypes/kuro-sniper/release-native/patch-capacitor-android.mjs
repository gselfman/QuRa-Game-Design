import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Capacitor 8.7.2 can receive Android window insets before WebView creates <html>.
// Keep its error reporting and later inset updates; only skip that premature call.
const args = process.argv.slice(2);
const rootIndex = args.indexOf('--root');
const root = rootIndex >= 0 ? resolve(args[rootIndex + 1] ?? '') : dirname(fileURLToPath(import.meta.url));
const checkOnly = args.includes('--check');
const sdkRoot = join(root, 'node_modules/@capacitor/android');
const sourcePath = join(sdkRoot, 'capacitor/src/main/java/com/getcapacitor/plugin/SystemBars.java');
const original = `                    try {
                      document.documentElement.style.setProperty("--safe-area-inset-top", "%dpx");
                      document.documentElement.style.setProperty("--safe-area-inset-right", "%dpx");
                      document.documentElement.style.setProperty("--safe-area-inset-bottom", "%dpx");
                      document.documentElement.style.setProperty("--safe-area-inset-left", "%dpx");
                    } catch(e) { console.error('Error injecting safe area CSS:', e); }`;
const patched = `                    (() => {
                      if (!document.documentElement) return;
                      try {
                        document.documentElement.style.setProperty("--safe-area-inset-top", "%dpx");
                        document.documentElement.style.setProperty("--safe-area-inset-right", "%dpx");
                        document.documentElement.style.setProperty("--safe-area-inset-bottom", "%dpx");
                        document.documentElement.style.setProperty("--safe-area-inset-left", "%dpx");
                      } catch(e) { console.error('Error injecting safe area CSS:', e); }
                    })();`;

try {
  const { version } = JSON.parse(await readFile(join(sdkRoot, 'package.json'), 'utf8'));
  if (version !== '8.7.2') throw new Error(`expected @capacitor/android 8.7.2, found ${version}; review this patch before upgrading`);
  const source = await readFile(sourcePath, 'utf8');
  const oldCount = source.split(original).length - 1;
  const newCount = source.split(patched).length - 1;
  if (newCount === 1 && oldCount === 0) {
    console.log('QuRa: Capacitor 8.7.2 safe-area DOM guard already applied.');
  } else if (oldCount === 1 && newCount === 0) {
    if (checkOnly) throw new Error('safe-area DOM guard is missing; run node patch-capacitor-android.mjs');
    await writeFile(sourcePath, source.replace(original, patched));
    console.log('QuRa: applied Capacitor 8.7.2 safe-area DOM guard.');
  } else {
    throw new Error(`SystemBars.java exact source snippet changed (original=${oldCount}, patched=${newCount}); refusing to modify it`);
  }
} catch (error) {
  console.error(`QuRa Android SDK patch failed: ${error.message}`);
  process.exitCode = 1;
}
