import { Scene, TransformNode, Mesh, Texture, PBRMaterial, Vector3 } from '@babylonjs/core';
import { HenModelBuilder } from './hen-3d-geometry';

type Palette={base:string,light:string,dark:string,vest:string,accent:string,iris:string};
const palettes:Record<string,Palette>={
 ryaba:{base:'#d6aa73',light:'#f0dfb8',dark:'#514031',vest:'#6f3022',accent:'#c2863f',iris:'#9d5622'},
 fool:{base:'#efdfbd',light:'#fff0cc',dark:'#c54a8b',vest:'#2c9b9d',accent:'#e9a323',iris:'#32a3bb'},
 professor:{base:'#eee3cd',light:'#fff4df',dark:'#aa9b80',vest:'#e8e4d7',accent:'#935c34',iris:'#a3682f'},
 fighter:{base:'#393d37',light:'#858272',dark:'#282724',vest:'#596448',accent:'#aa2020',iris:'#846449'},
 glamour:{base:'#e4a5a9',light:'#f6d5ca',dark:'#ae5c70',vest:'#d35f88',accent:'#e9c580',iris:'#409e91'},
};
const rainbow=['#e5a528','#df468e','#369fbd','#657eb6','#db722e'];
const joints=['body','head','wingL','wingR','legL','legR'] as const;
const V=(a:number[])=>Vector3.FromArray(a);

