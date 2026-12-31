import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
const native=path.resolve(process.env.QURA_NATIVE_DIR||'/private/tmp/qura-v051-desktop-ios');
const base=path.resolve(process.env.QURA_WEB_DIR||'/private/tmp/qura-v051-final2-dist');
const output=path.resolve(process.env.QURA_NATIVE_REPORT||'qa/v051/native-packaging-final.json');
const require=createRequire(path.join(native,'package.json'));
const {listPackage,extractFile}=await import(pathToFileURL(require.resolve('@electron/asar')).href);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const files=[];function scan(dir,relative=''){for(const name of fs.readdirSync(dir)){const full=path.join(dir,name),rel=path.posix.join(relative,name);if(fs.statSync(full).isDirectory())scan(full,rel);else files.push(rel);}}scan(base);
const source=new Map(files.map(file=>[file,fs.readFileSync(path.join(base,file))]));
const js=source.get('index.html').toString().match(/<script[^>]+src="\.\/([^"]+\.js)"/)?.[1];assert(js);
const info=JSON.parse(source.get('kuro-prototype-info.json'));assert.equal(info.version,'0.5.1');
const report={version:'0.5.1',base,native,webFiles:files.length,snapshotJs:js,snapshotSha256:hash(source.get(js)),platforms:{},limits:['Windows x64 is structurally checked, not run on Windows hardware.','macOS is locally ad-hoc signed, not Developer ID signed/notarized.','iOS Debug device app is unsigned and needs owner signing/provisioning before physical installation or store submission.','iOS runtime test is a real Simulator home-screen launch, not physical-device gameplay/touch/FPS or App Store validation.','Native auditory checks are instrumented buffer/theme playback and event state, not subjective listening.']};
function plist(file){const r=spawnSync('/usr/bin/plutil',['-convert','json','-o','-',file],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout);}
for(const platform of ['macOS-AppleSilicon','Windows-x64']){
 const bundle=path.join(native,platform==='macOS-AppleSilicon'?'artifacts/QuRa-Sniper-darwin-arm64/QuRa-Sniper.app/Contents/Resources/app.asar':'artifacts/QuRa-Sniper-win32-x64/resources/app.asar');
 const entries=listPackage(bundle),unexpected=entries.filter(x=>!/^(\/package\.json|\/electron(?:\/|$)|\/www(?:\/|$)|\/icon\.(?:png|ico|icns)$)/.test(x));assert.deepEqual(unexpected,[]);
 for(const [file,buffer]of source)assert.equal(hash(extractFile(bundle,'www/'+file)),hash(buffer),platform+' mismatch '+file);
 assert.equal(JSON.parse(extractFile(bundle,'package.json').toString()).version,'0.5.1');
 const main=extractFile(bundle,'electron/main.cjs').toString();assert(main.includes('nodeIntegration:false'));assert(main.includes('contextIsolation:true'));assert(main.includes('sandbox:true'));assert(main.includes('qura-native-smoke-'));
 report.platforms[platform]={payloadFilesVerified:files.length,entries:entries.length,unexpected:[],version:'0.5.1'};
}
const macApp=path.join(native,'artifacts/QuRa-Sniper-darwin-arm64/QuRa-Sniper.app');
const macPlist=plist(path.join(macApp,'Contents/Info.plist'));assert.equal(macPlist.CFBundleShortVersionString,'0.5.1');assert.equal(macPlist.CFBundleVersion,'501');
const sign=spawnSync('/usr/bin/codesign',['--verify','--deep','--strict',macApp],{encoding:'utf8'});assert.equal(sign.status,0,sign.stderr);report.macSignature='local ad-hoc signature: deep/strict verify passed';
const pe=fs.readFileSync(path.join(native,'artifacts/QuRa-Sniper-win32-x64/QuRa-Sniper.exe'));const off=pe.readUInt32LE(60);assert.equal(pe.toString('ascii',off,off+4),'PE\u0000\u0000');assert.equal(pe.readUInt16LE(off+4),0x8664);report.windowsArchitecture='PE x86-64/AMD64';
for(const [platform,rel]of [['iOS-UnsignedDevice','ios-device-products/Debug-iphoneos/App.app'],['iOS-Simulator-ARM64','ios-simulator-products/Debug-iphonesimulator/App.app']]){
 const app=path.join(native,rel);for(const[file,buffer]of source)assert.equal(hash(fs.readFileSync(path.join(app,'public',file))),hash(buffer),platform+' mismatch '+file);
 const p=plist(path.join(app,'Info.plist'));assert.equal(p.CFBundleShortVersionString,'0.5.1');assert.equal(p.CFBundleVersion,'501');assert.equal(p.MinimumOSVersion,'15.4');
 const binary=fs.readFileSync(path.join(app,'App'));assert.equal(binary.readUInt32LE(4),0x100000c);
 report.platforms[platform]={payloadFilesVerified:files.length,version:p.CFBundleShortVersionString,build:p.CFBundleVersion,architecture:'Mach-O ARM64',minimumIOS:p.MinimumOSVersion,buildScope:'Xcode direct-target Debug compile; CODE_SIGNING_ALLOWED=NO'};
}
const log=fs.readFileSync(path.join(native,'mac-native-smoke-final2.log'),'utf8');const line=log.split('\n').find(x=>x.startsWith('QURA_NATIVE_SMOKE '));assert(line,'Native macOS smoke did not return results');const state=JSON.parse(line.slice('QURA_NATIVE_SMOKE '.length));
assert(state.ready);assert.equal(state.rendererNode,'undefined');assert.equal(state.mode,'paintball');assert.equal(state.currentZoom,state.minimumZoom);assert.equal(state.minimumZoom,2);assert.equal(state.musicTheme,'theme-paintball');assert(state.musicDecoded&&state.musicPlaying);assert.equal(state.flight.launch.time,0);assert.equal(state.flight.kind,'target');assert.equal(state.flight.ammo,17);assert.equal(state.flight.solved,1);assert(state.lensSd>8);assert(state.matrices.matrixFinite);assert(state.coldForest.lensSd>8);assert(state.coldForest.matrixFinite);assert.deepEqual(state.audioFailures,[]);assert.deepEqual(state.errors,[]);
report.macRuntime=state;report.rawDriverMessages={glInvalidValue:(log.match(/GL_INVALID_VALUE/g)||[]).length,glInvalidOperation:(log.match(/GL_INVALID_OPERATION/g)||[]).length};assert.equal(report.rawDriverMessages.glInvalidValue,0);assert.equal(report.rawDriverMessages.glInvalidOperation,0);
const ios=JSON.parse(fs.readFileSync(path.join(native,'ios-runtime-v051.json'),'utf8'));assert(ios.passed);assert.equal(ios.snapshotJs,js);assert.equal(ios.snapshotJsSha256,hash(source.get(js)));assert(ios.shutdownAfterTest);report.iosRuntime=ios;
report.passed=true;report.finishedAt=new Date().toISOString();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,webFiles:files.length,js,sha:report.snapshotSha256,platforms:Object.keys(report.platforms),output}));
