import {
  Mesh,
  MeshBuilder,
  TransformNode,
  Vector3,
  Color3,
  StandardMaterial,
  DynamicTexture,
  VertexData,
  ShaderMaterial,
  Effect,
  Matrix,
} from "@babylonjs/core";
import type { World } from "./world";
const C = (s: string) => Color3.FromHexString(s);
// Near props establish place without changing target distance or either camera.
export function dressLocation(w: World, level: any) {
  const scene = w.scene,
    root = new TransformNode("location-detail-L" + level.id, scene);
  root.parent = w.environment;
  const d = level.distanceM;
  const box = (name: string, p: number[], s: number[], m: any) =>
    w.box(name, p, s, m, root);
  const cyl = (
    name: string,
    p: number[],
    h: number,
    top: number,
    bottom: number,
    m: any,
    n = 24,
  ) => {
    const a = MeshBuilder.CreateCylinder(
      name,
      { height: h, diameterTop: top, diameterBottom: bottom, tessellation: n },
      scene,
    );
    a.position.set(...(p as [number, number, number]));
    a.parent = root;
    a.material = m;
    a.receiveShadows = true;
    return a;
  };
  const torus = (
    name: string,
    p: number[],
    diameter: number,
    thickness: number,
    m: any,
  ) => {
    const a = MeshBuilder.CreateTorus(
      name,
      { diameter, thickness, tessellation: 32 },
      scene,
    );
    a.position.set(...(p as [number, number, number]));
    a.parent = root;
    a.material = m;
    return a;
  };
  const wood = w.materials.wood,
    dark = w.materials.darkWood,
    metal = w.materials.metal,
    gold = w.materials.gold,
    cream = w.materials.cream;
  const board = (text: string, x = -2.1, z = 3.7) => {
    box("distance-board-stake", [x, 0.44, z + 0.035], [0.07, 0.88, 0.07], dark);
    const a = MeshBuilder.CreatePlane(
      "distance-board-" + text,
      { width: 1.05, height: 0.52 },
      scene,
    );
    a.parent = root;
    a.position.set(x, 0.93, z);
    const t = new DynamicTexture(
        "distance-board-text",
        { width: 512, height: 256 },
        scene,
        false,
      ),
      c = t.getContext() as CanvasRenderingContext2D;
    c.fillStyle = "#d6c29a";
    c.fillRect(0, 0, 512, 256);
    c.strokeStyle = "#715437";
    c.lineWidth = 12;
    c.strokeRect(10, 10, 492, 236);
    c.font = "bold 94px Onest";
    c.textAlign = "center";
    c.fillStyle = "#4a3623";
    c.fillText(text, 256, 168);
    t.update();
    const m = new StandardMaterial("distance-board-material", scene);
    m.diffuseTexture = t;
    m.emissiveColor = new Color3(0.15, 0.15, 0.15);
    m.specularColor = Color3.Black();
    a.material = m;
    w.levelMaterials.push(m);
  };
  const crate = (x: number, y: number, z: number, size = 0.75) => {
    box("feed-crate", [x, y + size / 2, z], [size, size, size], wood);
    for (const side of [-1, 1]) {
      box(
        "crate-rim",
        [x + side * size * 0.45, y + size / 2, z - size * 0.51],
        [0.07, size, 0.055],
        dark,
      );
      box(
        "crate-rim",
        [x, y + size * (side === 1 ? 0.95 : 0.05), z - size * 0.51],
        [size, 0.07, 0.055],
        dark,
      );
    }
    const strap = box(
      "crate-diagonal-brace",
      [x, y + size / 2, z - size * 0.55],
      [size * 1.18, 0.065, 0.035],
      wood,
    );
    strap.rotation.z = 0.7;
  };
  const sack = (x: number, z: number) => {
    const a = MeshBuilder.CreateLathe(
      "canvas-feed-sack",
      {
        shape: [
          new Vector3(0, 0.035, 0),
          new Vector3(0.22, 0.035, 0),
          new Vector3(0.29, 0.13, 0),
          new Vector3(0.28, 0.35, 0),
          new Vector3(0.23, 0.53, 0),
          new Vector3(0.07, 0.66, 0),
          new Vector3(0.12, 0.72, 0),
          new Vector3(0.1, 0.75, 0),
        ],
        tessellation: 32,
        sideOrientation: Mesh.DOUBLESIDE,
      },
      scene,
    );
    a.parent = root;
    a.position.set(x, 0, z);
    a.material = w.materials.clothCream;
    const positions = a.getVerticesData("position")!;
    for (let i = 0; i < positions.length; i += 3) {
      const angle = Math.atan2(positions[i + 2], positions[i]),
        crease = 1 + 0.045 * Math.sin(angle * 7 + positions[i + 1] * 5);
      positions[i] *= crease;
      positions[i + 2] *= crease * 0.82;
    }
    a.setVerticesData("position", positions);
    cyl("sack-tie", [x, 0.65, z], 0.025, 0.15, 0.15, dark, 16);
    const patch = box(
      "feed-sack-label",
      [x, 0.32, z - 0.232],
      [0.24, 0.18, 0.006],
      w.materials.wood,
    );
    patch.rotation.x = 0.12;
  };
  const hay = w.mat("hay-bale-fibres-L" + level.id, "#ffffff", 0, 1);
  const hayPhoto = w.textures["/assets/materials/dry-hay-v1.png"].clone();
  hayPhoto.uScale = 3;
  hayPhoto.vScale = 1;
  hay.albedoTexture = hayPhoto;
  const bale = (x: number, z: number, round = false) => {
    if (round) {
      const a = cyl("round-straw-bale", [x, 0.62, z], 1.05, 1.25, 1.25, hay);
      a.rotation.z = Math.PI / 2;
      for (const side of [-1, 1]) {
        const r = torus(
          "bale-binding",
          [x + side * 0.34, 0.62, z],
          1.26,
          0.018,
          dark,
        );
        r.rotation.z = Math.PI / 2;
      }
    } else {
      box("bound-hay-bale", [x, 0.32, z], [1.1, 0.64, 0.68], hay);
      for (const side of [-1, 1])
        box(
          "bale-binding",
          [x + side * 0.33, 0.32, z - 0.35],
          [0.018, 0.66, 0.018],
          dark,
        );
    }
  };
  const milkCan = (x: number, z: number) => {
    cyl("milk-can", [x, 0.36, z], 0.65, 0.34, 0.37, metal);
    cyl("milk-can-shoulder", [x, 0.72, z], 0.16, 0.21, 0.34, metal);
    cyl("milk-can-neck", [x, 0.83, z], 0.1, 0.22, 0.22, metal);
    torus("milk-can-rim", [x, 0.88, z], 0.24, 0.018, gold);
    for (const side of [-1, 1]) {
      const a = torus(
        "milk-can-handle",
        [x + side * 0.21, 0.65, z],
        0.16,
        0.018,
        metal,
      );
      a.rotation.x = Math.PI / 2;
    }
  };
  const wheel = (x: number, z: number) => {
    const a = torus("old-cart-wheel", [x, 0.49, z], 0.95, 0.065, dark);
    a.rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) {
      const spoke = box(
        "wheel-spoke",
        [x, 0.49, z],
        [0.035, 0.88, 0.035],
        wood,
      );
      spoke.rotation.z = (i * Math.PI) / 4;
    }
    const hub = cyl("wheel-hub", [x, 0.49, z], 0.14, 0.15, 0.15, metal);
    hub.rotation.x = Math.PI / 2;
  };
  const lantern = (x: number, y: number, z: number) => {
    cyl("lantern-top", [x, y + 0.2, z], 0.06, 0.21, 0.28, metal);
    cyl("lantern-bottom", [x, y - 0.2, z], 0.07, 0.26, 0.22, metal);
    const glow = w.mat("warm-lantern-glass-" + x, "#ffcc76", 0, 0.2);
    glow.emissiveColor = C("#e5a74b");
    box("lantern-glass", [x, y, z], [0.18, 0.34, 0.18], glow);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        box(
          "lantern-frame",
          [x + sx * 0.105, y, z + sz * 0.105],
          [0.02, 0.38, 0.02],
          metal,
        );
    torus("lantern-hanger", [x, y + 0.3, z], 0.14, 0.015, metal);
  };
  const pennants = (z: number, width = 24) => {
    const cable = MeshBuilder.CreateLines(
      "festival-bunting-rope",
      {
        points: [
          new Vector3(-width / 2, 4, z),
          new Vector3(0, 3.7, z),
          new Vector3(width / 2, 4, z),
        ],
      },
      scene,
    );
    cable.parent = root;
    cable.color = C("#a89065");
    for (let i = 0; i < 15; i++) {
      const x = ((i - 7) * width) / 14,
        a = new Mesh("cloth-pennant", scene),
        v = new VertexData();
      v.positions = [-0.3, 0, 0, 0.3, 0, 0, 0, -0.55, 0];
      v.indices = [0, 1, 2];
      v.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1];
      v.uvs = [0, 1, 1, 1, 0.5, 0];
      v.applyToMesh(a);
      a.parent = root;
      a.position.set(x, 3.7 + (Math.abs(x) / (width / 2)) * 0.3, z);
      a.material = i % 2 ? w.materials.clothRed : w.materials.clothCream;
      a.metadata = { flutter: true, phase: i };
    }
  };
  const barn = (x: number, z: number, width = 12) => {
    const red = w.photoMaterial("weathered-red-barn", "ref-wall");
    red.albedoColor = new Color3(0.95, 0.28, 0.16);
    box("barn-board-walls", [x, 2.6, z], [width, 5.2, 7], red);
    for (const side of [-1, 1]) {
      const roof = box(
        "barn-pitched-roof",
        [x + (side * width) / 4, 5.85, z],
        [Math.hypot(width / 2, 1.3) + 0.4, 0.16, 8],
        dark,
      );
      roof.rotation.z = -side * Math.atan2(1.3, width / 2);
    }
    const gable = new Mesh("barn-front-gable", scene),
      v = new VertexData();
    v.positions = [-width / 2, 0, 0, width / 2, 0, 0, 0, 1.3, 0];
    v.indices = [0, 2, 1];
    v.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1];
    v.uvs = [0, 0, 1, 0, 0.5, 1];
    v.applyToMesh(gable);
    gable.position.set(x, 5.2, z - 3.51);
    gable.parent = root;
    gable.material = red;
    for (const side of [-1, 1]) {
      box(
        "barn-sliding-door",
        [x + side * 0.77, 1.5, z - 3.54],
        [1.5, 3, 0.06],
        wood,
      );
      const brace = box(
        "barn-door-cross-brace",
        [x + side * 0.77, 1.5, z - 3.6],
        [0.075, 3.2, 0.04],
        cream,
      );
      brace.rotation.z = side * 0.4;
      box(
        "barn-corner-trim",
        [x + side * (width / 2 - 0.08), 2.6, z - 3.55],
        [0.14, 5.2, 0.07],
        cream,
      );
    }
    box("barn-loft-window", [x, 4.3, z - 3.55], [1.7, 1.0, 0.07], dark);
    for (const y of [3.82, 4.78])
      box("loft-window-trim", [x, y, z - 3.6], [1.8, 0.07, 0.05], cream);
    box("loft-crossbar", [x, 4.3, z - 3.61], [0.06, 1, 0.06], cream);
  };
  const sandbag = (x: number, z: number) => {
    const a = MeshBuilder.CreateSphere(
      "shooting-rest-sandbag",
      { diameter: 0.5, segments: 16 },
      scene,
    );
    a.parent = root;
    a.position.set(x, 0.95, z);
    a.scaling.set(1.35, 0.4, 0.8);
    a.material = w.materials.clothCream;
  };
  const caseBox = (x: number, z: number) => {
    box(
      "range-equipment-case",
      [x, 1.0, z],
      [0.64, 0.24, 0.38],
      w.materials.green,
    );
    for (const side of [-1, 1])
      box(
        "case-latch",
        [x + side * 0.22, 1.0, z - 0.2],
        [0.045, 0.09, 0.025],
        gold,
      );
  };
  const rocks = (x: number, z: number) => {
    const m = w.mat("river-stone-L" + level.id, "#8a8a7c", 0, 0.98);
    for (let i = 0; i < 6; i++) {
      const a = MeshBuilder.CreateIcoSphere(
        "rounded-path-stone",
        { radius: 0.18 + (i % 3) * 0.06, subdivisions: 2, flat: false },
        scene,
      );
      a.parent = root;
      a.position.set(
        x + Math.sin(i * 2.4) * 0.55,
        0.08,
        z + Math.cos(i * 2.4) * 0.55,
      );
      a.scaling.set(1.3, 0.6, 1);
      a.material = m;
    }
  };
  if (level.id === 1) {
    pennants(d + 0.35, 11);
    crate(-4.8, 0, d - 1.6, 0.55);
    sack(4.9, d - 1.4);
    wheel(-5.35, d - 1.5);
    lantern(-4.9, 2.8, d - 0.2);
  }
  if (level.id === 2) {
    board(level.distanceM + " М", -2.2, 3.8);
    for (let z = 4; z < d; z += 4) {
      box("gallery-roof-truss", [0, 3.8, z], [12, 0.18, 0.22], dark);
      for (const side of [-1, 1]) {
        const a = box(
          "gallery-truss-brace",
          [side * 2.6, 4.0, z],
          [5.5, 0.13, 0.14],
          wood,
        );
        a.rotation.z = side * 0.14;
      }
    }
    for (const x of [-3.2, 3.2])
      box("shooting-lane-divider", [x, 0.12, d / 2], [0.12, 0.24, d], dark);
    for (const side of [-1, 1]) {
      box("trophy-wall-shelf", [side * 4.8, 1.6, 6], [1.35, 0.1, 0.55], dark);
      const x = side * 4.8;
      cyl("golden-trophy-cup", [x, 1.95, 5.9], 0.32, 0.35, 0.16, gold);
      cyl("trophy-stem", [x, 1.71, 5.9], 0.2, 0.06, 0.06, gold);
      box("trophy-base", [x, 1.64, 5.9], [0.32, 0.07, 0.26], dark);
      for (const s of [-1, 1]) {
        const h = torus(
          "trophy-handle",
          [x + s * 0.2, 1.95, 5.9],
          0.2,
          0.025,
          gold,
        );
        h.rotation.x = Math.PI / 2;
      }
      lantern(side * 5.1, 2.7, 8);
    }
  }
  if (level.id === 2) {
    stableAccessories(w, root);
  }
  if (level.id >= 3 && level.id <= 10) {
    farmEquipment(w, root, level);
  }
  if (level.id >= 3) {
    board(level.id === 10 ? "ФИНАЛ" : level.distanceM + " М");
    rocks(-2.7, 5.5);
  }
  if (level.id === 3) {
    crate(-2.7, 0, 4.6, 0.65);
    sack(-1.8, 4.2);
  }
  if (level.id === 4) {
    bale(-3.3, 5, true);
    box("near-fence-rail", [-3.2, 0.65, 5.3], [3.3, 0.1, 0.1], wood);
    for (const x of [-4.7, -1.7])
      box("near-fence-post", [x, 0.5, 5.3], [0.13, 1, 0.13], dark);
    barn(-18, d + 35, 8);
  }
  if (level.id === 5) {
    barn(0, d + 12, 14);
    bale(-3.4, 4.8);
    bale(-3.4, 5.0, true);
    bale(3.0, 5.2);
    milkCan(-2.1, 4.4);
    wheel(-3.8, 4.0);
    crate(3.6, 0, 4.2, 0.75);
    sack(2.4, 4.7);
  }
  if (level.id === 6) {
    sandbag(-0.7, 2.35);
    caseBox(-1.25, 2.6);
    crate(-3.3, 0, 5.5, 0.65);
  }
  if (level.id === 7) {
    rocks(-3.1, 4);
    rocks(3.1, 5.3);
    caseBox(-1.1, 2.6);
    sandbag(-0.4, 2.4);
  }
  if (level.id === 8) {
    bale(-3.5, 5.5, true);
    bale(3.3, 6.1, true);
    sandbag(-0.65, 2.4);
    cyl("water-canteen", [-1.2, 1.1, 2.5], 0.32, 0.14, 0.14, metal);
    cyl("canteen-cap", [-1.2, 1.29, 2.5], 0.05, 0.07, 0.07, dark);
  }
  if (level.id === 9) {
    const deck = MeshBuilder.CreateGround(
      "terrace-wooden-deck",
      { width: 9, height: 7 },
      scene,
    );
    deck.parent = root;
    deck.position.set(0, 0.025, 2);
    deck.material = w.materials.floor;
    deck.receiveShadows = true;
    for (const side of [-1, 1]) {
      box("terrace-side-rail", [side * 4.0, 1.1, 2.3], [0.1, 0.12, 5.2], dark);
      for (let z = 0.2; z < 5; z += 0.7)
        box(
          "terrace-baluster",
          [side * 4.0, 0.56, z],
          [0.075, 1.05, 0.075],
          wood,
        );
      lantern(side * 3.6, 3.65, 2.2);
    }
    caseBox(-1.1, 2.6);
    sandbag(-0.4, 2.4);
  }
  if (level.id === 10) {
    for (let x = -28; x <= 28; x += 4)
      box("yard-fence-post", [x, 0.6, d + 5], [0.13, 1.2, 0.13], dark);
    for (const y of [0.35, 0.82])
      box("yard-fence-rail", [0, y, d + 5], [58, 0.085, 0.085], wood);
    pennants(d + 5, 52);
    barn(34, d + 20, 9);
    bale(-30, d + 10, true);
    crate(-2.8, 0, 4.5, 0.7);
    sack(-1.9, 4.4);
  }
  return root;
}

