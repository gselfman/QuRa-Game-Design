import {
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  StandardMaterial,
  TransformNode,
} from "@babylonjs/core";
import type { World } from "./world";

export type LocationAtmosphere = {
  root: TransformNode;
  update(dt: number): void;
  /** Level materials/textures remain owned by World.setup's normal cleanup. */
  dispose(): void;
};

/** Local air detail; no full-screen blur, exposure change or reticle obstruction. */
export function setupAtmosphere(w: World, level: any): LocationAtmosphere {
  const root = new TransformNode("location-atmosphere-L" + level.id, w.scene);
  root.parent = w.environment;
  const outside = level.id >= 3;
  const particles: {
    mesh: Mesh;
    x: number;
    y: number;
    z: number;
    phase: number;
    mist: boolean;
  }[] = [];

  const mask = (name: string, mist: boolean) => {
    const texture = new DynamicTexture(
      name,
      { width: 64, height: 64 },
      w.scene,
      false,
    );
    const c = texture.getContext() as CanvasRenderingContext2D;
    c.clearRect(0, 0, 64, 64);
    if (mist) {
      // Overlapping wisps avoid a conspicuous repeated oval on the ground.
      for (let i = 0; i < 5; i++) {
        const x = 10 + i * 11;
        const y = 31 + Math.sin(i * 2.3) * 7;
        const g = c.createRadialGradient(x, y, 0, x, y, 20);
        g.addColorStop(0, "rgba(255,255,255,.16)");
        g.addColorStop(0.52, "rgba(255,255,255,.065)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(0, 0, 64, 64);
      }
    } else {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 31);
      g.addColorStop(0, "rgba(255,255,255,.8)");
      g.addColorStop(0.25, "rgba(255,255,255,.35)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    }
    texture.hasAlpha = true;
    texture.update();
    return texture;
  };

  const material = (name: string, mist: boolean) => {
    const m = new StandardMaterial(name, w.scene);
    m.diffuseTexture = mask(name + "-soft-mask", mist);
    m.useAlphaFromDiffuseTexture = true;
    m.disableLighting = true;
    m.emissiveColor = Color3.FromHexString(
      mist ? (level.id === 9 ? "#ead1b4" : "#d2d8ca") : "#f6e5bb",
    );
    m.specularColor = Color3.Black();
    m.backFaceCulling = false;
    m.transparencyMode = 2;
    // At most about 2% opacity per mist wisp; dust remains small and local.
    m.alpha = mist ? (level.id === 7 ? 0.13 : 0.085) : outside ? 0.3 : 0.42;
    w.levelMaterials.push(m);
    return m;
  };
  const dust = material("sunlit-air-motes-v052", false);

  if (outside) {
    const haze = material("low-ground-air-v052", true);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 ? 1 : -1;
      const near = i < 2;
      const mesh = MeshBuilder.CreatePlane(
        "side-lane-ground-wisp",
        {
          width: near ? 3.8 : 5.2,
          height: near ? 0.28 : 0.4,
        },
        w.scene,
      );
      mesh.parent = root;
      mesh.material = haze;
      mesh.billboardMode = Mesh.BILLBOARDMODE_Y;
      mesh.isPickable = false;
      mesh.alphaIndex = 0;
      mesh.metadata = { atmosphere: true, mist: true, sideLane: true };
      const x = side * (near ? 5.7 : 10.1);
      const z = near ? 8.5 : 24;
      const y = near ? 0.15 : 0.21;
      mesh.position.set(x, y, z);
      particles.push({ mesh, x, y, z, phase: i * 1.83 + level.id, mist: true });
    }
  }

  // Six outdoor / eight indoor motes; no particle system or large sprites.
  for (let i = 0; i < (outside ? 6 : 8); i++) {
    const mesh = MeshBuilder.CreatePlane(
      "sunlit-floating-mote",
      {
        size: 0.011 + (i % 3) * 0.003,
      },
      w.scene,
    );
    mesh.parent = root;
    mesh.material = dust;
    mesh.billboardMode = Mesh.BILLBOARDMODE_ALL;
    mesh.isPickable = false;
    mesh.alphaIndex = 1;
    mesh.metadata = { atmosphere: true, mote: true, sideLane: true };
    const side = i % 2 ? 1 : -1;
    const x = side * (1.9 + (i % 3) * 1.15);
    const y = 0.6 + ((i * 7 + level.id) % 13) / 8;
    const z = 2.9 + ((i * 11 + level.id) % 17) / 3;
    mesh.position.set(x, y, z);
    particles.push({ mesh, x, y, z, phase: i * 2.399 + level.id, mist: false });
  }
  root.metadata = {
    atmosphere: true,
    version: "0.5.2",
    quads: particles.length,
    mistQuads: outside ? 4 : 0,
    lowDetailQuads: 0,
    centralFiringCorridorClear: true,
    modifiesGlobalFog: false,
  };
  let time = 0;
  let visible = !w.low;
  root.setEnabled(visible);
  return {
    root,
    update(dt: number) {
      if (root.isDisposed()) return;
      if (visible === w.low) {
        visible = !w.low;
        root.setEnabled(visible);
      }
      if (!visible || w.core?.paused) return;
      time += Math.max(0, Math.min(dt, 0.1));
      const wind = Math.max(-2, Math.min(2, Number(w.core?.wind) || 0));
      for (const p of particles) {
        const s = time * (p.mist ? 0.13 : 0.21) + p.phase;
        p.mesh.position.x =
          p.x +
          Math.sin(s) * (p.mist ? 0.22 : 0.095) +
          Math.sin(time * 0.07) * wind * 0.025;
        p.mesh.position.y = p.y + Math.cos(s * 0.7) * (p.mist ? 0.015 : 0.07);
        p.mesh.position.z = p.z + Math.sin(s * 0.83) * (p.mist ? 0.08 : 0.04);
        p.mesh.visibility = p.mist
          ? 0.8 + Math.sin(s) * 0.12
          : 0.55 + Math.sin(s * 1.23) * 0.28;
      }
    },
    dispose() {
      if (!root.isDisposed()) root.dispose(false, false);
    },
  };
}
