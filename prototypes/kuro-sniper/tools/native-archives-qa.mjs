import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const native=path.resolve(process.env.QURA_NATIVE_DIR||'/private/tmp/qura-v051-desktop-ios');
const stage=path.resolve(process.env.QURA_NATIVE_ARCHIVES||'/private/tmp/qura-v051-native-release');
const base=path.resolve(process.env.QURA_WEB_DIR||'/private/tmp/qura-v051-final2-dist');
const output=path.resolve(process.env.QURA_NATIVE_ARCHIVE_REPORT||'qa/v051/native-final2/archived-payload-checks.json');
const require=createRequire(path.join(native,'package.json'));
const {extractFile}=await import(pathToFileURL(require.resolve('@electron/asar')).href);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const files=[];function scan(dir,relative=''){for(const name of fs.readdirSync(dir)){const full=path.join(dir,name),rel=path.posix.join(relative,name);if(fs.statSync(full).isDirectory())scan(full,rel);else files.push(rel);}}scan(base);
const source=new Map(files.map(file=>[file,hash(fs.readFileSync(path.join(base,file)))]));
const records=JSON.parse(fs.readFileSync(path.join(stage,'archive-checks.json'),'utf8'));
const report={version:'0.5.1',snapshotJs:'assets/index-BzddHEsM.js',snapshotJsSha256:source.get('assets/index-BzddHEsM.js'),webFiles:files.length,archives:[],passed:false};
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'qura-native-archive-check-'));
try{
 for(const row of records){
  const zip=path.join(stage,row.file);assert.equal(hash(fs.readFileSync(zip)),row.sha256);
  let count=0;
  if(/macOS|Windows/.test(row.file)){
   const entry=row.file.includes('macOS')?'QuRa-Sniper.app/Contents/Resources/app.asar':'QuRa-Sniper-win32-x64/resources/app.asar';const asar=path.join(scratch,'payload.asar');
   execFileSync('python3',['-c','import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);open(sys.argv[3],"wb").write(z.read(sys.argv[2]))',zip,entry,asar]);
   for(const [file,expected]of source){assert.equal(hash(extractFile(asar,'www/'+file)),expected,row.file+' '+file);count++;}
   fs.rmSync(asar);
  }else{
   const prefix=row.file.includes('Xcode-Project')?'ios-project-delivery/ios/App/App/public/':'App.app/public/';
   const code='import zipfile,sys,json,hashlib;z=zipfile.ZipFile(sys.argv[1]);f=json.loads(sys.argv[3]);print(json.dumps({x:hashlib.sha256(z.read(sys.argv[2]+x)).hexdigest() for x in f}))';
   const hashes=JSON.parse(execFileSync('python3',['-c',code,zip,prefix,JSON.stringify(files)],{encoding:'utf8'}));
   for(const [file,expected]of source){assert.equal(hashes[file],expected,row.file+' '+file);count++;}
  }
  assert.equal(count,files.length);report.archives.push({file:row.file,sha256:row.sha256,payloadFilesVerified:count,exactSnapshot:true});
 }
 assert.equal(report.archives.length,5);report.passed=true;report.finishedAt=new Date().toISOString();fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));fs.copyFileSync(output,path.join(stage,'archived-payload-checks.json'));console.log(JSON.stringify({passed:true,archives:report.archives.length,filesPerArchive:files.length,output}));
}finally{fs.rmSync(scratch,{recursive:true,force:true});}
