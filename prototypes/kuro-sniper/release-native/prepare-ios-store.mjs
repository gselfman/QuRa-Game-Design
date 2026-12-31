#!/usr/bin/env node
// Source preparation only. This command never builds, signs, archives or uploads.
import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

const HERE = dirname(fileURLToPath(import.meta.url));
const RESOURCE_ID = '504EC3021FED79650016851F';
const CATALOG_BUILD_ID = '504EC30F1FED79650016851F';
const CATALOG_REF_ID = '504EC30E1FED79650016851F';
const LEGACY_ICON_IDS = ['A6FAB46E513842C39D58FD33', '2DB5C32FA73C48B3A5D9A223', '648E6D97D480472D9791F24D', '5FD0B40D4586435E9E1A9D43'];

function demand(value, message) { if (!value) throw new Error(message); }
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function validateOpaqueMaster(bytes) {
  demand(bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), 'Icon must be a PNG.');
  let offset = 8, header = false, ended = false;
  const imageData = [];
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + 12 + length;
    demand(end <= bytes.length, 'Truncated PNG chunk.');
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    const data = bytes.subarray(offset + 8, offset + 8 + length);
    demand(crc32(bytes.subarray(offset + 4, offset + 8 + length)) === bytes.readUInt32BE(offset + 8 + length), 'PNG checksum mismatch.');
    demand(type !== 'tRNS', 'Icon must not contain transparency metadata.');
    if (!header) {
      demand(type === 'IHDR' && length === 13, 'Expected one PNG header.');
      demand(data.readUInt32BE(0) === 1024 && data.readUInt32BE(4) === 1024, 'Apple master must be exactly 1024×1024.');
      demand(data[8] === 8 && data[9] === 2, 'Use the opaque 8-bit RGB Apple master, with no alpha channel.');
      demand(data[10] === 0 && data[11] === 0 && data[12] === 0, 'Use a standard non-interlaced RGB PNG export.');
      header = true;
    } else demand(type !== 'IHDR', 'Unexpected duplicate PNG header.');
    if (type === 'IDAT') imageData.push(data);
    offset = end;
    if (type === 'IEND') { demand(length === 0, 'Invalid PNG end marker.'); ended = true; break; }
  }
  demand(header && ended && offset === bytes.length && imageData.length, 'Incomplete PNG.');
  const rows = inflateSync(Buffer.concat(imageData), { maxOutputLength: 1024 * 3073 });
  demand(rows.length === 1024 * 3073, 'Unexpected PNG pixel payload.');
  for (let row = 0; row < 1024; row++) demand(rows[row * 3073] <= 4, 'Invalid PNG row filter.');
}

function prepareProject(source) {
  demand(source.includes(`${CATALOG_BUILD_ID} /* Assets.xcassets in Resources */ = {isa = PBXBuildFile; fileRef = ${CATALOG_REF_ID}`), 'Unexpected Assets.xcassets object; review this project version manually.');
  const resourcePattern = new RegExp(`${RESOURCE_ID} /\\* Resources \\*/ = \\{[\\s\\S]*?\\n\\t\\t\\};`, 'g');
  const phases = [...source.matchAll(resourcePattern)];
  demand(phases.length === 1 && phases[0][0].includes('isa = PBXResourcesBuildPhase;'), 'Expected the pinned App resources build phase.');
  let phase = phases[0][0];
  for (const id of LEGACY_ICON_IDS) phase = phase.replace(new RegExp(`^\\t{4}${id} /\\* AppIcon[^\\n]* in Resources \\*/,\\n`, 'gm'), '');
  const catalogLine = `\t\t\t\t${CATALOG_BUILD_ID} /* Assets.xcassets in Resources */,\n`;
  const occurrences = phase.split(catalogLine).length - 1;
  demand(occurrences <= 1, 'Duplicate asset catalog resource entry.');
  if (!occurrences) {
    demand(phase.includes('\t\t\tfiles = (\n'), 'Unexpected resources list.');
    phase = phase.replace('\t\t\tfiles = (\n', '\t\t\tfiles = (\n' + catalogLine);
  }
  let result = source.replace(phases[0][0], phase);
  for (const [id, name] of [['504EC3171FED79650016851F', 'Debug'], ['504EC3181FED79650016851F', 'Release']]) {
    const pattern = new RegExp(`${id} /\\* ${name} \\*/ = \\{[\\s\\S]*?\\n\\t\\t\\};`, 'g');
    const matches = [...result.matchAll(pattern)];
    demand(matches.length === 1 && matches[0][0].includes('PRODUCT_BUNDLE_IDENTIFIER = com.qura.sniper;'), `Unexpected ${name} App target configuration.`);
    let block = matches[0][0];
    const existing = block.match(/ASSETCATALOG_COMPILER_APPICON_NAME\s*=\s*([^;]+);/);
    if (existing) demand(existing[1] === 'AppIcon', `Unexpected ${name} app-icon catalog name.`);
    else block = block.replace('buildSettings = {\n', 'buildSettings = {\n\t\t\t\tASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;\n');
    result = result.replace(matches[0][0], block);
  }
  return result;
}