export function makeDetailedWindmill(w: World, x: number, z: number) {
  const root = new TransformNode("windmill-detailed", w.scene);
  root.parent = w.environment;
  root.position.set(x, 0, z);
  const mat = w.mat("weathered-windmill-plaster", "#c9c1a8", 0, 0.95);
  const tower = MeshBuilder.CreateCylinder(
    "tapered-windmill-tower",
    { height: 6.4, diameterTop: 1.9, diameterBottom: 3.0, tessellation: 16 },
    w.scene,
  );
  tower.parent = root;
  tower.position.y = 3.2;
  tower.material = mat;
  const roof = MeshBuilder.CreateCylinder(
    "windmill-conical-roof",
    { height: 1.6, diameterTop: 0, diameterBottom: 2.8, tessellation: 20 },
    w.scene,
  );
  roof.parent = root;
  roof.position.y = 7.1;
  roof.material = w.materials.darkWood;
  w.box(
    "mill-door",
    [0, 0.95, -1.45],
    [0.75, 1.9, 0.08],
    w.materials.darkWood,
    root,
  );
  for (const y of [3.4, 5.1])
    w.box(
      "mill-window",
      [0, y, -1.1],
      [0.44, 0.62, 0.07],
      w.materials.metal,
      root,
    );
  const hub = new TransformNode("windmill-hub", w.scene);
  hub.parent = root;
  hub.position.set(0, 6, -1.6);
  hub.metadata = { windmill: true };
  for (let i = 0; i < 4; i++) {
    const arm = new TransformNode("windmill-sail-arm", w.scene);
    arm.parent = hub;
    arm.rotation.z = (i * Math.PI) / 2;
    w.box(
      "mill-sail-spine",
      [0, 1.8, 0],
      [0.13, 3.6, 0.1],
      w.materials.darkWood,
      arm,
    );
    w.box(
      "mill-canvas-sail",
      [0.34, 2.45, 0.02],
      [0.68, 2.0, 0.025],
      w.materials.clothCream,
      arm,
    );
    for (let k = 0; k < 6; k++)
      w.box(
        "mill-sail-lath",
        [0.28, 1.4 + k * 0.38, -0.01],
        [1.05, 0.07, 0.07],
        w.materials.wood,
        arm,
      );
  }
  return root;
}

