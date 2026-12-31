/**
 * Original, shared close-up material finish for the existing QuRa prop meshes.
 * These are surface shaders for fictional game props, not manufacturing/CAD data.
 * No extra meshes, render passes, image downloads, or per-frame CPU work.
 */
import {
  Color3,
  DynamicTexture,
  PBRMaterial,
  Scene,
  Texture,
  TransformNode,
  Vector2,
} from "@babylonjs/core";

type FinishKind = "blued-steel" | "satin-steel" | "walnut" | "rubber" | "paint" | "brass" | "optical-glass";
type Maps = { normal: DynamicTexture; orm: DynamicTexture; color?: DynamicTexture };
export type WeaponFinishReport = {
  version: string;
  families: number;
  materials: number;
  textures: number;
  mapResolution: number;
  extraMeshes: 0;
  extraRenderPasses: 0;
  kinds: Record<string, number>;
};
const VERSION = "surface-0.5.1";
const SIZE = 256;
const resources = new WeakMap<Scene, Map<string, Maps>>();
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const TAU = Math.PI * 2;
const color = (hex: string) => Color3.FromHexString(hex).toLinearSpace();

// A deterministic integer hash keeps the finish stable between launches.
function noise(x: number, y: number, salt: number) {
  let h = Math.imul(x ^ salt, 374761393) ^ Math.imul(y + salt, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function texture(scene: Scene, name: string, pixels: Uint8ClampedArray, linear: boolean, repeat: number) {
  const t = new DynamicTexture(`weapon-finish-${name}`, { width: SIZE, height: SIZE }, scene, true, Texture.TRILINEAR_SAMPLINGMODE);
  const c = t.getContext() as CanvasRenderingContext2D;
  const image = c.createImageData(SIZE, SIZE);
  image.data.set(pixels);
  c.putImageData(image, 0, 0);
  t.update(false);
  t.gammaSpace = !linear;
  t.wrapU = Texture.WRAP_ADDRESSMODE;
  t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.uScale = t.vScale = repeat;
  t.anisotropicFilteringLevel = 4;
  t.metadata = { originalProcedural: true, source: "QuRa weapon-finish.ts", license: "project-original", mapResolution: SIZE };
  return t;
}
function maps(scene: Scene, kind: string): Maps {
  let cache = resources.get(scene);
  if (!cache) { cache = new Map(); resources.set(scene, cache); }
  const existing = cache.get(kind);
  if (existing) return existing;
  const h = new Float32Array(SIZE * SIZE);
  const rough = new Float32Array(SIZE * SIZE);
  const c = new Uint8ClampedArray(SIZE * SIZE * 4);
  const orm = new Uint8ClampedArray(c.length);
  const n = new Uint8ClampedArray(c.length);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x;
    const fine = noise(x, y, 721);
    // All broad components repeat at integral frequencies to avoid visible seams.
    const line = Math.sin(TAU * x * 27 / SIZE + Math.sin(TAU * y * 2 / SIZE) * .14);
    const broad = Math.sin(TAU * x * 3 / SIZE) * Math.sin(TAU * y * 4 / SIZE);
    if (kind === "steel") {
      const cut = line * .036 + (fine - .5) * .042;
      h[i] = cut;
      rough[i] = .86 + (fine - .5) * .14 + broad * .055;
      const base = 237 + cut * 38 + broad * 4;
      c.set([base - 3, base - 1, base, 255], i * 4);
    } else if (kind === "walnut") {
      const pore = Math.pow(Math.max(0, Math.sin(TAU * x * 31 / SIZE + Math.sin(TAU * y * 2 / SIZE) * .8)), 16);
      h[i] = pore * -.12 + (fine - .5) * .025;
      rough[i] = .82 + pore * .14 + (fine - .5) * .08;
    } else if (kind === "rubber") {
      const grain = noise(x >> 1, y >> 1, 347);
      const pebbles = Math.pow(grain, 3);
      h[i] = pebbles * .065 + (fine - .5) * .025;
      rough[i] = .92 + (grain - .5) * .12;
    } else {
      h[i] = (fine - .5) * .025 + broad * .008;
      rough[i] = .88 + (fine - .5) * .13 + broad * .04;
    }
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = y * SIZE + x, p = i * 4;
    const dx = (h[y * SIZE + (x + 1) % SIZE] - h[y * SIZE + (x + SIZE - 1) % SIZE]) * .8;
    const dy = (h[((y + 1) % SIZE) * SIZE + x] - h[((y + SIZE - 1) % SIZE) * SIZE + x]) * .8;
    const length = Math.hypot(dx, dy, 1);
    n.set([127.5 - dx / length * 127.5, 127.5 - dy / length * 127.5, 127.5 + 127.5 / length, 255], p);
    // glTF/Babylon standard packed map: AO in R, roughness in G, metal in B.
    // The material scalar is the physical roughness/metalness maximum.
    orm.set([255, clamp(rough[i]) * 255, 255, 255], p);
  }
  const repeat = kind === "walnut" ? 9 : kind === "rubber" ? 18 : 12;
  const result: Maps = {
    normal: texture(scene, `${kind}-normal`, n, true, repeat),
    orm: texture(scene, `${kind}-roughness`, orm, true, repeat),
    ...(kind === "steel" ? { color: texture(scene, "steel-finish", c, false, repeat) } : {}),
  };
  result.normal.level = kind === "walnut" ? .64 : kind === "rubber" ? .56 : .38;
  cache.set(kind, result);
  return result;
}
function classify(m: PBRMaterial): FinishKind {
  const name = m.name.toLowerCase();
  if (/glass|lens/.test(name)) return "optical-glass";
  if (/walnut/.test(name)) return "walnut";
  if (/rubber|contact.pad|matte.contact/.test(name)) return "rubber";
  if (/brass|bronze/.test(name)) return "brass";
  if (/satin|stainless/.test(name)) return "satin-steel";
  if (/enamel|ceramic/.test(name)) return "paint";
  return "blued-steel";
}
/** Invoke once after all imported weapon roots load, before cosmetic clones. */
export function applyWeaponFinish(scene: Scene, roots: Record<string, TransformNode>): WeaponFinishReport {
  const seen = new Set<PBRMaterial>();
  const report: WeaponFinishReport = { version: VERSION, families: Object.keys(roots).length, materials: 0, textures: 0, mapResolution: SIZE, extraMeshes: 0, extraRenderPasses: 0, kinds: {} };
  for (const root of Object.values(roots)) for (const mesh of root.getChildMeshes()) {
    const m = mesh.material;
    if (!(m instanceof PBRMaterial) || seen.has(m)) continue;
    seen.add(m);
    const kind = classify(m);
    report.kinds[kind] = (report.kinds[kind] ?? 0) + 1;
    report.materials++;
    if (m.metadata?.quraWeaponFinishVersion === VERSION) continue;
    m.metadata = { ...m.metadata, quraWeaponFinishVersion: VERSION, quraWeaponSurface: kind };
    m.environmentIntensity = kind === "optical-glass" ? 1.05 : .95;
    m.enableSpecularAntiAliasing = true;
    m.clearCoat.isEnabled = false;
    m.anisotropy.isEnabled = false;
    m.useRoughnessFromMetallicTextureAlpha = false;
    m.useRoughnessFromMetallicTextureGreen = true;
    m.useMetallnessFromMetallicTextureBlue = true;
    m.useAmbientOcclusionFromMetallicTextureRed = false;
    if (kind === "optical-glass") {
      // Coated lens: a restrained cold reflection, never a luminous blue toy.
      m.albedoColor = color("#63847f");
      m.metallic = 0;
      m.roughness = .065;
      m.alpha = .74;
      m.clearCoat.isEnabled = true;
      m.clearCoat.intensity = .9;
      m.clearCoat.roughness = .045;
      continue;
    }
    const finish = maps(scene, kind === "walnut" ? "walnut" : kind === "rubber" ? "rubber" : kind === "paint" ? "paint" : "steel");
    m.bumpTexture = finish.normal;
    m.metallicTexture = finish.orm;
    if (kind === "walnut") {
      // Preserve the existing original photographic walnut albedo and UVs.
      m.metallic = 0;
      m.albedoColor = new Color3(.88, .83, .76);
      m.roughness = .56;
      // Oiled open-pore wood has a thin wax sheen, not clear plastic varnish.
      m.clearCoat.isEnabled = true;
      m.clearCoat.intensity = .09;
      m.clearCoat.roughness = .38;
    } else if (kind === "rubber") {
      m.metallic = 0;
      m.albedoColor = color("#252828");
      m.roughness = .94;
    } else if (kind === "paint") {
      m.metallic = .10;
      m.roughness = .66;
      // Leave each family enamel tint intact; the roughness is a real coating.
    } else {
      m.albedoTexture = finish.color ?? null;
      m.albedoColor = color(kind === "satin-steel" ? "#9ba7ac" : kind === "brass" ? "#a0814f" : "#424c53");
      m.metallic = kind === "brass" ? .88 : .96;
      m.roughness = kind === "satin-steel" ? .35 : kind === "brass" ? .37 : .43;
      // Stretch the mild machining highlight, not the geometry silhouette.
      m.anisotropy.isEnabled = true;
      m.anisotropy.intensity = kind === "satin-steel" ? .32 : .18;
      m.anisotropy.direction = new Vector2(0, 1);
    }
  }
  report.textures = [...(resources.get(scene)?.values() ?? [])].reduce((n, set) => n + (set.color ? 3 : 2), 0);
  scene.metadata = { ...scene.metadata, quraWeaponFinish: report };
  return report;
}
