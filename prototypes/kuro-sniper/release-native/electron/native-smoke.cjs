/** Test-only native smoke. Never runs unless QURA_NATIVE_SMOKE=1. */
module.exports = async function nativeSmoke(window) {
  return window.webContents.executeJavaScript(`(async()=>{
    const q=window.__KS_QA__;
    if(!q)throw Error('Game did not boot');
    const wait=async(test,budget=18000)=>{const end=performance.now()+budget;while(!test()){if(performance.now()>end)throw Error('Native smoke timed out');await new Promise(r=>setTimeout(r,20));}};
    const pose=()=>{const w=q.world;const view=Array.from(w.camera.getViewMatrix().asArray()),projection=Array.from(w.camera.getProjectionMatrix().asArray()),scopeView=Array.from(w.scopeCamera.getViewMatrix().asArray()),scopeProjection=Array.from(w.scopeCamera.getProjectionMatrix().asArray());return {view,projection,scopeView,scopeProjection,matrixFinite:[...view,...projection,...scopeView,...scopeProjection,w.yaw,w.pitch,w.scopeCamera.fov].every(Number.isFinite)};};
    const sampleLens=async()=>{const scope=q.world.scope,s=scope.getSize();const pixels=await scope.readPixels(0,0,null,true,false,s.width/2-24,s.height/2-24,48,48);let sum=0,sq=0;for(let i=0;i<pixels.length;i+=4){sum+=pixels[i];sq+=pixels[i]*pixels[i];}const n=pixels.length/4;return Math.sqrt(Math.max(0,sq/n-(sum/n)**2));};
    q.start(11);q.freeze(true);q.ads(true);q.audio.start();
    await wait(()=>q.world.scopeStatus.frames>=20);
    const coldForest={...pose(),lensSd:await sampleLens(),scopeFrames:q.world.scopeStatus.frames};
    q.freeze(false);q.start(1);q.core.quiet=true;q.ads(true);q.aim(q.core.targets[0].id);q.audio.start();
    const ray=q.world.currentShotRay();
    if(!q.core.fire(ray.origin,ray.direction))throw Error('First native shot rejected');
    const launch={time:q.core.shot.time,origin:q.core.shot.origin,point:q.core.shot.point,cinematic:q.world.cinematic};
    await wait(()=>!!q.core.lastShot?.resolved);
    const flight={launch,kind:q.core.lastShot.result.kind,ammo:q.core.ammo,solved:q.core.targets.filter(t=>t.solved).length};
    await wait(()=>!q.world.cinematic);
    const priorScopeFrames=q.world.scopeStatus.frames;
    q.start(11);q.freeze(true);q.ads(true);q.audio.start();
    await wait(()=>!!q.audio.samples[q.audio.themeKey]);
    await wait(()=>q.world.scopeStatus.frames>=priorScopeFrames+20);
    await new Promise(resolve=>setTimeout(resolve,250));
    const scope=q.world.scope,s=scope.getSize();
    const pixels=await scope.readPixels(0,0,null,true,false,s.width/2-24,s.height/2-24,48,48);
    let pixelSum=0,pixelSq=0;for(let i=0;i<pixels.length;i+=4){pixelSum+=pixels[i];pixelSq+=pixels[i]*pixels[i];}
    const pn=pixels.length/4,lensSd=Math.sqrt(Math.max(0,pixelSq/pn-(pixelSum/pn)**2));
    const marker=q.world.guns.paintball;
    return {
      title:document.title,
      ready:document.querySelector('#loading')?.classList.contains('hidden'),
      rendererNode:typeof window.require,
      version:document.querySelector('.mode-tag')?.textContent,
      mode:q.core.level.mode,
      family:q.core.loadout.family,
      markerMeshes:marker?.getChildMeshes().length||0,
      materialFinish:q.world.weaponScene.metadata?.quraWeaponFinish,
      minimumZoom:q.world.minZoom,
      currentZoom:q.world.magnification,
      musicTheme:q.audio.themeKey,
      musicDecoded:!!q.audio.samples[q.audio.themeKey],
      musicPlaying:!!q.audio.bedStem,
      audioState:q.audio.ctx?.state,
      sampleKeys:Object.keys(q.audio.samples),
      audioFailures:q.audio.loadFailures,
      scopeFrames:q.world.scopeStatus.frames,
      lensSd,
      matrices:pose(),
      coldForest,
      camera:{position:q.world.camera.position.asArray(),rotation:q.world.camera.rotation.asArray(),yaw:q.world.yaw,pitch:q.world.pitch,fov:q.world.camera.fov,active:q.world.scene.activeCamera.name,scopeFov:q.world.scopeCamera.fov,diameter:q.world.diameter,renderSize:[q.world.engine.getRenderWidth(),q.world.engine.getRenderHeight()]},
      finderLabel:document.querySelector('#find-target')?.textContent,
      flight,
    };
  })()`, true);
};
