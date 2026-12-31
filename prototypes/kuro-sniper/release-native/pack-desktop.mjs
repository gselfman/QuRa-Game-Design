import {packager} from '@electron/packager';
import path from 'node:path';import fs from 'node:fs/promises';
const platform=process.argv.includes('--windows')?'win32':'darwin',arch=platform==='win32'?'x64':'arm64';
const html=await fs.readFile('www/index.html','utf8');const info=JSON.parse(await fs.readFile('www/kuro-prototype-info.json','utf8'));
if(!String(info.version).startsWith('0.5.')||html.includes('Build staging'))throw Error('Run prepare-web.mjs with the current game build first.');
const options={dir:'.',name:'QuRa-Sniper',platform,arch,electronVersion:'45.8.3',out:process.env.QURA_NATIVE_OUT||'artifacts',overwrite:true,asar:true,prune:false,appBundleId:'com.qura.sniper',appVersion:info.version,buildVersion:'501',appCategoryType:'public.app-category.games',download:{cacheRoot:process.env.QURA_ELECTRON_CACHE||path.resolve('electron-cache')},ignore:(file)=>{if(!file||file==='/'||file==='.')return false;const name=file.replace(/^\//,'');return !['package.json','electron','www','icon.icns','icon.ico','icon.png'].some(allowed=>name===allowed||name.startsWith(allowed+'/'));},win32metadata:{CompanyName:'QuRa',FileDescription:'QuRa. Sniper offline prototype','requested-execution-level':'asInvoker'}};
try{await fs.access(platform==='darwin'?'icon.icns':'icon.ico');options.icon=platform==='darwin'?'icon.icns':'icon.ico';}catch{}
console.log((await packager(options)).join('\n'));