function removeLegacyIconPlists(source) {
  let result = source;
  for (const key of ['CFBundleIcons', 'CFBundleIcons~ipad']) {
    const marker = `\t<key>${key}</key>\n\t<dict>`;
    const start = result.indexOf(marker);
    if (start < 0) { demand(!result.includes(`<key>${key}</key>`), `Unexpected ${key} layout.`); continue; }
    const dictStart = start + marker.length - '<dict>'.length;
    const tags = /<dict>|<\/dict>/g;
    tags.lastIndex = dictStart;
    let depth = 0, end = -1, match;
    while ((match = tags.exec(result))) {
      depth += match[0] === '<dict>' ? 1 : -1;
      if (depth === 0) { end = tags.lastIndex; break; }
    }
    demand(end > start, `Unclosed ${key} dictionary.`);
    const legacy = result.slice(start, end);
    demand(legacy.includes('CFBundlePrimaryIcon') && legacy.includes('AppIcon60x60'), `Unexpected ${key}; refuse to replace publisher metadata.`);
    result = result.slice(0, start) + result.slice(end + (result[end] === '\n' ? 1 : 0));
  }
  return result;
}

export async function prepareIosStore({ nativeDir = HERE, iconPath, check = false }) {
  demand(iconPath, 'Pass --icon /absolute/path/to/StoreKit/icons/qura-apple-1024.png');
  const icon = await readFile(resolve(iconPath));
  validateOpaqueMaster(icon);
  const projectPath = resolve(nativeDir, 'ios/App/App.xcodeproj/project.pbxproj');
  const infoPath = resolve(nativeDir, 'ios/App/App/Info.plist');
  const catalogDir = resolve(nativeDir, 'ios/App/App/Assets.xcassets/AppIcon.appiconset');
  const contentsPath = resolve(catalogDir, 'Contents.json');
  const iconOutput = resolve(catalogDir, 'AppIcon-1024.png');
  const [project, info, contentsText, oldIcon] = await Promise.all([readFile(projectPath, 'utf8'), readFile(infoPath, 'utf8'), readFile(contentsPath, 'utf8'), readFile(iconOutput)]);
  const contents = JSON.parse(contentsText);
  demand(contents.images?.length === 1 && contents.images[0].filename === 'AppIcon-1024.png' && contents.images[0].idiom === 'universal' && contents.images[0].platform === 'ios' && contents.images[0].size === '1024x1024', 'Unexpected AppIcon catalog; review its slots manually.');
  const preparedProject = prepareProject(project);
  const preparedInfo = removeLegacyIconPlists(info);
  const writes = [[projectPath, preparedProject], [infoPath, preparedInfo], [iconOutput, icon]];
  const changed = preparedProject !== project || preparedInfo !== info || !oldIcon.equals(icon);
  if (check) demand(!changed, 'Publisher sources are not prepared. Run once without --check in a release checkout.');
  else if (changed) {
    // Validate every input before creating any temporary or destination file.
    for (const [path, data] of writes) await writeFile(path + '.qura-store-tmp', data);
    for (const [path] of writes) await rename(path + '.qura-store-tmp', path);
  }
  return { prepared: true, changed: check ? false : changed, sourceOnly: true, buildsOrSigningPerformed: false, icon: '1024×1024 RGB PNG, no alpha', restoredAssetCatalog: true, legacyLooseIconResourcesRemoved: true };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const options = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--icon') options.iconPath = args[++i];
    else if (args[i] === '--native-dir') options.nativeDir = args[++i];
    else if (args[i] === '--check') options.check = true;
    else throw new Error(`Unknown argument: ${args[i]}`);
  }
  prepareIosStore(options).then(result => console.log(JSON.stringify(result, null, 2))).catch(error => { console.error(error.message); process.exitCode = 1; });
}
