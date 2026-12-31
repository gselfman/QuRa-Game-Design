// A development-only studio for repeatable geometry/pose/orbit inspection.
// This module is not imported by the game and is not included in production.
import {ArcRotateCamera,Color3,Color4,DirectionalLight,HemisphericLight,MeshBuilder,PBRMaterial,Scene,ShadowGenerator,TransformNode,Vector3} from '@babylonjs/core';
import {CharacterRig} from './character';
export function previewHen(world:any,code:string){
 world.engine.stopRenderLoop();
 const scene=new Scene(world.engine);scene.clearColor=new Color4(.055,.078,.073,1);scene.environmentTexture=world.skyLight;scene.environmentIntensity=.55;
 scene.imageProcessingConfiguration.toneMappingEnabled=true;scene.imageProcessingConfiguration.toneMappingType=1;scene.imageProcessingConfiguration.exposure=1;scene.imageProcessingConfiguration.contrast=1.05;
 const camera=new ArcRotateCamera('hen-studio-camera',-Math.PI/2,1.43,2.7,new Vector3(0,.82,0),scene);camera.minZ=.03;camera.maxZ=30;camera.fov=.75;scene.activeCamera=camera;
 const hemi=new HemisphericLight('hen-studio-softbox',new Vector3(.2,1,-.4),scene);hemi.intensity=.7;hemi.groundColor=new Color3(.23,.20,.16);
 const key=new DirectionalLight('hen-studio-key',new Vector3(-.7,-1,.6),scene);key.position=new Vector3(3,5,-4);key.intensity=2.2;key.diffuse=new Color3(1,.92,.79);
 const fill=new DirectionalLight('hen-studio-rim',new Vector3(.7,-.6,-1),scene);fill.intensity=.7;fill.diffuse=new Color3(.70,.80,.85);
 const floor=MeshBuilder.CreateGround('hen-studio-ground',{width:10,height:10},scene);floor.position.y=-.003;floor.receiveShadows=true;
 const fm=new PBRMaterial('hen-studio-earth',scene);fm.albedoColor=new Color3(.10,.13,.115);fm.roughness=.96;fm.metallic=0;floor.material=fm;
 const root=new TransformNode('hen-studio-origin',scene),rig=new CharacterRig(scene,root,code,{},{});
 const shadow=new ShadowGenerator(1024,key);shadow.useBlurExponentialShadowMap=true;shadow.blurKernel=24;shadow.darkness=.25;for(const m of rig.meshes)shadow.addShadowCaster(m,false);
 let pose='idle',time=.7,speed=0,live=false;
 world.engine.runRenderLoop(()=>{if(live)time+=Math.min(.04,world.engine.getDeltaTime()/1000);rig.animate(time,pose,.3,speed);scene.render();});
 return{scene,camera,rig,ready:rig.ready,setPose(mode:string,t:number,velocity=0){pose=mode;time=t;speed=velocity;rig.animate(t,mode,.3,velocity);scene.render();},setLive(value:boolean){live=value;},render(){scene.render();},dispose(){scene.dispose();}};
}
