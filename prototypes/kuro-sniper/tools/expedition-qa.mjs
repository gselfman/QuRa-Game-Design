import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { CATALOG } from "../src/economy.mjs";

// Fresh Playwright storage only: never attaches to the owner's browser/profile.
const input = new URL(process.env.KS_QA_URL || "http://127.0.0.1:5185/?qa=1");
const normal = new URL(input);
normal.searchParams.delete("qa");
const qaURL = new URL(input);
qaURL.searchParams.set("qa", "1");
const output = process.env.KS_QA_REPORT || "qa/v05-expedition-report.json";
fs.mkdirSync(path.dirname(output), { recursive: true });
const shot = (name) => output.replace(/\.json$/, `-${name}.png`);
const report = {
  url: input.href,
  steps: [],
  errors: [],
  failedRequests: [],
  screenshots: [],
  startedAt: new Date().toISOString(),
  syntheticProfile: true,
};
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist"],
});
let page,
  plannedNavigation = false,
  closing = false;
const watchdog = setTimeout(() => {
  report.errors.push("Exceeded four-minute QA budget");
  void browser.close();
}, 240000);
async function step(name, run) {
  const time = Date.now();
  try {
    const result = await run();
    report.steps.push({ name, passed: true, ms: Date.now() - time, result });
    return result;
  } catch (error) {
    report.steps.push({
      name,
      passed: false,
      ms: Date.now() - time,
      error: String(error),
    });
    throw error;
  }
}
async function screenshot(name) {
  const file = shot(name);
  await page.screenshot({ path: file });
  report.screenshots.push(file);
}
async function boot(url, qa = false) {
  plannedNavigation = true;
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page
    .locator("#loading.hidden")
    .waitFor({ state: "attached", timeout: 120000 });
  if (qa)
    await page.waitForFunction(() => !!window.__KS_QA__, undefined, {
      timeout: 120000,
    });
  plannedNavigation = false;
}
async function home() {
  await page.keyboard.press("Escape");
  await page.locator("#quit").click();
  await page.locator("#home:not(.hidden)").waitFor();
}
async function sampleLens() {
  return page.evaluate(async () => {
    const w = window.__KS_QA__.world,
      s = w.scope.getSize(),
      a = await w.scope.readPixels(
        0,
        0,
        null,
        true,
        false,
        s.width / 2 - 48,
        s.height / 2 - 48,
        96,
        96,
      );
    let sum = 0,
      sq = 0;
    for (let i = 0; i < a.length; i += 4) {
      sum += a[i];
      sq += a[i] * a[i];
    }
    const n = a.length / 4;
    return {
      level: w.level.id,
      sd: Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)),
      frames: w.scopeStatus.frames,
      resolution: s.width,
    };
  });
}
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    locale: "ru-RU",
  });
  await context.addInitScript(() => {
    if (!localStorage.getItem("qura-qa-v05-fixture")) {
      localStorage.setItem(
        "ks-economy-v1",
        JSON.stringify({
          version: 1,
          dollars: 2000,
          totalEarned: 2000,
          owned: {},
          equipped: {},
          attemptCash: {},
          chests: {},
          stageClaims: {},
          contractClaims: {},
        }),
      );
      localStorage.setItem(
        "ks-expedition-prefs",
        JSON.stringify({
          difficulty: "standard",
          position: "balanced",
          music: false,
          musicVolume: 0,
          bulletCam: false,
        }),
      );
      localStorage.setItem(
        "ks-settings",
        JSON.stringify({
          sound: false,
          volume: 0,
          calm: false,
          low: false,
          sensitivity: 100,
        }),
      );
      localStorage.setItem("qura-qa-v05-fixture", "1");
    }
  });
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`);
  });
  page.on("requestfailed", (r) => {
    const error = r.failure()?.errorText || "unknown";
    if (!(closing || (plannedNavigation && /ERR_ABORTED/.test(error))))
      report.failedRequests.push(`${r.url()}: ${error}`);
  });
  await step("ordinary home boots without QA tools", async () => {
    await boot(normal.href);
    assert.match(await page.title(), /QuRa/);
    assert.equal(
      await page.evaluate(() => typeof window.__KS_QA__),
      "undefined",
    );
    await screenshot("home");
    return { title: await page.title() };
  });
  await step(
    "shop has all catalog cards, functional category filters and a real purchase",
    async () => {
      await page.locator("#store-open").click();
      assert.equal(await page.locator(".product-card").count(), CATALOG.length);
      await screenshot("shop-desktop");
      await page.locator('[data-category="Стиль"]').click();
      assert.equal(await page.locator(".product-card").count(), 3);
      await page.locator('[data-category="Все"]').click();
      await page.locator('[data-buy="anemometer"]').click();
      const wallet = await page.evaluate(() =>
        JSON.parse(localStorage.getItem("ks-economy-v1")),
      );
      assert.equal(wallet.dollars, 1910);
      assert(wallet.owned.anemometer);
      assert(wallet.equipped.anemometer);
      return { cards: CATALOG.length, dollars: wallet.dollars };
    },
  );
  await step(
    "shop remains scrollable and usable on a landscape phone",
    async () => {
      await page.setViewportSize({ width: 844, height: 390 });
      await screenshot("shop-mobile-top");
      const panel = page.locator("#expedition-store");
      await panel.hover({ position: { x: 350, y: 180 } });
      await page.mouse.wheel(0, 1500);
      await page.waitForTimeout(150);
      const layout = await panel.evaluate((e) => ({
        scrollTop: e.scrollTop,
        scrollHeight: e.scrollHeight,
        clientHeight: e.clientHeight,
        width: e.getBoundingClientRect().width,
        viewport: innerWidth,
      }));
      assert(layout.scrollHeight > layout.clientHeight);
      assert(layout.scrollTop > 0);
      assert(layout.width <= layout.viewport);
      await screenshot("shop-mobile-scroll");
      await page.setViewportSize({ width: 1280, height: 720 });
      await panel.evaluate((e) => (e.scrollTop = 0));
      return layout;
    },
  );
  await step("handbook opens and lists every weapon profile", async () => {
    await page.locator("#store-back").click();
    await page.locator("#guide-open").click();
    assert.equal(await page.locator(".weapon-sheet").count(), 10);
    assert.equal(await page.locator(".guide-lessons article").count(), 4);
    await screenshot("handbook");
    await page.locator("#guide-back").click();
  });
  await step("isolated QA session restores the saved purchase", async () => {
    await boot(qaURL.href, true);
    assert.equal(
      await page.evaluate(() => window.__KS_QA__.expedition.wallet.dollars),
      1910,
    );
    return { hooks: true, savedPurchase: true };
  });
  await step(
    "free trial uses training rules and cannot issue cash, XP or supply chests",
    async () => {
      await page.locator("#store-open").click();
      await page.locator('[data-trial="optic"]').click();
      await page.evaluate(() => {
        const q = window.__KS_QA__;
        q.freeze(true);
        q.aim(q.core.targets[0].id);
        q.ads(true);
      });
      const before = await page.evaluate(() => {
        const q = window.__KS_QA__;
        return {
          training: q.core.training,
          equipment: q.core.equipment,
          cash: q.expedition.wallet.dollars,
          xp: JSON.parse(localStorage.getItem("ks-progress-v2") || '{"xp":0}')
            .xp,
          chests: Object.keys(q.expedition.wallet.chests).length,
        };
      });
      assert(before.training);
      assert(before.equipment.optic);
      await page.keyboard.press("Space");
      await page.evaluate(() => window.__KS_QA__.advance(0.5));
      await page.waitForTimeout(100);
      const after = await page.evaluate(() => {
        const q = window.__KS_QA__;
        return {
          hits: q.core.hits,
          cash: q.expedition.wallet.dollars,
          xp: JSON.parse(localStorage.getItem("ks-progress-v2") || '{"xp":0}')
            .xp,
          chests: Object.keys(q.expedition.wallet.chests).length,
        };
      });
      assert.equal(after.hits, 1);
      assert.equal(after.cash, before.cash);
      assert.equal(after.xp, before.xp);
      assert.equal(after.chests, before.chests);
      await home();
      return { before, after };
    },
  );
  await step(
    "Expert and stable position change the actual scene and simulation",
    async () => {
      await page.locator("#choose").click();
      await page.locator('[data-difficulty="expert"]').click();
      await page.locator('[data-position="stable"]').click();
      await page.locator('[data-level="4"]').click();
      const state = await page.evaluate(() => {
        const q = window.__KS_QA__;
        return {
          distance: q.core.level.distanceM,
          sceneDistance: q.world.level.distanceM,
          factor: q.core.positionSwayMultiplier,
          position: q.core.position,
          camera: {
            x: q.world.camera.position.x,
            y: q.world.camera.position.y,
            z: q.world.camera.position.z,
          },
        };
      });
      assert.equal(state.distance, 130);
      assert.equal(state.sceneDistance, 130);
      assert.equal(state.factor, 0.65);
      assert.equal(state.position, "stable");
      assert.equal(state.camera.x, -0.55);
      await home();
      await page.locator("#choose").click();
      await page.locator('[data-difficulty="standard"]').click();
      await page.locator('[data-position="balanced"]').click();
      await page.locator('[data-level="2"]').click();
      return state;
    },
  );
  await step(
    "lenses show real detail at near and long ranges including the forest",
    async () => {
      const samples = [];
      for (const id of [2, 9, 10, 11]) {
        await page.evaluate((id) => {
          const q = window.__KS_QA__;
          q.start(id);
          q.freeze(true);
          if (id === 11) {
            q.core.time = 6.4;
            q.core.update(0);
          }
          q.aim(q.core.targets[0].id);
          q.ads(true);
        }, id);
        await page.waitForTimeout(450);
        let sample;
        for (let i = 0; i < 12; i++) {
          sample = await sampleLens();
          if (sample.sd > 5) break;
          await page.waitForTimeout(100);
        }
        assert(sample.sd > 5, `Blank L${id} scope: ${JSON.stringify(sample)}`);
        samples.push(sample);
        if (id === 11) await screenshot("forest-scope");
      }
      return samples;
    },
  );
  await step(
    "zoom interpolates while the outside camera FOV and manual aim stay fixed",
    async () => {
      await page.evaluate(() => {
        const q = window.__KS_QA__;
        q.start(9);
        q.freeze(true);
        q.ads(true);
      });
      await page.waitForTimeout(450);
      const before = await page.evaluate(() => {
        const w = window.__KS_QA__.world;
        return {
          fov: w.camera.fov,
          yaw: w.yaw,
          pitch: w.pitch,
          display: w.displayMagnification,
          target: w.magnification,
        };
      });
      await page.locator("#zoom-in").click();
      const during = await page.evaluate(() => {
        const w = window.__KS_QA__.world;
        return {
          display: w.displayMagnification,
          target: w.magnification,
          fov: w.camera.fov,
          yaw: w.yaw,
          pitch: w.pitch,
        };
      });
      assert(during.target > before.target);
      assert(during.display < during.target);
      assert.equal(during.fov, before.fov);
      assert.equal(during.yaw, before.yaw);
      assert.equal(during.pitch, before.pitch);
      await page.waitForFunction(
        () =>
          Math.abs(
            window.__KS_QA__.world.displayMagnification -
              window.__KS_QA__.world.magnification,
          ) < 0.1,
      );
      return { before, during };
    },
  );
  await step(
    "C really protects from incoming paint and R reloads from finite reserve",
    async () => {
      await page.evaluate(() => {
        const q = window.__KS_QA__;
        q.start(11);
        q.freeze(true);
        q.core.quiet = false;
        q.core.counter = null;
        q.core.incoming = [
          {
            id: "qa-incoming",
            targetId: "C01",
            remaining: 0.2,
            flightS: 1.15,
            from: { x: 1, y: 1, z: q.core.level.distanceM },
          },
        ];
      });
      await page.keyboard.down("KeyC");
      assert.equal(
        await page.evaluate(() => window.__KS_QA__.core.covered),
        true,
      );
      await page.evaluate(() => window.__KS_QA__.advance(0.3));
      assert.equal(
        await page.evaluate(() => window.__KS_QA__.core.playerHealth),
        3,
      );
      await page.keyboard.up("KeyC");
      assert.equal(
        await page.evaluate(() => window.__KS_QA__.core.covered),
        false,
      );
      await page.evaluate(() => (window.__KS_QA__.core.ammo = 3));
      await page.keyboard.down("KeyC");
      await page.keyboard.press("KeyR");
      assert(
        (await page.evaluate(() => window.__KS_QA__.core.reloadRemaining)) > 0,
      );
      await page.evaluate(() => window.__KS_QA__.advance(2.21));
      await page.keyboard.up("KeyC");
      const r = await page.evaluate(() => ({
        ammo: window.__KS_QA__.core.ammo,
        reserve: window.__KS_QA__.core.magazines,
        health: window.__KS_QA__.core.playerHealth,
      }));
      assert.equal(r.ammo, 12);
      assert.equal(r.reserve, 15);
      assert.equal(r.health, 3);
      return r;
    },
  );
  await step(
    "actual paintball projectiles can win the browser duel with crosswind and cover",
    async () => {
      const r = await page.evaluate(() => {
        const q = window.__KS_QA__;
        q.start(11);
        q.freeze(true);
        const g = q.core;
        g.quiet = false;
        g.counter = null;
        q.world.bulletFollowEnabled = false;
        let guard = 0;
        while (g.state === "playing" && guard++ < 30000) {
          g.setCover(true);
          const p = g.ballistics(),
            arrival = g.time + p.flightTimeS,
            target = g.targets.find((t, index) => {
              const a = (arrival + index * 2.45) % 13.2;
              return !t.solved && !t.hidden && a > 6 && a < 10.5;
            });
          if (target && !g.shot && g.cooldown <= 0) {
            const index = g.targets.indexOf(target),
              x =
                target.baseX +
                Math.sin(arrival * 0.45 + index) * 0.28 -
                p.driftM,
              y = 0.8 + Math.sin(arrival * 1.1 + index) * 0.025 + p.dropM,
              d = { x, y: y - 1.5, z: g.level.distanceM },
              n = Math.hypot(d.x, d.y, d.z);
            g.setCover(false);
            if (
              !g.fire(
                { x: 0, y: 1.5, z: 0 },
                { x: d.x / n, y: d.y / n, z: d.z / n },
              )
            )
              throw Error("Rejected physical shot");
            g.setCover(true);
          }
          g.update(1 / 120);
        }
        return {
          state: g.state,
          hits: g.hits,
          health: g.playerHealth,
          ammo: g.ammo,
          elapsed: g.elapsedS,
          dollars: g.cashEarned,
          stageChests: Object.keys(q.expedition.wallet.chests).length,
        };
      });
      assert.equal(r.state, "won");
      assert.equal(r.hits, 5);
      assert.equal(r.health, 3);
      assert.equal(r.ammo, 7);
      assert(r.dollars > 0);
      assert(r.stageChests >= 1);
      await screenshot("forest-won");
      return r;
    },
  );
  await step(
    "bullet camera starts live at muzzle, slows flight, holds the impact clock, and B returns control",
    async () => {
      await page.evaluate(() => {
        const q = window.__KS_QA__;
        q.expedition.prefs.bulletCam = true;
        q.start(3);
        q.freeze(false);
        q.core.quiet = true;
        q.core.counter = null;
        q.aim(q.core.targets[0].id);
        q.ads(true);
      });
      await page.waitForTimeout(80);
      const before = await page.evaluate(() => ({
        yaw: window.__KS_QA__.world.yaw,
        pitch: window.__KS_QA__.world.pitch,
      }));
      await page.keyboard.press("Space");
      await page.waitForFunction(
        () => window.__KS_QA__.world.cinematic,
        undefined,
        { timeout: 20000 },
      );
      const first = await page.evaluate(() => {
        const q = window.__KS_QA__,
          r = q.world.replay;
        return {
          elapsed: q.core.elapsedS,
          shotTime: r.shot.time,
          origin: r.shot.origin,
          telemetry: q.world.flightTelemetry,
          hits: q.core.hits,
        };
      });
      assert(first.shotTime < 0.1);
      assert(first.telemetry.progress < 0.5);
      assert.equal(first.hits, 0);
      await screenshot("bullet-camera");
      await page.waitForFunction(() => window.__KS_QA__.core.lastShot?.resolved, undefined, {timeout: 15000});
      const impact = await page.evaluate(() => ({elapsed:window.__KS_QA__.core.elapsedS,result:window.__KS_QA__.core.lastShot.result}));
      await page.waitForTimeout(160);
      const elapsed = await page.evaluate(() => window.__KS_QA__.core.elapsedS);
      assert(
        Math.abs(elapsed - impact.elapsed) < 0.001,
        `Clock advanced during impact hold: ${impact.elapsed} -> ${elapsed}`,
      );
      await page.keyboard.press("KeyB");
      assert.equal(
        await page.evaluate(() => window.__KS_QA__.world.cinematic),
        false,
      );
      const after = await page.evaluate(() => {
        const w = window.__KS_QA__.world;
        return {
          yaw: w.yaw,
          pitch: w.pitch,
          mainCamera: w.scene.activeCamera === w.camera,
        };
      });
      assert.equal(after.yaw, before.yaw);
      assert.equal(after.pitch, before.pitch);
      assert(after.mainCamera);
      return { first, impact, after };
    },
  );
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.failedRequests, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  try {
    if (page && !page.isClosed()) await screenshot("failure");
  } catch {}
  throw error;
} finally {
  clearTimeout(watchdog);
  closing = true;
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(
  JSON.stringify({
    passed: report.passed,
    steps: report.steps.map((s) => ({ name: s.name, passed: s.passed })),
    errors: report.errors,
    report: output,
  }),
);
