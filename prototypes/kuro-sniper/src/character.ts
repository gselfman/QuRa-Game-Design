import {
  Scene,
  TransformNode,
  Mesh,
  MeshBuilder,
  Texture,
  StandardMaterial,
  Color3,
  Vector3,
} from "@babylonjs/core";
export class CharacterRig {
  root: TransformNode;
  body: TransformNode;
  head: TransformNode;
  wingL: TransformNode;
  wingR: TransformNode;
  legL: TransformNode;
  legR: TransformNode;
  plumage: TransformNode[] = [];
  private plumeTexture: Texture | null = null;
  meshes: Mesh[] = [];
  materials: StandardMaterial[] = [];
  rest: Record<string, Vector3> = {};
  constructor(
    scene: Scene,
    parent: TransformNode,
    public code: string,
    recipe: any,
    textures: Record<string, Texture>,
  ) {
    this.root = new TransformNode(code + "-puppet", scene);
    this.root.parent = parent;
    const sx = 1.28 / 600,
      sy = 1.62 / 760,
      foot = recipe.foot;
    const joint = (name: string, x: number, y: number, p: TransformNode) => {
      const n = new TransformNode(code + "-" + name, scene);
      n.parent = p;
      n.position.set((x - 300) * sx, (foot - y) * sy, 0);
      return n;
    };
    this.body = joint("body", 360, 500, this.root);
    const sub = (name: string, x: number, y: number) => {
      const n = joint(name, x, y, this.body);
      n.position.subtractInPlace(this.body.position);
      return n;
    };
    this.head = sub("head", 380, 315);
    this.wingL = sub("wingL", 475, 360);
    this.wingR = sub("wingR", 300, 360);
    this.legL = joint("legL", 325, 555, this.root);
    this.legR = joint("legR", 405, 555, this.root);
    const joints: Record<string, TransformNode> = {
      body: this.body,
      head: this.head,
      wingL: this.wingL,
      wingR: this.wingR,
      legL: this.legL,
      legR: this.legR,
    };
    for (const layer of recipe.layers) {
      const [x0, y0, x1, y1] = layer.rect,
        j = joints[layer.joint];
      const mesh = MeshBuilder.CreatePlane(
        code + "-" + layer.role,
        {
          width: (x1 - x0) * sx,
          height: (y1 - y0) * sy,
          sideOrientation: Mesh.DOUBLESIDE,
        },
        scene,
      );
      mesh.parent = j;
      const abs = j.position.add(
        j.parent === this.body ? this.body.position : Vector3.Zero(),
      );
      mesh.position.set(
        ((x0 + x1) / 2 - 300) * sx - abs.x,
        (foot - (y0 + y1) / 2) * sy - abs.y,
        -layer.z * 0.00018,
      );
      const m = new StandardMaterial(mesh.name + "-mat", scene);
      m.diffuseTexture = textures[layer.url];
      m.useAlphaFromDiffuseTexture = true;
      m.backFaceCulling = false;
      m.emissiveColor = new Color3(0.3, 0.3, 0.3);
      m.specularColor = Color3.Black();
      m.transparencyMode = 2;
      mesh.material = m;
      mesh.alphaIndex = 2 + layer.z;
      mesh.isPickable = false;
      this.meshes.push(mesh);
      this.materials.push(m);
    }
    this.makePlumage(scene);
    for (const name of ["body", "head", "wingL", "wingR", "legL", "legR"])
      this.rest[name] = (this as any)[name].position.clone();
  }
  private makePlumage(scene: Scene) {
    const palette: Record<string, string[]> = {
      ryaba: ["#b68b53", "#f0c98e"],
      fool: ["#e8e4d8", "#fff8e6"],
      professor: ["#a6a6a0", "#eee9db"],
      fighter: ["#ab805b", "#e2c199"],
      glamour: ["#df8dab", "#ffe1e7"],
    };
    const [base, tip] = palette[this.code] ?? palette.ryaba;
    // Small semitransparent barbs extend the existing canonical silhouette.
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 192;
    const c = canvas.getContext("2d")!;
    const grad = c.createLinearGradient(0, 0, 96, 0);
    grad.addColorStop(0, base);
    grad.addColorStop(0.5, tip);
    grad.addColorStop(1, base);
    c.fillStyle = grad;
    c.beginPath();
    c.moveTo(47, 4);
    c.bezierCurveTo(84, 40, 90, 116, 48, 184);
    c.bezierCurveTo(3, 126, 8, 43, 47, 4);
    c.fill();
    c.globalAlpha = 0.6;
    c.strokeStyle = tip;
    c.lineWidth = 0.8;
    for (let y = 19; y < 173; y += 4) {
      const width = Math.sin((y / 184) * Math.PI) * 29;
      c.beginPath();
      c.moveTo(48, y + 11);
      c.lineTo(48 - width, y - 4);
      c.moveTo(48, y + 11);
      c.lineTo(48 + width, y - 5);
      c.stroke();
    }
    c.globalAlpha = 0.8;
    c.strokeStyle = tip;
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(47, 7);
    c.lineTo(49, 186);
    c.stroke();
    const texture = new Texture(
      canvas.toDataURL(),
      scene,
      false,
      true,
      Texture.BILINEAR_SAMPLINGMODE,
    );
    texture.hasAlpha = true;
    this.plumeTexture = texture;
    const mat = new StandardMaterial(this.code + "-fine-feather-barbs", scene);
    mat.diffuseTexture = texture;
    mat.useAlphaFromDiffuseTexture = true;
    mat.transparencyMode = 2;
    mat.backFaceCulling = false;
    mat.specularColor = Color3.Black();
    mat.emissiveColor = new Color3(0.23, 0.23, 0.23);
    this.materials.push(mat);
    const positions = [
      [-0.29, 0.08, -0.28],
      [-0.26, 0.19, -0.45],
      [-0.19, -0.15, 0.2],
      [0.02, -0.2, 0],
      [0.17, -0.12, -0.2],
      [0.28, 0.05, 0.35],
      [0.27, 0.15, 0.45],
    ];
    for (const [x, y, angle] of positions) {
      const n = new TransformNode(this.code + "-fluff-joint", scene);
      n.parent = this.body;
      n.position.set(x, y, -0.02);
      n.rotation.z = angle;
      n.metadata = { restAngle: angle };
      const feather = MeshBuilder.CreatePlane(
        this.code + "-micro-plumage",
        { width: 0.045, height: 0.1, sideOrientation: Mesh.DOUBLESIDE },
        scene,
      );
      feather.parent = n;
      feather.material = mat;
      feather.alphaIndex = 30;
      feather.isPickable = false;
      this.plumage.push(n);
      this.meshes.push(feather);
    }
  }
  animate(time: number, mode: string, age = 0, speed = 0, stepPhase?: number) {
    for (const name of ["body", "head", "wingL", "wingR", "legL", "legR"]) {
      const node = (this as any)[name] as TransformNode;
      node.position.copyFrom(this.rest[name]);
      node.rotation.setAll(0);
    }
    for (const [i, n] of this.plumage.entries()) {
      n.rotation.z =
        n.metadata.restAngle +
        Math.sin(time * (mode === "fall" ? 16 : 3.1) + i * 2.7) * 0.07;
      n.scaling.y = 1 + Math.sin(time * 2.5 + i) * 0.04;
    }
    const seed = this.code.split("").reduce((n, c) => n + c.charCodeAt(0), 0),
      phase = time * 2.2 + seed * 0.31;
    const dance = mode === "dance",
      fool = mode === "fool",
      flying = mode === "fly" || mode === "fall",
      walk = mode === "walk" || mode === "ground",
      run = mode === "run",
      peck = mode === "peck";
    const groove = Math.sin(time * Math.PI * 3),
      step = Math.sin(
        (walk || run) && stepPhase !== undefined
          ? stepPhase
          : time *
              (run ? 11 + Math.abs(speed) * 1.6 : 8 + Math.abs(speed) * 2) +
              seed,
      );
    this.body.rotation.z = dance
      ? 0.1 * groove
      : fool
        ? Math.sin(time * 7) * 0.1
        : run
          ? Math.sign(speed) * 0.055
          : Math.sin(phase * 0.7) * 0.012;
    this.body.position.y += dance
      ? 0.035 + 0.035 * Math.cos(time * Math.PI * 6)
      : walk || run
        ? Math.abs(step) * (run ? 0.028 : 0.016)
        : Math.sin(phase) * 0.007;
    this.head.rotation.z = dance
      ? -0.16 * groove
      : Math.sin(phase * 0.46) * 0.06;
    this.head.position.x += Math.sin(phase * 0.31) * 0.012;
    this.head.position.y += dance
      ? Math.sin(time * Math.PI * 3 + 0.6) * 0.025
      : 0;
    this.wingL.rotation.z = flying
      ? -0.2 + Math.sin(time * 28 + seed) * 0.72
      : dance
        ? -0.24 + Math.sin(time * Math.PI * 3 + 0.9) * 0.38
        : fool
          ? Math.sin(time * 8) * 0.24
          : Math.sin(phase) * 0.035;
    this.wingR.rotation.z = flying
      ? 0.2 - Math.sin(time * 28 + seed) * 0.72
      : dance
        ? 0.18 - Math.sin(time * Math.PI * 3 + 0.9) * 0.42
        : fool
          ? -Math.sin(time * 8) * 0.24
          : -Math.sin(phase) * 0.035;
    if (walk || run || dance) {
      const stride = dance ? groove : step,
        lift = dance ? 0.08 : run ? 0.085 : 0.045,
        swing = dance ? 0.14 : run ? 0.25 : 0.2;
      this.legL.rotation.z = swing * stride;
      this.legR.rotation.z = -swing * stride;
      this.legL.position.y += Math.max(0, stride) * lift;
      this.legR.position.y += Math.max(0, -stride) * lift;
      this.legL.position.x += stride * (run ? 0.11 : walk ? 0.05 : 0.018);
      this.legR.position.x -= stride * (run ? 0.11 : walk ? 0.05 : 0.018);
      if (walk || run) {
        this.head.rotation.z -= step * (run ? 0.055 : 0.025);
        this.wingL.rotation.z += step * (run ? 0.14 : 0.06);
        this.wingR.rotation.z -= step * (run ? 0.14 : 0.06);
      }
    }
    if (flying) {
      this.legL.rotation.z = 0.22;
      this.legR.rotation.z = -0.22;
      this.legL.position.y += 0.07;
      this.legR.position.y += 0.07;
      this.head.rotation.z += Math.sin(time * 12) * 0.06;
    }
    if (mode === "release") {
      this.body.position.y -= 0.035;
      this.head.rotation.z = -0.1;
      this.wingL.rotation.z = -0.2;
      this.wingR.rotation.z = 0.2;
    }
    if (mode === "land") {
      this.body.position.y -= 0.035;
      this.wingL.rotation.z = -0.24;
      this.wingR.rotation.z = 0.24;
      this.head.position.y -= 0.025;
    }
    if (peck) {
      const dip = Math.pow(Math.max(0, Math.sin(time * 7.8 + seed)), 4);
      this.head.position.y -= dip * 0.15;
      this.head.position.x += dip * 0.035;
      this.head.rotation.z += dip * 0.32;
      this.body.position.y -= dip * 0.025;
      this.body.rotation.z += dip * 0.035;
    }
    if (mode === "look" || mode === "turn") {
      this.head.rotation.z += Math.sin(time * 2.4 + seed) * 0.1;
      this.head.position.x += Math.sin(time * 1.7 + seed) * 0.02;
      this.wingL.rotation.z += 0.045;
    }
    if (mode === "preen") {
      this.head.rotation.z = 0.4 + Math.sin(time * 7) * 0.07;
      this.head.position.x -= 0.05;
      this.head.position.y -= 0.07;
      this.wingR.rotation.z = 0.28;
    }
    if (
      !flying &&
      !dance &&
      !walk &&
      !run &&
      Math.sin(time * 0.49 + seed) > 0.985
    ) {
      this.body.rotation.z += Math.sin(time * 32) * 0.02;
      this.wingL.rotation.z -= 0.12;
      this.wingR.rotation.z += 0.12;
    }
    if (mode === "professor") {
      this.head.rotation.z = -0.13 + Math.sin(time * 2) * 0.04;
      this.wingR.rotation.z = 0.21;
      this.wingL.rotation.z = -0.18;
    }
    if (mode === "fighter") {
      this.wingL.rotation.z = -0.26 + Math.sin(time * 6) * 0.045;
      this.head.rotation.z = 0.05;
      this.body.rotation.z = -0.025;
    }
  }
  dispose() {
    this.root.dispose();
    this.plumeTexture?.dispose();
    this.materials.forEach((m) => m.dispose());
  }
}
