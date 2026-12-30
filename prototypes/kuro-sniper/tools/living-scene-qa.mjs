import { chromium } from "@playwright/test";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist"],
});
const errors = [];
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
p.on("pageerror", (e) => errors.push(String(e)));
p.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
p.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status() + " " + r.url());
});
try {
  await p.goto("http://127.0.0.1:5178/?qa=1");
  await p.waitForFunction(() => !!window.__KS_QA__, undefined, {
    timeout: 90000,
  });
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(1);
    q.freeze(true);
    q.core.round = 5;
    q.core.setupRound();
    q.world.yaw = 0;
  });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: "qa/v03-booth.png" });
  const scene = await p.evaluate(() => {
    const w = window.__KS_QA__.world;
    return {
      hay: w.scene.getMeshByName("scattered-straw-and-hay").getTotalVertices(),
      poster: !!w.scene.getMeshByName("poultry-yard-original-figma-poster"),
      bulbs: w.bulbs.length,
      bulbColor: w.bulbs[0].material.emissiveColor.asArray(),
    };
  });
  assert(scene.hay > 10000);
  assert(scene.poster);
  assert(scene.bulbs > 5);
  await p.evaluate(() => window.__KS_QA__.advance(1));
  await p.waitForTimeout(100);
  assert.notDeepEqual(
    scene.bulbColor,
    await p.evaluate(() =>
      window.__KS_QA__.world.bulbs[0].material.emissiveColor.asArray(),
    ),
  );
  await p.locator("#aim").click();
  const dot = await p
    .locator("#reticle i")
    .evaluate((e) => ({
      width: parseFloat(getComputedStyle(e).width),
      glow: getComputedStyle(e).boxShadow,
    }));
  assert.equal(dot.width, 6);
  assert.notEqual(dot.glow, "none");
  await p.evaluate(() => window.__KS_QA__.world.aimAt("C01"));
  await p.waitForTimeout(100);
  await p.locator("#fire").click();
  await p.evaluate(() => window.__KS_QA__.advance(0.11));
  await p.waitForTimeout(150);
  assert(await p.evaluate(() => window.__KS_QA__.world.particles.length >= 6));
  await p.evaluate(() => window.__KS_QA__.advance(0.25));
  await p.waitForTimeout(150);
  const fall = await p.evaluate(() => {
    const q = window.__KS_QA__;
    return {
      y: q.world.actors[0].root.position.y,
      left: q.world.actors[0].rig.wingL.rotation.z,
      right: q.world.actors[0].rig.wingR.rotation.z,
    };
  });
  assert(fall.y > 0 && fall.y < 1.47);
  assert.notEqual(fall.left, fall.right);
  await p.screenshot({ path: "qa/v03-fall.png" });
  await p.evaluate(() => window.__KS_QA__.advance(0.6));
  await p.waitForTimeout(100);
  assert(await p.evaluate(() => window.__KS_QA__.world.actors[0].landed));
  const x1 = await p.evaluate(
    () => window.__KS_QA__.world.actors[0].root.position.x,
  );
  await p.evaluate(() => window.__KS_QA__.advance(2.2));
  await p.waitForTimeout(100);
  const x2 = await p.evaluate(
    () => window.__KS_QA__.world.actors[0].root.position.x,
  );
  assert(Math.abs(x2 - x1) > 0.25);
  await p.screenshot({ path: "qa/v03-floor-walk.png" });
  await p.evaluate(() => window.__KS_QA__.advance(2.4));
  await p.waitForTimeout(100);
  const peck = await p.evaluate(
    () => window.__KS_QA__.world.actors[0].rig.head.position.y,
  );
  await p.evaluate(() => window.__KS_QA__.advance(0.2));
  await p.waitForTimeout(100);
  assert.notEqual(
    peck,
    await p.evaluate(
      () => window.__KS_QA__.world.actors[0].rig.head.position.y,
    ),
  );
  await p.screenshot({ path: "qa/v03-peck.png" });
  const locations = [];
  for (const id of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    await p.evaluate((id) => {
      const q = window.__KS_QA__;
      q.start(id);
      q.freeze(true);
      q.core.round = id === 10 ? 1 : 5;
      q.core.setupRound();
      q.world.yaw = 0;
    }, id);
    await p.waitForTimeout(600);
    const data = await p.evaluate(() => {
      const w = window.__KS_QA__.world;
      return {
        level: w.level.id,
        props: w.detailRoot.getChildMeshes().length,
        gunMeshes: w.gun.getChildMeshes().length,
      };
    });
    assert(data.props > 0);
    assert(data.gunMeshes >= 8);
    locations.push(data);
    await p.screenshot({
      path: `qa/v03-location-${String(id).padStart(2, "0")}.png`,
    });
  }
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(2);
    q.freeze(true);
    q.world.aimAt("C01");
  });
  await p.waitForTimeout(100);
  await p.locator("#fire").click();
  await p.waitForTimeout(650);
  assert(await p.evaluate(() => window.__KS_QA__.world.casings.length > 0));
  assert.equal(errors.length, 0, errors.join("\n"));
  const report = {
    scene,
    dot,
    fall,
    walkDistance: Math.abs(x2 - x1),
    locations,
    casing: "visible",
    errors,
  };
  fs.writeFileSync(
    "qa/v03-living-scene-report.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
