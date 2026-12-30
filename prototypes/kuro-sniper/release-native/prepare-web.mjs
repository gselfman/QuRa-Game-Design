import fs from 'node:fs/promises';import path from 'node:path';
const flag=process.argv.indexOf('--web-dir');const source=path.resolve(flag>=0?process.argv[flag+1]:process.env.QURA_WEB_DIR||'../dist');
const html=await fs.readFile(path.join(source,'index.html'),'utf8');
if(/(?:src|href)=["']\/(?!\/)/.test(html))throw Error('Native assets need a relative Vite base: build with --base=./');
const infoPath=path.join(source,'kuro-prototype-info.json');let info={};try{info=JSON.parse(await fs.readFile(infoPath,'utf8'));}catch{}
if(!String(info.version||'').startsWith('0.5.'))throw Error('Refusing to package an older web prototype; build version 0.5.x first.');
await fs.rm('www',{recursive:true,force:true});await fs.cp(source,'www',{recursive:true});
await fs.writeFile('www/native-build-info.json',JSON.stringify({version:info.version,packagedAt:new Date().toISOString(),mode:'offline-prototype',accountRewards:false},null,2));
console.log('Packaged offline web assets:',info.version);