// A sunlit stable range: actual gaps between posts, exterior meadow and calm horses.
export function buildOpenStable(w: World, level: any) {
  const d = level.distanceM,
    scene = w.scene,
    wood = w.materials.wood,
    dark = w.materials.darkWood,
    trim = w.materials.cream;
  const box = (n: string, p: number[], s: number[], m: any) =>
    w.box(n, p, s, m);
  const floor = MeshBuilder.CreateGround(
    "stable-worn-plank-floor",
    { width: 13, height: d + 2 },
    scene,
  );
  floor.parent = w.environment;
  floor.position.z = d / 2;
  floor.material = w.materials.floor;
  floor.receiveShadows = true;
  for (const tex of [
    w.materials.floor.albedoTexture,
    w.materials.floor.bumpTexture,
    w.materials.floor.metallicTexture,
  ]) {
    tex.uScale = 13 / 3;
    tex.vScale = (d + 2) / 3;
  }
  const outside = MeshBuilder.CreateGround(
    "stable-exterior-meadow",
    { width: 150, height: 140 },
    scene,
  );
  outside.parent = w.environment;
  outside.position.set(0, -0.025, 35);
  outside.material = w.photoMaterial(
    "stable-outdoor-grass",
    "ref-grass",
    35,
    35,
  );
  box(
    "stable-target-back-wall",
    [0, 2.4, d + 0.8],
    [13, 0.1 + 4.7, 0.18],
    wood,
  );
  box("stable-quiet-target-panel", [0, 1.8, d + 0.66], [9.3, 3.15, 0.06], dark);
  for (const side of [-1, 1]) {
    box(
      "stable-low-side-wall",
      [side * 6.4, 0.5, d / 2],
      [0.18, 1, d + 1],
      wood,
    );
    box(
      "stable-window-top-beam",
      [side * 6.4, 3.65, d / 2],
      [0.18, 0.3, d + 1],
      dark,
    );
    for (let z = 2; z < d; z += 4.5) {
      box("stable-window-post", [side * 6.4, 2.25, z], [0.2, 4.5, 0.2], dark);
      box(
        "stable-window-sill",
        [side * 6.32, 1.1, z + 2.1],
        [0.3, 0.12, 3.7],
        trim,
      );
      box(
        "stable-window-header",
        [side * 6.32, 3.35, z + 2.1],
        [0.25, 0.12, 3.7],
        trim,
      );
      const shutter = box(
        "open-stable-window-shutter",
        [side * 6.48, 2.2, z + 0.15],
        [0.07, 2.15, 1.25],
        wood,
      );
      shutter.rotation.y = side * 1.22;
      const light = MeshBuilder.CreateGround(
        "sunlight-through-stable-window",
        { width: 2.6, height: 3.3 },
        scene,
      );
      light.parent = w.environment;
      light.position.set(side * 3.9, 0.008, z + 1.4);
      light.rotation.y = side * 0.4;
      const mat = new StandardMaterial("soft-stable-window-light", scene);
      mat.diffuseColor = C("#ffe3a1");
      mat.emissiveColor = C("#b58a43");
      mat.specularColor = Color3.Black();
      mat.alpha = 0.1;
      light.material = mat;
      light.isPickable = false;
      w.levelMaterials.push(mat);
    }
    for (const z of [7, 13]) {
      for (const y of [0.6, 1.15])
        box(
          "horse-stall-rail",
          [side * 3.75, y, z + 1.8],
          [0.11, 0.1, 4.4],
          dark,
        );
      for (const dz of [-0.4, 4])
        box(
          "horse-stall-post",
          [side * 3.75, 0.78, z + dz],
          [0.16, 1.56, 0.16],
          wood,
        );
      const horse = MeshBuilder.CreatePlane(
        "calm-horse-in-side-stall",
        { width: 3.25, height: 2.17, sideOrientation: Mesh.DOUBLESIDE },
        scene,
      );
      horse.parent = w.environment;
      horse.position.set(side * 4.7, 1.13, z + 2.0);
      horse.scaling.x = side;
      const hm = new StandardMaterial("chestnut-horse-coat", scene);
      hm.diffuseTexture = w.textures["/assets/stable/horse-chestnut-v1.png"];
      hm.diffuseTexture.hasAlpha = true;
      hm.useAlphaFromDiffuseTexture = true;
      hm.transparencyMode = 1;
      hm.alphaCutOff = 0.65;
      hm.backFaceCulling = false;
      hm.emissiveColor = new Color3(0.16, 0.16, 0.16);
      hm.specularColor = Color3.Black();
      horse.material = hm;
      horse.isPickable = false;
      horse.metadata = { horse: true, phase: z + side };
      w.levelMaterials.push(hm);
    }
  }
  for (let z = 2; z < d + 1; z += 4.5) {
    box("stable-roof-crossbeam", [0, 4.05, z], [13.1, 0.2, 0.24], dark);
    for (const side of [-1, 1]) {
      const brace = box(
        "stable-sloped-roof-rafter",
        [side * 3.25, 4.65, z],
        [6.8, 0.14, 0.18],
        wood,
      );
      brace.rotation.z = -side * 0.18;
    }
  }
  for (const side of [-1, 1]) {
    const roof = box(
      "stable-weathered-roof",
      [side * 3.3, 4.7, d / 2],
      [6.9, 0.14, d + 3],
      wood,
    );
    roof.rotation.z = -side * 0.18;
  }
  box("stable-roof-ridge", [0, 5.35, d / 2], [0.22, 0.22, d + 3], dark);
  w.scatterHay(d);
}

