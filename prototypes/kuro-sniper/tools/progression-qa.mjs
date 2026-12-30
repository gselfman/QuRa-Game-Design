import { chromium } from "@playwright/test";
import fs from "node:fs";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist"],
});
const errors = [],
  report = {};
try {
  const context = await b.newContext({
      viewport: { width: 1280, height: 720 },
    }),
    p = await context.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.status() + " " + r.url());
  });
  await p.goto("http://127.0.0.1:5178/?qa=1");
  await p.waitForFunction(() => !!window.__KS_QA__, undefined, {
    timeout: 90000,
  });
  await p.locator("#choose").click();
  await p.locator('[data-level="2"]').click();
  await p.waitForTimeout(700);
  await p.screenshot({ path: "qa/v04-stable-overview.png" });
  await p.keyboard.press("q");
  await p.waitForTimeout(300);
  await p.screenshot({ path: "qa/v04-stable-scope.png" });
  report.stable = await p.evaluate(() => {
    const q = window.__KS_QA__,
      w = q.world;
    return {
      horses: w.environment.getChildMeshes().filter((m) => m.metadata?.horse)
        .length,
      windows: w.environment
        .getChildMeshes()
        .filter((m) => m.name === "stable-window-sill").length,
      pitch: w.pitch,
      yaw: w.yaw,
      guide: w.scopeGuide(),
      hit: w.scene.pickWithRay(w.camera.getForwardRay(30))?.pickedMesh?.name,
    };
  });
  assert.equal(report.stable.horses, 4);
  assert(report.stable.windows >= 8);
  assert.equal(report.stable.hit, "C01-bullseye");
  for (const [x, y] of [
    [1180, 200],
    [70, 600],
    [1120, 600],
  ]) {
    await p.mouse.move(500, 300);
    await p.mouse.down();
    await p.mouse.move(x, y, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(80);
  }
  const nav = await p.evaluate(() => ({
    yaw: window.__KS_QA__.world.yaw,
    guide: window.__KS_QA__.world.scopeGuide(),
  }));
  assert(Math.abs(nav.yaw) <= 0.052);
  await p.keyboard.press("f");
  await p.keyboard.press("q");
  await p.waitForTimeout(150);
  assert.equal(await p.evaluate(() => window.__KS_QA__.world.scopeGuide()), "");
  await p.locator("#pause").click();
  const left = await p.evaluate(() => window.__KS_QA__.core.remainingS);
  await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => window.__KS_QA__.core.remainingS), left);
  await p.locator("#quit").click();
  // Real projectile and fire button integration, deterministic aim only for scoring checks.
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(5);
    q.freeze(true);
  });
  for (let round = 1; round <= 5; round++) {
    for (let h = 0; h < round; h++) {
      await p.evaluate(() => {
        const q = window.__KS_QA__;
        q.world.aimAt(q.core.targets.find((t) => !t.solved).id);
      });
      await p.waitForTimeout(40);
      await p
        .locator("#fire")
        .dispatchEvent("pointerdown", { pointerId: 8, button: 0 });
      await p.evaluate(() => window.__KS_QA__.advance(1.15));
    }
    if (round < 5) await p.evaluate(() => window.__KS_QA__.advance(1.7));
  }
  assert.equal(await p.evaluate(() => window.__KS_QA__.core.state), "won");
  assert.match(await p.locator("#score-float").textContent(), /XP/);
  await p.waitForSelector("#claim-chest", { timeout: 10000 });
  report.level5 = await p.evaluate(() => ({
    score: window.__KS_QA__.core.score,
    max: window.__KS_QA__.core.maxScore,
    xp: window.__KS_QA__.core.xp,
    progress: JSON.parse(localStorage.getItem("ks-progress-v2")),
  }));
  assert.equal(report.level5.score, report.level5.max);
  await p.screenshot({ path: "qa/v04-level5-result.png" });
  await p.locator("#claim-chest").click();
  await p.locator("#chest-open").click();
  await p.waitForTimeout(750);
  const bank = await p.evaluate(() =>
    JSON.parse(localStorage.getItem("ks-progress-v2")),
  );
  assert.equal(bank.xp, report.level5.xp + 60);
  assert.equal(bank.buffs["Боевой купол"], 1);
  await p.screenshot({ path: "qa/v04-chest-open.png" });
  await p.locator("#chest-back").click();
  await p.locator("#rewards-close").click();
  assert(await p.locator("#next").isVisible());
  await p.locator("#result-home").click();
  await p.reload();
  await p.waitForFunction(() => !!window.__KS_QA__, undefined, {
    timeout: 90000,
  });
  await p.locator("#rewards").click();
  await p.locator('[data-chest="5"]').click();
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("ks-progress-v2")).xp,
    ),
    bank.xp,
  );
  await p.locator("#chest-back").click();
  await p.locator("#rewards-close").click();
  report.persistence = { xp: bank.xp, buffCount: 1, reopen: "no duplicate" };
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(10);
    q.freeze(true);
    q.core.quiet = false;
  });
  report.patterns = [];
  for (let n = 0; n < 25; n++) {
    await p.evaluate(() => window.__KS_QA__.advance(0.4));
    await p.waitForTimeout(20);
    const data = await p.evaluate(() => {
      const q = window.__KS_QA__;
      return q.core.targets.map((t) => ({
        code: t.code,
        mode: t.mode,
        speed: t.velocityX,
        facing: t.facing,
        visibleScale: q.world.actors.find((a) => a.id === t.id).rig.root.scaling
          .x,
        stop: t.stopRemainingS,
      }));
    });
    report.patterns.push(data);
    for (const t of data)
      if (Math.abs(t.speed) > 0.01)
        assert.equal(Math.sign(t.visibleScale), Math.sign(t.speed));
  }
  assert(report.patterns.flat().some((t) => t.stop > 2));
  await p.evaluate(() => window.__KS_QA__.ads(true));
  await p.waitForTimeout(100);
  await p.screenshot({ path: "qa/v04-finale-patterns.png" });
  // Stop windows are long enough to shoot each stationary balloon without chasing a sine wave.
  for (let i = 0; i < 5; i++) {
    await p.evaluate((i) => {
      const q = window.__KS_QA__;
      for (let n = 0; n < 1200 && q.core.targets[i].stopRemainingS < 1.8; n++)
        q.advance(0.025);
      const t = q.core.targets[i],
        x = t.x - q.core.wind * q.core.level.targetDiameterM * 0.38;
      q.world.yaw = Math.atan2(x, 1000);
      q.world.pitch = Math.atan2(t.y - 1.5, Math.hypot(x, 1000));
    }, i);
    await p.waitForTimeout(40);
    await p
      .locator("#fire")
      .dispatchEvent("pointerdown", { pointerId: 9, button: 0 });
    await p.evaluate(() => window.__KS_QA__.advance(1.36));
  }
  report.finale = await p.evaluate(() => ({
    state: window.__KS_QA__.core.state,
    hits: window.__KS_QA__.core.hits,
    ammo: window.__KS_QA__.core.ammo,
    errors: window.__KS_QA__.core.mistakes,
    time: window.__KS_QA__.core.elapsedS,
  }));
  assert.equal(report.finale.state, "won");
  assert.equal(report.finale.hits, 5);
  assert.equal(report.finale.ammo, 7);
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(1);
    q.freeze(true);
    q.advance(61);
  });
  await p.waitForSelector("#next", { timeout: 10000 });
  assert.match(await p.locator("#modal-card").textContent(), /Время вышло/);
  report.timeout = "visible result";
  await p.setViewportSize({ width: 844, height: 390 });
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(2);
    q.freeze(true);
    q.ads(true);
  });
  await p.waitForTimeout(200);
  await p.screenshot({ path: "qa/v04-stable-mobile.png" });
  for (const id of ["#time-left", "#score", "#fire", "#breath"]) {
    const r = await p.locator(id).boundingBox();
    assert(
      r.x >= 0 && r.y >= 0 && r.x + r.width <= 844 && r.y + r.height <= 390,
    );
  }
  assert.equal(errors.length, 0, errors.join("\n"));
  fs.writeFileSync(
    "qa/v04-progression-report.json",
    JSON.stringify({ ...report, errors }, null, 2),
  );
  console.log(
    JSON.stringify({
      stable: report.stable,
      level5: report.level5,
      persistence: report.persistence,
      finale: report.finale,
      errors,
    }),
  );
} finally {
  await b.close();
}