/** A genuine, closed 3D anatomical rig. Canonical cards are only menu portraits. */
export class CharacterRig {
 root:TransformNode;
 body:TransformNode;
 head:TransformNode;
 wingL:TransformNode;
 wingR:TransformNode;
 legL:TransformNode;
 legR:TransformNode;
 facingPivot:TransformNode;
 jaw:TransformNode;
 private blink:TransformNode;
 plumage:TransformNode[]=[];
 meshes:Mesh[]=[];
 materials:PBRMaterial[]=[];
 ready:Promise<void>;
 rest:Record<string,Vector3>={};
 private yaw=0;
 private desiredYaw=0;
 private low=false;
 private seed:number;
 constructor(scene:Scene,parent:TransformNode,public code:string,_recipe:any,_textures:Record<string,Texture>){
  this.seed=code.split('').reduce((n,c)=>n+c.charCodeAt(0),0);
  this.root=new TransformNode(code+'-solid-3d-rig',scene);this.root.parent=parent;
  this.facingPivot=new TransformNode(code+'-heading-pivot',scene);this.facingPivot.parent=this.root;
  const joint=(name:string,position:number[],p:TransformNode)=>{const n=new TransformNode(code+'-'+name,scene);n.parent=p;n.position.copyFrom(V(position));return n;};
  this.body=joint('body',[0,.65,0],this.facingPivot);
  this.head=joint('head',[0,.49,-.15],this.body);
  this.wingL=joint('wingL',[-.32,.12,-.005],this.body);
  this.wingR=joint('wingR',[.32,.12,-.005],this.body);
  this.legL=joint('legL',[-.135,.20,-.025],this.facingPivot);
  this.legR=joint('legR',[.135,.20,-.025],this.facingPivot);
  this.jaw=joint('articulated-beak',[0,-.115,-.24],this.head);
  this.blink=joint('blink',[0,.045,0],this.head);
  const p=palettes[code]||palettes.ryaba,b=new HenModelBuilder(scene,code);
  b.bindParents([this.body,this.head,this.wingL,this.wingR,this.legL,this.legR,this.jaw,this.blink]);
  if(!b.cached){
  this.makeAnatomy(b,p);
  this.makeWings(b,p);
  this.makeTail(b,p);
  this.makeOutfit(b,p);
  this.makeFeet(b,p);
  }
  this.meshes=b.finish();this.materials=b.materials;
  this.ready=Promise.all(this.meshes.map(m=>(m.material as PBRMaterial).forceCompilationAsync(m))).then(()=>{});
  for(const name of joints)this.rest[name]=this[name].position.clone();
  this.blink.setEnabled(false);
  this.root.metadata={quraCharacterGeometry:'closed-volumetric-3d',frontAxis:'-Z',footAnchorY:0,nominalHeightM:1.55,nominalWidthM:1.2,nominalDepthM:.9,canonicalCharacter:code,bodyCards:false,planes:0,meshes:this.meshes.length,vertices:this.meshes.reduce((n,m)=>n+m.getTotalVertices(),0)};
 }
 private makeAnatomy(b:HenModelBuilder,p:Palette){
  b.ellipsoid(this.body,'feather',[0,0,0],[.365,.415,.315],p.base,[0,0,0],false,16);
  b.ellipsoid(this.body,'feather',[0,.27,-.11],[.235,.255,.24],p.light,[0,0,0],false,12);
  // Five offset rows overlap like a real bird's contour feather tracts.
  for(let row=0;row<6;row++){
   const theta=.53+row*.36,count=18;
   for(let i=0;i<count;i++){
    const phi=(i+.5*(row%2))*Math.PI*2/count;
    const n=new Vector3(Math.sin(theta)*Math.sin(phi),Math.cos(theta),Math.sin(theta)*Math.cos(phi));
    const point=new Vector3(n.x*.366,n.y*.416,n.z*.317);
    const down=new Vector3(0,-1,0).subtract(n.scale(Vector3.Dot(new Vector3(0,-1,0),n))).normalize();
    if(n.z<-.62&&Math.abs(n.x)<.62&&row>=2&&row<=4)continue;
    const fleck=this.code==='ryaba'&&((i+row*3)%6===1||i%7===0);
    const base=fleck?p.dark:p.base,tip=this.code==='fool'?rainbow[(i+row)%rainbow.length]:fleck?p.dark:p.light;
    b.feather(this.body,point,down,n,.155+row*.012,.094,base,tip,i*2.7+row,true);
   }
  }
  b.ellipsoid(this.head,'feather',[0,0,0],[.252,.255,.232],p.light,[0,0,0],false,16);
  // Small layered feathers around cheeks, crown and nape provide actual depth.
  for(let ring=0;ring<3;ring++)for(let i=0;i<14;i++){
   const a=(i/14)*Math.PI*2,n=new Vector3(Math.sin(a),.25-ring*.18,Math.cos(a)).normalize();
   if(n.z<-.4&&Math.abs(n.x)<.75)continue;
   b.feather(this.head,new Vector3(n.x*.235,.14-ring*.09,n.z*.214),new Vector3(n.x*.2,-1,n.z*.12),n,.12,.064,p.base,p.light,i+ring*3,true);
  }
  const beak=this.code==='fighter'?'#514632':this.code==='glamour'?'#b6372f':'#e3ad2d';
  b.ellipsoid(this.head,'beak',[0,-.069,-.236],[.073,.047,.085],beak,[.1,0,0],false,12);
  b.rod(this.head,'beak',[0,-.075,-.224],[0,-.10,-.365],.060,beak,false,.003);
  b.ellipsoid(this.head,'pupil',[0,-.112,-.287],[.072,.022,.062],'#542a22',[0,0,0],false,10);
  b.ellipsoid(this.jaw,'beak',[0,-.009,-.045],[.061,.026,.060],beak,[0,0,0],false,10);
  for(const side of [-1,1]){
   b.ellipsoid(this.head,'skin',[side*.047,-.209,-.205],[.038,.085,.029],'#b72e2b',[0,0,side*.12],false,12);
   b.ellipsoid(this.head,'eye',[side*.118,.05,-.195],[.105,.121,.078],'#f4eddd',[0,side*.09,side*.05],false,14);
   b.ellipsoid(this.head,'eye',[side*.115,.047,-.268],[.058,.071,.016],p.iris,[0,0,0],false,14);
   b.ellipsoid(this.head,'pupil',[side*.115,.046,-.282],[.032,.046,.010],'#171c19',[0,0,0],false,12);
   b.ellipsoid(this.head,'eye',[side*.105+.015,.073,-.293],[.010,.012,.004],'#fff4d8',[0,0,0],false,8);
   b.ellipsoid(this.head,'eye',[side*.13,.025,-.293],[.004,.005,.003],'#f1e7cd',[0,0,0],true,6);
   b.ellipsoid(this.blink,'feather',[side*.118,0,-.29],[.11,.127,.046],p.light,[0,0,0],false,12);
   // Brow is a real curved 3D strand, not a painted line on an eye card.
   for(let j=0;j<7;j++){
    const a=.16*Math.PI+j/6*.68*Math.PI;
    const x=side*.118+Math.cos(a)*.1,y=.05+Math.sin(a)*.133;
    b.rod(this.head,'feather',[x,y,-.255],[x+Math.cos(a)*.026,y+.025,-.265],.0035,p.dark,true,.0012);
   }
  }
  // A comb grows longitudinally along the crown; the lobes are not flat cutouts.
  for(let i=0;i<4;i++)b.ellipsoid(this.head,'skin',[0,.225+i%2*.017,-.12+i*.079],[.033,.075+Math.sin(i*.9)*.025,.057],'#b72e2b',[0,0,.07],false,12);
  this.glasses(b,this.code==='fighter'?'#b69c55':this.code==='glamour'?'#e1ba63':this.code==='fool'?'#b5327a':'#5f4831');
 }
 private glasses(b:HenModelBuilder,color:string){
  for(const side of [-1,1]){
   b.ring(this.head,'metal',[side*.118,.047,-.282],.225,.010,color,[Math.PI/2,0,0],[.91,1,1.08]);
   b.rod(this.head,'metal',[side*.215,.063,-.265],[side*.247,.065,.028],.005,color);
  }
  b.rod(this.head,'metal',[-.025,.071,-.287],[.025,.071,-.287],.005,color);
 }
 private makeWings(b:HenModelBuilder,p:Palette){
  for(const side of [-1,1]){
   const root=side<0?this.wingL:this.wingR;
   b.ellipsoid(root,'feather',[side*.025,-.125,-.014],[.142,.255,.145],p.base,[0,0,-side*.09],false,12);
   for(let row=0;row<3;row++)for(let i=0;i<6;i++){
    const x=side*(.015+i*.021),y=.075-row*.09,z=-.14+(i%2)*.008;
    const a=new Vector3(side*(.10+i*.025),-.98,.07);
    const n=new Vector3(side*.24,.08,-1).normalize();
    const tip=this.code==='fool'?rainbow[(i+row)%rainbow.length]:this.code==='ryaba'&&i%3===0?p.dark:p.light;
    b.feather(root,V([x,y,z]),a,n,.22+row*.012-i*.008,.075,p.base,tip,i+row*.7,true);
   }
   for(let i=0;i<6;i++)b.feather(root,V([side*(.015+i*.022),-.08,-.09]),V([side*(.32+i*.06),-.9,.04]),V([side*.4,0,-1]),.32-i*.021,.079,p.base,this.code==='fool'?rainbow[(i+1)%5]:p.light,i*.8,false);
  }
 }
 private makeTail(b:HenModelBuilder,p:Palette){
  for(let layer=0;layer<2;layer++)for(let i=0;i<9;i++){
   const fan=(i-4)/4,axis=V([fan*.68,.55+Math.cos(fan)*.13,.53+layer*.19]).normalize();
   const normal=V([fan*.22,.1,-1]);
   const color=this.code==='fool'?rainbow[(i+layer*2)%5]:this.code==='ryaba'&&i%3===1?p.dark:p.base;
   b.feather(this.body,V([fan*.095,.04+layer*.015,.24+layer*.07]),axis,normal,.68-Math.abs(fan)*.13,.16,color,this.code==='fool'?rainbow[(i+layer*2)%5]:p.light,i+layer*1.1,false);
  }
 }
 private makeOutfit(b:HenModelBuilder,p:Palette){
  const cloth=this.code==='professor'||this.code==='fool'||this.code==='fighter'?'cloth':'leather';
  b.ellipsoid(this.body,cloth,[0,-.035,-.09],[.29,.315,.255],p.vest,[0,0,0],false,16);
  for(const side of [-1,1]){
   b.ellipsoid(this.body,cloth,[side*.145,.10,-.29],[.105,.22,.036],p.vest,[0,0,side*.18],false,12);
   b.rod(this.body,'metal',[side*.23,-.21,-.292],[side*.23,.17,-.265],.004,this.code==='fighter'?'#7b8161':'#d7ad60',true);
  }
  for(let i=0;i<3;i++)b.ellipsoid(this.body,'metal',[.015,.12-i*.105,-.349],[.018,.018,.009],this.code==='professor'?'#cab691':'#c6a557',[0,0,0],false,8);
  if(this.code==='ryaba'||this.code==='glamour'){
   const hat=this.code==='ryaba'?'#ceab6c':'#d8b27b';
   b.ellipsoid(this.head,'cloth',[0,.235,.005],[.40,.028,.32],hat,[0,0,-.10],false,18);
   b.ellipsoid(this.head,'cloth',[0,.305,.025],[.267,.12,.236],hat,[0,0,-.10],false,16);
   b.ring(this.head,'cloth',[0,.265,.025],.485,.047,this.code==='ryaba'?'#35342e':'#c95f88',[0,0,-.10],[1,1,.87]);
   for(let i=0;i<7;i++)b.ring(this.head,'cloth',[0,.283+i*.013,.025],.49-i*.014,.0025,'#aa864c',[0,0,-.1],[1,1,.88],true);
   const ribbon=this.code==='ryaba'?'#35342e':'#cb668d';
   for(const side of [-1,1])b.ellipsoid(this.head,'cloth',[-.27+side*.065,.29,-.16],[.09,.04,.027],ribbon,[0,0,side*.35],false,10);
   b.ellipsoid(this.head,'cloth',[-.27,.29,-.17],[.029,.038,.03],ribbon,[0,0,0],false,10);
   const hair=this.code==='ryaba'?'#67462d':'#d6a5a0';
   for(const side of [-1,1])for(let i=0;i<4;i++)b.ellipsoid(this.head,'feather',[side*(.207+i%2*.018),-.015-i*.045,.015],[.064,.1,.077],hair,[0,0,side*(.2+i*.1)],true,10);
   const bag=this.code==='ryaba'?'#ba6d2e':'#c86487';
   b.ellipsoid(this.body,'leather',[.235,-.18,-.34],[.11,.13,.047],bag,[0,0,-.12],false,12);
   b.rod(this.body,'leather',[-.19,.25,-.28],[.26,-.12,-.38],.018,bag);
   b.box(this.body,'metal',[.236,-.14,-.393],[.035,.035,.005],'#c9ac64',[0,0,-.1],true);
  }
  if(this.code==='fool'){
   for(let i=0;i<5;i++)b.ellipsoid(this.head,'cloth',[Math.sin(i*1.2)*.035,.235+i*.012,.015],[.28-i*.018,.047,.245-i*.014],rainbow[i],[0,0,-.25+i*.12],false,12);
   b.ellipsoid(this.head,'cloth',[.02,.315,-.19],[.075,.07,.047],'#d45091',[0,0,.45],false,12);
   for(let i=0;i<10;i++){
    const a=Math.PI*.1+i/9*Math.PI*.8;
    b.ellipsoid(this.body,'beak',[Math.cos(a)*.20,.20-Math.sin(a)*.1,-.31],[.018,.019,.018],rainbow[i%5],[0,0,0],false,8);
   }
   for(const side of [-1,1])for(let i=0;i<6;i++)b.ellipsoid(this.body,'cloth',[side*.15+Math.cos(i*Math.PI/3)*.035,-.05+Math.sin(i*Math.PI/3)*.035,-.345],[.025,.018,.006],rainbow[(i+1)%5],[0,0,i*Math.PI/3],true,8);
  }
  if(this.code==='professor'){
   for(let i=0;i<16;i++){
    const a=i/16*Math.PI*2;
    b.feather(this.head,V([Math.sin(a)*.19,.18,Math.cos(a)*.16]),V([Math.sin(a)*.7,.7,Math.cos(a)*.4]),V([Math.sin(a),.2,Math.cos(a)]),.22,.07,p.base,p.light,i,false);
   }
   b.box(this.body,'cloth',[-.15,-.015,-.345],[.13,.12,.023],'#eee9df',[0,0,.035]);
   for(let i=0;i<3;i++)b.rod(this.body,'beak',[-.188+i*.032,.035,-.365],[-.188+i*.032,.14,-.365],.009,['#3d9d97','#639358','#bd865b'][i],true);
   b.ring(this.body,'metal',[.115,-.05,-.382],.16,.009,'#b49752',[Math.PI/2,0,0]);
   b.rod(this.body,'leather',[.115,-.12,-.378],[.115,-.28,-.35],.018,'#805336');
   b.rod(this.head,'beak',[-.18,.29,.02],[-.245,.36,.04],.012,'#d7a544',false,.006);
  }
  if(this.code==='fighter'){
   b.ring(this.head,'cloth',[0,.12,.005],.50,.045,'#a72f2d',[0,0,-.025],[1,1,.83]);
   for(let i=0;i<2;i++)b.feather(this.head,V([-.23,.10,.03+i*.01]),V([-.8,-.4,.15]),V([0,0,-1]),.21-i*.04,.07,'#a72f2d','#c03b31',i,false);
   for(let i=0;i<13;i++)b.ellipsoid(this.body,'cloth',[(Math.sin(i*5.31))*.20,.17-(i%4)*.1,-.332],[.038,.023,.009],['#858467','#343e2f','#9a8b61'][i%3],[0,0,i*.8],true,8);
   for(const side of [-1,1])for(let i=0;i<2;i++)b.box(this.head,'pupil',[side*.202,-.022-i*.043,-.195],[.065,.017,.007],'#3e3a32',[0,0,-side*.1],true);
   b.rod(this.body,'beak',[.18,-.17,-.41],[.38,-.24,-.41],.041,'#36a8aa');
   b.ellipsoid(this.body,'beak',[.24,-.16,-.435],[.075,.045,.04],'#dba337',[0,0,-.23]);
   b.rod(this.body,'beak',[.13,-.17,-.41],[.10,-.28,-.41],.025,'#36a8aa');
  }
  if(this.code==='glamour'){
   for(let i=0;i<6;i++){const a=.15*Math.PI+i/5*.7*Math.PI;b.ellipsoid(this.body,'metal',[Math.cos(a)*.20,.255-Math.sin(a)*.095,-.30],[.025,.026,.015],'#d6d8d0',[0,0,0],true,10);}
  }
 }
 private makeFeet(b:HenModelBuilder,p:Palette){
  for(const side of [-1,1]){
   const root=side<0?this.legL:this.legR;
   b.rod(root,'beak',[0,.095,0],[0,-.12,-.005],.028,'#cfa340',false,.023);
   const boots=this.code==='ryaba'||this.code==='fighter'||this.code==='professor';
   if(boots){
    const color=this.code==='professor'?(side<0?'#84b642':'#8666ae'):this.code==='fighter'?'#393a32':'#6d3826';
    b.ellipsoid(root,'leather',[0,-.119,-.052],[.092,.077,.153],color,[0,0,0],false,14);
    b.ellipsoid(root,'leather',[0,-.05,.006],[.073,.112,.075],color,[0,0,0],false,12);
    b.ellipsoid(root,'pupil',[0,-.174,-.049],[.096,.025,.157],'#3d382f',[0,0,0],false,12);
    if(this.code==='professor')for(let i=0;i<6;i++)b.ellipsoid(root,'pupil',[(i%2?1:-1)*.025,-.063,-.085-Math.floor(i/2)*.034],[.009,.007,.013],'#3a4636',[0,0,0],true,6);
    else for(let i=0;i<4;i++){
     b.rod(root,'cloth',[-.04,-.028-i*.031,-.07-i*.015],[.04,-.044-i*.031,-.07-i*.015],.0035,'#b1a27d',true);
     b.rod(root,'cloth',[.04,-.028-i*.031,-.07-i*.015],[-.04,-.044-i*.031,-.07-i*.015],.0035,'#b1a27d',true);
    }
   }else{
    for(let i=0;i<3;i++){
     const x=(i-1)*.055;
     b.rod(root,'beak',[0,-.12,-.005],[x,-.169,-.152],.019,'#d7a244',false,.012);
     b.ellipsoid(root,'beak',[x,-.17,-.175],[.014,.016,.045],this.code==='glamour'?'#bd493d':'#b84739',[0,0,0],false,8);
    }
    b.rod(root,'beak',[0,-.12,.01],[side*.03,-.165,.09],.016,'#d7a244',false,.009);
    for(let j=0;j<5;j++)b.ring(root,'beak',[0,-.025-j*.022,-.005],.054-j*.001,.0035,'#9f783a',[0,0,0],[1,1,1],true);
   }
  }
 }
 setLowDetail(value:boolean){
  if(this.low===value)return;this.low=value;
  for(const m of this.meshes)if(m.metadata?.detail)m.setEnabled(!value);
 }
 /** Positive horizontal movement turns the whole anatomical animal toward +X. */
 setFacing(direction:number,speed=0,dt=1/60){
  this.root.scaling.x=Math.abs(this.root.scaling.x)||1;
  if(direction===0)this.desiredYaw=0;
  else if(Math.abs(speed)>.025||Math.abs(this.desiredYaw)<.01)this.desiredYaw=direction>0?-Math.PI/2:Math.PI/2;
  const diff=Math.atan2(Math.sin(this.desiredYaw-this.yaw),Math.cos(this.desiredYaw-this.yaw));
  this.yaw+=diff*(1-Math.exp(-Math.max(0,Math.min(.1,dt))*12));this.facingPivot.rotation.y=this.yaw;
 }
 animate(time:number,mode:string,age=0,speed=0,stepPhase?:number){
  for(const name of joints){this[name].position.copyFrom(this.rest[name]);this[name].rotation.setAll(0);}
  const phase=time*2.05+this.seed*.17,flying=mode==='fly'||mode==='fall',moving=['walk','ground','run'].includes(mode),run=mode==='run',dance=mode==='dance',fool=mode==='fool';
  const step=Math.sin(stepPhase??(time*(run?12:8)+this.seed)),groove=Math.sin(time*Math.PI*3);
  this.body.position.y+=moving?Math.abs(step)*(run?.028:.018):dance?.024+Math.cos(time*Math.PI*6)*.024:Math.sin(phase)*.007;
  this.body.rotation.z=dance?groove*.1:fool?Math.sin(time*7)*.09:Math.sin(phase*.6)*.012;
  this.body.rotation.x=moving?-.055:0;
  this.head.rotation.y=Math.sin(phase*.37)*.13;this.head.rotation.z=Math.sin(phase*.47)*.035;
  this.head.position.z+=moving?step*.028:Math.sin(phase*.8)*.006;
  this.head.position.y+=moving?Math.abs(step)*.014:0;
  this.wingL.rotation.z=flying?-.35+Math.sin(time*27+this.seed)*.85:dance?-.2+Math.sin(time*Math.PI*3+.4)*.4:fool?Math.sin(time*8)*.24:Math.sin(phase)*.025;
  this.wingR.rotation.z=flying?.35-Math.sin(time*27+this.seed)*.85:dance?.2-Math.sin(time*Math.PI*3+.4)*.4:fool?-Math.sin(time*8)*.24:-Math.sin(phase)*.025;
  this.wingL.rotation.y=flying?-.2:0;this.wingR.rotation.y=flying?.2:0;
  if(moving||dance){
   const stride=dance?groove:step,amount=run?.55:.35;
   this.legL.rotation.x=amount*stride;this.legR.rotation.x=-amount*stride;
   this.legL.position.y+=Math.max(0,stride)*(run?.085:.045);this.legR.position.y+=Math.max(0,-stride)*(run?.085:.045);
   this.legL.position.z-=stride*.045;this.legR.position.z+=stride*.045;
   this.head.rotation.x+=step*.035;
  }
  if(flying){this.legL.rotation.x=.25;this.legR.rotation.x=-.25;this.legL.position.y+=.07;this.legR.position.y+=.07;this.head.rotation.z+=Math.sin(time*13)*.045;}
  if(mode==='land'){this.body.position.y-=.03;this.wingL.rotation.z=-.22;this.wingR.rotation.z=.22;}
  if(mode==='peck'){
   const dip=Math.pow(Math.max(0,Math.sin(time*7.8+this.seed)),4);
   this.body.rotation.x=-dip*.8;this.body.position.y-=dip*.075;
   this.head.position.y-=dip*.35;this.head.position.z-=dip*.075;this.head.rotation.x=-dip*.7;
  }
  if(mode==='preen'){this.head.rotation.y=.72+Math.sin(time*5)*.09;this.head.rotation.x=-.3;this.wingR.rotation.z=.28;}
  if(mode==='look'||mode==='turn'){this.head.rotation.y+=Math.sin(time*2.1+this.seed)*.22;this.head.rotation.z+=Math.sin(time*1.6)*.035;}
  if(mode==='professor'){this.head.rotation.z=-.1+Math.sin(time*2)*.03;this.wingL.rotation.z=-.15;this.wingR.rotation.z=.20;}
  if(mode==='fighter'){this.head.rotation.x=.025;this.wingL.rotation.z=-.22;this.body.rotation.z=-.025;}
  if(dance){this.head.rotation.y=groove*.24;this.head.rotation.z=-groove*.12;this.body.rotation.y=Math.sin(time*Math.PI*1.5)*.12;}
  this.jaw.rotation.x=flying?-.18-.14*Math.max(0,Math.sin(time*17)):mode==='fool'?-.12*Math.max(0,Math.sin(time*5)):-.025;
  const blink=Math.pow(Math.max(0,Math.sin(time*1.11+this.seed)),24);this.blink.setEnabled(!this.low&&blink>.18);this.blink.scaling.y=Math.max(.15,blink);
 }
 dispose(){this.root.dispose(false,false);for(const m of this.materials)m.dispose(false,false);}
}