/** An arena made of readable lanes: cover is low enough to expose armour safely. */
export function buildForestArena(w: World, level: any) {
  const d = level.distanceM,
    scene = w.scene,
    wood = w.materials.wood,
    dark = w.materials.darkWood;
  const ground = MeshBuilder.CreateGround(
    "forest-training-ground",
    { width: 180, height: d + 180, subdivisions: 4 },
    scene,
  );
  ground.parent = w.environment;
  ground.position.z = d / 2;
  ground.material = w.photoMaterial("forest-floor-earth", "ref-grass", 30, 50);
  ground.receiveShadows = true;
  w.grassClumps(d);
  w.forestCards(d);
  const bark = w.mat("arena-fissured-bark", "#8a8070", 0, 0.99),
    barkMap = new DynamicTexture(
      "arena-natural-bark-grain",
      { width: 128, height: 512 },
      scene,
      false,
    ),
    bc = barkMap.getContext() as CanvasRenderingContext2D;
  bc.fillStyle = "#695b48";
  bc.fillRect(0, 0, 128, 512);
  for (let i = 0; i < 96; i++) {
    const x = ((((Math.sin(i * 12.7) * 43758) % 1) + 1) % 1) * 128,
      shade = 45 + (i % 35);
    bc.strokeStyle = `rgb(${shade + 33},${shade + 21},${shade + 7})`;
    bc.lineWidth = 0.6 + (i % 4);
    bc.beginPath();
    bc.moveTo(x, 0);
    for (let y = 16; y <= 512; y += 16)
      bc.lineTo(x + Math.sin(y * 0.025 + i) * 2.5, y);
    bc.stroke();
  }
  bc.globalAlpha = 0.22;
  bc.fillStyle = "#73815a";
  for (let i = 0; i < 42; i++) {
    bc.beginPath();
    bc.ellipse(
      (i * 37) % 128,
      (i * 83) % 512,
      3 + (i % 5),
      8 + (i % 11),
      i * 0.4,
      0,
      Math.PI * 2,
    );
    bc.fill();
  }
  bc.globalAlpha = 1;
  barkMap.update();
  barkMap.uScale = 2;
  barkMap.vScale = 2;
  bark.albedoTexture = barkMap;
  const leaf = new StandardMaterial("arena-photographic-oak-canopy", scene);
  leaf.diffuseTexture = w.textures["/assets/foliage/oak-v1.png"];
  leaf.diffuseTexture.hasAlpha = true;
  leaf.useAlphaFromDiffuseTexture = true;
  leaf.transparencyMode = 1;
  leaf.alphaCutOff = 0.48;
  leaf.backFaceCulling = false;
  leaf.emissiveColor = new Color3(0.13, 0.14, 0.12);
  leaf.specularColor = Color3.Black();
  w.levelMaterials.push(leaf);
  // Reuse the detailed photographic foliage, with real trunk depth. The broad
  // central firing lane remains open; no opaque proxy cones hide the targets.
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1,
      z = 18 + Math.floor(i / 2) * 19,
      x = side * (15 + (i % 3) * 1.3),
      height = 8.5 + (i % 4) * 1.05;
    const trunk = MeshBuilder.CreateCylinder(
      "arena-textured-oak-trunk",
      {
        height: height * 0.63,
        diameterTop: 0.16,
        diameterBottom: 0.48,
        tessellation: 9,
      },
      scene,
    );
    trunk.parent = w.environment;
    trunk.position.set(x, height * 0.315, z);
    trunk.material = bark;
    for (let layer = 0; layer < 2; layer++) {
      const tree = MeshBuilder.CreatePlane(
        "arena-photographic-oak-foliage",
        { width: height * 0.82, height, sideOrientation: Mesh.DOUBLESIDE },
        scene,
      );
      tree.parent = w.environment;
      tree.position.set(x + (layer ? 0.12 : 0), height / 2, z + layer * 0.22);
      tree.rotation.y = (layer ? 1 : -1) * 0.09;
      tree.scaling.x = i % 3 === 0 ? -1 : 1;
      tree.material = leaf;
      tree.isPickable = false;
      tree.receiveShadows = true;
      if (i < 4 && layer === 0) w.shadow.addShadowCaster(tree);
    }
    if (i < 4)
      for (const direction of [-1, 1]) {
        const branch = MeshBuilder.CreateCylinder(
          "arena-gnarled-oak-branch",
          {
            height: 1.55,
            diameterTop: 0.07,
            diameterBottom: 0.17,
            tessellation: 7,
          },
          scene,
        );
        branch.parent = w.environment;
        branch.position.set(x + direction * 0.45, height * 0.43, z + 0.04);
        branch.rotation.z = direction * 0.66;
        branch.material = bark;
      }
  }
  for (let i = 0; i < 8; i++) {
    const bush = MeshBuilder.CreatePlane(
      "arena-detailed-shrub",
      {
        width: 2.2 + (i % 3) * 0.35,
        height: 1.1 + (i % 2) * 0.3,
        sideOrientation: Mesh.DOUBLESIDE,
      },
      scene,
    );
    bush.parent = w.environment;
    bush.position.set(
      (i - 3.5) * 3.9,
      0.55 + (i % 2) * 0.15,
      d + 2.7 + (i % 3),
    );
    bush.scaling.x = i % 2 ? -1 : 1;
    bush.material = leaf;
    bush.isPickable = false;
  }
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 5;
    for (let row = 0; row < 3; row++) {
      const log = MeshBuilder.CreateCylinder(
        "paintball-hiding-log",
        { height: 2.4, diameter: 0.27, tessellation: 12 },
        scene,
      );
      log.rotation.z = Math.PI / 2;
      log.position.set(x, 0.16 + row * 0.245, d - 0.65);
      log.material = bark;
      log.parent = w.environment;
    }
    for (const side of [-1, 1])
      w.box(
        "cover-bound-post",
        [x + side * 0.9, 0.4, d - 0.62],
        [0.09, 0.8, 0.42],
        dark,
      );
    const stone = MeshBuilder.CreateIcoSphere(
      "forest-shelter-boulder",
      { radius: 1.2, subdivisions: 2, flat: false },
      scene,
    );
    stone.parent = w.environment;
    stone.position.set(x + (i % 2 ? 1.6 : -1.6), 0.47, d + 1.4);
    stone.scaling.set(1, 0.65, 0.72);
    stone.material = w.mat("arena-mossy-stone-" + i, "#737966", 0, 0.98);
  }
  // The actual front face is z=1.40, matching persistent paintCover impacts.
  // Its low top leaves a clear observation lane even with the eye lowered.
  const cover = new TransformNode("player-wood-cover-assembly", scene);
  cover.parent = w.environment;
  cover.metadata = { paintReceiver: true, frontZ: 1.4, topY: 1.09 };
  for (let row = 0; row < 4; row++) {
    const plank = w.box(
      "player-cover-barricade",
      [0, 0.13 + row * 0.26, 1.5],
      [2.8, 0.25, 0.2],
      row % 2 ? dark : wood,
      cover,
    );
    plank.metadata = { paintReceiver: true };
    for (const x of [-1.19, 1.19]) {
      const bolt = MeshBuilder.CreateSphere(
        "barricade-forged-bolt",
        { diameter: 0.03, segments: 6 },
        scene,
      );
      bolt.parent = cover;
      bolt.position.set(x, plank.position.y, 1.392);
      bolt.scaling.z = 0.4;
      bolt.material = w.materials.metal;
    }
  }
  w.box(
    "barricade-weathered-top-cap",
    [0, 1.045, 1.5],
    [2.94, 0.09, 0.25],
    dark,
    cover,
  );
  for (const x of [-1.45, 1.45])
    w.box(
      "player-cover-corner",
      [x, 0.54, 1.55],
      [0.13, 1.08, 0.32],
      wood,
      cover,
    );
  mergeFarmParts(cover);
  for (let i = 0; i < 14; i++) {
    const bag = MeshBuilder.CreateSphere(
      "player-cover-sandbag",
      { diameter: 0.48, segments: 10 },
      scene,
    );
    bag.parent = w.environment;
    bag.position.set(((i % 7) - 3) * 0.4, 0.2 + Math.floor(i / 7) * 0.3, 1.19);
    bag.scaling.set(1.35, 0.67, 0.8);
    bag.material = w.materials.clothCream;
  }
  const sign = MeshBuilder.CreatePlane(
    "forest-paintball-sign",
    { width: 2.0, height: 0.7 },
    scene,
  );
  sign.parent = w.environment;
  sign.position.set(-4.4, 1.4, 7);
  const tex = new DynamicTexture(
      "paintball-sign-type",
      { width: 1024, height: 384 },
      scene,
      false,
    ),
    c = tex.getContext() as CanvasRenderingContext2D;
  c.fillStyle = "#253d30";
  c.fillRect(0, 0, 1024, 384);
  c.strokeStyle = "#d5bc77";
  c.lineWidth = 7;
  c.strokeRect(12, 12, 1000, 360);
  c.textAlign = "center";
  c.fillStyle = "#f0e2b9";
  c.font = "bold 82px Onest";
  c.fillText("ЛЕСНОЙ ДОЗОР", 512, 145);
  c.font = "44px Onest";
  c.fillText("МАРКЕРЫ · УКРЫТИЯ · ХАРАКТЕРЫ", 512, 245);
  tex.update();
  const mat = new StandardMaterial("paintball-sign-material", scene);
  mat.diffuseTexture = tex;
  mat.emissiveColor = new Color3(0.13, 0.13, 0.13);
  mat.specularColor = Color3.Black();
  sign.material = mat;
  w.levelMaterials.push(mat);
}

