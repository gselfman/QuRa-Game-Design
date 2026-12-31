import { Scene, Mesh, MeshBuilder, TransformNode, StandardMaterial, PBRMaterial, DynamicTexture, Vector3, Ray } from "@babylonjs/core";

function splatMaterial(scene:Scene, color:string) {
  const key="wet-paint-"+color, found=scene.getMaterialByName(key) as PBRMaterial;
  if(found) return found;
  const t=new DynamicTexture(key+"-mask",{width:256,height:256},scene,true),c=t.getContext() as CanvasRenderingContext2D;
  c.clearRect(0,0,256,256);c.fillStyle=color;c.beginPath();
  for(let i=0;i<64;i++){const a=i/64*Math.PI*2,r=57+Math.sin(i*2.39)*11+Math.cos(i*.83)*8;const x=128+Math.cos(a)*r,y=128+Math.sin(a)*r;i?c.lineTo(x,y):c.moveTo(x,y)}
  c.closePath();c.fill();
  for(let i=0;i<22;i++){const a=i*2.399,r=66+(i%5)*10;c.beginPath();c.ellipse(128+Math.cos(a)*r,128+Math.sin(a)*r,2+i%4,1+i%3,a,0,Math.PI*2);c.fill()}
  c.strokeStyle=color;c.lineCap="round";
  for(let i=0;i<6;i++){c.lineWidth=2+i%2;c.beginPath();const x=99+i*12;c.moveTo(x,154+Math.sin(i)*10);c.bezierCurveTo(x+2,170,x+5,181,x+3,193+i%3*6);c.stroke()}
  t.update();t.hasAlpha=true;
  const m=new PBRMaterial(key,scene);m.albedoTexture=t;m.useAlphaFromAlbedoTexture=true;m.transparencyMode=3;m.metallic=0;m.roughness=.24;m.backFaceCulling=false;m.zOffset=-2;
  m.metadata={original:true,kind:"wet-paint-splat"};return m;
}
export function paintHen(scene:Scene,root:TransformNode,point:Vector3,color="#e064a9") {
  const ray=new Ray(new Vector3(point.x,point.y,point.z-3),new Vector3(0,0,1),5);
  const hit=scene.pickWithRay(ray,m=>m instanceof Mesh&&m.isDescendantOf(root)&&m.isEnabled()&&!/glint|marker|hopper|plane|image|halo|paint-on|persistent-paint/.test(m.name));
  if(hit?.hit&&hit.pickedMesh&&hit.pickedPoint){
    const decal=MeshBuilder.CreateDecal("paint-on-feathers-or-armour",hit.pickedMesh,{position:hit.pickedPoint,normal:hit.getNormal(true)??new Vector3(0,0,-1),size:new Vector3(.32,.32,.13),cullBackFaces:true});
    decal.material=splatMaterial(scene,color);decal.setParent(hit.pickedMesh);decal.isPickable=false;decal.metadata={persistentImpact:true,type:"paint"};return decal;
  }
  const m=MeshBuilder.CreatePlane("paint-on-vest",{size:.32},scene);m.parent=root;m.position.set(point.x-root.position.x,point.y-root.position.y,-.43);m.material=splatMaterial(scene,color);m.isPickable=false;return m;
}
export function paintGround(scene:Scene,parent:TransformNode,point:Vector3,color="#e064a9",size=.45) {
  const m=MeshBuilder.CreateGround("persistent-paint-on-ground",{width:size,height:size},scene);m.parent=parent;m.position.set(point.x,.018,point.z);m.rotation.y=point.x*1.7;m.material=splatMaterial(scene,color);m.isPickable=false;m.metadata={persistentImpact:true,type:"paint"};return m;
}
export function paintCover(scene:Scene,parent:TransformNode,point:Vector3,color="#e59e38") {
  const m=MeshBuilder.CreatePlane("persistent-paint-on-cover",{size:.32},scene);m.parent=parent;m.position.set(Math.max(-1.2,Math.min(1.2,point.x)),.72+Math.abs(Math.sin(point.x*17))*.25,1.39);m.rotation.y=Math.PI;m.material=splatMaterial(scene,color);m.isPickable=false;return m;
}
export function markPaperHole(scene:Scene,target:Mesh,dx:number,dy:number,diameter:number) {
  const material=target.material as StandardMaterial, texture=material.diffuseTexture as DynamicTexture;
  if(!texture?.getContext)return null;
  const c=texture.getContext() as CanvasRenderingContext2D,size=texture.getSize().width;
  const px=size*(.5+dx/diameter),py=size*(.5-dy/diameter),r=Math.max(2.4,size*.007/diameter);
  c.save();c.strokeStyle="#6c5745";c.lineWidth=2.3;c.beginPath();c.arc(px,py,r+1.2,0,Math.PI*2);c.stroke();
  c.globalCompositeOperation="destination-out";c.beginPath();
  for(let i=0;i<14;i++){const a=i/14*Math.PI*2,rr=r*(1+Math.sin(i*5.7)*.14);i?c.lineTo(px+Math.cos(a)*rr,py+Math.sin(a)*rr):c.moveTo(px+Math.cos(a)*rr,py+Math.sin(a)*rr)}
  c.closePath();c.fill();c.restore();texture.update();texture.hasAlpha=true;
  material.useAlphaFromDiffuseTexture=true;material.transparencyMode=1;material.alphaCutOff=.4;
  const parent=new TransformNode("punched-hole",scene);parent.parent=target.parent;parent.position.set(dx,dy,.004);
  const cavity=MeshBuilder.CreateDisc("bullet-hole-recess",{radius:.007,tessellation:20},scene);cavity.parent=parent;cavity.position.z=.024;
  let dark=scene.getMaterialByName("bullet-hole-dark-interior") as PBRMaterial;
  if(!dark){dark=new PBRMaterial("bullet-hole-dark-interior",scene);dark.albedoColor.set(.009,.007,.005);dark.roughness=1;dark.metallic=0;}
  cavity.material=dark;cavity.isPickable=false;
  const ring=MeshBuilder.CreateTorus("torn-paper-and-bent-edge",{diameter:.016,thickness:.0025,tessellation:24},scene);ring.parent=parent;ring.rotation.x=Math.PI/2;ring.position.z=-.007;
  let edge=scene.getMaterialByName("bullet-hole-frayed-paper") as PBRMaterial;if(!edge){edge=new PBRMaterial("bullet-hole-frayed-paper",scene);edge.albedoColor.set(.39,.30,.19);edge.roughness=.92;edge.metallic=.06;}
  ring.material=edge;ring.isPickable=false;return parent;
}
