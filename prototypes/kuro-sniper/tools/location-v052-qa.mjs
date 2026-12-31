import { chromium } from "@playwright/test";
import fs from "node:fs";
import assert from "node:assert/strict";
const base = process.env.QURA_LOCATION_QA_URL || "http://127.0.0.1:5195/";
const out = "qa/v052";
fs.mkdirSync(out, { recursive: true });
const report = {
  base,
  levels: [],
  errors: [],
  failedRequests: [],
  screenshots: [],
};
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist"],
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => report.errors.push(String(e)));
  p.on("response", (r) => {
    if (r.status() >= 400)
      report.failedRequests.push(`${r.status()} ${r.url()}`);
  });
  await p.goto(new URL("?qa=1&location-audit=0.5.2", base).href);
  await p.waitForFunction(() => !!window.__KS_QA__, undefined, {
    timeout: 90000,
  });
  await p.evaluate(() => {
    const w = window.__KS_QA__.world;
    // Reuse live constructors; a second differently hashed Babylon import
    // registers global engine extensions twice in Vite development mode.
    window.LocationQA_B = {
      Vector3: w.camera.position.constructor,
      Ray: w.scene.createPickingRay(0, 0, null, w.camera).constructor,
    };
  });
  for (const id of [3, 4, 5, 6, 7, 8, 9, 10]) {
    await p.evaluate((id) => {
      const q = window.__KS_QA__;
      q.start(id);
      q.freeze(true);
      q.core.round = id === 10 ? 1 : 5;
      q.core.setupRound();
      q.world.setActors(q.core.targets);
      q.world.low = false;
      q.world.yaw = 0;
    }, id);
    await p.waitForTimeout(500);
    const data = await p.evaluate(() => {
      const q = window.__KS_QA__,
        w = q.world,
        B = window.LocationQA_B;
      const props = w.detailRoot
        .getChildTransformNodes()
        .filter((n) => n.metadata?.farmProp);
      const atmosphere = w.scene.getTransformNodeByName(
        `location-atmosphere-L${w.level.id}`,
      );
      const geometry = props.flatMap((n) =>
        n.getChildMeshes().filter((m) => !m.metadata?.contactShadow),
      );
      const blocked = [],
        origin = new B.Vector3(0, 1.5, 0);
      // Real triangles and target rays at twelve phases of the vehicle lane.
      for (let phase = 0; phase < 12; phase++) {
        const time = q.core.time;
        q.core.time = phase * 5;
        w.animateFarmVehicles(true);
        for (const m of geometry) m.computeWorldMatrix(true);
        for (const t of q.core.targets) {
          const end = new B.Vector3(t.x, t.y, w.level.distanceM),
            delta = end.subtract(origin),
            ray = new B.Ray(origin, delta.normalizeToNew(), delta.length());
          for (const m of geometry)
            if (ray.intersectsMesh(m, false).hit)
              blocked.push({ phase, target: t.id, mesh: m.name });
        }
        q.core.time = time;
      }
      w.animateFarmVehicles(true);
      const batches = geometry.filter((m) => m.metadata?.farmStatic);
      return {
        level: w.level.id,
        props: props.map((n) => ({
          type: n.metadata.farmProp,
          position: n.position.asArray(),
          parked: n.metadata.parked,
          meshes: n.getChildMeshes().length,
          batches: n.metadata.staticBatches,
        })),
        activeVehicles: w.farmVehicles.length,
        wheelJoints: w.detailRoot
          .getChildTransformNodes()
          .filter((n) => n.metadata?.rollingRadius).length,
        clothJoints: geometry.filter((m) => m.metadata?.vehicleCloth).length,
        staticBatches: batches.length,
        originalStaticParts: batches.reduce(
          (n, m) => n + m.metadata.mergedParts,
          0,
        ),
        atmosphericQuads: atmosphere?.getChildMeshes().length,
        effectQuads:
          w.detailRoot
            .getChildMeshes()
            .filter(
              (m) =>
                m.metadata?.contactShadow || m.name === "low-farm-road-dust",
            ).length + (atmosphere?.getChildMeshes().length || 0),
        atmosphere: atmosphere?.metadata,
        blocked,
        hayPhoto: w.scene.materials.find(
          (m) => m.name === `cart-and-haystack-fibres-L${w.level.id}`,
        )?.albedoTexture?.url,
      };
    });
    assert.deepEqual(data.props.map((x) => x.type).sort(), [
      "cart",
      "haystack",
      "tractor",
    ]);
    assert(data.wheelJoints >= 4);
    assert.equal(data.clothJoints, 1);
    assert(data.staticBatches > 8);
    assert(data.originalStaticParts > 150);
    assert.equal(data.atmosphericQuads, 10);
    assert(data.effectQuads <= 24);
    assert.equal(data.blocked.length, 0, JSON.stringify(data.blocked));
    assert(data.hayPhoto?.includes("dry-hay-v1"));
    report.levels.push(data);
    if ([3, 6, 9].includes(id)) {
      const file = `${out}/location-${String(id).padStart(2, "0")}-overview.png`;
      await p.screenshot({ path: file });
      report.screenshots.push(file);
    }
  }
  report.lowDetail = await p.evaluate(async () => {
    const w = window.__KS_QA__.world;
    w.low = true;
    await new Promise((r) => setTimeout(r, 150));
    const root = w.scene.getTransformNodeByName("location-atmosphere-L10");
    const result = {
      atmosphereEnabled: root.isEnabled(),
      detailEnabled: w.detailRoot.isEnabled(),
      liveEffectQuads: root.getChildMeshes().filter((m) => m.isEnabled())
        .length,
    };
    w.low = false;
    return result;
  });
  assert.equal(report.lowDetail.atmosphereEnabled, false);
  assert.equal(report.lowDetail.liveEffectQuads, 0);
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(6);
    q.freeze(true);
    q.world.low = false;
  });
  await p.waitForTimeout(400);
  report.motion = await p.evaluate(async () => {
    const w = window.__KS_QA__.world,
      root = w.scene.getTransformNodeByName("location-atmosphere-L6"),
      before = root.getChildMeshes().map((m) => m.position.asArray());
    await new Promise((r) => setTimeout(r, 450));
    return {
      before,
      after: root.getChildMeshes().map((m) => m.position.asArray()),
      materialAlpha: root
        .getChildMeshes()
        .filter((m) => m.metadata?.mist)
        .map((m) => m.material.alpha),
      changesGlobalFog: root.metadata.modifiesGlobalFog,
    };
  });
  assert.notDeepEqual(report.motion.before, report.motion.after);
  assert(report.motion.materialAlpha.every((x) => x <= 0.13));
  assert.equal(report.motion.changesGlobalFog, false);
  // Close inspection uses actual in-game objects and materials; no replacement render.
  await p.evaluate(() => {
    const w = window.__KS_QA__.world;
    w.engine.stopRenderLoop();
    w.scene.customRenderTargets = [];
    for (const e of document.querySelectorAll("#hud,#toast,#hint,#menus"))
      e.style.visibility = "hidden";
  });
  for (const type of ["cart", "tractor", "haystack"]) {
    await p.evaluate((type) => {
      const w = window.__KS_QA__.world,
        B = window.LocationQA_B,
        n = w.detailRoot
          .getChildTransformNodes()
          .find((n) => n.metadata?.farmProp === type),
        c = n.position;
      w.camera.position.copyFrom(c).addInPlace(new B.Vector3(3.2, 2.2, -4.1));
      w.camera.setTarget(
        c.add(new B.Vector3(0, type === "cart" ? 0.85 : 1, 0)),
      );
      w.camera.fov = 0.7;
      w.scene.activeCamera = w.camera;
      w.scene.render();
    }, type);
    await p.waitForTimeout(120);
    const file = `${out}/farm-${type}-detail.png`;
    await p.screenshot({ path: file });
    report.screenshots.push(file);
  }
  assert.equal(report.errors.length, 0, report.errors.join("\n"));
  assert.equal(
    report.failedRequests.length,
    0,
    report.failedRequests.join("\n"),
  );
  report.passed = true;
} catch (e) {
  report.passed = false;
  report.failure = String(e);
  process.exitCode = 1;
} finally {
  fs.writeFileSync(
    `${out}/location-atmosphere-runtime.json`,
    JSON.stringify(report, null, 2),
  );
  await browser.close();
  console.log(
    JSON.stringify({
      passed: report.passed,
      levels: report.levels.length,
      errors: report.errors,
      failedRequests: report.failedRequests,
      failure: report.failure,
      screenshots: report.screenshots,
    }),
  );
}