function stableAccessories(w: World, parent: TransformNode) {
  const scene = w.scene,
    dark = w.materials.darkWood,
    metal = w.materials.metal;
  const rope = w.mat("hemp-rope-natural", "#a69570", 0, 1),
    leather = w.mat("stable-worn-saddle-leather", "#67402c", 0, 0.82);
  // The objects sit on the side posts, clear of the actual firing lanes.
  for (const side of [-1, 1]) {
    const x = side * 5.7,
      z = 10;
    for (let i = 0; i < 4; i++) {
      const loop = MeshBuilder.CreateTorus(
        "hanging-hemp-coil",
        { diameter: 0.48 + i * 0.016, thickness: 0.015, tessellation: 30 },
        scene,
      );
      loop.parent = parent;
      loop.position.set(x + i * 0.012, 2.1, z + 0.04 * i);
      loop.rotation.x = Math.PI / 2;
      loop.material = rope;
    }
    w.box(
      "rope-wall-peg",
      [x, 2.4, z + 0.08],
      [0.06, 0.06, 0.24],
      dark,
      parent,
    );
    const rake = new TransformNode("leaning-stable-rake", scene);
    rake.parent = parent;
    rake.position.set(x - 0.45, 0.85, z + 1.6);
    rake.rotation.z = side * 0.16;
    w.box(
      "rake-ash-handle",
      [0, 0, 0],
      [0.035, 1.7, 0.035],
      w.materials.wood,
      rake,
    );
    w.box("rake-iron-head", [0, -0.8, 0], [0.4, 0.065, 0.045], metal, rake);
    for (let n = 0; n < 9; n++)
      w.box(
        "rake-tooth",
        [(n - 4) * 0.044, -0.87, -0.015],
        [0.014, 0.14, 0.015],
        metal,
        rake,
      );
    const saddle = MeshBuilder.CreateSphere(
      "leather-saddle-seat",
      { diameter: 0.48, segments: 12 },
      scene,
    );
    saddle.parent = parent;
    saddle.position.set(x, 1.6, z + 3.1);
    saddle.scaling.set(1.35, 0.27, 1);
    saddle.material = leather;
    for (const n of [-1, 1]) {
      const flap = w.box(
        "saddle-leather-flap",
        [x + n * 0.2, 1.34, z + 3.1],
        [0.09, 0.45, 0.28],
        leather,
        parent,
      );
      flap.rotation.z = -n * 0.16;
      const stirrup = MeshBuilder.CreateTorus(
        "saddle-hanging-stirrup",
        { diameter: 0.16, thickness: 0.018, tessellation: 20 },
        scene,
      );
      stirrup.parent = parent;
      stirrup.position.set(x + n * 0.26, 1.0, z + 3.05);
      stirrup.rotation.x = Math.PI / 2;
      stirrup.material = metal;
    }
    w.box("saddle-rack", [x, 1.54, z + 3.1], [0.65, 0.08, 0.28], dark, parent);
    const bucket = MeshBuilder.CreateCylinder(
      "stable-water-bucket",
      {
        height: 0.3,
        diameterTop: 0.34,
        diameterBottom: 0.27,
        tessellation: 20,
      },
      scene,
    );
    bucket.parent = parent;
    bucket.position.set(x, 0.15, z + 4.4);
    bucket.material = metal;
    const handle = MeshBuilder.CreateTorus(
      "bucket-wire-handle",
      { diameter: 0.32, thickness: 0.014, tessellation: 24 },
      scene,
    );
    handle.parent = parent;
    handle.position.set(x, 0.37, z + 4.4);
    handle.rotation.x = Math.PI / 2;
    handle.material = metal;
  }
}

