import { Color3, DynamicTexture, Matrix, Mesh, PBRMaterial, Quaternion, Scene, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core';

// Original QuRa anatomical model. All leaves have closed, curved thickness;
// character bodies and feathers never use cards, billboards or alpha cutouts.
export type HenSurface = 'feather'|'skin'|'beak'|'eye'|'pupil'|'cloth'|'leather'|'metal'|'glass';
type Group={parent:TransformNode,surface:HenSurface,detail:boolean,p:number[],i:number[],uv:number[],c:number[]};
const C=(v:string)=>Color3.FromHexString(v).toLinearSpace();
const sharedMaps=new WeakMap<Scene,DynamicTexture>();
const sharedVanes=new WeakMap<Scene,DynamicTexture>();
type CachedPart={source:Mesh,parentName:string,surface:HenSurface,detail:boolean};
const geometryCache=new WeakMap<Scene,Map<string,CachedPart[]>>();
function microNormal(scene:Scene){
 let t=sharedMaps.get(scene);if(t)return t;
 t=new DynamicTexture('QuRa-original-feather-barb-normal',{width:128,height:128},scene,true,Texture.TRILINEAR_SAMPLINGMODE);
 const ctx=t.getContext() as CanvasRenderingContext2D,im=ctx.createImageData(128,128);
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const k=(y*128+x)*4,barb=Math.sin((x+y*.52)*Math.PI*.5)*.045,noise=Math.sin(x*92.31+y*7.37)*.018;
  im.data[k]=128+(barb+noise)*127;im.data[k+1]=128+Math.cos(y*.28)*3;im.data[k+2]=255;im.data[k+3]=255;
 }
 ctx.putImageData(im,0,0);t.update(false);t.gammaSpace=false;t.uScale=t.vScale=3;t.anisotropicFilteringLevel=4;sharedMaps.set(scene,t);return t;
}
function featherVane(scene:Scene){
 let t=sharedVanes.get(scene);if(t)return t;
 t=new DynamicTexture('QuRa-original-contour-feather-vane',{width:256,height:256},scene,true,Texture.TRILINEAR_SAMPLINGMODE);
 const ctx=t.getContext() as CanvasRenderingContext2D,im=ctx.createImageData(256,256);
 for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const i=(y*256+x)*4,u=x/255-.5,v=y/255;
  const barb=Math.cos((v-Math.abs(u)*.72)*Math.PI*2*34),shaft=Math.exp(-Math.abs(u)*90);
  const noise=Math.sin(x*37.31+y*73.17)*.025;
  const value=Math.round(230+barb*9+shaft*15+noise*160);
  im.data[i]=value;im.data[i+1]=value;im.data[i+2]=value;im.data[i+3]=255;
 }
 ctx.putImageData(im,0,0);t.update(false);t.gammaSpace=true;t.anisotropicFilteringLevel=4;sharedVanes.set(scene,t);return t;
}
export class HenModelBuilder{
 private groups=new Map<string,Group>();
 materials:PBRMaterial[]=[];
 private mats=new Map<HenSurface,PBRMaterial>();
 private parents=new Map<string,TransformNode>();
 constructor(public scene:Scene,public code:string){}
 get cached(){return geometryCache.get(this.scene)?.has(this.code)===true;}
 bindParents(nodes:TransformNode[]){for(const node of nodes)this.parents.set(node.name,node);}
 material(surface:HenSurface){
  let m=this.mats.get(surface);if(m)return m;
  m=new PBRMaterial(`hen3d-${this.code}-${surface}`,this.scene);m.albedoColor=Color3.White();m.metallic=surface==='metal'?.78:0;
  m.roughness=({feather:.91,skin:.76,beak:.47,eye:.17,pupil:.19,cloth:.94,leather:.68,metal:.34,glass:.12})[surface];
  m.environmentIntensity=surface==='eye'||surface==='metal'?.75:.45;
  m.backFaceCulling=true;
  if(surface==='feather'){m.albedoTexture=featherVane(this.scene);m.sheen.isEnabled=true;m.sheen.intensity=.18;m.sheen.roughness=.85;}
  if(['feather','skin','cloth','leather'].includes(surface)){m.bumpTexture=microNormal(this.scene);m.bumpTexture.level=.16;}
  if(surface==='eye'||surface==='pupil'){m.clearCoat.isEnabled=true;m.clearCoat.intensity=.35;m.clearCoat.roughness=.12;}
  this.mats.set(surface,m);this.materials.push(m);return m;
 }
 private group(parent:TransformNode,surface:HenSurface,detail:boolean){
  const key=`${parent.uniqueId}:${surface}:${detail}`;let g=this.groups.get(key);
  if(!g){g={parent,surface,detail,p:[],i:[],uv:[],c:[]};this.groups.set(key,g);}return g;
 }
 private data(parent:TransformNode,surface:HenSurface,data:VertexData,position:Vector3,scale:Vector3,color:string,rotation=Vector3.Zero(),detail=false){
  const g=this.group(parent,surface,detail),offset=g.p.length/3,mat=Matrix.Compose(scale,Quaternion.FromEulerVector(rotation),position),rgb=C(color);
  const p=data.positions!;for(let i=0;i<p.length;i+=3){const v=Vector3.TransformCoordinates(new Vector3(p[i],p[i+1],p[i+2]),mat);g.p.push(v.x,v.y,v.z);g.c.push(rgb.r,rgb.g,rgb.b,1);}
  for(const x of data.indices!)g.i.push(offset+x);
  if(data.uvs)g.uv.push(...data.uvs);else for(let i=0;i<p.length/3;i++)g.uv.push(0,0);
 }
 ellipsoid(parent:TransformNode,surface:HenSurface,p:number[],r:number[],color:string,rotation:number[]=[0,0,0],detail=false,segments=12){
  this.data(parent,surface,VertexData.CreateSphere({diameter:2,segments}),Vector3.FromArray(p),Vector3.FromArray(r),color,Vector3.FromArray(rotation),detail);
 }
 box(parent:TransformNode,surface:HenSurface,p:number[],s:number[],color:string,rotation:number[]=[0,0,0],detail=false){
  this.data(parent,surface,VertexData.CreateBox({size:1}),Vector3.FromArray(p),Vector3.FromArray(s),color,Vector3.FromArray(rotation),detail);
 }
 rod(parent:TransformNode,surface:HenSurface,from:number[],to:number[],radius:number,color:string,detail=false,rTop=radius){
  const a=Vector3.FromArray(from),b=Vector3.FromArray(to),delta=b.subtract(a),length=delta.length();if(length<.00001)return;
  const data=VertexData.CreateCylinder({height:length,diameterTop:rTop*2,diameterBottom:radius*2,tessellation:12});
  const g=this.group(parent,surface,detail),off=g.p.length/3,q=Quaternion.FromUnitVectorsToRef(Vector3.Up(),delta.normalize(),new Quaternion()),matrix=Matrix.Compose(Vector3.One(),q,a.add(b).scale(.5)),rgb=C(color);
  for(let i=0;i<data.positions!.length;i+=3){const v=Vector3.TransformCoordinates(Vector3.FromArray(data.positions!,i),matrix);g.p.push(v.x,v.y,v.z);g.c.push(rgb.r,rgb.g,rgb.b,1);}
  for(const i of data.indices!)g.i.push(off+i);g.uv.push(...data.uvs!);
 }
 ring(parent:TransformNode,surface:HenSurface,p:number[],diameter:number,thickness:number,color:string,rotation:number[]=[Math.PI/2,0,0],scale:number[]=[1,1,1],detail=false){
  this.data(parent,surface,VertexData.CreateTorus({diameter,thickness,tessellation:24}),Vector3.FromArray(p),Vector3.FromArray(scale),color,Vector3.FromArray(rotation),detail);
 }
 // Curved closed leaf: root->tip along axis, width around side, ridge facing normal.
 feather(parent:TransformNode,p:Vector3,axis:Vector3,normal:Vector3,length:number,width:number,base:string,tip:string,phase:number,detail=true){
  const g=this.group(parent,'feather',detail),off=g.p.length/3,n=normal.normalize(),down=axis.normalize(),side=Vector3.Cross(down,n).normalize();
  const c0=C(base),c1=C(tip),rows=7,cols=5;
  for(let shell=0;shell<2;shell++)for(let y=0;y<=rows;y++){
   const t=y/rows,half=width*.5*Math.pow(Math.sin(Math.PI*t),.65)*(1-.25*t)+.002;
   for(let x=0;x<cols;x++){
    const u=x/(cols-1)*2-1,w=half*(1+.025*Math.sin(t*37+phase))*u;
    const bend=Math.sin(t*Math.PI*.85)*length*.095+t*t*length*.05;
    const ridge=(1-u*u)*width*.15*(shell===0?1:-.20)+(shell===0?.002:-.002);
    const v=p.add(down.scale(t*length)).add(side.scale(w)).add(n.scale(bend+ridge));
    g.p.push(v.x,v.y,v.z);g.uv.push((u+1)*.5,t);
    const fleck=(Math.sin(t*16+phase)+Math.sin(u*6+phase))*.025,blend=Math.max(0,Math.min(1,t*.74+fleck));
    const c=Color3.Lerp(c0,c1,blend);const bright=1+(1-Math.abs(u))*.035;g.c.push(c.r*bright,c.g*bright,c.b*bright,1);
   }
  }
  const count=(rows+1)*cols;
  for(let shell=0;shell<2;shell++)for(let y=0;y<rows;y++)for(let x=0;x<cols-1;x++){
   const a=off+shell*count+y*cols+x,b=a+cols;
   if(shell===0)g.i.push(a,a+1,b,b,a+1,b+1);else g.i.push(a,b,a+1,b,b+1,a+1);
  }
  for(let y=0;y<rows;y++)for(const x of [0,cols-1]){
   const a=off+y*cols+x,b=a+cols,c=a+count,d=b+count;
   if(x===0)g.i.push(a,b,c,b,d,c);else g.i.push(a,c,b,b,c,d);
  }
  for(const y of [0,rows])for(let x=0;x<cols-1;x++){
   const a=off+y*cols+x,b=a+1,c=a+count,d=b+count;g.i.push(a,c,b,b,c,d);
  }
 }
 finish(){
  const meshes:Mesh[]=[];
  const cached=geometryCache.get(this.scene)?.get(this.code);
  if(cached){
   for(const part of cached){
    const parent=this.parents.get(part.parentName);if(!parent)throw Error('Missing anatomical joint '+part.parentName);
    const mesh=part.source.clone(part.source.name.replace('-geometry-master',''),parent,true);
    mesh.material=this.material(part.surface);mesh.setEnabled(true);mesh.isPickable=false;
    mesh.metadata={...part.source.metadata,quraGeometryMaster:false,sharedGeometry:true};meshes.push(mesh);
   }
   return meshes;
  }
  const parts:CachedPart[]=[];
  for(const g of this.groups.values()){
   if(!g.p.length)continue;
   const name=`${this.code}-solid-${g.parent.name}-${g.surface}${g.detail?'-detail':''}`;
   const mesh=new Mesh(name,this.scene),data=new VertexData(),normals:number[]=[];
   VertexData.ComputeNormals(g.p,g.i,normals);data.positions=g.p;data.indices=g.i;data.normals=normals;data.uvs=g.uv;data.colors=g.c;data.applyToMesh(mesh);
   mesh.parent=g.parent;mesh.material=this.material(g.surface);mesh.useVertexColors=true;mesh.isPickable=false;mesh.receiveShadows=true;
   mesh.metadata={quraSolidHen:true,detail:g.detail,surface:g.surface,closedGeometry:true,source:'original-procedural-anatomy-v052'};
   meshes.push(mesh);
   const master=mesh.clone(name+'-geometry-master',null,true);master.parent=null;master.material=null;master.setEnabled(false);master.isPickable=false;master.metadata={...mesh.metadata,quraGeometryMaster:true};
   parts.push({source:master,parentName:g.parent.name,surface:g.surface,detail:g.detail});
  }
  let cache=geometryCache.get(this.scene);if(!cache){cache=new Map();geometryCache.set(this.scene,cache);}cache.set(this.code,parts);
  return meshes;
 }
}
