const {app,BrowserWindow,protocol,session}=require('electron');
const fs=require('node:fs');const path=require('node:path');
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{scheme:'qura',privileges:{standard:true,secure:true,supportFetchAPI:true,stream:true}}]);
app.setName('QuRa. Sniper');
let window;
app.whenReady().then(()=>{
 const webRoot=path.resolve(__dirname,'../www');
 protocol.handle('qura',request=>{
  const url=new URL(request.url);if(url.hostname!=='app')return new Response('Forbidden',{status:403});
  let requested;try{requested=decodeURIComponent(url.pathname);}catch{return new Response('Bad path',{status:400});}
  const file=path.resolve(webRoot,'.'+(requested==='/'?'/index.html':requested));
  if(file!==webRoot&&!file.startsWith(webRoot+path.sep))return new Response('Forbidden',{status:403});
  if(!fs.existsSync(file)||!fs.statSync(file).isFile())return new Response('Not found',{status:404});
  const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.woff2':'font/woff2'};
  return new Response(fs.readFileSync(file),{headers:{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' blob:; worker-src 'self' blob:;"}});
 });
 session.defaultSession.setPermissionRequestHandler((contents,permission,callback,details)=>{const origin=details?.requestingUrl||contents?.getURL()||'';callback(permission==='fullscreen'&&origin.startsWith('qura://app/'));});
 session.defaultSession.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!details.url.startsWith('qura://app/')&&!details.url.startsWith('devtools:')&&!details.url.startsWith('blob:')&&!details.url.startsWith('data:')}));
 window=new BrowserWindow({width:1440,height:900,show:process.env.QURA_NATIVE_SMOKE!=='1',minWidth:844,minHeight:520,backgroundColor:'#18231c',autoHideMenuBar:true,title:'QuRa. Sniper',webPreferences:{contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true,devTools:!app.isPackaged}});
 window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 window.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith('qura://app/'))event.preventDefault();});
 window.loadURL(process.env.QURA_NATIVE_SMOKE==='1'?'qura://app/?qa=1':'qura://app/');
 if(process.env.QURA_NATIVE_SMOKE==='1'){
  const errors=[];
  window.webContents.on('console-message',event=>{if(event.level==='error'||event.level===2||event.level===3)errors.push(event.message);});
  setTimeout(async()=>{
   try{
    window.showInactive();
    const state=await window.webContents.executeJavaScript(`(async()=>{
      const q=window.__KS_QA__;if(!q)throw Error('Game did not boot');
      q.start(11);q.freeze(true);q.ads(true);q.audio.start();
      for(let n=0;n<150&&!q.audio.samples['qura-groove'];n++)await new Promise(resolve=>setTimeout(resolve,100));await new Promise(resolve=>setTimeout(resolve,500));
      const marker=q.world.guns.paintball;
      return {title:document.title,ready:document.querySelector('#loading')?.classList.contains('hidden'),rendererNode:typeof window.require,version:document.querySelector('.mode-tag')?.textContent,mode:q.core.level.mode,family:q.core.loadout.family,markerMeshes:marker?.getChildMeshes().length||0,musicDecoded:!!q.audio.samples['qura-groove'],musicPlaying:!!q.audio.bedStem,audioState:q.audio.ctx?.state,sampleKeys:Object.keys(q.audio.samples),audioFailures:q.audio.loadFailures,scopeFrames:q.world.scopeStatus.frames};
    })()`,true);
    if(process.env.QURA_NATIVE_SCREENSHOT){const frame=await window.webContents.capturePage();fs.writeFileSync(process.env.QURA_NATIVE_SCREENSHOT,frame.toPNG());}
    console.log('QURA_NATIVE_SMOKE',JSON.stringify({...state,errors}));
    app.exit(state.ready&&state.rendererNode==='undefined'&&state.family==='paintball'&&state.markerMeshes>0&&state.musicDecoded&&state.audioFailures.length===0&&errors.length===0?0:1);
   }catch(error){console.error(String(error));app.exit(1);}
  },18000);
 }
});
app.on('window-all-closed',()=>app.quit());