function farmEquipment(w: World, parent: TransformNode, level: any) {
  const scene = w.scene,
    root = new TransformNode("field-tractor-and-tools", scene);
  const layout = farmLayout(level.id);
  root.parent = parent;
  root.position.set(layout.x, 0, layout.z);
  root.rotation.y = layout.parked ? layout.yaw : -Math.PI / 2;
  root.scaling.setAll(layout.scale);
  root.metadata = {
    baseX: layout.x,
    amplitude: layout.amplitude,
    frequency: 0.13,
    phase: level.id * 0.73,
    dust: [],
    farmProp: "tractor",
    parked: layout.parked,
    layout: level.id,
  };
  if (!layout.parked) w.farmVehicles.push(root);
  const paint = w.mat("aged-tractor-sage-paint", layout.paint, 0.12, 0.73),
    cream = w.mat("tractor-wheel-ivory", "#d4cbb2", 0.2, 0.63),
    rubber = w.mat("tractor-tire-rubber", "#232a25", 0, 0.96),
    glass = w.mat("tractor-dusty-cab-window", "#8caeac", 0.22, 0.3),
    metal = w.materials.metal;
  const box = (n: string, p: number[], s: number[], m: any, r = root) =>
    w.box(n, p, s, m, r);
  const wheel = (x: number, y: number, z: number, radius: number) => {
    const pivot = new TransformNode("tractor-wheel", scene);
    pivot.parent = root;
    pivot.position.set(x, y, z);
    pivot.metadata = { rollingRadius: radius };
    const tire = MeshBuilder.CreateTorus(
      "tractor-tread-tire",
      { diameter: radius * 1.6, thickness: radius * 0.43, tessellation: 24 },
      scene,
    );
    tire.parent = pivot;
    tire.rotation.z = Math.PI / 2;
    tire.material = rubber;
    const hub = MeshBuilder.CreateCylinder(
      "tractor-steel-wheel-rim",
      { height: radius * 0.37, diameter: radius * 0.91, tessellation: 20 },
      scene,
    );
    hub.parent = pivot;
    hub.rotation.z = Math.PI / 2;
    hub.material = cream;
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI * 2) / 14;
      const tread = box(
        "tractor-raised-chevron-tread",
        [
          Math.sin(i % 2) * 0.015,
          Math.cos(a) * radius * 0.84,
          Math.sin(a) * radius * 0.84,
        ],
        [radius * 0.53, 0.08, 0.16],
        rubber,
        pivot,
      );
      tread.rotation.x = -a;
      tread.rotation.z = i % 2 ? 0.13 : -0.13;
    }
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const bolt = MeshBuilder.CreateSphere(
        "tractor-wheel-lug",
        { diameter: 0.035, segments: 4 },
        scene,
      );
      bolt.parent = pivot;
      bolt.position.set(
        x > 0 ? 0.17 : -0.17,
        Math.cos(a) * radius * 0.24,
        Math.sin(a) * radius * 0.24,
      );
      bolt.material = metal;
    }
  };
  for (const side of [-1, 1]) {
    wheel(side * 0.81, 0.7, 0.65, 0.82);
    wheel(side * 0.7, 0.39, -1.15, 0.46);
    box(
      "tractor-rear-fender",
      [side * 0.83, 1.45, 0.65],
      [0.38, 0.1, 1.3],
      paint,
    );
  }
  box("tractor-chassis", [0, 0.6, -0.1], [0.8, 0.26, 2.4], metal);
  box("tractor-rounded-bonnet", [0, 1.02, -0.75], [0.79, 0.65, 1.36], paint);
  box("tractor-front-grille", [0, 1.0, -1.45], [0.7, 0.47, 0.045], metal);
  for (let i = 0; i < 10; i++)
    box(
      "tractor-grille-slot",
      [(i - 4.5) * 0.057, 1.0, -1.48],
      [0.021, 0.39, 0.02],
      cream,
    );
  box("tractor-cab-floor", [0, 1.05, 0.6], [0.95, 0.09, 1.05], paint);
  box("tractor-cab-roof", [0, 2.2, 0.55], [1.13, 0.1, 1.32], cream);
  for (const x of [-0.47, 0.47])
    for (const z of [0.02, 1.1])
      box(
        "tractor-cab-window-pillar",
        [x, 1.66, z],
        [0.045, 1.05, 0.045],
        paint,
      );
  box("tractor-windscreen", [0, 1.69, -0.005], [0.86, 0.85, 0.025], glass);
  box("tractor-rear-cab-window", [0, 1.7, 1.1], [0.86, 0.83, 0.025], glass);
  box("tractor-driver-seat", [0, 1.22, 0.65], [0.53, 0.2, 0.49], rubber);
  const back = box(
    "tractor-seat-back",
    [0, 1.48, 0.88],
    [0.53, 0.45, 0.12],
    rubber,
  );
  back.rotation.x = 0.1;
  const steering = MeshBuilder.CreateTorus(
    "tractor-steering-wheel",
    { diameter: 0.34, thickness: 0.025, tessellation: 20 },
    scene,
  );
  steering.parent = root;
  steering.position.set(0, 1.5, 0.15);
  steering.rotation.x = 0.5;
  steering.material = rubber;
  const exhaust = MeshBuilder.CreateCylinder(
    "tractor-exhaust-stack",
    { height: 1.04, diameter: 0.072, tessellation: 12 },
    scene,
  );
  exhaust.parent = root;
  exhaust.position.set(0.32, 1.7, -0.83);
  exhaust.material = metal;
  box("tractor-exhaust-cap", [0.32, 2.23, -0.83], [0.11, 0.025, 0.11], metal);
  const light = w.mat("tractor-headlamp-glass", "#eee1b0", 0.25, 0.25);
  for (const x of [-0.28, 0.28]) {
    const m = MeshBuilder.CreateSphere(
      "tractor-round-headlight",
      { diameter: 0.15, segments: 12 },
      scene,
    );
    m.parent = root;
    m.position.set(x, 1.11, -1.49);
    m.scaling.z = 0.35;
    m.material = light;
  }
  const cloth = MeshBuilder.CreatePlane(
    "tractor-roof-cloth-pennant",
    { width: 0.44, height: 0.24, sideOrientation: Mesh.DOUBLESIDE },
    scene,
  );
  cloth.parent = root;
  cloth.position.set(0.56, 2.4, 0.62);
  cloth.material = w.materials.clothRed;
  cloth.metadata = { vehicleCloth: true };
  if (!layout.parked) vehicleDust(w, root, parent);
  farmContact(w, root, 0, 0, 2.4, 3.8);
  // Separate slow lanes keep farm traffic clear of every target's centreline.
  if (level.id === 8 || level.id === 5) {
    const r = new TransformNode("parked-combine-harvester", scene);
    r.parent = parent;
    r.position.set(12.5, 0, 36);
    r.rotation.y = -0.2;
    r.metadata = {
      baseX: 12.5,
      amplitude: 3.0,
      frequency: 0.095,
      phase: 1.6,
      dust: [],
    };
    w.farmVehicles.push(r);
    vehicleDust(w, r, parent);
    const ochre = w.mat("combine-faded-ochre", "#b19a4e", 0.12, 0.8);
    w.box("combine-body", [0, 1.5, 0], [2.5, 2.15, 4.2], ochre, r);
    w.box("combine-grain-hopper", [0, 2.8, 0.3], [2.6, 0.65, 2.1], ochre, r);
    w.box("combine-cab", [0, 2.3, -1.8], [1.65, 1.4, 1.3], glass, r);
    w.box("combine-roof", [0, 3.04, -1.8], [1.9, 0.12, 1.6], cream, r);
    for (const side of [-1, 1])
      for (const z of [-1.25, 1.4]) {
        const wheel = new TransformNode("combine-wheel-pivot", scene);
        wheel.parent = r;
        wheel.position.set(side * 1.3, 0.65, z);
        wheel.metadata = { rollingRadius: z < 0 ? 0.76 : 0.61 };
        const tire = MeshBuilder.CreateTorus(
          "combine-tire",
          { diameter: z < 0 ? 1.2 : 0.9, thickness: 0.32, tessellation: 20 },
          scene,
        );
        tire.parent = wheel;
        tire.rotation.z = Math.PI / 2;
        tire.material = rubber;
      }
    w.box("combine-header", [0, 0.45, -3.1], [5, 0.32, 1.1], ochre, r);
    for (let x = -2.3; x < 2.4; x += 0.3)
      w.box(
        "combine-cutting-finger",
        [x, 0.42, -3.7],
        [0.06, 0.06, 0.7],
        metal,
        r,
      );
    const auger = MeshBuilder.CreateCylinder(
      "combine-unloading-auger",
      { height: 4, diameter: 0.22, tessellation: 12 },
      scene,
    );
    auger.parent = r;
    auger.position.set(2.4, 2.6, 0.4);
    auger.rotation.z = -1.38;
    auger.material = ochre;
    mergeFarmParts(r);
  }
  mergeFarmParts(root);
  const scenery = buildHayCart(w, parent, level, layout);
  parent.metadata = {
    ...parent.metadata,
    farmSet: {
      level: level.id,
      tractor: root.name,
      cart: scenery.cart.name,
      haystack: scenery.haystack.name,
      parked: layout.parked,
      clearFiringCorridor: true,
    },
  };
}

