import { assetUrl } from "./asset-url";
import {
  Engine,
  Scene,
  FreeCamera,
  Camera,
  Vector3,
  Color3,
  Color4,
  HemisphericLight,
  DirectionalLight,
  MeshBuilder,
  Mesh,
  TransformNode,
  StandardMaterial,
  PBRMaterial,
  DynamicTexture,
  Texture,
  ShadowGenerator,
  SceneLoader,
  AssetContainer,
  RenderTargetTexture,
  ShaderMaterial,
  Effect,
  Matrix,
  HDRCubeTexture,
  Vector4,
  VertexData,
  Vector2,
  Viewport,
  PointLight,
  Quaternion,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { scopeFov, clamp } from "./game.mjs";
import { CharacterRig } from "./character";
import { setupAtmosphere } from "./atmosphere-v052";
import { henMotion, groundMotions } from "./hen-motion.mjs";
import {
  dressLocation,
  makeDetailedWindmill,
  buildOpenStable,
  buildForestArena,
} from "./location-details";
import { WEAPON_SOUNDS } from "./audio";
import { shotPointAt, flightPresentationSeconds } from "./bullet-flight.mjs";
import { applyWeaponFinish } from "./weapon-finish";
import { markPaperHole, paintHen, paintGround, paintCover } from "./impact-v052";

type Actor = {
  root: TransformNode;
  bird: Mesh;
  rig: CharacterRig;
  station: TransformNode;
  hinge: TransformNode | null;
  target: Mesh;
  targetRoot: TransformNode;
  halo: Mesh;
  card: Texture;
  perch: Texture;
  id: string;
  code: string;
  groundX: number;
  perchY: number;
  cardY: number;
  landed: boolean;
  lastCluck: number;
};
const FOOT_ANCHORS: Record<string, number[]> = {
  ryaba: [623, 670],
  fool: [594, 664],
  professor: [601, 653],
  fighter: [614, 663],
  glamour: [599, 689],
};
const C = (s: string) => Color3.FromHexString(s);
export class World {
  private glContext: WebGLRenderingContext | WebGL2RenderingContext;
  engine: Engine;
  scene: Scene;
  camera: FreeCamera;
  scopeCamera: FreeCamera;
  scope!: RenderTargetTexture;
  scopeStatus = {
    mode: "independent-world-list",
    frames: 0,
    contextRestores: 0,
  };
  overlay: Scene;
  lens: Mesh;
  lensShader: ShaderMaterial;
  weaponScene: Scene;
  weaponCamera: FreeCamera;
  environment: TransformNode;
  actors: Actor[] = [];
  guns: Record<string, TransformNode> = {};
  gun: TransformNode | null = null;
  stationContainer: AssetContainer | null = null;
  shadow: ShadowGenerator;
  sun: DirectionalLight;
  materials: Record<string, any> = {};
  textures: Record<string, Texture> = {};
  diameter = 300;
  yaw = 0;
  pitch = -0.05;
  recoil = 0;
  ads = 0;
  magnification = 1;
  particles: any[] = [];
  level: any;
  core: any;
  ready = false;
  menu = true;
  elapsed = 0;
  bullet: Mesh;
  paintCapsule: Mesh;
  levelMaterials: any[] = [];
  buildingEnvironment = false;
  onFrame: ((dt: number) => void) | null = null;
  resizeObserver: ResizeObserver;
  low = false;
  onReaction: ((name: string, code?: string) => void) | null = null;
  bulbs: Mesh[] = [];
  detailRoot: TransformNode | null = null;
  rigRecipes: any = {};
  sky: Mesh | null = null;
  skyLight: HDRCubeTexture | null = null;
  weaponCycle = 100;
  weaponProfile = "airgun";
  casingEjected = true;
  casings: any[] = [];
  displayMagnification = 1;
  closedEye = false;
  private opticMemory: Record<string, number> = {};
  bulletFollowEnabled = true;
  positionMode: "balanced" | "stable" | "high" = "balanced";
  positionOrigin = new Vector3(0, 1.5, 0);
  cosmeticFinish: string | null = null;
  farmVehicles: TransformNode[] = [];
  private weaponOriginalMaterials = new Map<Mesh, any>();
  private weaponFinishMaterials = new Map<string, PBRMaterial>();
  private finishTexture: DynamicTexture | null = null;
  cinematicCamera!: FreeCamera;
  private bulletRecord: any = null;
  private replay: any = null;
  private trail: any = null;
  private paintProjectiles = new Map<string, Mesh>();
  lastShotNotice: any = null;
  private lastMarkedShot: any = null;
  private atmosphere: ReturnType<typeof setupAtmosphere> | null = null;
  private flightGun: TransformNode | null = null;
  private flightGunParts: { mesh: Mesh; source: Mesh }[] = [];
  private flightMarkers: Mesh[] = [];
  private flightMuzzle: Mesh | null = null;
  get cinematic() {
    return !!this.replay;
  }
  constructor(public canvas: HTMLCanvasElement) {
    try { this.opticMemory = JSON.parse(localStorage.getItem("ks-optics-v1") || "{}"); } catch { this.opticMemory = {}; }
    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: true,
      stencil: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.glContext = (canvas.getContext("webgl2") ||
      canvas.getContext("webgl")) as
      | WebGLRenderingContext
      | WebGL2RenderingContext;
    this.engine.setHardwareScalingLevel(
      1 / Math.min(window.devicePixelRatio || 1, 1.5),
    );
    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.66, 0.78, 0.83, 1);
    this.scene.ambientColor = new Color3(0.35, 0.32, 0.25);
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType = 1;
    this.scene.imageProcessingConfiguration.exposure = 1.04;
    this.scene.imageProcessingConfiguration.contrast = 1.06;
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.00028;
    this.scene.fogColor = new Color3(0.76, 0.83, 0.82);
    this.camera = new FreeCamera(
      "world-camera",
      new Vector3(0, 1.5, 0),
      this.scene,
    );
    this.camera.minZ = 0.05;
    this.camera.maxZ = 3600;
    this.camera.fov = (50 * Math.PI) / 180;
    this.camera.fovMode = Camera.FOVMODE_VERTICAL_FIXED;
    this.camera.setTarget(new Vector3(0, 0.88, 10));
    this.scene.activeCamera = this.camera;
    this.cinematicCamera = new FreeCamera(
      "bullet-follow-camera",
      this.camera.position.clone(),
      this.scene,
    );
    this.cinematicCamera.minZ = 0.015;
    this.cinematicCamera.maxZ = 3600;
    this.cinematicCamera.fov = 0.72;
    this.scopeCamera = new FreeCamera(
      "scope-camera",
      this.camera.position.clone(),
      this.scene,
    );
    this.scopeCamera.minZ = 0.05;
    this.scopeCamera.maxZ = 3600;
    this.scopeCamera.fovMode = Camera.FOVMODE_VERTICAL_FIXED;
    const hemi = new HemisphericLight(
      "sky-light",
      new Vector3(0.2, 1, -0.3),
      this.scene,
    );
    hemi.intensity = 0.78;
    hemi.groundColor = C("#8a7952");
    this.sun = new DirectionalLight(
      "sun",
      new Vector3(-0.45, -1, 0.35),
      this.scene,
    );
    this.sun.position = new Vector3(15, 30, -15);
    this.sun.intensity = 2.5;
    this.sun.diffuse = C("#ffdfac");
    this.shadow = new ShadowGenerator(1024, this.sun);
    this.shadow.useBlurExponentialShadowMap = true;
    this.shadow.blurKernel = 12;
    this.shadow.darkness = 0.18;
    this.materials.wood = this.woodMaterial("oak", "#9b663c");
    this.materials.darkWood = this.woodMaterial("walnut", "#553a29");
    this.materials.floor = this.photoMaterial("worn-floor", "ref-floor");
    this.materials.floor.albedoColor = new Color3(1.1, 1, 0.85);
    this.materials.cream = this.mat("cream", "#f4e5c6");
    this.materials.red = this.mat("red", "#b7533d");
    this.materials.gold = this.mat("gold", "#ddb86a", 0.55, 0.35);
    this.materials.metal = this.mat("metal", "#3e4645", 0.7, 0.33);
    this.materials.green = this.mat("green", "#658353");
    this.materials.feather = this.featherMaterial();
    this.materials.clothCream = this.clothMaterial("canvas-cream", "#e9ddc4");
    this.materials.clothRed = this.clothMaterial("canvas-red", "#b75c46");
    this.environment = new TransformNode("environment", this.scene);
    this.replaceScopeTarget(768);
    this.overlay = new Scene(this.engine);
    this.overlay.autoClear = false;
    this.overlay.autoClearDepthAndStencil = true;
    const ortho = new FreeCamera(
      "lens-composite",
      new Vector3(0, 0, -10),
      this.overlay,
    );
    ortho.mode = Camera.ORTHOGRAPHIC_CAMERA;
    ortho.setTarget(Vector3.Zero());
    this.overlay.activeCamera = ortho;
    Effect.ShadersStore.ksLensVertexShader =
      "precision highp float;attribute vec3 position;attribute vec2 uv;uniform mat4 worldViewProjection;varying vec2 vUV;void main(){vUV=uv;gl_Position=worldViewProjection*vec4(position,1.0);}";
    Effect.ShadersStore.ksLensFragmentShader = `precision highp float;varying vec2 vUV;uniform sampler2D lensView;uniform float visible,time,fieldRadius;uniform vec2 fieldCenter;void main(){float d=length(vUV-0.5)*2.0;if(d>1.0||visible<0.01)discard;vec2 uv=vUV;if(fieldRadius>0.0001){vec2 delta=uv-fieldCenter;float r=length(delta)/max(.001,fieldRadius);float mask=(1.0-smoothstep(.6,1.0,r))*smoothstep(.08,.28,r)*step(.001,fieldRadius);uv+=vec2(-delta.y,delta.x)*sin(time*2.0+r*8.0)*.095*mask;uv+=normalize(delta+vec2(.00001))*sin(r*18.0-time*3.0)*fieldRadius*.018*mask;}vec2 edgeShift=(vUV-.5)*smoothstep(.76,1.0,d)*.0012;vec3 col=texture2D(lensView,clamp(uv,vec2(0.001),vec2(0.999))).rgb;col.r=texture2D(lensView,clamp(uv+edgeShift,vec2(0.001),vec2(0.999))).r;col.b=texture2D(lensView,clamp(uv-edgeShift,vec2(0.001),vec2(0.999))).b;float edge=smoothstep(0.82,1.0,d);col*=1.0-edge*0.13;gl_FragColor=vec4(col,visible);}`;
    this.lensShader = new ShaderMaterial(
      "lens-compositor",
      this.overlay,
      { vertex: "ksLens", fragment: "ksLens" },
      {
        attributes: ["position", "uv"],
        uniforms: [
          "worldViewProjection",
          "visible",
          "time",
          "fieldRadius",
          "fieldCenter",
        ],
        samplers: ["lensView"],
        needAlphaBlending: true,
      },
    );
    this.lensShader.setTexture("lensView", this.scope);
    this.lensShader.setFloat("visible", 0);
    this.lensShader.setFloat("fieldRadius", 0);
    this.lensShader.setVector2("fieldCenter", Vector2.Zero());
    this.lensShader.backFaceCulling = false;
    this.lensShader.disableDepthWrite = true;
    this.lens = MeshBuilder.CreatePlane(
      "round-lens",
      { size: 1 },
      this.overlay,
    );
    this.lens.material = this.lensShader;
    this.lens.isPickable = false;
    this.weaponScene = new Scene(this.engine);
    this.weaponScene.autoClear = false;
    this.weaponScene.autoClearDepthAndStencil = true;
    this.weaponCamera = new FreeCamera(
      "hands-camera",
      Vector3.Zero(),
      this.weaponScene,
    );
    this.weaponCamera.setTarget(new Vector3(0, 0, 1));
    this.weaponCamera.minZ = 0.01;
    this.weaponCamera.fov = 0.95;
    this.weaponScene.activeCamera = this.weaponCamera;
    const gunlight = new HemisphericLight(
      "gun-sky",
      new Vector3(0, 1, -1),
      this.weaponScene,
    );
    gunlight.intensity = 0.95;
    gunlight.groundColor = C("#5c5143");
    const key = new DirectionalLight(
      "gun-key",
      new Vector3(-1, -1, 1),
      this.weaponScene,
    );
    key.intensity = 2.2;
    key.diffuse = C("#ffe2ae");
    this.bullet = MeshBuilder.CreateLathe(
      "spinning-copper-projectile",
      { shape: [new Vector3(0, -0.027, 0), new Vector3(0.009, -0.027, 0), new Vector3(0.009, 0.009, 0), new Vector3(0.007, 0.022, 0), new Vector3(0.003, 0.031, 0), new Vector3(0, 0.034, 0)], tessellation: 24, cap: Mesh.CAP_ALL },
      this.scene,
    );
    this.bullet.material = this.mat("projectile-copper-jacket", "#b47a48", 0.86, 0.27);
    const seam = MeshBuilder.CreateTorus("projectile-rifling-band", { diameter: 0.0182, thickness: 0.0007, tessellation: 24 }, this.scene);
    seam.parent = this.bullet;
    seam.position.y = -0.013;
    seam.material = this.mat("projectile-machining-band", "#6e472b", 0.8, 0.38);
    const spinMark = MeshBuilder.CreateBox("projectile-jacket-witness", {width:0.0012,height:0.021,depth:0.0004}, this.scene);
    spinMark.parent = this.bullet;
    spinMark.position.set(0, -0.002, -0.009);
    spinMark.material = seam.material;
    this.bullet.setEnabled(false);
    this.paintCapsule = MeshBuilder.CreateSphere("paintball-flight-capsule", {diameter:0.022,segments:24},this.scene);
    this.paintCapsule.material=this.mat("paintball-flight-shell","#d9b543",0,0.28);
    this.paintCapsule.setEnabled(false);
    this.engine.onContextRestoredObservable.add(() => {
      this.scopeStatus.contextRestores++;
      this.replaceScopeTarget(this.scope.getSize().width);
      this.resize();
    });
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }
  private replaceScopeTarget(resolution: number) {
    const previous = this.scope;
    if (previous) {
      const index = this.scene.customRenderTargets.indexOf(previous);
      if (index >= 0) this.scene.customRenderTargets.splice(index, 1);
      previous.dispose();
    }
    const target = new RenderTargetTexture(
      "scope-view",
      { width: resolution, height: resolution },
      this.scene,
      false,
      false,
      0,
      false,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    target.activeCamera = this.scopeCamera;
    target.ignoreCameraViewport = true;
    // The primary camera's cached active list can be empty/stale. Build optics
    // from the live world, including newly spawned targets, every single pass.
    target.renderList = [];
    target.getCustomRenderList = () => this.scene.meshes;
    target.forceLayerMaskCheck = true;
    target.onAfterRenderObservable.add(() => this.scopeStatus.frames++);
    this.scope = target;
    this.scene.customRenderTargets.push(target);
    this.lensShader?.setTexture("lensView", target);
    if (previous) this.engine.wipeCaches(true);
  }
  mat(
    name: string,
    hex: string,
    metallic = 0,
    roughness = 0.85,
    scene = this.scene,
  ) {
    const m = new PBRMaterial(name, scene);
    m.albedoColor = C(hex).toLinearSpace();
    m.metallic = metallic;
    m.roughness = roughness;
    m.environmentIntensity = 0.7;
    if (this.buildingEnvironment) this.levelMaterials.push(m);
    return m;
  }
  woodMaterial(name: string, hex: string) {
    const m = this.photoMaterial(name, "ref-wall");
    m.albedoColor =
      name === "walnut"
        ? new Color3(0.49, 0.35, 0.24)
        : new Color3(0.97, 0.83, 0.64);
    return m;
  }
  clothMaterial(name: string, hex: string) {
    const m = this.mat(name, hex, 0, 0.97),
      t = new DynamicTexture(
        name + "-weave",
        { width: 128, height: 128 },
        this.scene,
        false,
      ),
      ctx = t.getContext();
    ctx.fillStyle = "#e8e2d6";
    ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 2) {
      ctx.strokeStyle = i % 4 ? "#c6c0b4" : "#ffffff";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 128);
      ctx.moveTo(0, i);
      ctx.lineTo(128, i);
      ctx.stroke();
    }
    t.update();
    t.uScale = 12;
    t.vScale = 12;
    m.albedoTexture = t;
    return m;
  }
  photoMaterial(name: string, type: string, u = 1, v = 1) {
    const m = this.mat(name, "#ffffff", 0, 1);
    const map = (suffix: string, linear = false) => {
      const t = new Texture(
        assetUrl(`/assets/materials/${type}-${suffix}.webp`),
        this.scene,
      );
      t.uScale = u;
      t.vScale = v;
      t.anisotropicFilteringLevel = 8;
      t.gammaSpace = !linear;
      return t;
    };
    const albedo =
      type === "ref-grass"
        ? new Texture(
            assetUrl("/assets/materials/meadow-albedo-v1.png"),
            this.scene,
          )
        : map("color");
    albedo.uScale = u;
    albedo.vScale = v;
    albedo.anisotropicFilteringLevel = 8;
    m.albedoTexture = albedo;
    m.bumpTexture = map("normal", true);
    m.bumpTexture.level = 0.65;
    m.invertNormalMapX = true;
    m.invertNormalMapY = true;
    m.metallicTexture = map("orm", true);
    m.useAmbientOcclusionFromMetallicTextureRed = true;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    return m;
  }
  box(
    name: string,
    pos: number[],
    scale: number[],
    mat: any,
    parent = this.environment,
  ) {
    const [w, h, d] = scale,
      uv = (a: number, b: number) => new Vector4(0, 0, a / 2, b / 2);
    const m = MeshBuilder.CreateBox(
      name,
      {
        width: w,
        height: h,
        depth: d,
        faceUV: [uv(w, h), uv(w, h), uv(d, h), uv(d, h), uv(w, d), uv(w, d)],
      },
      this.scene,
    );
    m.position.set(pos[0], pos[1], pos[2]);
    m.material = mat;
    m.parent = parent;
    m.receiveShadows = true;
    return m;
  }
  async load(onProgress: (n: number) => void) {
    // Original cards remain portraits. The local 3D candidate no longer needs
    // obsolete joint sprites. AI reconstruction has a separate visual gate.
    this.rigRecipes = {};
    const woodland = await new Promise<Texture>((resolve, reject) => {
      const t = new Texture(
        assetUrl("/assets/materials/woodland-panorama-v1.png"),
        this.scene,
        false,
        true,
        Texture.TRILINEAR_SAMPLINGMODE,
        () => resolve(t),
        (_, e) => reject(e),
      );
    });
    Effect.ShadersStore.ksBackdropVertexShader =
      Effect.ShadersStore.ksLensVertexShader;
    Effect.ShadersStore.ksBackdropFragmentShader =
      "precision highp float;varying vec2 vUV;uniform sampler2D backdropView;void main(){gl_FragColor=texture2D(backdropView,vUV);}";
    this.sky = MeshBuilder.CreatePlane(
      "woodland-distant-backdrop",
      { width: 7400, height: 3700 },
      this.scene,
    );
    this.sky.position.set(0, 100, 3100);
    this.sky.isPickable = false;
    const backdrop = new ShaderMaterial(
      "woodland-distant-backdrop-material",
      this.scene,
      { vertex: "ksBackdrop", fragment: "ksBackdrop" },
      {
        attributes: ["position", "uv"],
        uniforms: ["worldViewProjection"],
        samplers: ["backdropView"],
      },
    );
    backdrop.setTexture("backdropView", woodland);
    this.sky.material = backdrop;
    this.sky.setEnabled(false);
    await Promise.all(
      [
        "/assets/materials/meadow-albedo-v1.png",
        "/assets/foliage/meadow-flowers-v1.png",
        "/assets/foliage/oak-v1.png",
        "/assets/posters/poultry-yard-promo-figma.png",
        "/assets/materials/dry-hay-v1.png",
        "/assets/stable/horse-chestnut-v1.png",
      ].map(async (url) => {
        this.textures[url] = await new Promise<Texture>((resolve, reject) => {
          const t = new Texture(
            assetUrl(url),
            this.scene,
            false,
            true,
            Texture.TRILINEAR_SAMPLINGMODE,
            () => resolve(t),
            (_, e) => reject(e),
          );
        });
      }),
    );

    this.skyLight = new HDRCubeTexture(
      assetUrl("/assets/materials/sky-light.hdr"),
      this.scene,
      128,
      false,
      true,
      false,
      true,
    );
    this.scene.environmentTexture = this.skyLight;
    this.scene.environmentIntensity = 0.55;
    this.weaponScene.environmentTexture = this.skyLight;
    this.weaponScene.environmentIntensity = 0.75;
    const codes = ["ryaba", "fool", "professor", "fighter", "glamour"];
    let done = 0;
    await Promise.all(
      codes.flatMap((code) =>
        ["perch", "card"].map(async (pose) => {
          const t = await new Promise<Texture>((resolve, reject) => {
            const tex = new Texture(
              assetUrl(`/assets/characters/${code}/${pose}.webp`),
              this.scene,
              false,
              true,
              Texture.TRILINEAR_SAMPLINGMODE,
              () => resolve(tex),
              (_, e) => reject(e),
            );
            tex.hasAlpha = true;
          });
          this.textures[`${code}-${pose}`] = t;
          onProgress(++done / 17);
        }),
      ),
    );
    this.stationContainer = await SceneLoader.LoadAssetContainerAsync(
      assetUrl("/assets/models/v03/"),
      "ks-target-station.glb",
      this.scene,
    );
    onProgress(++done / 17);
    for (const mesh of this.stationContainer.meshes)
      if (mesh.material?.name.includes("Honey oak"))
        mesh.material = this.materials.wood;
    const walnut = await new Promise<Texture>((resolve, reject) => {
      const t = new Texture(
        assetUrl("/assets/materials/rifle-walnut-v1.png"),
        this.weaponScene,
        false,
        true,
        Texture.TRILINEAR_SAMPLINGMODE,
        () => resolve(t),
        (_, e) => reject(e),
      );
    });
    walnut.anisotropicFilteringLevel = 8;
    const micro = new DynamicTexture(
        "brushed-metal-microdetail",
        { width: 256, height: 256 },
        this.weaponScene,
        false,
      ),
      ctx = micro.getContext() as CanvasRenderingContext2D,
      im = ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const i = (y * 256 + x) * 4,
          nx = Math.sin(x * 0.53 + Math.sin(y * 0.025)) * 0.055,
          ny = Math.cos(y * 0.31) * 0.015;
        im.data[i] = 128 + nx * 127;
        im.data[i + 1] = 128 + ny * 127;
        im.data[i + 2] = 255;
        im.data[i + 3] = 255;
      }
    ctx.putImageData(im, 0, 0);
    micro.update();
    micro.gammaSpace = false;
    await Promise.all(
      ["airgun", "sport", "sniper", "precision", "final", "paintball"].map(
        async (family) => {
          const container = await SceneLoader.LoadAssetContainerAsync(
            assetUrl("/assets/models/v03/"),
            `ks-rifle-${family}.glb`,
            this.weaponScene,
          );
          container.addAllToScene();
          for (const m of container.materials)
            if (m instanceof PBRMaterial) {
              m.environmentIntensity = 1;
              if (m.name.includes("walnut") || m.name.includes("Walnut")) {
                m.albedoTexture = walnut;
                m.albedoColor = Color3.White();
                m.bumpTexture = micro;
                m.bumpTexture.level = 0.12;
                m.clearCoat.isEnabled = true;
                m.clearCoat.intensity = 0.26;
                m.clearCoat.roughness = 0.22;
                m.roughness = 0.38;
              } else if (m.name.includes("glass")) {
                m.roughness = 0.09;
                m.clearCoat.isEnabled = true;
                m.clearCoat.intensity = 1;
                m.clearCoat.roughness = 0.05;
              } else if ((m.metallic ?? 0) > 0.5) {
                m.bumpTexture = micro;
                m.bumpTexture.level = 0.14;
                m.roughness = Math.max(0.22, m.roughness ?? 0.3);
              }
            }
          const root = new TransformNode("gun-" + family, this.weaponScene);
          for (const r of container.rootNodes) r.parent = root;
          for (const mesh of root.getChildMeshes())
            if (["bolt", "bolt_handle", "bolt_knob"].includes(mesh.name)) {
              mesh.metadata = {
                ...mesh.metadata,
                boltRest: {
                  position: mesh.position.clone(),
                  rotation:
                    mesh.rotationQuaternion?.clone() ??
                    Quaternion.FromEulerAngles(
                      mesh.rotation.x,
                      mesh.rotation.y,
                      mesh.rotation.z,
                    ),
                },
              };
            }
          root.setEnabled(false);
          this.guns[family] = root;
          onProgress(++done / 17);
        },
      ),
    );

    applyWeaponFinish(this.weaponScene, this.guns);
    this.applyCosmetic(this.cosmeticFinish);
    await Promise.all(
      this.weaponScene.meshes
        .filter((m) => m.material instanceof PBRMaterial)
        .map((m) => m.material!.forceCompilationAsync(m)),
    );
    this.ready = true;
    this.engine.runRenderLoop(() => {
      if (document.hidden || this.glContext.isContextLost()) return;
      const dt = Math.min(this.engine.getDeltaTime() / 1000, 0.05);
      this.onFrame?.(this.cinematicDelta(dt));
      this.render(dt);
    });
  }
  setup(level: any, loadout: any, core: any, menu = false) {
    this.lastShotNotice = null;
    this.lastMarkedShot = null;
    this.cancelBulletCam();
    this.bulletRecord = null;
    for (const m of this.paintProjectiles.values()) m.dispose();
    this.paintProjectiles.clear();
    this.level = level;
    this.core = core;
    this.menu = menu;
    this.yaw = 0;
    this.pitch = Math.atan2(0.88 - 1.5, level.distanceM);
    this.magnification = loadout.optic === "reflex" ? 1 : level.mode === "paintball" ? clamp(Number(this.opticMemory[loadout.id]) || 4, 2, loadout.maxMagnification) : Math.min(2, loadout.maxMagnification);
    this.displayMagnification = this.magnification;
    this.recoil = 0;
    this.ads = 0;
    this.weaponCycle = 100;
    this.casingEjected = true;
    this.weaponProfile =
      loadout.id === "classic_bolt" ? "classic" : loadout.family;
    this.casings.forEach((c) => c.mesh.dispose());
    this.casings = [];
    // The distant optic needs a suitable near plane to retain depth precision
    // on a 24-bit mobile depth buffer (otherwise 1-km balloons self-intersect).
    this.scopeCamera.minZ = Math.max(0.1, level.distanceM * 0.04);
    this.bulbs = [];
    this.farmVehicles = [];
    this.atmosphere?.dispose();
    this.atmosphere = null;
    this.environment.dispose(false, false);
    const retained = new Set<any>([
      ...Object.values(this.textures),
      this.skyLight,
      ...Object.values(this.materials).flatMap(
        (m: any) => m.getActiveTextures?.() ?? [],
      ),
    ]);
    const released = new Set<any>();
    for (const m of this.levelMaterials) {
      for (const t of m.getActiveTextures?.() ?? [])
        if (!retained.has(t) && !released.has(t)) {
          t.dispose();
          released.add(t);
        }
      m.dispose();
    }
    this.levelMaterials = [];
    this.environment = new TransformNode("environment", this.scene);
    this.particles.forEach((p) => p.mesh.dispose());
    this.particles = [];
    this.buildingEnvironment = true;
    this.buildEnvironment(level);
    this.atmosphere = setupAtmosphere(this, level);
    this.buildingEnvironment = false;
    Object.values(this.guns).forEach((g) => g.setEnabled(false));
    this.gun = this.guns[loadout.family] || this.guns.airgun;
    if (this.gun) {
      this.gun.setEnabled(true);
      this.gun.scaling.setAll(0.7);
    }
    this.setPosition(this.positionMode);
    this.sun.position.set(15, 30, level.distanceM - 18);
    this.shadow.getShadowMap()!.renderList = [];
  }
  buildEnvironment(level: any) {
    const d = level.distanceM,
      indoor = level.id <= 2;
    this.sky?.setEnabled(level.id !== 1);
    this.scene.environmentIntensity = indoor ? 0.4 : 0.65;
    this.scene.clearColor = indoor
      ? new Color4(0.29, 0.24, 0.18, 1)
      : new Color4(0.65, 0.79, 0.86, 1);
    this.scene.fogDensity = indoor ? 0 : level.id >= 9 ? 0.00022 : 0.00032;
    this.sun.intensity = level.id === 2 ? 1.65 : indoor ? 1.3 : 1.25;
    this.sun.diffuse = C(level.id === 9 ? "#ffce98" : "#ffe1b1");
    if (level.mode === "paintball") {
      buildForestArena(this, level);
    } else if (level.id === 2) {
      buildOpenStable(this, level);
    } else if (indoor) {
      const w = 13;
      if (level.id === 1) {
        this.scatterHay(d);
        this.advertPoster(d);
      }
      for (let x = -w / 2; x < w / 2; x += 0.65) {
        this.box(
          "back-plank",
          [x, 2.1, d + 0.75],
          [0.64, 4.2, 0.14],
          x % 1 > 0.2 ? this.materials.wood : this.materials.darkWood,
        );
      }
      const floor = MeshBuilder.CreateGround(
        "weathered-floor",
        { width: w, height: d + 2 },
        this.scene,
      );
      floor.parent = this.environment;
      floor.position.set(0, 0, d / 2);
      floor.material = this.materials.floor;
      floor.receiveShadows = true;
      for (const t of [
        this.materials.floor.albedoTexture,
        this.materials.floor.bumpTexture,
        this.materials.floor.metallicTexture,
      ]) {
        t.uScale = w / 3;
        t.vScale = (d + 2) / 3;
      }
      this.box(
        "rear-crossbeam",
        [0, 3.45, d + 0.52],
        [13, 0.26, 0.3],
        this.materials.darkWood,
      );
      this.box(
        "target-backdrop",
        [0, 1.8, d + 0.6],
        [9.2, 3.05, 0.04],
        this.materials.darkWood,
      );
      for (const x of [-4.65, 4.65])
        this.box(
          "backdrop-gold-trim",
          [x, 1.8, d + 0.54],
          [0.045, 3.12, 0.035],
          this.materials.gold,
        );
      const sign = MeshBuilder.CreatePlane(
        "fairground-sign",
        { width: 3.25, height: 0.5 },
        this.scene,
      );
      sign.parent = this.environment;
      sign.position.set(0, 3.88, d + 0.46);
      const signTex = new DynamicTexture(
        "sign",
        { width: 1024, height: 160 },
        this.scene,
        false,
      );
      const sx = signTex.getContext() as CanvasRenderingContext2D;
      sx.fillStyle = "#334438";
      sx.fillRect(0, 0, 1024, 160);
      sx.strokeStyle = "#cbb27e";
      sx.lineWidth = 3;
      sx.strokeRect(8, 8, 1008, 144);
      sx.fillStyle = "#f2d79d";
      sx.textAlign = "center";
      sx.font = "bold 57px Onest";
      sx.fillText("QuRa  /  ДОБРЫЙ ТИР", 512, 100);
      signTex.update();
      const sm = new StandardMaterial("sign-mat", this.scene);
      sm.diffuseTexture = signTex;
      sm.emissiveColor = new Color3(0.25, 0.25, 0.25);
      sign.material = sm;
      this.levelMaterials.push(sm);
      for (const x of [-6.2, 6.2]) {
        this.box(
          "side-pillar",
          [x, 2.25, d - 1],
          [0.3, 4.5, 0.35],
          this.materials.darkWood,
        );
        this.box(
          "side-wall",
          [x, 1.4, d / 2],
          [0.15, 2.8, d],
          this.materials.wood,
        );
      }
      const awningZ = Math.min(6, d - 1);
      for (let x = -6.3; x <= 6; x += 0.65) {
        const fabric =
          Math.round(x / 0.65) % 2
            ? this.materials.clothCream
            : this.materials.clothRed;
        const a = MeshBuilder.CreateGround(
          "curved-canvas-awning",
          { width: 0.65, height: 2, subdivisions: 12, updatable: true },
          this.scene,
        );
        const p = a.getVerticesData("position")!;
        for (let i = 0; i < p.length; i += 3)
          p[i + 1] = -0.18 * Math.sin(((p[i + 2] + 1) * Math.PI) / 2);
        a.updateVerticesData("position", p);
        a.refreshBoundingInfo();
        a.parent = this.environment;
        a.position.set(x, 3.7, awningZ);
        a.material = fabric;
        (fabric as PBRMaterial).backFaceCulling = false;
        this.box(
          "awning-valance",
          [x, 3.48, awningZ - 1],
          [0.65, 0.4, 0.045],
          fabric,
        );
        const hem = MeshBuilder.CreateCylinder(
          "rounded-fabric-hem",
          { height: 0.65, diameter: 0.08, tessellation: 12 },
          this.scene,
        );
        hem.parent = this.environment;
        hem.position.set(x, 3.28, awningZ - 1);
        hem.rotation.z = Math.PI / 2;
        hem.material = fabric;
      }
      for (const x of [-3.5, 3.5]) {
        const light = new PointLight(
          "warm-fairground-lamp",
          new Vector3(x, 3.2, d - 0.6),
          this.scene,
        );
        light.parent = this.environment;
        light.diffuse = C("#ffd298");
        light.intensity = 7;
        light.range = 6;
        light.metadata = { twinkle: true, phase: x };
      }
      for (let x = -5.6; x < 6; x += 1.4) {
        const bulb = MeshBuilder.CreateSphere(
          "warm-bulb",
          { diameter: 0.12, segments: 8 },
          this.scene,
        );
        bulb.position.set(
          x,
          3.08 - Math.sin(((x + 5.6) / 11.2) * Math.PI) * 0.09,
          awningZ - 1.08,
        );
        bulb.parent = this.environment;
        const m = new StandardMaterial("bulb", this.scene);
        m.emissiveColor = C("#ffcb73");
        bulb.material = m;
        bulb.metadata = { phase: x * 0.75 };
        this.bulbs.push(bulb);
        this.levelMaterials.push(m);
      }
      const cable = MeshBuilder.CreateLines(
        "festoon-cable",
        {
          points: Array.from({ length: 33 }, (_, i) => {
            const x = -5.7 + (i * 11.4) / 32;
            return new Vector3(
              x,
              3.26 - Math.sin((i / 32) * Math.PI) * 0.09,
              awningZ - 1.08,
            );
          }),
        },
        this.scene,
      );
      cable.parent = this.environment;
      cable.color = C("#514433");
      this.box(
        "counter",
        [0, 0.52, 1.05],
        [13, 0.15, 0.7],
        this.materials.darkWood,
      );
      for (const x of [-5.2, 5.2]) {
        const barrel = MeshBuilder.CreateCylinder(
          "seed-barrel",
          {
            height: 0.8,
            diameterTop: 0.55,
            diameterBottom: 0.63,
            tessellation: 16,
          },
          this.scene,
        );
        barrel.parent = this.environment;
        barrel.position.set(x, 0.4, d - 1);
        barrel.material = this.materials.wood;
        for (const y of [0.15, 0.65]) {
          const band = MeshBuilder.CreateTorus(
            "barrel-band",
            { diameter: 0.6, thickness: 0.045, tessellation: 24 },
            this.scene,
          );
          band.parent = this.environment;
          band.position.set(x, y, d - 1);
          band.material = this.materials.metal;
        }
      }
    } else {
      const ground = MeshBuilder.CreateGround(
        "meadow",
        { width: 3200, height: 3600, subdivisions: 64 },
        this.scene,
      );
      ground.position.z = 1500;
      ground.material = this.photoMaterial(
        "meadow-scan",
        "ref-grass",
        640,
        720,
      );
      const fieldColors: number[] = [];
      const fieldPositions = ground.getVerticesData("position")!;
      for (let i = 0; i < fieldPositions.length; i += 3) {
        const x = fieldPositions[i],
          z = fieldPositions[i + 2] + 1500,
          t =
            0.9 +
            0.08 * Math.sin(x * 0.019 + z * 0.013) +
            0.035 * Math.cos(z * 0.033 - x * 0.007);
        fieldColors.push(t, 0.96 * t, 0.87 * t, 1);
      }
      ground.setVerticesData("color", fieldColors);
      ground.parent = this.environment;
      ground.receiveShadows = true;
      this.grassClumps(d);
      this.forestCards(d);
      this.box(
        "shooting-table",
        [0, 0.86, 2.4],
        [3, 0.12, 1.2],
        this.materials.darkWood,
      );
      for (const x of [-3.8, 3.8]) {
        this.box(
          "target-beam",
          [x, 0.16, d],
          [0.18, 0.32, 12],
          this.materials.darkWood,
        );
      }

      for (let x = -10; x <= 10; x += 2) {
        this.box(
          "fence-post",
          [x, 0.55, d + 3],
          [0.12, 1.1, 0.12],
          this.materials.darkWood,
        );
      }
      for (const y of [0.35, 0.75])
        this.box(
          "fence-rail",
          [0, y, d + 3],
          [23, 0.08, 0.07],
          this.materials.wood,
        );
      const pole = this.box(
        "windsock-pole",
        [-5, 1.7, d - 1],
        [0.06, 3.4, 0.06],
        this.materials.metal,
      );
      const sock = MeshBuilder.CreateCylinder(
        "windsock",
        {
          height: 1.1,
          diameterTop: 0.15,
          diameterBottom: 0.32,
          tessellation: 12,
        },
        this.scene,
      );
      sock.parent = this.environment;
      sock.position.set(-4.5, 3.1, d - 1);
      sock.rotation.z = -Math.PI / 2;
      sock.material = this.materials.red;
      sock.metadata = { windsock: true };
      pole.isPickable = false;

      if ([6, 8, 9].includes(level.id)) this.windmill(-18, d + 30);
      if (level.id === 9) {
        for (const x of [-3.8, 3.8])
          this.box(
            "terrace-pillar",
            [x, 2.6, 1.5],
            [0.3, 5.2, 0.3],
            this.materials.darkWood,
          );
        this.box(
          "terrace-roof",
          [0, 4.3, 1],
          [8.5, 0.24, 4],
          this.materials.wood,
        );
      }
    }
    this.detailRoot = dressLocation(this, level);
  }
  advertPoster(distance: number) {
    // A small paper poster on the inner right wall, outside the target backdrop.
    const w = 0.8,
      h = (w * 941) / 1672;
    const mount = new TransformNode("poultry-yard-side-wall-mount", this.scene);
    mount.parent = this.environment;
    mount.position.set(6.11, 1.95, distance - 0.4);
    mount.rotation.y = Math.PI / 2;
    const poster = MeshBuilder.CreatePlane(
      "poultry-yard-original-figma-poster",
      { width: w, height: h },
      this.scene,
    );
    poster.parent = mount;
    poster.isPickable = false;
    const m = new StandardMaterial("poultry-yard-poster-material", this.scene);
    m.diffuseTexture =
      this.textures["/assets/posters/poultry-yard-promo-figma.png"];
    m.diffuseColor = new Color3(0.62, 0.6, 0.55);
    m.emissiveColor = Color3.Black();
    m.specularColor = Color3.Black();
    poster.material = m;
    this.levelMaterials.push(m);
    for (const side of [-1, 1])
      this.box(
        "poster-oak-frame",
        [side * (w / 2 + 0.015), 0, -0.012],
        [0.03, h + 0.06, 0.025],
        this.materials.darkWood,
        mount,
      );
    for (const side of [-1, 1])
      this.box(
        "poster-oak-frame",
        [0, side * (h / 2 + 0.015), -0.012],
        [w + 0.06, 0.03, 0.025],
        this.materials.darkWood,
        mount,
      );
  }
  scatterHay(distance: number) {
    const mask = new DynamicTexture(
        "hay-patch-opacity",
        { width: 256, height: 256 },
        this.scene,
        false,
      ),
      mc = mask.getContext() as CanvasRenderingContext2D;
    mc.clearRect(0, 0, 256, 256);
    const gradient = mc.createRadialGradient(128, 128, 42, 128, 128, 126);
    gradient.addColorStop(0, "rgba(255,255,255,.98)");
    gradient.addColorStop(0.65, "rgba(255,255,255,.85)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    mc.fillStyle = gradient;
    mc.fillRect(0, 0, 256, 256);
    mask.update();
    mask.hasAlpha = true;
    const material = this.mat("loose-hay-beds", "#ffffff", 0, 1);
    const texture = this.textures["/assets/materials/dry-hay-v1.png"].clone();
    texture.uScale = 3.5;
    texture.vScale = 2.0;
    material.albedoTexture = texture;
    material.opacityTexture = mask;
    material.transparencyMode = 2;
    material.backFaceCulling = false;
    for (let i = 0; i < 7; i++) {
      const patch = MeshBuilder.CreateGround(
        "loose-hay-patch",
        { width: i < 5 ? 3.2 : 2.5, height: 2.2 },
        this.scene,
      );
      patch.parent = this.environment;
      patch.position.set(
        i < 5 ? (i - 2) * 2.3 : i % 2 ? -4.6 : 4.6,
        0.018,
        distance - (i < 5 ? 0.8 : 4.0),
      );
      patch.rotation.y = Math.sin(i * 2.4) * 0.18;
      patch.material = material;
      patch.receiveShadows = true;
      patch.isPickable = false;
    }
    const positions: number[] = [],
      indices: number[] = [],
      colors: number[] = [],
      normals: number[] = [];
    const rand = (i: number, n: number) => {
      const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 2300; i++) {
      let x = (rand(i, 1) - 0.5) * 11.8,
        z = 1.7 + rand(i, 2) * (distance - 0.9),
        lift = 0;
      if (i < 1200) {
        const side = i % 2 ? 1 : -1;
        x = side * (3.5 + rand(i, 3) * 2.2);
        z = distance - 1.8 + rand(i, 4) * 2;
        lift =
          Math.max(
            0,
            1 - Math.hypot(x - side * 4.5, z - (distance - 0.7)) / 1.5,
          ) * 0.1;
      }
      const angle = rand(i, 5) * Math.PI * 2,
        len = 0.11 + rand(i, 6) * 0.29,
        width = 0.003 + rand(i, 7) * 0.004,
        dx = Math.cos(angle),
        dz = Math.sin(angle),
        nx = (-dz * width) / 2,
        nz = (dx * width) / 2,
        b = positions.length / 3;
      for (let j = 0; j < 4; j++) {
        const p = j / 3,
          yy =
            0.012 + lift + Math.sin(p * Math.PI) * (0.003 + rand(i, 8) * 0.015),
          xx = x + dx * len * (p - 0.5),
          zz = z + dz * len * (p - 0.5);
        positions.push(xx + nx, yy, zz + nz, xx - nx, yy, zz - nz);
        const shade = 0.65 + rand(i, 9) * 0.35;
        for (let k = 0; k < 2; k++)
          colors.push(0.8 * shade, 0.59 * shade, 0.25 * shade, 1);
        if (j < 3) {
          const q = b + j * 2;
          indices.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        }
      }
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.normals = normals;
    data.colors = colors;
    const mesh = new Mesh("scattered-straw-and-hay", this.scene);
    data.applyToMesh(mesh);
    mesh.parent = this.environment;
    mesh.material = this.mat("dry-hay", "#ffffff", 0, 1);
    (mesh.material as PBRMaterial).backFaceCulling = false;
    mesh.receiveShadows = true;
    mesh.isPickable = false;
    // A few actual grains below the platforms make pecking have a visible subject.
    for (let i = 0; i < 42; i++) {
      const grain = MeshBuilder.CreateSphere(
        "scattered-seed",
        { diameter: 0.025, segments: 4 },
        this.scene,
      );
      grain.scaling.set(1.35, 0.45, 0.7);
      grain.position.set(
        (rand(i, 11) - 0.5) * 9,
        0.014,
        distance - 0.25 - rand(i, 12) * 1.5,
      );
      grain.parent = this.environment;
      grain.material = this.materials.gold;
      grain.isPickable = false;
    }
  }
  grassClumps(distance: number) {
    const positions: number[] = [],
      indices: number[] = [],
      colors: number[] = [],
      normals: number[] = [],
      uvs: number[] = [];
    for (let i = 0; i < 1600; i++) {
      const seed = (n: number) => {
        const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
        return x - Math.floor(x);
      };
      const x = (seed(1) - 0.5) * 32,
        z = seed(2) < 0.65 ? 2 + seed(3) * 40 : distance - 7 + seed(3) * 15;
      if (Math.abs(x) < 0.6 && z < 6) continue;
      const h = 0.19 + seed(4) * 0.22,
        w = h * 2,
        angle = seed(6) * 6.28;
      for (let side = 0; side < 2; side++) {
        const dx = (Math.cos(angle + (side * Math.PI) / 2) * w) / 2,
          dz = (Math.sin(angle + (side * Math.PI) / 2) * w) / 2,
          b = positions.length / 3;
        positions.push(
          x - dx,
          -0.025,
          z - dz,
          x + dx,
          -0.025,
          z + dz,
          x + dx,
          h,
          z + dz,
          x - dx,
          h,
          z - dz,
        );
        uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
        indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
        const shade = 0.78 + seed(7) * 0.22;
        for (let k = 0; k < 4; k++) colors.push(shade, shade, shade, 1);
      }
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.normals = normals;
    data.colors = colors;
    data.uvs = uvs;
    const mesh = new Mesh("meadow-flowers", this.scene);
    data.applyToMesh(mesh);
    mesh.parent = this.environment;
    const material = new StandardMaterial(
        "flowering-meadow-cutout",
        this.scene,
      ),
      tex = new Texture(
        assetUrl("/assets/foliage/meadow-flowers-v1.png"),
        this.scene,
        false,
        true,
      );
    tex.hasAlpha = true;
    tex.anisotropicFilteringLevel = 4;
    material.diffuseTexture = tex;
    material.useAlphaFromDiffuseTexture = true;
    material.transparencyMode = 1;
    material.alphaCutOff = 0.4;
    material.backFaceCulling = false;
    material.emissiveColor = new Color3(0.15, 0.15, 0.15);
    material.specularColor = Color3.Black();
    mesh.material = material;
    this.levelMaterials.push(material);
    mesh.receiveShadows = true;
    mesh.metadata = { detail: true };
  }
  forestCards(distance: number) {
    const positions: number[] = [],
      indices: number[] = [],
      uvs: number[] = [],
      normals: number[] = [];
    for (let i = 0; i < 28; i++) {
      const h = 4.8 + (i % 5) * 0.45,
        w = h * 0.72,
        x = (i - 13.5) * 3.8,
        z = distance + 45 + (i % 3) * 11,
        b = positions.length / 3;
      positions.push(
        x - w / 2,
        0,
        z,
        x + w / 2,
        0,
        z,
        x + w / 2,
        h,
        z,
        x - w / 2,
        h,
        z,
      );
      uvs.push(
        i % 2 ? 1 : 0,
        0,
        i % 2 ? 0 : 1,
        0,
        i % 2 ? 0 : 1,
        1,
        i % 2 ? 1 : 0,
        1,
      );
      indices.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    VertexData.ComputeNormals(positions, indices, normals);
    const data = new VertexData();
    data.positions = positions;
    data.indices = indices;
    data.normals = normals;
    data.uvs = uvs;
    const mesh = new Mesh("detailed-forest", this.scene);
    data.applyToMesh(mesh);
    mesh.parent = this.environment;
    const m = new StandardMaterial("oak-foliage", this.scene);
    m.diffuseTexture = this.textures["/assets/foliage/oak-v1.png"];
    m.diffuseTexture.hasAlpha = true;
    m.useAlphaFromDiffuseTexture = true;
    m.transparencyMode = 1;
    m.alphaCutOff = 0.45;
    m.backFaceCulling = false;
    m.emissiveColor = new Color3(0.2, 0.2, 0.2);
    m.specularColor = Color3.Black();
    mesh.material = m;
    this.levelMaterials.push(m);
  }
  windmill(x: number, z: number) {
    return makeDetailedWindmill(this, x, z);
  }
  setActors(targets: any[]) {
    this.shadow.getShadowMap()!.renderList = [];
    for (const a of this.actors) {
      a.rig.dispose();
      a.bird.material?.dispose();
      a.target.material?.dispose(false, true);
      a.halo.material?.dispose();
      a.root.dispose();
      a.station.dispose();
      a.targetRoot.dispose();
      a.halo.dispose();
    }
    this.actors = [];
    for (const t of targets) {
      const inst = this.stationContainer!.instantiateModelsToScene(
        (n) => t.id + "-" + n,
        false,
      );
      const station = new TransformNode(t.id + "-station", this.scene);
      for (const r of inst.rootNodes) r.parent = station;
      station.position.set(t.baseX, 0, this.level.distanceM + 0.15);
      const hinge =
        station
          .getChildTransformNodes()
          .find((n) => n.name.includes("platform_hinge")) || null;
      const root = new TransformNode(t.id + "-bird", this.scene);
      root.position.set(t.baseX, 1.47, this.level.distanceM - 0.12);
      const perchY = (FOOT_ANCHORS[t.code][0] / 760 - 0.5) * 1.62,
        cardY = (FOOT_ANCHORS[t.code][1] / 760 - 0.5) * 1.62;
      const bird = new Mesh(t.id + "-legacy-anchor", this.scene);
      bird.parent = root;
      bird.position.y = perchY;
      const m = new StandardMaterial(t.id + "-image", this.scene);
      m.diffuseTexture = this.textures[t.code + "-perch"];
      m.useAlphaFromDiffuseTexture = true;
      m.backFaceCulling = false;
      m.emissiveColor = new Color3(0.45, 0.45, 0.45);
      m.specularColor = Color3.Black();
      m.transparencyMode = 2;
      bird.material = m;
      bird.alphaIndex = 2;
      const rig = new CharacterRig(
        this.scene,
        root,
        t.code,
        this.rigRecipes[t.code],
        this.textures,
      );
      bird.setEnabled(false);
      const targetRoot = new TransformNode(t.id + "-disk-root", this.scene);
      targetRoot.position.set(t.baseX, 0.88, this.level.distanceM);
      const disk = MeshBuilder.CreateDisc(
        t.id + "-bullseye",
        {
          radius: this.level.targetDiameterM / 2,
          tessellation: 48,
          sideOrientation: Mesh.DOUBLESIDE,
        },
        this.scene,
      );
      disk.parent = targetRoot;
      const texture = new DynamicTexture(
        t.id + "-target-texture",
        { width: 256, height: 256 },
        this.scene,
        false,
      );
      const ctx = texture.getContext();
      for (const [r, c] of [
        [128, "#e9dfbb"],
        [116, "#bd4d3a"],
        [93, "#f8efdb"],
        [68, "#bd4d3a"],
        [40, "#f8efdb"],
        [22, "#ba4c39"],
      ] as [number, string][]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(128, 128, r, 0, Math.PI * 2);
        ctx.fill();
      }
      texture.update();
      const dm = new StandardMaterial(t.id + "-target-material", this.scene);
      dm.diffuseTexture = texture;
      dm.emissiveColor = new Color3(0.32, 0.32, 0.32);
      dm.specularColor = new Color3(0.15, 0.15, 0.15);
      disk.material = dm;
      const rim = MeshBuilder.CreateTorus(
        t.id + "-brass-ring",
        {
          diameter: this.level.targetDiameterM + 0.025,
          thickness: 0.024,
          tessellation: 40,
        },
        this.scene,
      );
      rim.rotation.x = Math.PI / 2;
      rim.parent = targetRoot;
      rim.position.z = 0.012;
      rim.material = this.materials.gold;
      const chain = MeshBuilder.CreateCylinder(
        t.id + "-chain",
        { height: 0.27, diameter: 0.018, tessellation: 6 },
        this.scene,
      );
      chain.parent = targetRoot;
      chain.position.y = this.level.targetDiameterM / 2 + 0.12;
      chain.material = this.materials.metal;
      if (this.level.mode === "balloons") {
        station.setEnabled(false);
        disk.setEnabled(false);
        rim.setEnabled(false);
        chain.setEnabled(false);
        root.position.y = 0.03;
        const balloon = MeshBuilder.CreateSphere(
          t.id + "-balloon",
          { diameter: this.level.targetDiameterM, segments: 24 },
          this.scene,
        );
        balloon.scaling.y = 1.18;
        balloon.parent = targetRoot;
        const bm = this.mat(
          t.id + "-latex",
          (
            {
              ryaba: "#e7b64b",
              fool: "#6dba80",
              professor: "#6bbdd4",
              fighter: "#e37d61",
              glamour: "#dd8bb8",
            } as any
          )[t.code],
          0,
          0.24,
        );
        bm.clearCoat.isEnabled = true;
        bm.clearCoat.intensity = 0.7;
        balloon.material = bm;
        const knot = MeshBuilder.CreateCylinder(
          t.id + "-balloon-knot",
          {
            diameterTop: 0.025,
            diameterBottom: 0.09,
            height: 0.09,
            tessellation: 12,
          },
          this.scene,
        );
        knot.parent = targetRoot;
        knot.position.y = -this.level.targetDiameterM * 0.61;
        knot.material = bm;
        const string = MeshBuilder.CreateCylinder(
          t.id + "-balloon-string",
          { diameter: 0.009, height: 1, tessellation: 4 },
          this.scene,
        );
        string.parent = targetRoot;
        string.material = this.materials.cream;
        string.metadata = { string: true };
      }
      if (this.level.mode === "paintball") {
        station.setEnabled(false);
        disk.setEnabled(false);
        rim.setEnabled(false);
        chain.setEnabled(false);
        this.equipPaintballRig(root, t.code);
        const glint = MeshBuilder.CreatePlane(
          t.id + "-optic-glint",
          { size: 0.22 },
          this.scene,
        );
        glint.parent = targetRoot;
        glint.position.set(0.22, 0.37, -0.24);
        glint.billboardMode = Mesh.BILLBOARDMODE_ALL;
        glint.material = this.glintMaterial();
        glint.metadata = { opticGlint: true };
        glint.setEnabled(false);
      }
      if (this.level.mode !== "paintball") {
        const surprise = new TransformNode(
          t.id + "-surprise-marker",
          this.scene,
        );
        surprise.parent = root;
        surprise.position.set(0.47, 0.7, -0.16);
        surprise.metadata = { counterMarker: true };
        this.box(
          "counter-marker-receiver",
          [0, 0, 0],
          [0.12, 0.1, 0.24],
          this.materials.metal,
          surprise,
        );
        this.box(
          "counter-marker-grip",
          [0, -0.08, 0.07],
          [0.055, 0.15, 0.07],
          this.materials.darkWood,
          surprise,
        );
        const barrel = MeshBuilder.CreateCylinder(
          "counter-marker-barrel",
          { height: 0.3, diameter: 0.032, tessellation: 10 },
          this.scene,
        );
        barrel.parent = surprise;
        barrel.rotation.x = Math.PI / 2;
        barrel.position.z = -0.22;
        barrel.material = this.materials.metal;
        const optic = MeshBuilder.CreateCylinder(
          "counter-marker-red-optic",
          { height: 0.12, diameter: 0.065, tessellation: 10 },
          this.scene,
        );
        optic.parent = surprise;
        optic.rotation.x = Math.PI / 2;
        optic.position.set(0, 0.08, -0.02);
        optic.material = this.materials.green;
        surprise.setEnabled(false);
      }
      const halo =
        t.code === "professor"
          ? this.vortex(t.id)
          : MeshBuilder.CreateTorus(
              t.id + "-ability-halo",
              { diameter: 1.9, thickness: 0.012, tessellation: 48 },
              this.scene,
            );
      if (t.code !== "professor") {
        halo.rotation.x = Math.PI / 2;
        const hm = new StandardMaterial("halo", this.scene);
        hm.emissiveColor = C("#f8aad6");
        hm.alpha = 0.3;
        halo.material = hm;
      }
      halo.position.set(t.baseX, 1.3, this.level.distanceM - 0.48);
      halo.setEnabled(false);
      for (const mesh of station.getChildMeshes())
        this.shadow.addShadowCaster(mesh);
      for (const mesh of rig.meshes) if (!mesh.metadata?.detail) this.shadow.addShadowCaster(mesh);
      this.actors.push({
        id: t.id,
        code: t.code,
        root,
        bird,
        rig,
        station,
        hinge,
        target: disk,
        targetRoot,
        halo,
        card: this.textures[t.code + "-card"],
        perch: this.textures[t.code + "-perch"],
        groundX: t.baseX,
        perchY,
        cardY,
        landed: false,
        lastCluck: -20,
      });
    }
  }
  private glintMaterial() {
    const existing = this.scene.getMaterialByName(
      "paintball-optic-glint",
    ) as StandardMaterial;
    if (existing) return existing;
    const texture = new DynamicTexture(
        "optic-starburst",
        { width: 128, height: 128 },
        this.scene,
        false,
      ),
      ctx = texture.getContext() as CanvasRenderingContext2D,
      g = ctx.createRadialGradient(64, 64, 0, 64, 64, 60);
    g.addColorStop(0, "rgba(255,255,230,1)");
    g.addColorStop(0.12, "rgba(255,234,167,.95)");
    g.addColorStop(0.4, "rgba(255,224,145,.12)");
    g.addColorStop(1, "rgba(255,224,145,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(255,251,220,.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, 64);
    ctx.lineTo(122, 64);
    ctx.moveTo(64, 6);
    ctx.lineTo(64, 122);
    ctx.stroke();
    texture.update();
    texture.hasAlpha = true;
    const mat = new StandardMaterial("paintball-optic-glint", this.scene);
    mat.diffuseTexture = texture;
    mat.useAlphaFromDiffuseTexture = true;
    mat.emissiveColor = Color3.White();
    mat.disableLighting = true;
    mat.backFaceCulling = false;
    mat.transparencyMode = 2;
    return mat;
  }
  private equipPaintballRig(root: TransformNode, code: string) {
    const palette: any = {
      ryaba: "#7a7f4b",
      fool: "#557959",
      professor: "#537684",
      fighter: "#685c46",
      glamour: "#866678",
    };
    const armor =
        (this.scene.getMaterialByName(
          code + "-paintball-armour",
        ) as PBRMaterial) ||
        this.mat(
          code + "-paintball-armour",
          palette[code] ?? "#68764b",
          0,
          0.9,
        ),
      visor =
        (this.scene.getMaterialByName(code + "-smoke-visor") as PBRMaterial) ||
        this.mat(code + "-smoke-visor", "#263a3f", 0.4, 0.22),
      trim = this.materials.metal;
    armor.albedoColor = C(palette[code] ?? "#68764b").toLinearSpace();
    const vest = MeshBuilder.CreateSphere(
      code + "-padded-vest",
      { diameter: 0.65, segments: 16 },
      this.scene,
    );
    vest.parent = root;
    vest.position.set(0.12, 0.72, -0.075);
    vest.scaling.set(1.02, 0.92, 0.16);
    vest.material = armor;
    for (const x of [-0.11, 0.16]) {
      const pouch = MeshBuilder.CreateBox(
        code + "-vest-pouch",
        { width: 0.17, height: 0.19, depth: 0.065 },
        this.scene,
      );
      pouch.parent = root;
      pouch.position.set(x, 0.62, -0.13);
      pouch.material = armor;
    }
    const helmet = MeshBuilder.CreateSphere(
      code + "-protective-helmet",
      { diameter: 0.39, segments: 16 },
      this.scene,
    );
    helmet.parent = root;
    helmet.position.set(0.18, 1.09, -0.02);
    helmet.scaling.set(1.08, 0.72, 0.44);
    helmet.material = armor;
    const mask = MeshBuilder.CreateBox(
      code + "-safety-goggles",
      { width: 0.3, height: 0.1, depth: 0.035 },
      this.scene,
    );
    mask.parent = root;
    mask.position.set(0.22, 1.09, -0.12);
    mask.material = visor;
    const marker = MeshBuilder.CreateCylinder(
      code + "-paintball-marker",
      { height: 0.48, diameter: 0.032, tessellation: 12 },
      this.scene,
    );
    marker.parent = root;
    marker.position.set(0.48, 0.72, -0.17);
    marker.rotation.z = Math.PI / 2;
    marker.material = trim;
    const hopper = MeshBuilder.CreateSphere(
      code + "-paintball-hopper",
      { diameter: 0.17, segments: 12 },
      this.scene,
    );
    hopper.parent = root;
    hopper.position.set(0.4, 0.84, -0.15);
    hopper.scaling.set(1.5, 0.75, 0.7);
    hopper.material = armor;
    const grip = MeshBuilder.CreateBox(
      code + "-marker-grip",
      { width: 0.045, height: 0.14, depth: 0.06 },
      this.scene,
    );
    grip.parent = root;
    grip.position.set(0.38, 0.65, -0.16);
    grip.rotation.z = 0.2;
    grip.material = trim;
    const optic = MeshBuilder.CreateCylinder(
      code + "-marker-optic",
      { height: 0.13, diameter: 0.065, tessellation: 12 },
      this.scene,
    );
    optic.parent = root;
    optic.position.set(0.49, 0.79, -0.19);
    optic.rotation.z = Math.PI / 2;
    optic.material = visor;
  }
  vortex(id: string) {
    Effect.ShadersStore.ksFieldVertexShader =
      Effect.ShadersStore.ksLensVertexShader;
    Effect.ShadersStore.ksFieldFragmentShader = `precision highp float;varying vec2 vUV;uniform float time;void main(){vec2 p=(vUV-.5)*2.0;float r=length(p);if(r>1.0)discard;float a=atan(p.y,p.x);float edge=exp(-pow((r-.77)*30.0,2.0));float flow=pow(max(0.0,sin(a*5.0+r*19.0-time*3.2)),18.0);float swirl=flow*smoothstep(.12,.4,r)*(1.0-smoothstep(.72,1.0,r));float grid=pow(max(0.0,sin(a*13.0-r*12.0+time)),45.0)*exp(-pow((r-.76)*8.0,2.0));float opacity=edge*.55+swirl*.34+grid*.5;vec3 col=mix(vec3(.3,.78,.83),vec3(1.0,.79,.36),.5+.5*sin(a*2.0+time));gl_FragColor=vec4(col,opacity);}`;
    const mat = new ShaderMaterial(
      id + "-field",
      this.scene,
      { vertex: "ksField", fragment: "ksField" },
      {
        attributes: ["position", "uv"],
        uniforms: ["worldViewProjection", "time"],
        needAlphaBlending: true,
      },
    );
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mat.setFloat("time", 0);
    const mesh = MeshBuilder.CreatePlane(
      id + "-gravity-volume",
      { size: 2.05, sideOrientation: Mesh.DOUBLESIDE },
      this.scene,
    );
    mesh.material = mat;
    mesh.alphaIndex = 1;
    return mesh;
  }
  setPosition(mode: "balanced" | "stable" | "high") {
    this.positionMode = ["balanced", "stable", "high"].includes(mode)
      ? mode
      : "balanced";
    const p =
      this.positionMode === "stable"
        ? [-0.55, 1.22, -0.15]
        : this.positionMode === "high"
          ? [0.55, 2.0, 0]
          : [0, 1.5, 0];
    this.positionOrigin.set(p[0], p[1], p[2]);
    this.camera.position.copyFrom(this.positionOrigin);
    this.camera.fov =
      ((this.positionMode === "stable"
        ? 44
        : this.positionMode === "high"
          ? 54
          : 50) *
        Math.PI) /
      180;
    if (this.level) {
      const t = this.core?.targets.find((a: any) => !a.solved);
      if (t) this.aimAt(t.id);
      else {
        this.yaw = Math.atan2(-p[0], this.level.distanceM - p[2]);
        this.pitch = Math.atan2(0.88 - p[1], this.level.distanceM - p[2]);
      }
    }
  }
  /** Cosmetic finishes are isolated material clones; physics and loadouts stay intact. */
  applyCosmetic(finish: string | null) {
    this.cosmeticFinish = [
      "finish-brass",
      "finish-forest",
      "engraving",
    ].includes(finish ?? "")
      ? finish
      : null;
    for (const gun of Object.values(this.guns)) {
      for (const mesh of gun.getChildMeshes() as Mesh[]) {
        if (mesh.metadata?.engravingBadge) continue;
        if (!this.weaponOriginalMaterials.has(mesh))
          this.weaponOriginalMaterials.set(mesh, mesh.material);
        const original = this.weaponOriginalMaterials.get(mesh);
        mesh.material = original;
        if (
          !(original instanceof PBRMaterial) ||
          !this.cosmeticFinish ||
          this.cosmeticFinish === "engraving" ||
          /glass|lens|optic.glass/i.test(original.name)
        )
          continue;
        const steel =
          (original.metallic ?? 0) > 0.35 ||
          /steel|metal|receiver|barrel/i.test(original.name);
        if (!steel) continue;
        const key = original.uniqueId + ":" + this.cosmeticFinish;
        let material = this.weaponFinishMaterials.get(key);
        if (!material) {
          material = original.clone("cosmetic-" + key)!;
          if (this.cosmeticFinish === "finish-brass") {
            material.albedoColor = C("#ba9757").toLinearSpace();
            material.metallic = 0.82;
            material.roughness = 0.3;
          } else {
            material.albedoColor = C("#819478").toLinearSpace();
            material.albedoTexture = this.forestFinishTexture();
            material.metallic = 0.2;
            material.roughness = 0.82;
          }
          this.weaponFinishMaterials.set(key, material);
        }
        mesh.material = material;
      }
      let badge = gun.getChildMeshes().find((m) => m.metadata?.engravingBadge);
      if (!badge && this.cosmeticFinish === "engraving") {
        badge = MeshBuilder.CreatePlane(
          "QuRa-personal-engraving",
          { width: 0.17, height: 0.05 },
          this.weaponScene,
        );
        badge.parent = gun;
        badge.position.set(0.03, 0.04, -0.035);
        badge.metadata = { engravingBadge: true };
        badge.isPickable = false;
        const texture = new DynamicTexture(
            "QuRa-engraved-type",
            { width: 768, height: 224 },
            this.weaponScene,
            false,
          ),
          c = texture.getContext() as CanvasRenderingContext2D;
        c.fillStyle = "#31372f";
        c.fillRect(0, 0, 768, 224);
        c.strokeStyle = "#cbb36e";
        c.lineWidth = 7;
        c.strokeRect(12, 12, 744, 200);
        c.fillStyle = "#e3cf90";
        c.font = "bold 92px Onest";
        c.textAlign = "center";
        c.fillText("QuRa", 384, 115);
        c.font = "31px Onest";
        c.fillText("PRECISION · PERSONAL EDITION", 384, 177);
        texture.update();
        const mat = new PBRMaterial(
          "engraved-steel-and-gold",
          this.weaponScene,
        );
        mat.albedoTexture = texture;
        mat.metallic = 0.6;
        mat.roughness = 0.45;
        mat.emissiveColor = new Color3(0.13, 0.12, 0.08);
        badge.material = mat;
      }
      badge?.setEnabled(this.cosmeticFinish === "engraving");
    }
  }
  private forestFinishTexture() {
    if (this.finishTexture) return this.finishTexture;
    const texture = new DynamicTexture(
        "original-forest-ceramic-pattern",
        { width: 512, height: 512 },
        this.weaponScene,
        false,
      ),
      c = texture.getContext() as CanvasRenderingContext2D;
    c.fillStyle = "#76866a";
    c.fillRect(0, 0, 512, 512);
    const colors = ["#495b43", "#98a183", "#4e5143", "#9c9475"];
    for (let i = 0; i < 80; i++) {
      const x = ((((Math.sin(i * 12.7) * 43758) % 1) + 1) % 1) * 512,
        y = ((((Math.sin(i * 5.31 + 2) * 7391) % 1) + 1) % 1) * 512;
      c.save();
      c.translate(x, y);
      c.rotate(i * 2.39);
      c.fillStyle = colors[i % 4];
      c.beginPath();
      c.ellipse(0, 0, 35 + (i % 6) * 12, 12 + (i % 3) * 7, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    texture.update();
    texture.uScale = 2;
    texture.vScale = 2;
    this.finishTexture = texture;
    return texture;
  }
  setAds(value: boolean) {
    this.cancelBulletCam();
    this.clampAim();
    if (value && !this.ads && this.level?.mode !== "paintball") this.resetZoomForADS();
    this.ads = value ? 1 : 0;
    if (value) this.displayMagnification = this.magnification;
    this.resize();
  }
  get minZoom() { return this.core?.loadout?.optic === "reflex" ? 1 : Math.min(2, this.core?.loadout?.maxMagnification ?? 2); }
  get maxZoom() { return this.core?.loadout?.maxMagnification ?? 1; }
  resetZoomForADS() {
    this.magnification = this.minZoom;
    this.displayMagnification = this.minZoom;
  }
  setZoom(value: number) {
    const loadout = this.core?.loadout;
    if (!loadout) return;
    this.magnification = clamp(
      value,
      this.minZoom,
      loadout.maxMagnification,
    );
    if (this.level?.mode === "paintball") {
      this.opticMemory[loadout.id] = this.magnification;
      try { localStorage.setItem("ks-optics-v1", JSON.stringify(this.opticMemory)); } catch {}
    }
  }
  zoomBy(factor: number) {
    this.setZoom(this.magnification * factor);
  }
  /** Visible hold marks, in lens-normalized coordinates. Never steers the weapon. */
  ballisticGuide() {
    const b = this.core?.ballistics?.();
    if (!b) return null;
    const scale = 1 / (2 * Math.tan(this.scopeCamera.fov / 2));
    return {
      ...b,
      x: clamp(0.5 + ((b.holdMilX ?? 0) / 1000) * scale, 0.04, 0.96),
      y: clamp(0.5 - ((b.holdMilY ?? 0) / 1000) * scale, 0.04, 0.96),
      visible: this.ads && !this.cinematic,
    };
  }
  cancelBulletCam() {
    this.replay = null;
    this.trail?.dispose();
    this.trail = null;
    this.bullet?.setEnabled(false);
    this.paintCapsule?.setEnabled(false);
    this.flightGun?.setEnabled(false);
    this.flightMuzzle?.setEnabled(false);
    for (const mesh of this.flightMarkers) mesh.dispose();
    this.flightMarkers = [];
    if (this.scene) this.scene.activeCamera = this.camera;
  }
  get flightTelemetry() {
    const r = this.replay;
    if (!r) return null;
    const f = Math.min(1, r.shot.time / r.shot.duration), d = r.shot.debrief;
    return {
      phase: !r.shot.resolved ? (r.age < 0.32 ? "muzzle" : "flight") : r.shot.result?.kind === "miss" ? "miss" : "impact",
      progress: f, distanceM: Math.max(0, r.shot.point.z - r.shot.origin.z),
      outcome: r.shot.result?.kind ?? null,
      offsetX: d?.offsetX ?? null, offsetY: d?.offsetY ?? null,
      correctionX: d?.correctionX ?? null, correctionY: d?.correctionY ?? null, gapM: d?.gapM ?? null,
    };
  }
  private cinematicDelta(dt: number) {
    const r = this.replay;
    if (!r) return dt;
    if (this.core.paused || r.shot.resolved) return 0;
    return dt * r.shot.duration / r.duration;
  }
  private rememberShot() {
    const r = this.replay;
    if (!r) return;
    if (!this.core.shot && !r.shot.resolved) { this.cancelBulletCam(); return; }
    if (r.shot.resolved && !r.resolved) {
      r.resolved = true;
      r.targetId = r.shot.result?.kind === "target" ? r.shot.result.targetId : null;
      r.resultAge = 0;
      this.makeFlightMarkers(r.shot);
    }
  }
  private makeFlightGun(shot: any) {
    if (!this.gun) return;
    if (this.flightGun?.metadata?.family !== this.weaponProfile) {
      this.flightGun?.dispose(false, false);
      this.flightGun = new TransformNode("muzzle-camera-real-weapon", this.scene);
      this.flightGun.metadata = {family: this.weaponProfile};
      this.flightGunParts = [];
      let frontZ = -Infinity, frontPoints: Vector3[] = [];
      this.gun.computeWorldMatrix(true);
      const inv = Matrix.Invert(this.gun.getWorldMatrix());
      for (const source of this.gun.getChildMeshes()) {
        if (!(source instanceof Mesh) || !source.geometry || !source.isEnabled()) continue;
        source.computeWorldMatrix(true);
        const mesh = new Mesh("flight-" + source.name, this.scene);
        const data = VertexData.ExtractFromMesh(source);
        data.transform(source.getWorldMatrix().multiply(inv));
        const vertices = data.positions;
        if (vertices) for (let i=0;i<vertices.length;i+=3) {
          const z=vertices[i+2];
          if (z>frontZ+0.001) {frontZ=z;frontPoints=[];}
          if (Math.abs(z-frontZ)<=0.001) frontPoints.push(new Vector3(vertices[i],vertices[i+1],z));
        }
        data.applyToMesh(mesh);
        mesh.parent = this.flightGun;
        mesh.isPickable = false;
        const original = source.material as PBRMaterial;
        if (original instanceof PBRMaterial) {
          const name = "flight-physical-" + original.uniqueId;
          let material = this.scene.getMaterialByName(name) as PBRMaterial;
          if (!material) {
            material = new PBRMaterial(name, this.scene);
            material.albedoColor = original.albedoColor.clone();
            material.albedoTexture = original.albedoTexture;
            material.bumpTexture = original.bumpTexture;
            material.metallicTexture = original.metallicTexture;
            material.useRoughnessFromMetallicTextureGreen = original.useRoughnessFromMetallicTextureGreen;
            material.useMetallnessFromMetallicTextureBlue = original.useMetallnessFromMetallicTextureBlue;
            material.useRoughnessFromMetallicTextureAlpha = original.useRoughnessFromMetallicTextureAlpha;
            material.metallic = original.metallic;
            material.roughness = original.roughness;
            material.environmentIntensity = 0.85;
          }
          mesh.material = material;
        }
        this.flightGunParts.push({mesh,source});
      }
      if (frontPoints.length) {
        const center = frontPoints.reduce((a,p)=>a.addInPlace(p),Vector3.Zero()).scale(1/frontPoints.length);
        this.flightGun.metadata.localMuzzle = center;
      }
    }
    const direction = new Vector3(shot.direction.x,shot.direction.y,shot.direction.z).normalize();
    const rotation = Quaternion.FromUnitVectorsToRef(Vector3.Forward(),direction,new Quaternion());
    this.flightGun!.rotationQuaternion = rotation;
    this.flightGun!.scaling.setAll(0.7);
    const local = this.flightGun!.metadata.localMuzzle ?? new Vector3(0,0.105, this.weaponProfile === "paintball" ? 0.56 : 0.78);
    const rotationMatrix = Matrix.Identity(); rotation.toRotationMatrix(rotationMatrix);
    const offset = Vector3.TransformNormal(local.scale(0.7), rotationMatrix);
    this.flightGun!.position.set(shot.origin.x-offset.x,shot.origin.y-offset.y,shot.origin.z-offset.z);
    this.flightGun!.setEnabled(true);
    if (!this.flightMuzzle) {
      this.flightMuzzle = MeshBuilder.CreateSphere("muzzle-pressure-puff", {diameter:0.065,segments:12}, this.scene);
      const mat = new StandardMaterial("brief-muzzle-gas",this.scene);
      mat.diffuseColor = C("#d2c9b9"); mat.emissiveColor = C("#29251d"); mat.alpha = 0.025;
      this.flightMuzzle.material = mat; this.flightMuzzle.isPickable = false;
    }
    this.flightMuzzle.position.set(shot.origin.x,shot.origin.y,shot.origin.z);
    this.flightMuzzle.setEnabled(true);
  }
  private makeFlightMarkers(shot: any) {
    const p = shot.point, d = shot.debrief;
    const color = shot.result?.kind === "target" ? C("#b9ebbd") : C("#edb568");
    const radius = Math.max(0.045, Math.min(0.18,this.level.targetDiameterM * 0.15));
    const mark = MeshBuilder.CreateTorus("actual-projectile-crossing", {diameter: radius*2, thickness:0.006,tessellation:40},this.scene);
    mark.rotation.x = Math.PI/2;
    mark.position.set(p.x,p.y,p.z-0.045);
    const materialName="actual-crossing-marker-"+(shot.result?.kind === "target" ? "hit" : "miss");
    let mat=this.scene.getMaterialByName(materialName) as StandardMaterial;
    if(!mat){mat = new StandardMaterial(materialName,this.scene);mat.diffuseColor = color; mat.emissiveColor = color.scale(0.5); mat.disableLighting=true;}
    mark.material=mat; mark.isPickable=false;
    this.flightMarkers.push(mark);
    if (shot.result?.kind === "miss" && d) {
      const link = MeshBuilder.CreateLines("miss-offset-measure",{points:[new Vector3(d.targetX,d.targetY,p.z-0.06),new Vector3(p.x,p.y,p.z-0.06)]},this.scene);
      link.color=color;link.alpha=0.75;link.isPickable=false;
      this.flightMarkers.push(link);
    }
  }
  private renderBulletCam(dt: number) {
    const r = this.replay;
    if (!r) return;
    if (this.core.paused) { this.scene.activeCamera=this.cinematicCamera; return; }
    r.age += dt;
    if (r.resolved) r.resultAge += dt;
    const fraction = Math.min(1, r.shot.time/r.shot.duration);
    const extra = r.resolved && r.shot.result.kind === "miss" ? Math.min(1, r.resultAge/0.55) * Math.min(this.level.id<=2 ? 0.65 : 18, this.level.distanceM*0.08)/this.level.distanceM : 0;
    const point = shotPointAt(r.shot,fraction+extra), forward = shotPointAt(r.shot,fraction+extra+0.001);
    const p = new Vector3(point.x,Math.max(0.025,point.y),point.z);
    const direction = new Vector3(forward.x-point.x,forward.y-point.y,forward.z-point.z).normalize();
    const right = Vector3.Cross(Vector3.Up(),direction).normalize();
    const launch = Math.min(1,r.age/0.35);
    const cameraPos = p.subtract(direction.scale(0.30+launch*0.20)).add(right.scale(0.14+launch*0.04)).add(new Vector3(0,0.07+launch*0.02,0));
    if (r.resolved) {
      const d = r.shot.debrief, end = r.shot.point;
      const center = d && r.shot.result.kind === "miss" ? new Vector3((end.x+d.targetX)/2,(end.y+d.targetY)/2,end.z) : new Vector3(end.x,end.y,end.z);
      const span = d ? Math.min(5,d.gapM) : 0;
      const diagnostic = center.subtract(direction.scale(1.35+span*1.35)).add(right.scale(0.4)).add(new Vector3(0,0.18,0));
      const blend = Math.min(1,r.resultAge/0.45); const eased=blend*blend*(3-2*blend);
      this.cinematicCamera.position.copyFrom(Vector3.Lerp(cameraPos,diagnostic,eased));
      this.cinematicCamera.setTarget(Vector3.Lerp(p.add(direction.scale(0.3)),center,eased));
    } else {
      this.cinematicCamera.position.copyFrom(cameraPos);
      this.cinematicCamera.setTarget(p.add(direction.scale(0.22)));
    }
    const projectile=this.level.mode === "paintball" ? this.paintCapsule : this.bullet;
    this.bullet.setEnabled(projectile===this.bullet);
    this.paintCapsule.setEnabled(projectile===this.paintCapsule);
    projectile.position.copyFrom(p);
    projectile.scaling.setAll(1);
    projectile.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(),direction,new Quaternion()).multiply(Quaternion.RotationAxis(Vector3.Up(),r.age*45));
    if (r.resolved && r.shot.result.kind !== "miss") projectile.setEnabled(false);
    this.flightGun?.setEnabled(r.age<0.7);
    if (this.flightMuzzle) {
      this.flightMuzzle.setEnabled(r.age<0.12);
      this.flightMuzzle.scaling.setAll(1+r.age*4);
      this.flightMuzzle.visibility=Math.max(0,1-r.age/0.12);
    }
    const tail = Array.from({ length: 16 }, (_, i) => {
      const f = Math.max(0,fraction+extra-(1-i/15)*Math.min(1.3/this.level.distanceM,fraction+extra));
      const a = shotPointAt(r.shot,f); return new Vector3(a.x,a.y,a.z);
    });
    this.trail = MeshBuilder.CreateLines(
      "bullet-vapour-trail",
      { points: tail, updatable: true, instance: this.trail ?? undefined },
      this.scene,
    );
    this.trail.color =
      this.level.mode === "paintball" ? C("#aad5a2") : C("#c9c6b8");
    this.trail.alpha = this.low ? 0 : 0.23;
    this.trail.isPickable = false;
    if (r.resolved && !r.impact) {
      r.impact = true;
      if (r.targetId) this.impactBurst(r.targetId);
      this.onReaction?.("cinematic-impact");
    }
    this.scene.activeCamera = this.cinematicCamera;
    if (r.resolved && r.resultAge >= (r.shot.result.kind === "miss" ? 1.65 : 1.0)) this.cancelBulletCam();
  }
  resize() {
    if (this.glContext.isContextLost()) return;
    this.engine.resize();
    const w = this.engine.getRenderWidth(),
      h = this.engine.getRenderHeight();
    this.diameter = Math.min(h * 0.76, w * 0.46);
    const camera = this.overlay.activeCamera as FreeCamera;
    camera.orthoLeft = -w / 2;
    camera.orthoRight = w / 2;
    camera.orthoTop = h / 2;
    camera.orthoBottom = -h / 2;
    this.lens.scaling.set(this.diameter, this.diameter, 1);
    this.lens.position.set(0, 0, 0);
    const cssH = this.canvas.clientHeight,
      cssW = this.canvas.clientWidth;
    document.documentElement.style.setProperty(
      "--lens",
      `${Math.min(cssH * 0.76, cssW * 0.46)}px`,
    );
    const pixels =
      Math.ceil(
        (Math.min(cssH * 0.76, cssW * 0.46) * Math.min(devicePixelRatio, 2)) /
          256,
      ) * 256;
    const resolution = clamp(pixels, 512, this.low ? 768 : 1536);
    if (this.scope.getSize().width !== resolution)
      this.replaceScopeTarget(resolution);
  }
  direction() {
    return new Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }
  clampAim() {
    if (!this.level || !this.core?.targets.length) return;
    const d = this.level.distanceM - this.camera.position.z,
      cameraX = this.camera.position.x,
      extra = this.level.mode === "balloons" ? 7 : 2.5;
    const xs = this.core.targets.map((t: any) => t.baseX),
      lo = Math.min(...xs) - extra,
      hi = Math.max(...xs) + extra;
    const indoor = this.level.id <= 2;
    this.yaw = clamp(
      this.yaw,
      Math.atan2(
        (indoor ? Math.min(-1.2, Math.min(...xs) - 1.2) : Math.min(-6, lo)) -
          cameraX,
        d,
      ),
      Math.atan2(
        (indoor ? Math.max(1.2, Math.max(...xs) + 1.2) : Math.max(6, hi)) -
          cameraX,
        d,
      ),
    );
    this.pitch = clamp(
      this.pitch,
      Math.atan2(-0.25 - this.camera.position.y, d),
      Math.atan2(4.4 - this.camera.position.y, d),
    );
  }
  overview() {
    const targets = this.core.targets.filter(
      (t: any) => !t.solved && !t.penaltyUntil,
    );
    if (!targets.length) return;
    const distance = this.level.distanceM - this.camera.position.z;
    targets.sort(
      (a: any, b: any) =>
        Math.abs(
          Math.atan2(a.x - this.camera.position.x, distance) - this.yaw,
        ) -
        Math.abs(Math.atan2(b.x - this.camera.position.x, distance) - this.yaw),
    );
    const t = targets[0];
    this.yaw = Math.atan2(t.x - this.camera.position.x, distance);
    this.pitch = Math.atan2(
      (this.level.mode === "balloons" ? 1.35 : 1.6) - this.camera.position.y,
      Math.hypot(t.x - this.camera.position.x, distance),
    );
    this.clampAim();
  }
  aimDelta(dx: number, dy: number, sensitivity = 1) {
    const scale = this.ads
      ? 1 / this.magnification
      : Math.min(1, 35 / this.level.distanceM);
    const f =
      ((2 * Math.tan(this.camera.fov / 2)) / this.canvas.clientHeight) *
      scale *
      sensitivity;
    this.yaw += dx * f;
    this.pitch -= dy * f;
    this.clampAim();
  }
  targetWorldPoint(id: string) {
    const t = this.core.target(id);
    return t ? new Vector3(t.x, t.y, this.level.distanceM) : null;
  }
  scopeGuide() {
    if (!this.ads || this.level.id < 2) return "";
    const points = this.core.targets
      .filter((t: any) => !t.solved && !t.penaltyUntil)
      .map((t: any) => {
        const p = Vector3.Project(
          new Vector3(t.x, t.y, this.level.distanceM),
          Matrix.Identity(),
          this.scopeCamera.getTransformationMatrix(),
          new Viewport(0, 0, 1, 1),
        );
        return { x: p.x - 0.5, y: p.y - 0.5 };
      }).filter((p: any) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (!points.length || points.some((p: any) => Math.hypot(p.x, p.y) < 0.43))
      return "";
    points.sort(
      (a: any, b: any) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
    );
    const p = points[0],
      angle = Math.atan2(p.y, p.x),
      arrows = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"];
    return "ЦЕЛЬ " + arrows[(Math.round(angle / (Math.PI / 4)) + 8) % 8];
  }
  aimAt(id: string) {
    const p = this.targetWorldPoint(id);
    if (p) {
      const v = p.subtract(this.camera.position);
      this.yaw = Math.atan2(v.x, v.z);
      this.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z));
    }
  }
  fireEffect() {
    this.recoil = 1;
    this.weaponCycle = 0;
    this.casingEjected = false;
    if (this.bulletFollowEnabled && !this.menu && this.core.shot) {
      this.cancelBulletCam();
      this.replay={shot:this.core.shot,age:0,duration:flightPresentationSeconds(this.level.distanceM),resolved:false,resultAge:0,impact:false,targetId:null};
      this.makeFlightGun(this.core.shot);
      this.onReaction?.("bullet-flight");
    }
  }
  recordImpact() {
    const s=this.core?.lastShot;
    if(!s?.resolved||this.lastMarkedShot===s)return;
    this.lastMarkedShot=s;
    this.lastShotNotice={result:s.result,debrief:s.debrief,arrivedAt:this.core.time};
    const actor=this.actors.find(a=>a.id===s.result.targetId),p=new Vector3(s.point.x,s.point.y,s.point.z);
    if(s.result.kind==="target"&&actor){
      if(this.level.mode==="paintball") paintHen(this.scene,actor.root,p);
      else if(this.level.mode!=="balloons") markPaperHole(this.scene,actor.target,s.debrief?.offsetX??0,s.debrief?.offsetY??0,this.level.targetDiameterM);
    }else if(this.level.mode==="paintball"&&s.result.kind==="miss"){
      let lo=1,hi=2;for(let i=0;i<18;i++){const f=(lo+hi)/2;if(shotPointAt(s,f).y>0)lo=f;else hi=f;}
      const hit=shotPointAt(s,hi);paintGround(this.scene,this.environment,new Vector3(hit.x,0,hit.z));
    }
  }
  incomingPaintImpact(point:any,covered=false) {
    if(this.level?.mode!=="paintball")return;
    const p=new Vector3(point?.x??0,point?.y??.8,point?.z??1.4);
    if(covered)paintCover(this.scene,this.environment,p);else paintGround(this.scene,this.environment,new Vector3(p.x,0,Math.max(1,p.z)),"#e59e38");
  }
  ejectCasing() {
    if (!this.gun) return;
    const mesh = MeshBuilder.CreateCylinder(
        "ejected-cartridge-case",
        { height: 0.045, diameter: 0.01, tessellation: 12 },
        this.weaponScene,
      ),
      mat =
        (this.weaponScene.getMaterialByName(
          "cartridge-case-brass",
        ) as PBRMaterial) ||
        this.mat(
          "cartridge-case-brass",
          "#c79f4b",
          0.85,
          0.25,
          this.weaponScene,
        );
    mesh.material = mat;
    mesh.position = this.gun.position.add(new Vector3(0.05, 0.07, 0.03));
    mesh.rotation.z = Math.PI / 2;
    this.casings.push({
      mesh,
      age: 0,
      velocity: new Vector3(0.45, 0.55, -0.12),
    });
  }
  featherMaterial() {
    const t = new DynamicTexture(
        "soft-feather-cutout",
        { width: 64, height: 128 },
        this.scene,
        false,
      ),
      c = t.getContext() as CanvasRenderingContext2D;
    c.clearRect(0, 0, 64, 128);
    c.fillStyle = "#f3dfb7";
    c.beginPath();
    c.moveTo(32, 5);
    c.bezierCurveTo(54, 28, 58, 74, 34, 111);
    c.bezierCurveTo(7, 81, 10, 32, 32, 5);
    c.fill();
    c.strokeStyle = "#fff4d7";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(32, 9);
    c.lineTo(33, 123);
    c.stroke();
    c.strokeStyle = "#c3a97f";
    c.lineWidth = 0.6;
    for (let y = 21; y < 104; y += 5) {
      const w = Math.sin(((y - 5) / 107) * Math.PI) * 18;
      c.beginPath();
      c.moveTo(32, y);
      c.lineTo(32 - w, y - 9);
      c.moveTo(33, y + 2);
      c.lineTo(33 + w, y - 8);
      c.stroke();
    }
    t.update();
    t.hasAlpha = true;
    const m = new StandardMaterial("soft-feather-material", this.scene);
    m.diffuseTexture = t;
    m.useAlphaFromDiffuseTexture = true;
    m.backFaceCulling = false;
    m.emissiveColor = new Color3(0.4, 0.4, 0.4);
    m.specularColor = Color3.Black();
    m.transparencyMode = 2;
    return m;
  }
  impactBurst(id: string) {
    const t = this.core?.target(id);
    if (!t) return;
    if (!["balloons", "paintball"].includes(this.level.mode)) return;
    const color =
      this.level.mode === "paintball"
        ? "#e98fc4"
        : (
            {
              ryaba: "#e7b64b",
              fool: "#6dba80",
              professor: "#6bbdd4",
              fighter: "#e37d61",
              glamour: "#dd8bb8",
            } as any
          )[t.code];
    const name = "impact-fragments-" + t.code + "-" + this.level.mode;
    let material = this.scene.getMaterialByName(name) as PBRMaterial;
    if (!material) {
      material = this.mat(name, color, 0, this.level.mode === "paintball" ? 0.22 : 0.64);
      material.clearCoat.isEnabled = true;
      material.clearCoat.intensity = this.level.mode === "paintball" ? 0.75 : 0.18;
      material.metadata = { original: true, surface: this.level.mode === "paintball" ? "wet-paint" : "torn-latex" };
    }
    const radius = this.level.targetDiameterM * 0.5;
    // Closed, curled latex strips have real thickness, a bent spine and torn edges.
    const latexStrip = (i: number) => {
      const mesh = new Mesh("curled-torn-latex-" + i, this.scene);
      const positions: number[] = [], indices: number[] = [], normals: number[] = [];
      const rows = 7, columns = 4, layerSize = (rows + 1) * (columns + 1);
      const length = radius * (0.25 + (i % 4) * 0.035), width = radius * (0.105 + (i % 3) * 0.027);
      const thickness = Math.max(0.0015, radius * 0.004);
      for (let layer = 0; layer < 2; layer++) for (let y = 0; y <= rows; y++) {
        const v = y / rows, curl = v * 3.8 - 1.2;
        for (let x = 0; x <= columns; x++) {
          const u = x / columns, edge = Math.abs(u - 0.5) * 2;
          const taper = 0.48 + 0.52 * Math.sin(Math.PI * (0.1 + v * 0.8));
          const tear = 1 + edge * Math.sin(y * 2.71 + i * 1.9) * 0.21;
          positions.push((u - 0.5) * width * taper * tear, Math.sin(curl) * length * 0.44,
            (1 - Math.cos(curl)) * length * 0.26 + edge * edge * width * 0.24 + (layer ? thickness : -thickness));
        }
      }
      const quad = (a: number, b: number, c: number, d: number) => indices.push(a, b, c, a, c, d);
      for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
        const a = y * (columns + 1) + x, b = a + 1, d = a + columns + 1, c = d + 1;
        quad(a, d, c, b); quad(a + layerSize, b + layerSize, c + layerSize, d + layerSize);
      }
      const edgeLoop: number[] = [];
      for (let x = 0; x <= columns; x++) edgeLoop.push(x);
      for (let y = 1; y <= rows; y++) edgeLoop.push(y * (columns + 1) + columns);
      for (let x = columns - 1; x >= 0; x--) edgeLoop.push(rows * (columns + 1) + x);
      for (let y = rows - 1; y > 0; y--) edgeLoop.push(y * (columns + 1));
      for (let j = 0; j < edgeLoop.length; j++) {
        const a = edgeLoop[j], b = edgeLoop[(j + 1) % edgeLoop.length];
        quad(a, b, b + layerSize, a + layerSize);
      }
      VertexData.ComputeNormals(positions, indices, normals);
      const data = new VertexData(); data.positions = positions; data.indices = indices; data.normals = normals;
      data.applyToMesh(mesh);
      mesh.metadata = { original: true, closedGeometry: true, effect: "elastic-latex-recoil" };
      return mesh;
    };
    for (let i = 0; i < 16; i++) {
      const a = i * 2.39996323,
        paint = this.level.mode === "paintball";
      const mesh = paint
        ? MeshBuilder.CreateSphere(
            "paint-impact-droplet",
            { diameter: 0.019 + (i % 4) * 0.008, segments: 6 },
            this.scene,
          )
        : latexStrip(i);
      mesh.material = material;
      mesh.position.set(t.x, t.y, this.level.distanceM - 0.13);
      const depth = ((i * 7) % 16) / 15 * 1.5 - 0.75, radial = Math.sqrt(1 - depth * depth);
      const direction = new Vector3(Math.cos(a) * radial, Math.sin(a) * radial, depth);
      mesh.position.addInPlace(direction.scale(paint ? 0.025 : radius * 0.53));
      mesh.rotation.set(a * 0.61, a * 1.23, a);
      if (paint) { mesh.scaling.set(0.8, 1.5 + (i % 3) * 0.2, 0.8); mesh.metadata = { original: true, effect: "wet-paint-droplet" }; }
      mesh.isPickable = false;
      this.particles.push({
        mesh,
        velocity: direction.scale(paint ? 0.65 + (i % 4) * 0.16 : 1.25 + (i % 5) * 0.13).add(new Vector3(0, 0.3, paint ? -0.3 : -0.1)),
        age: 0,
        life: paint ? 0.7 + (i % 3) * 0.1 : 1.5 + (i % 4) * 0.15,
        spin: (i % 2 ? -1 : 1) * (3 + (i % 5)),
      });
    }
    if (this.level.mode === "balloons") {
      const knot = MeshBuilder.CreateCylinder("burst-latex-tied-neck", { height: radius * 0.13, diameterTop: radius * 0.045, diameterBottom: radius * 0.11, tessellation: 10 }, this.scene);
      knot.position.set(t.x, t.y - radius * 1.18, this.level.distanceM - 0.13);
      knot.rotation.z = 0.35;
      knot.material = material;
      knot.isPickable = false;
      knot.metadata = { original: true, closedGeometry: true, effect: "torn-balloon-neck" };
      this.particles.push({
        mesh: knot,
        velocity: new Vector3(0.08, -0.12, -0.1),
        age: 0,
        life: 2.1,
        spin: 1.7,
      });
    }
  }
  featherBurst(id: string, count = 14) {
    const a = this.actors.find((a) => a.id === id);
    if (!a) return;
    for (let i = 0; i < count; i++) {
      const mesh = MeshBuilder.CreatePlane(
        "floating-feather",
        { width: 0.055 + (i % 3) * 0.012, height: 0.15 + (i % 4) * 0.025 },
        this.scene,
      );
      mesh.material = this.materials.feather;
      mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
      mesh.isPickable = false;
      mesh.position = a.root.position.add(new Vector3(0, 0.55, -0.07));
      this.particles.push({
        mesh,
        velocity: new Vector3(
          Math.sin(i * 2.4 + this.core.time) * 0.85,
          0.6 + (i % 4) * 0.25,
          Math.cos(i * 2.4) * 0.25,
        ),
        age: 0,
        life: 2.8 + (i % 3) * 0.3,
        spin: (i % 2 ? 1 : -1) * (1 + (i % 3)),
      });
    }
  }
  render(dt: number) {
    if (!this.ready || !this.level) return;
    this.elapsed += dt;
    this.rememberShot();
    const running = !this.core.paused && !this.cinematic;
    if (this.detailRoot && this.detailRoot.isEnabled() === this.low)
      this.detailRoot.setEnabled(!this.low);
    const coverY = this.core.covered
      ? this.positionOrigin.y - (this.ads ? 0.16 : 0.38)
      : this.positionOrigin.y;
    const previousEyeY = this.camera.position.y;
    this.camera.position.y +=
      (coverY - this.camera.position.y) * (1 - Math.exp(-dt * 12));
    // Retain the aimed point on the target plane during a stance/ADS change.
    this.pitch = Math.atan(Math.tan(this.pitch) +
      (previousEyeY - this.camera.position.y) * Math.cos(this.yaw) /
      Math.max(1, this.level.distanceM - this.camera.position.z));
    const sway = this.core.aimSway();
    const dir = new Vector3(
      Math.sin(this.yaw + sway.x) * Math.cos(this.pitch + sway.y),
      Math.sin(this.pitch + sway.y),
      Math.cos(this.yaw + sway.x) * Math.cos(this.pitch + sway.y),
    );
    this.atmosphere?.update(running ? dt : 0);
    this.displayMagnification +=
      (this.magnification - this.displayMagnification) *
      (1 - Math.exp(-dt * 10));
    const focalPoint = this.camera.position.add(
      dir.scale(Math.max(10, this.level.distanceM)),
    );
    this.camera.setTarget(focalPoint);
    this.scopeCamera.position.copyFrom(this.camera.position);
    this.scopeCamera.setTarget(focalPoint);
    this.scopeCamera.fov = scopeFov(
      this.camera.fov,
      this.engine.getRenderHeight(),
      this.diameter,
      this.displayMagnification,
    );
    this.lensShader.setFloat("time", this.core.time);
    this.lensShader.setFloat("fieldRadius", 0);
    const prof = this.core.targets.find(
      (t: any) => t.code === "professor" && !t.solved && !t.penaltyUntil,
    );
    if (prof && this.core.professorActive && !this.low) {
      const p = Vector3.Project(
        new Vector3(prof.x, 1.3, this.level.distanceM - 0.48),
        Matrix.Identity(),
        this.scopeCamera.getTransformationMatrix(),
        new Viewport(0, 0, 768, 768),
      );
      this.lensShader.setVector2(
        "fieldCenter",
        new Vector2(p.x / 768, 1 - p.y / 768),
      );
      this.lensShader.setFloat(
        "fieldRadius",
        1.025 / (this.level.distanceM * Math.tan(this.scopeCamera.fov / 2) * 2),
      );
    }
    this.scene.renderTargetsEnabled =
      this.ads > 0 && this.level.id !== 1 && !this.cinematic;
    this.lensShader.setFloat("visible", this.cinematic ? 0 : this.ads);
    if (this.gun) {
      if (running) this.weaponCycle += dt;
      const profile = WEAPON_SOUNDS[this.weaponProfile] || WEAPON_SOUNDS.airgun,
        t = this.weaponCycle - profile.bolt,
        pull =
          t < 0
            ? 0
            : t < 0.12
              ? t / 0.12
              : t < 0.28
                ? 1
                : t < 0.42
                  ? 1 - (t - 0.28) / 0.14
                  : 0;
      for (const mesh of this.gun.getChildMeshes())
        if (mesh.metadata?.boltRest) {
          const rest = mesh.metadata.boltRest;
          mesh.position.copyFrom(rest.position);
          mesh.position.z -= pull * 0.045;
          mesh.rotationQuaternion = rest.rotation.multiply(
            Quaternion.FromEulerAngles(
              0,
              0,
              -Math.sin(Math.max(0, Math.min(1, t / 0.42)) * Math.PI) * 0.32,
            ),
          );
        }
      if (
        profile.casing &&
        !this.casingEjected &&
        this.weaponCycle > profile.bolt + 0.12
      ) {
        this.casingEjected = true;
        this.ejectCasing();
      }
      this.recoil = Math.max(0, this.recoil - dt * 6);
      const breath = Math.sin(this.core.time * 1.57) * 0.0025;
      const peripheralWeapon = this.ads && !this.closedEye && this.level.id !== 1;
      this.gun.position.set(
        peripheralWeapon ? 0.47 : this.ads ? 0.02 : 0.31,
        peripheralWeapon ? -0.23 + breath : this.ads ? -0.19 : -0.3 + breath,
        (peripheralWeapon ? 0.64 : 0.8) - this.recoil * 0.06,
      );
      this.gun.rotation.set(this.recoil * 0.04, peripheralWeapon ? -0.43 : -0.05, -0.025);
      this.gun.scaling.setAll(0.7);
    }
    const grounded = groundMotions(this.core.targets, this.core.time);
    for (const a of this.actors) {
      const t = this.core.target(a.id);
      if (!t) continue;
      if (t.solved && !a.targetRoot.metadata?.impactPlayed) {
        a.targetRoot.metadata = {
          ...a.targetRoot.metadata,
          impactPlayed: true,
        };
        if (this.replay?.targetId !== t.id) this.impactBurst(t.id);
      }
      const time = this.core.time,
        m = a.bird.material as StandardMaterial;
      const counter =
        this.core.counter?.targetId === t.id &&
        this.core.counter.phase === "warning";
      for (const n of a.root.getChildTransformNodes())
        if (n.metadata?.counterMarker) n.setEnabled(counter);
      a.rig.root.setEnabled(true);
      a.rig.setLowDetail(this.low);
      a.bird.setEnabled(false);
      if (!t.solved && this.level.mode !== "balloons") {
        a.rig.setFacing(0,0,dt);
        a.bird.scaling.x = 1;
      }
      a.root.position.set(t.x, 1.47, this.level.distanceM - 0.12);
      a.root.rotation.set(0, 0, 0);
      a.root.scaling.setAll(1);
      a.station.position.x = t.x;
      a.targetRoot.position.x = t.x;
      a.targetRoot.position.y = t.y;
      if (this.level.mode === "balloons") {
        const speed = this.core.state === "playing" ? (t.velocityX ?? 0) : 0;
        a.root.position.x = t.bodyX ?? t.x;
        a.root.position.y =
          0.03 + Math.abs(Math.sin(t.stepPhase ?? time * 11)) * 0.025;
        a.root.rotation.z = Math.sign(speed) * 0.035;
        a.rig.animate(
          time,
          t.penaltyUntil
            ? "fly"
            : this.core.state !== "playing"
              ? "look"
              : (t.mode ?? "run"),
          0,
          speed,
          t.stepPhase,
        );
        a.rig.setFacing(t.facing ?? 1,speed,dt);
        a.bird.scaling.x = t.facing ?? 1;
        if (t.penaltyUntil)
          a.root.position.y +=
            Math.sin((1 - t.penaltyUntil / 1.8) * Math.PI) * 0.65;
        a.targetRoot.setEnabled(
          !t.solved || (this.replay?.targetId === t.id && !this.replay?.impact),
        );
        a.halo.setEnabled(false);
        for (const child of a.targetRoot.getChildMeshes())
          if (child.metadata?.string) {
            const vertical =
                t.y -
                this.level.targetDiameterM * 0.59 -
                a.root.position.y -
                1.16,
              dx = a.root.position.x - t.x;
            child.scaling.y = Math.hypot(vertical, dx);
            child.position.set(
              dx / 2,
              -this.level.targetDiameterM * 0.59 - vertical / 2,
              0,
            );
            child.rotation.z = Math.atan2(dx, vertical);
          }
        continue;
      }
      if (this.level.mode === "paintball") {
        const exposure = t.solved
          ? 1
          : clamp(t.exposure ?? (t.hidden ? 0 : 1), 0, 1);
        a.root.position.set(
          t.bodyX ?? t.x,
          0.03 - (1 - exposure) * 1.35,
          this.level.distanceM - 0.12,
        );
        a.root.rotation.z = t.aiming ? -0.025 : Math.sin(time * 1.6) * 0.012;
        a.rig.animate(time, t.solved ? "look" : t.aiming ? "fighter" : "idle");
        a.rig.setFacing(0,0,dt);
        a.bird.scaling.x = t.facing ?? 1;
        a.targetRoot.setEnabled(!t.solved);
        a.halo.setEnabled(false);
        for (const m of a.targetRoot.getChildMeshes())
          if (m.metadata?.opticGlint) {
            const visible = !t.solved && (t.glint ?? 0) > 0.02;
            m.setEnabled(visible);
            m.scaling.setAll(0.8 + (t.glint ?? 0) * 2);
            m.visibility = clamp(t.glint ?? 0, 0, 1);
          }
        if (t.solved) {
          for (const m of a.root.getChildMeshes())
            if (m.name.includes("padded-vest"))
              (m.material as PBRMaterial).albedoColor = C("#df8aca");
        }
        continue;
      }
      const dancing =
        a.code === "glamour" &&
        this.core.sensory === "glamour" &&
        !t.solved &&
        !t.penaltyUntil;
      if (a.hinge) {
        a.hinge.rotationQuaternion = null;
        a.hinge.rotation.x = t.solved
          ? -Math.min(1, (time - t.solvedAt) * 5) * 1.4
          : 0;
      }
      if (t.solved) {
        const pose = grounded.get(t.id) ?? henMotion(t, time),
          age = time - t.solvedAt;
        a.root.position.set(pose.x, pose.y, this.level.distanceM + pose.z);
        a.root.rotation.z = pose.roll;
        a.root.scaling.set(1 + (1 - pose.squash) * 0.32, pose.squash, 1);
        a.rig.animate(
          time,
          t.penaltyUntil ? "fly" : pose.mode,
          age,
          pose.speed,
          pose.stepPhase,
        );
        if (Math.abs(pose.speed) > 0.03)
          a.rig.setFacing(Math.sign(pose.speed),pose.speed,dt);
        if (t.penaltyUntil)
          a.root.position.y +=
            Math.sin((1 - t.penaltyUntil / 1.8) * Math.PI) * 0.65;
        if (pose.grounded && !a.landed) {
          a.landed = true;
          this.featherBurst(a.id, 3);
          this.onReaction?.("land", a.code);
        }
        if (pose.mode === "look" && time - a.lastCluck > 4.5) {
          a.lastCluck = time;
          this.onReaction?.("cluck", a.code);
        }
        m.diffuseTexture = a.card;
        a.bird.position.y = a.cardY;
        a.targetRoot.rotation.x =
          Math.sin(Math.min(age, 2) * 6) * 0.25 * Math.max(0, 1 - age / 2);
        a.targetRoot.position.y = t.y - 0.05;
      } else if (t.penaltyUntil) {
        const p = 1 - t.penaltyUntil / 1.8;
        a.root.position.y = 1.47 + Math.sin(p * Math.PI) * 1.2;
        a.root.position.x = t.baseX + Math.sin(p * Math.PI * 2) * 0.4;
        a.root.rotation.z = Math.sin(p * Math.PI * 10) * 0.15;
        a.rig.animate(time, "fly");
        m.diffuseTexture = a.card;
        a.bird.position.y = a.cardY;
      } else {
        const mode = counter
          ? "fighter"
          : dancing
            ? "dance"
            : a.code === "fool" && t.ability
              ? "fool"
              : a.code === "professor" && this.core.professorActive
                ? "professor"
                : a.code === "fighter" && this.core.sensory === "water-warning"
                  ? "fighter"
                  : "idle";
        a.rig.animate(time, mode);
        a.root.position.y += Math.sin(time * 2 + a.id.charCodeAt(2)) * 0.006;
        if (dancing) {
          a.root.position.x += Math.sin(time * Math.PI * 3) * 0.09;
          a.root.position.y +=
            0.025 + Math.abs(Math.sin(time * Math.PI * 3)) * 0.025;
        }
        m.diffuseTexture = a.perch;
        a.bird.position.y = a.perchY;
      }
      a.halo.setEnabled(
        !t.solved &&
          !t.penaltyUntil &&
          ((a.code === "professor" && this.core.professorActive) ||
            (a.code === "glamour" && this.core.sensory === "glamour")),
      );
      a.halo.rotation.z = time * 0.9;
      a.halo.scaling.setAll(1 + Math.sin(time * 3) * 0.035);
      if (a.halo.material instanceof ShaderMaterial) {
        a.halo.material.setFloat("time", time);
        a.halo.position.x = t.x;
      }
    }
    if (!this.cinematic) {
      const projectile=this.level.mode === "paintball" ? this.paintCapsule : this.bullet;
      this.bullet.setEnabled(!!this.core.shot && projectile===this.bullet);
      this.paintCapsule.setEnabled(!!this.core.shot && projectile===this.paintCapsule);
      if(this.core.shot){
        projectile.scaling.setAll(1);
        const p=this.core.shot.point,d=this.core.shot.direction;
        projectile.position.set(p.x,p.y,p.z);
        projectile.rotationQuaternion=Quaternion.FromUnitVectorsToRef(Vector3.Up(),new Vector3(d.x,d.y,d.z),new Quaternion());
      }
    }
    if (running || (this.replay?.resolved && !this.core.paused)) {
      for (const p of this.particles) {
        p.age += dt;
        if (p.pressure) {
          p.mesh.scaling.setAll(1 + p.age * 5);
          p.mesh.visibility = Math.max(0, 1 - p.age / p.life);
          if (p.age > p.life) p.mesh.dispose();
          continue;
        }
        p.velocity.y = Math.max(-0.8, p.velocity.y - dt * 2.4);
        p.velocity.x += (this.core.wind * 0.08 - p.velocity.x * 0.35) * dt;
        p.mesh.position.addInPlace(p.velocity.scale(dt));
        p.mesh.position.y = Math.max(0.025, p.mesh.position.y);
        p.mesh.rotation.z += dt * p.spin;
        p.mesh.visibility = Math.max(0, 1 - p.age / p.life);
        if (p.age > p.life) p.mesh.dispose();
      }
      this.particles = this.particles.filter((p) => p.age < p.life);
      for (const n of this.environment.getChildTransformNodes())
        if (n.metadata?.windmill) n.rotation.z += dt * 0.35;
        else if (n.metadata?.flutter)
          n.rotation.y =
            Math.sin(this.core.time * 2 + n.metadata.phase) *
            (0.12 + Math.abs(this.core.wind) * 0.3);
    }
    if (running) {
      for (const c of this.casings) {
        c.age += dt;
        c.velocity.y -= dt * 2.4;
        c.mesh.position.addInPlace(c.velocity.scale(dt));
        c.mesh.rotation.x += dt * 10;
        c.mesh.rotation.z += dt * 7;
        if (c.age > 1.2) c.mesh.dispose();
      }
      this.casings = this.casings.filter((c) => c.age <= 1.2);
    }
    for (const sock of this.environment.getChildMeshes())
      if (sock.metadata?.windsock) {
        sock.rotation.y = Math.sign(this.core.wind) * 0.45;
        sock.rotation.z =
          -Math.PI / 2 +
          Math.sin(this.core.time * 3) * 0.035 +
          Math.min(0.4, Math.abs(this.core.wind) * 0.2);
      }
    for (const horse of this.environment.getChildMeshes())
      if (horse.metadata?.horse) {
        horse.scaling.y =
          1 + Math.sin(this.core.time * 1.1 + horse.metadata.phase) * 0.002;
        horse.rotation.z =
          Math.sin(this.core.time * 0.25 + horse.metadata.phase) * 0.003;
      }
    for (const flag of this.detailRoot?.getChildMeshes() ?? [])
      if (flag.metadata?.flutter)
        flag.rotation.y =
          Math.sin(this.core.time * 2 + flag.metadata.phase) *
          (0.12 + Math.abs(this.core.wind) * 0.3);
    for (const bulb of this.bulbs) {
      const f =
        0.8 +
        0.14 * Math.sin(this.core.time * 1.5 + bulb.metadata.phase) +
        0.04 * Math.sin(this.core.time * 4.7 + bulb.metadata.phase);
      (bulb.material as StandardMaterial).emissiveColor.copyFromFloats(
        1 * f,
        0.64 * f,
        0.25 * f,
      );
    }
    for (const light of this.scene.lights)
      if (light.metadata?.twinkle)
        light.intensity =
          7 *
          (0.88 + 0.12 * Math.sin(this.core.time * 1.5 + light.metadata.phase));
    this.animateFarmVehicles(running);
    this.renderPaintballProjectiles();
    this.scene.activeCamera = this.camera;
    this.renderBulletCam(dt);
    this.scene.render();
    if (!this.cinematic) {
      this.weaponScene.render();
      if (this.ads && this.level.id !== 1) this.overlay.render();
    }
  }
  private animateFarmVehicles(running: boolean) {
    if (!running) return;
    for (const vehicle of this.farmVehicles) {
      const meta = vehicle.metadata,
        phase = this.core.time * meta.frequency + meta.phase,
        speed = Math.cos(phase) * meta.amplitude * meta.frequency,
        travel = meta.amplitude * Math.sin(phase);
      vehicle.position.x = meta.baseX + travel;
      vehicle.position.y = Math.sin(this.core.time * 7.5 + meta.phase) * 0.008;
      const desired = speed >= 0 ? -Math.PI / 2 : Math.PI / 2,
        turn = Math.atan2(
          Math.sin(desired - vehicle.rotation.y),
          Math.cos(desired - vehicle.rotation.y),
        );
      vehicle.rotation.y += turn * 0.07;
      for (const wheel of vehicle.getChildTransformNodes())
        if (wheel.metadata?.rollingRadius)
          wheel.rotation.x = -travel / wheel.metadata.rollingRadius;
      for (const flag of vehicle.getChildMeshes())
        if (flag.metadata?.vehicleCloth)
          flag.rotation.y =
            Math.sin(this.core.time * 3.1) *
            (0.15 + Math.abs(this.core.wind) * 0.1);
      for (const [i, puff] of (meta.dust ?? []).entries()) {
        const f = (this.core.time * 0.65 + i / (meta.dust.length || 1)) % 1;
        puff.position.set(
          vehicle.position.x - Math.sign(speed) * (0.8 + f * 2.1),
          0.1 + f * 0.42,
          vehicle.position.z + Math.sin(i * 2.4) * 0.5,
        );
        puff.scaling.setAll(0.18 + f * 0.7);
        puff.visibility = (1 - f) * Math.min(0.4, Math.abs(speed) * 0.7);
        puff.setEnabled(!this.low);
      }
    }
  }
  private renderPaintballProjectiles() {
    const live = new Set<string>();
    for (const [index, shot] of (this.core.incoming ?? []).entries()) {
      const id = String(shot.id ?? shot.targetId + "-" + index);
      live.add(id);
      let m = this.paintProjectiles.get(id);
      if (!m) {
        m = MeshBuilder.CreateSphere(
          "incoming-paintball-" + id,
          { diameter: 0.12, segments: 8 },
          this.scene,
        );
        let mat = this.scene.getMaterialByName(
          "enemy-magenta-paint",
        ) as StandardMaterial;
        if (!mat) {
          mat = new StandardMaterial("enemy-magenta-paint", this.scene);
          mat.diffuseColor = C("#ee63b7");
          mat.emissiveColor = C("#7b2c65");
          mat.specularColor = C("#d9b3d0");
        }
        m.material = mat;
        this.paintProjectiles.set(id, m);
      }
      if (shot.point)
        m.position.copyFromFloats(shot.point.x, shot.point.y, shot.point.z);
      else if (shot.from) {
        const f = clamp(1 - shot.remaining / (shot.flightS ?? 1), 0, 1);
        m.position.copyFrom(
          Vector3.Lerp(
            new Vector3(shot.from.x, shot.from.y, shot.from.z),
            new Vector3(0, 1.3, 0),
            f,
          ),
        );
      }
    }
    for (const [id, m] of this.paintProjectiles)
      if (!live.has(id)) {
        m.dispose();
        this.paintProjectiles.delete(id);
      }
  }
  currentShotRay() {
    const s = this.core.aimSway(),
      yaw = this.yaw + s.x,
      pitch = this.pitch + s.y;
    return {
      origin: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
      },
      direction: {
        x: Math.sin(yaw) * Math.cos(pitch),
        y: Math.sin(pitch),
        z: Math.cos(yaw) * Math.cos(pitch),
      },
    };
  }
  project(id: string) {
    const p = this.targetWorldPoint(id);
    if (!p) return null;
    const pos = Vector3.Project(
      p,
      Matrix.Identity(),
      this.scene.getTransformMatrix(),
      this.camera.viewport.toGlobal(
        this.engine.getRenderWidth(),
        this.engine.getRenderHeight(),
      ),
    );
    return {
      x: (pos.x / this.engine.getRenderWidth()) * this.canvas.clientWidth,
      y: (pos.y / this.engine.getRenderHeight()) * this.canvas.clientHeight,
    };
  }
}