function vehicleDust(w: World, vehicle: TransformNode, parent: TransformNode) {
  let material = w.scene.getMaterialByName(
    "farm-track-dust",
  ) as StandardMaterial;
  if (!material) {
    const texture = new DynamicTexture(
        "farm-dust-soft-mask",
        { width: 64, height: 64 },
        w.scene,
        false,
      ),
      c = texture.getContext() as CanvasRenderingContext2D,
      g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, "rgba(194,177,131,.50)");
    g.addColorStop(0.45, "rgba(194,177,131,.24)");
    g.addColorStop(1, "rgba(194,177,131,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    texture.update();
    texture.hasAlpha = true;
    material = new StandardMaterial("farm-track-dust", w.scene);
    material.diffuseTexture = texture;
    material.useAlphaFromDiffuseTexture = true;
    material.transparencyMode = 2;
    material.backFaceCulling = false;
    material.disableLighting = true;
    material.emissiveColor = new Color3(0.7, 0.65, 0.52);
    w.levelMaterials.push(material);
  }
  for (let i = 0; i < 5; i++) {
    const puff = MeshBuilder.CreatePlane(
      "low-farm-road-dust",
      { size: 1 },
      w.scene,
    );
    puff.parent = parent;
    puff.billboardMode = Mesh.BILLBOARDMODE_ALL;
    puff.material = material;
    puff.isPickable = false;
    puff.alphaIndex = 1;
    vehicle.metadata.dust.push(puff);
  }
}

// Different working areas, rather than a single harvest set repeated on one stage.
function farmLayout(id: number) {
  const layouts: Record<
    number,
    {
      x: number;
      z: number;
      parked: boolean;
      amplitude: number;
      yaw: number;
      scale: number;
      paint: string;
      cartX: number;
      cartZ: number;
      hayX: number;
      hayZ: number;
    }
  > = {
    3: {
      x: -5.8,
      z: 14,
      parked: true,
      amplitude: 0,
      yaw: 0.36,
      scale: 0.82,
      paint: "#687f70",
      cartX: 4.7,
      cartZ: 10.5,
      hayX: 5.7,
      hayZ: 14.5,
    },
    4: {
      x: -7.3,
      z: 18,
      parked: false,
      amplitude: 1.55,
      yaw: 0,
      scale: 1,
      paint: "#6b8067",
      cartX: 5.6,
      cartZ: 12.5,
      hayX: -5.3,
      hayZ: 9.5,
    },
    5: {
      x: -8.3,
      z: 22,
      parked: false,
      amplitude: 2.1,
      yaw: 0,
      scale: 1,
      paint: "#66836f",
      cartX: 5.2,
      cartZ: 11.5,
      hayX: -5.8,
      hayZ: 10.5,
    },
    6: {
      x: 7.6,
      z: 19,
      parked: true,
      amplitude: 0,
      yaw: -0.5,
      scale: 0.92,
      paint: "#a69763",
      cartX: -5.4,
      cartZ: 12,
      hayX: 5.5,
      hayZ: 10,
    },
    7: {
      x: -9.2,
      z: 23,
      parked: false,
      amplitude: 1.3,
      yaw: 0,
      scale: 0.94,
      paint: "#65786b",
      cartX: 6.7,
      cartZ: 15,
      hayX: -6,
      hayZ: 13,
    },
    8: {
      x: -7.3,
      z: 18,
      parked: false,
      amplitude: 2.2,
      yaw: 0,
      scale: 1,
      paint: "#838b66",
      cartX: 5.7,
      cartZ: 11.5,
      hayX: -5.9,
      hayZ: 10.5,
    },
    9: {
      x: 9.3,
      z: 28,
      parked: true,
      amplitude: 0,
      yaw: -0.42,
      scale: 0.88,
      paint: "#697e7b",
      cartX: -6.7,
      cartZ: 16.5,
      hayX: 7.4,
      hayZ: 17,
    },
    10: {
      x: -8.3,
      z: 24,
      parked: true,
      amplitude: 0,
      yaw: 0.42,
      scale: 1.05,
      paint: "#997757",
      cartX: 6.6,
      cartZ: 13.5,
      hayX: -5.6,
      hayZ: 12.5,
    },
  };
  return layouts[id] || layouts[4];
}

/** Bake only static siblings of the same material; wheel and cloth joints stay live. */
function mergeFarmParts(root: TransformNode) {
  const parents = [...root.getChildTransformNodes().reverse(), root];
  for (const parent of parents) {
    if (parent.isDisposed()) continue;
    parent.computeWorldMatrix(true);
    const inverse = Matrix.Invert(parent.getWorldMatrix());
    const groups = new Map<any, Mesh[]>();
    for (const node of parent.getChildren(undefined, true)) {
      if (
        !(node instanceof Mesh) ||
        !node.geometry ||
        !node.material ||
        node.metadata?.vehicleCloth ||
        node.metadata?.keepSeparate
      )
        continue;
      const a = groups.get(node.material) || [];
      a.push(node);
      groups.set(node.material, a);
    }
    let index = 0;
    for (const [material, meshes] of groups) {
      if (meshes.length < 2) continue;
      const positions: number[] = [],
        normals: number[] = [],
        uvs: number[] = [],
        indices: number[] = [];
      for (const source of meshes) {
        source.computeWorldMatrix(true);
        const v = VertexData.ExtractFromMesh(source);
        v.transform(source.getWorldMatrix().multiply(inverse));
        const offset = positions.length / 3;
        positions.push(...Array.from(v.positions || []));
        normals.push(...Array.from(v.normals || []));
        uvs.push(
          ...Array.from(
            v.uvs || new Float32Array(((v.positions?.length || 0) / 3) * 2),
          ),
        );
        indices.push(...Array.from(v.indices || []).map((i) => i + offset));
      }
      if (normals.length !== positions.length) {
        normals.length = 0;
        VertexData.ComputeNormals(positions, indices, normals);
      }
      const data = new VertexData();
      data.positions = positions;
      data.normals = normals;
      data.uvs = uvs;
      data.indices = indices;
      const merged = new Mesh(
        parent.name + "-static-" + index++,
        root.getScene(),
      );
      data.applyToMesh(merged);
      merged.parent = parent;
      merged.material = material;
      merged.isPickable = false;
      merged.receiveShadows = true;
      merged.metadata = {
        farmStatic: true,
        mergedParts: meshes.length,
        originalParts: meshes.map((m) => m.name),
      };
      for (const source of meshes) source.dispose(false, false);
    }
  }
  root.metadata = {
    ...root.metadata,
    staticBatches: root.getChildMeshes().filter((m) => m.metadata?.farmStatic)
      .length,
  };
}

function farmContact(
  w: World,
  parent: TransformNode,
  x: number,
  z: number,
  width: number,
  depth: number,
) {
  let material = w.scene.getMaterialByName(
    "farm-contact-shadow-v052",
  ) as StandardMaterial;
  if (!material) {
    const t = new DynamicTexture(
      "farm-ground-contact-mask",
      { width: 64, height: 64 },
      w.scene,
      false,
    );
    const c = t.getContext() as CanvasRenderingContext2D,
      g = c.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,.37)");
    g.addColorStop(0.58, "rgba(255,255,255,.2)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
    t.update();
    t.hasAlpha = true;
    material = new StandardMaterial("farm-contact-shadow-v052", w.scene);
    material.diffuseTexture = t;
    material.useAlphaFromDiffuseTexture = true;
    material.disableLighting = true;
    material.emissiveColor = C("#20281a");
    material.backFaceCulling = false;
    material.transparencyMode = 2;
    w.levelMaterials.push(material);
  }
  const m = MeshBuilder.CreatePlane(
    "farm-soft-contact-shadow",
    { width, height: depth },
    w.scene,
  );
  m.parent = parent;
  m.position.set(x, 0.012, z);
  m.rotation.x = Math.PI / 2;
  m.material = material;
  m.isPickable = false;
  m.metadata = { keepSeparate: true, contactShadow: true };
  return m;
}

function buildHayCart(
  w: World,
  parent: TransformNode,
  level: any,
  layout: ReturnType<typeof farmLayout>,
) {
  const scene = w.scene,
    cart = new TransformNode("weathered-wooden-hay-cart-L" + level.id, scene),
    wood = w.materials.wood,
    dark = w.materials.darkWood,
    metal = w.materials.metal;
  cart.parent = parent;
  cart.position.set(layout.cartX, 0, layout.cartZ);
  cart.rotation.y = (level.id % 2 ? -0.25 : 0.28) * (layout.cartX > 0 ? 1 : -1);
  cart.metadata = {
    farmProp: "cart",
    parked: true,
    loaded: [3, 5, 8, 10].includes(level.id),
  };
  const box = (n: string, p: number[], s: number[], m: any, r = cart) =>
    w.box(n, p, s, m, r);
  box("cart-oak-chassis", [0, 0.52, 0], [1.35, 0.17, 2.32], dark);
  for (let i = 0; i < 8; i++)
    box(
      "cart-floor-plank",
      [(i - 3.5) * 0.177, 0.65, 0],
      [0.169, 0.1, 2.23],
      wood,
    );
  for (const side of [-1, 1]) {
    for (const y of [0.78, 0.98, 1.18])
      box(
        "cart-weathered-side-plank",
        [side * 0.75, y, 0],
        [0.065, 0.16, 2.28],
        wood,
      );
    for (const z of [-1.11, 1.11]) {
      box("cart-upright", [side * 0.77, 0.95, z], [0.09, 0.73, 0.09], dark);
      box(
        "cart-iron-corner-strap",
        [side * 0.818, 0.95, z],
        [0.012, 0.56, 0.11],
        metal,
      );
    }
    const shaft = box(
      "cart-long-draw-shaft",
      [side * 0.48, 0.6, -2.05],
      [0.075, 0.075, 2.05],
      wood,
    );
    shaft.rotation.x = 0.075;
  }
  for (const z of [-1.12, 1.12])
    for (const y of [0.78, 0.98, 1.18])
      box("cart-tailgate-plank", [0, y, z], [1.46, 0.16, 0.065], wood);
  for (const z of [-0.75, 0.75]) {
    box("cart-forged-axle", [0, 0.42, z], [1.95, 0.095, 0.095], metal);
    for (const side of [-1, 1]) {
      const rim = MeshBuilder.CreateTorus(
        "cart-iron-wheel-band",
        { diameter: 0.81, thickness: 0.035, tessellation: 28 },
        scene,
      );
      rim.parent = cart;
      rim.position.set(side * 0.94, 0.43, z);
      rim.rotation.z = Math.PI / 2;
      rim.material = metal;
      const wooden = MeshBuilder.CreateTorus(
        "cart-wooden-wheel",
        { diameter: 0.74, thickness: 0.065, tessellation: 28 },
        scene,
      );
      wooden.parent = cart;
      wooden.position.copyFrom(rim.position);
      wooden.rotation.copyFrom(rim.rotation);
      wooden.material = dark;
      for (let i = 0; i < 10; i++) {
        const spoke = box(
          "cart-wheel-oak-spoke",
          [side * 0.94, 0.43, z],
          [0.042, 0.71, 0.032],
          wood,
        );
        spoke.rotation.x = (i * Math.PI) / 5;
      }
      const hub = MeshBuilder.CreateCylinder(
        "cart-wheel-greased-hub",
        { height: 0.18, diameter: 0.15, tessellation: 16 },
        scene,
      );
      hub.parent = cart;
      hub.position.set(side * 0.95, 0.43, z);
      hub.rotation.z = Math.PI / 2;
      hub.material = metal;
    }
  }
  const hay = w.mat("cart-and-haystack-fibres-L" + level.id, "#ffffff", 0, 1),
    tex = w.textures["/assets/materials/dry-hay-v1.png"].clone();
  tex.uScale = 2.2;
  tex.vScale = 1.4;
  hay.albedoTexture = tex;
  const rope = w.mat("field-cart-hemp-rope-L" + level.id, "#988662", 0, 1);
  if (cart.metadata.loaded) {
    for (const z of [-0.6, 0.18, 0.7]) {
      box("cart-bound-straw-load", [0, 1.06, z], [1.15, 0.62, 0.56], hay);
      for (const x of [-0.34, 0.34])
        box("cart-bale-twine", [x, 1.382, z], [0.018, 0.012, 0.57], rope);
    }
  } else {
    const tool = new TransformNode("cart-leaning-pitchfork", scene);
    tool.parent = cart;
    tool.position.set(-0.42, 1.02, 0.08);
    tool.rotation.z = -0.22;
    box("pitchfork-wood-handle", [0, 0, 0], [0.033, 1.65, 0.033], wood, tool);
    box("pitchfork-shoulder", [0, -0.7, 0], [0.27, 0.045, 0.045], metal, tool);
    for (const x of [-0.12, -0.04, 0.04, 0.12])
      box(
        "pitchfork-forged-tine",
        [x, -0.84, -0.04],
        [0.018, 0.31, 0.035],
        metal,
        tool,
      );
    box(
      "cart-folded-canvas",
      [0.26, 0.74, 0.5],
      [0.6, 0.07, 0.45],
      w.materials.clothCream,
    );
  }
  for (let i = 0; i < 4; i++) {
    const loop = MeshBuilder.CreateTorus(
      "cart-hemp-coil",
      { diameter: 0.27 + i * 0.008, thickness: 0.012, tessellation: 22 },
      scene,
    );
    loop.parent = cart;
    loop.position.set(0.82, 0.88, 0.24 + i * 0.02);
    loop.rotation.z = Math.PI / 2;
    loop.material = rope;
  }
  mergeFarmParts(cart);
  farmContact(w, parent, layout.cartX, layout.cartZ, 2.35, 3.0);
  const stack = new TransformNode("hand-built-haystack-L" + level.id, scene);
  stack.parent = parent;
  stack.position.set(layout.hayX, 0, layout.hayZ);
  stack.rotation.y = level.id * 0.37;
  stack.metadata = { farmProp: "haystack", parked: true };
  const mound = MeshBuilder.CreateLathe(
    "irregular-stacked-hay",
    {
      shape: [
        new Vector3(0.84, 0.04, 0),
        new Vector3(0.94, 0.17, 0),
        new Vector3(0.81, 0.55, 0),
        new Vector3(0.67, 0.97, 0),
        new Vector3(0.51, 1.35, 0),
        new Vector3(0.18, 1.73, 0),
        new Vector3(0.04, 1.84, 0),
      ],
      tessellation: 36,
      cap: Mesh.CAP_ALL,
    },
    scene,
  );
  mound.parent = stack;
  mound.material = hay;
  mound.scaling.z = 0.85;
  const positions = mound.getVerticesData("position")!;
  for (let i = 0; i < positions.length; i += 3) {
    const a = Math.atan2(positions[i + 2], positions[i]),
      h = positions[i + 1],
      f =
        1 + 0.038 * Math.sin(a * 9 + h * 4) + 0.022 * Math.cos(a * 17 - h * 6);
    positions[i] *= f;
    positions[i + 2] *= f;
  }
  mound.setVerticesData("position", positions);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, mound.getIndices()!, normals);
  mound.setVerticesData("normal", normals);
  mound.refreshBoundingInfo();
  mound.receiveShadows = true;
  for (let i = 0; i < 28; i++) {
    const a = i * 2.399,
      r = 0.75 + (i % 5) * 0.06,
      m = box(
        "loose-straw-at-haystack",
        [Math.sin(a) * r, 0.025, Math.cos(a) * r],
        [0.006, 0.005, 0.12 + (i % 4) * 0.03],
        hay,
        stack,
      );
    m.rotation.y = a;
  }
  mergeFarmParts(stack);
  farmContact(w, parent, layout.hayX, layout.hayZ, 2.2, 2);
  return { cart, haystack: stack };
}
