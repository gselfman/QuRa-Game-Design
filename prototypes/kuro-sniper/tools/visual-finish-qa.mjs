import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
const { PNG } = createRequire(import.meta.url)(
  "../node_modules/playwright-core/lib/utilsBundle.js",
);
const base = process.env.KS_QA_URL || "http://127.0.0.1:5185/?qa=1",
  output = process.env.KS_QA_REPORT || "qa/v050/visual-finish-report.json";
fs.mkdirSync(path.dirname(output), { recursive: true });
const report = {
  base,
  steps: [],
  errors: [],
  performance: [],
  limits: [
    "Headless Chrome on this Mac; viewport and 4x CPU emulation are not measurements of a real low-end PC, phone, Safari or a native app.",
    "Frame timings cover warmed scenes, not cold loading or a long-session battery test.",
  ],
  startedAt: new Date().toISOString(),
};
const b = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist"],
});
let p,
  closing = false;
const modelResponses = [];
const guard = setTimeout(() => {
  report.errors.push("Visual QA exceeded four minutes");
  void b.close();
}, 240000);
const snap = async (label) => {
  const file = output.replace(/\.json$/, `-${label}.png`);
  await p.screenshot({ path: file });
  return file;
};
async function step(name, fn) {
  if (process.env.KS_QA_ONLY && !name.includes(process.env.KS_QA_ONLY)) return;
  const t = Date.now();
  try {
    const result = await fn();
    report.steps.push({ name, passed: true, ms: Date.now() - t, result });
    return result;
  } catch (e) {
    report.steps.push({
      name,
      passed: false,
      ms: Date.now() - t,
      error: String(e),
    });
    throw e;
  }
}
async function home() {
  if (await p.locator("#result-home").isVisible()) {
    await p.locator("#result-home").click();
    return;
  }
  if (
    await p.locator("#menus").evaluate((e) => e.classList.contains("hidden"))
  ) {
    await p.keyboard.press("Escape");
    await p.locator("#quit").click();
  }
}
const imagePatch = (file) => {
  const png = PNG.sync.read(fs.readFileSync(file)),
    rgb = [0, 0, 0],
    y = Math.floor(png.height * 0.52);
  let n = 0;
  for (let row = y; row < y + 18; row++)
    for (let x = 10; x < 24; x++) {
      const i = (row * png.width + x) * 4;
      for (let c = 0; c < 3; c++) rgb[c] += png.data[i + c];
      n++;
    }
  return {
    mean: rgb.reduce((a, b) => a + b, 0) / n / 3,
    rgb: rgb.map((v) => v / n),
  };
};
async function sampleCanvas() {
  return p.evaluate(async () => {
    const w = window.__KS_QA__.world,
      a = Array.from(
        await w.engine.readPixels(
          10,
          Math.floor(w.engine.getRenderHeight() * 0.45),
          32,
          24,
        ),
      );
    return {
      pixels: a,
      fov: w.camera.fov,
      projection: Array.from(w.camera.getProjectionMatrix().asArray()),
      yaw: w.yaw,
      pitch: w.pitch,
    };
  });
}
try {
  const ctx = await b.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    locale: "ru-RU",
  });
  await ctx.addInitScript(() => {
    localStorage.setItem(
      "ks-settings",
      JSON.stringify({ sound: false, volume: 0, low: false }),
    );
    localStorage.setItem(
      "ks-expedition-prefs",
      JSON.stringify({
        music: false,
        musicVolume: 0,
        bulletCam: false,
        difficulty: "standard",
        position: "balanced",
        closedEye: false,
      }),
    );
    localStorage.setItem("ks-language", "ru");
  });
  p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => report.errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`);
    if (/ks-rifle-[a-z]+\.glb(?:[?#]|$)/.test(r.url()))
      modelResponses.push(
        r
          .body()
          .then((data) => ({
            file: r.url().split("/").at(-1).split(/[?#]/)[0],
            bytes: data.length,
            sha256: createHash("sha256").update(data).digest("hex"),
          })),
      );
  });
  p.on("requestfailed", (r) => {
    if (!closing) report.errors.push(`${r.url()}: ${r.failure()?.errorText}`);
  });
  await p.goto(base, { waitUntil: "domcontentloaded", timeout: 90000 });
  await p.waitForFunction(() => !!window.__KS_QA__?.expedition, undefined, {
    timeout: 120000,
  });
  await step(
    "clip idle and active lens-wipe effects; launch six current weapon models",
    async () => {
      const models = await Promise.all(modelResponses);
      assert.equal(models.length, 6);
      for (const model of models) {
        const local = fs.readFileSync(
          path.resolve("public/assets/models/v03", model.file),
        );
        assert.equal(
          model.sha256,
          createHash("sha256").update(local).digest("hex"),
        );
      }
      const selection = [];
      for (const level of [1, 3, 5, 7, 9, 11]) {
        await p.evaluate((level) => {
          const q = window.__KS_QA__;
          q.start(level);
          q.freeze(true);
          q.ads(false);
        }, level);
        await p.waitForTimeout(100);
        const gun = await p.evaluate(() => {
          const q = window.__KS_QA__,
            children = q.world.gun.getChildMeshes();
          return {
            level: q.core.level.id,
            family: q.core.loadout.family,
            name: q.world.gun.name,
            enabled: q.world.gun.isEnabled(),
            parts: children.length,
            vertices: children.reduce(
              (sum, m) => sum + m.getTotalVertices(),
              0,
            ),
          };
        });
        assert(gun.enabled && gun.parts > 0 && gun.vertices > 0);
        selection.push(gun);
        if (level === 11) await snap("paintball-model");
      }
      assert.equal(new Set(selection.map((s) => s.family)).size, 6);
      await p.evaluate(() => {
        const q = window.__KS_QA__;
        q.start(9);
        q.freeze(true);
        q.ads(true);
      });
      if (
        !(await p.evaluate(() => window.__KS_QA__.expedition.prefs.closedEye))
      )
        await p.locator("#scope-eye-toggle").click();
      await p.waitForTimeout(200);
      const outside = (file) => {
        const png = PNG.sync.read(fs.readFileSync(file));
        return [
          [10, 350],
          [10, 600],
        ].map(([x, y]) => {
          const i = (y * png.width + x) * 4,
            rgb = Array.from(png.data.slice(i, i + 3));
          return { x, y, rgb, mean: rgb.reduce((a, b) => a + b) / 3 };
        });
      };
      const idle = outside(await snap("wipe-fixed-idle"));
      assert(idle.every((v) => v.mean < 5));
      const started = await p.evaluate(() => {
        const c = window.__KS_QA__.core;
        c.water = 0.92;
        return c.wipe();
      });
      assert(started);
      await p.waitForFunction(() =>
        document.querySelector("#wipe-sweep").classList.contains("wiping"),
      );
      const active = outside(await snap("wipe-fixed-active"));
      assert(active.every((v) => v.mean < 5));
      await p.evaluate(() => window.__KS_QA__.advance(1.3));
      await p.waitForTimeout(150);
      const after = outside(await snap("wipe-fixed-after"));
      assert(after.every((v) => v.mean < 5));
      const state = await p.evaluate(() => {
        const q = window.__KS_QA__,
          s = document.querySelector("#wipe-sweep"),
          r = s.parentElement;
        return {
          water: q.core.water,
          wiping: q.core.wiping,
          opacity: getComputedStyle(s).opacity,
          clip: getComputedStyle(r).overflow,
          radius: getComputedStyle(r).borderRadius,
        };
      });
      assert.equal(state.water, 0);
      assert.equal(state.wiping, 0);
      assert.equal(state.opacity, "0");
      assert.equal(state.clip, "hidden");
      return { models, selection, idle, active, after, state };
    },
  );
  await step(
    "open-eye and closed-eye modes preserve the outside canvas and use a visible HTML mask",
    async () => {
      await p.evaluate(() => {
        const q = window.__KS_QA__;
        q.start(9);
        q.freeze(true);
        q.aim(q.core.targets[0].id);
        q.ads(true);
      });
      await p.waitForTimeout(800);
      assert(
        await p
          .locator("#scope-surround")
          .evaluate((e) => e.classList.contains("hidden")),
      );
      const before = await sampleCanvas(),
        open = await snap("eye-open");
      await p.locator("#scope-eye-toggle").click();
      await p.waitForFunction(
        () =>
          !document
            .querySelector("#scope-surround")
            .classList.contains("hidden"),
      );
      await p.waitForTimeout(150);
      const after = await sampleCanvas(),
        closed = await snap("eye-closed");
      assert.equal(after.fov, before.fov);
      assert.deepEqual(after.projection, before.projection);
      assert.equal(after.yaw, before.yaw);
      assert.equal(after.pitch, before.pitch);
      const meanAbs =
        before.pixels.reduce(
          (sum, v, i) => sum + Math.abs(v - after.pixels[i]),
          0,
        ) / before.pixels.length;
      assert(meanAbs < 0.5, `Outside canvas changed: ${meanAbs}`);
      const a = imagePatch(open),
        z = imagePatch(closed);
      assert(
        a.mean > z.mean + 15,
        `HTML mask not visibly darker: ${JSON.stringify({ a, z })}`,
      );
      const mask = await p
        .locator("#scope-surround")
        .evaluate((e) => ({
          mask: getComputedStyle(e).maskImage,
          display: getComputedStyle(e).display,
        }));
      assert(mask.mask.includes("radial-gradient"));
      const target = await p.evaluate(async () => {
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
        let n = a.length / 4;
        return {
          sd: Math.sqrt(sq / n - (sum / n) ** 2),
          frames: w.scopeStatus.frames,
        };
      });
      assert(target.sd > 5);
      await snap("reticle-target");
      return {
        outsideMeanAbsoluteDifference: meanAbs,
        screenOpen: a,
        screenClosed: z,
        mask,
        target,
        screens: [open, closed],
      };
    },
  );
  await step(
    "all photographic gear loads and the three camouflage comparisons open real photo dialogs",
    async () => {
      await home();
      await p.locator("#store-open").click();
      assert.equal(await p.locator(".product-card").count(), 15);
      const cards = p.locator(".product-card");
      for (let i = 0; i < (await cards.count()); i++) {
        await cards.nth(i).scrollIntoViewIfNeeded();
        const img = cards.nth(i).locator("img.gear-photo");
        if (await img.count()) await img.evaluate((image) => image.decode());
      }
      const images = await p
        .locator("#expedition-store img.gear-photo")
        .evaluateAll((all) =>
          all.map((img) => ({
            src: img.currentSrc,
            width: img.naturalWidth,
            height: img.naturalHeight,
            complete: img.complete,
          })),
        );
      assert(images.length >= 12);
      assert(images.every((i) => i.complete && i.width > 0));
      await p.locator("#expedition-store").evaluate((e) => (e.scrollTop = 0));
      await snap("store-photographs");
      await p.locator('[data-category="Маскировка"]').click();
      assert.equal(await p.locator("[data-comparison]").count(), 3);
      await snap("costumes");
      const comparisons = [];
      for (const id of ["smock", "ghillie", "invisible"]) {
        const thumb = await p
          .locator(`[data-comparison="${id}"]`)
          .locator("..")
          .locator("img")
          .getAttribute("src");
        await p.locator(`[data-comparison="${id}"]`).click();
        const dialog = p.locator("dialog[open]");
        await dialog.locator("img").evaluate((i) => i.decode());
        const info = await dialog.evaluate((e) => ({
          text: e.textContent,
          image: e.querySelector("img").getAttribute("src"),
          width: e.querySelector("img").naturalWidth,
        }));
        assert.equal(info.image, thumb);
        assert(info.text.includes("Без костюма"));
        assert(info.text.includes("В костюме"));
        assert(info.width > 1000);
        await snap(`comparison-${id}`);
        comparisons.push({ id, ...info });
        await dialog.locator("header button").click();
        assert.equal(await p.locator("dialog[open]").count(), 0);
      }
      await p.locator("#store-back").click();
      return {
        photoCards: images.length,
        vectorCards: 15 - images.length,
        images,
        comparisons,
      };
    },
  );
  await step(
    "English and French settings localize the eye selector and camouflage dialog",
    async () => {
      const result = [];
      for (const code of ["en", "fr"]) {
        await p.locator("#menu-settings").click();
        await p.locator("#setting-language").selectOption(code);
        assert.equal(
          await p.evaluate(() => window.__KS_QA__.i18n.getLocale()),
          code,
        );
        const eye = await p.locator("#scope-vision-label").textContent(),
          options = await p
            .locator("#setting-scope-vision option")
            .allTextContents();
        assert.equal(
          eye,
          code === "en" ? "Scope vision" : "Vue dans la lunette",
        );
        assert(!/[А-Яа-яЁё]/.test(options.join("")));
        await p.locator("#settings .back-settings").click();
        await p.locator("#store-open").click();
        await p.locator('[data-category="Маскировка"]').click();
        await p.locator('[data-comparison="ghillie"]').click();
        const dialog = p.locator("dialog[open]");
        const labels = await dialog
          .locator(".comparison-labels span")
          .allTextContents();
        assert(labels.every((x) => !/[А-Яа-яЁё]/.test(x)));
        await snap(`comparison-${code}`);
        await dialog.locator("header button").click();
        const missing = await p.evaluate(() =>
          window.__KS_QA__.i18n.getMissingTranslations(),
        );
        assert.deepEqual(missing, []);
        result.push({ locale: code, eye, options, labels, missing });
        await p.locator("#store-back").click();
      }
      return result;
    },
  );
  await step(
    "left click shoots once, drag aims without shooting, arrows and wheel control the weapon",
    async () => {
      await p.evaluate(() => {
        const q = window.__KS_QA__;
        q.start(4);
        q.freeze(true);
        q.ads(false);
        document.activeElement?.blur();
      });
      const before = await p.evaluate(() => ({
        ammo: window.__KS_QA__.core.ammo,
        yaw: window.__KS_QA__.world.yaw,
      }));
      await p.mouse.click(640, 350);
      const click = await p.evaluate(() => window.__KS_QA__.core.ammo);
      assert.equal(click, before.ammo - 1);
      await p.mouse.move(640, 350);
      await p.mouse.down();
      await p.mouse.move(675, 338, { steps: 5 });
      await p.mouse.up();
      const drag = await p.evaluate(() => ({
        ammo: window.__KS_QA__.core.ammo,
        yaw: window.__KS_QA__.world.yaw,
      }));
      assert.equal(drag.ammo, click);
      assert(Math.abs(drag.yaw - before.yaw) > 0.00001);
      await p.keyboard.press("ArrowLeft");
      const arrow = await p.evaluate(() => window.__KS_QA__.world.yaw);
      assert.notEqual(arrow, drag.yaw);
      await p.evaluate(() => {
        const q = window.__KS_QA__;
        q.start(9);
        q.freeze(true);
        q.ads(true);
      });
      const zoom = await p.evaluate(() => window.__KS_QA__.world.magnification);
      await p.mouse.move(640, 350);
      await p.mouse.wheel(0, -100);
      await p.waitForTimeout(100);
      const zoomAfter = await p.evaluate(
        () => window.__KS_QA__.world.magnification,
      );
      assert(zoomAfter > zoom);
      return { before, afterClickAmmo: click, drag, arrow, zoom, zoomAfter };
    },
  );
  await step(
    "measure warmed low-mode scenes with fourfold CPU throttling",
    async () => {
      await home();
      await p.locator("#menu-settings").click();
      await p.locator("#setting-low").check();
      await p.locator("#settings .back-settings").click();
      await p.setViewportSize({ width: 960, height: 540 });
      const cdp = await ctx.newCDPSession(p);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      for (const level of [5, 11]) {
        await p.evaluate((level) => {
          const q = window.__KS_QA__;
          q.start(level);
          q.freeze(false);
          q.core.training = true;
          q.core.counter = null;
          q.core.time = 2;
          if (level === 5) {
            q.core.round = 5;
            q.core.setupRound();
          }
          q.ads(true);
        }, level);
        await p.waitForTimeout(800);
        const sample = await p.evaluate(
          () =>
            new Promise((resolve) => {
              const frames = [];
              let last = performance.now(),
                warm = 8,
                drawStart = null;
              function frame(now) {
                if (warm > 0) {
                  warm--;
                  if (!warm)
                    drawStart =
                      window.__KS_QA__.world.engine._drawCalls?.current ?? null;
                } else frames.push(now - last);
                last = now;
                if (frames.length < 64) requestAnimationFrame(frame);
                else {
                  frames.sort((a, b) => a - b);
                  const w = window.__KS_QA__.world,
                    g = w.engine._gl,
                    ext = g.getExtension("WEBGL_debug_renderer_info");
                  resolve({
                    level: w.level.id,
                    low: w.low,
                    frames: frames.length,
                    medianMs: frames[32],
                    p95Ms: frames[Math.floor(frames.length * 0.95)],
                    minMs: frames[0],
                    maxMs: frames.at(-1),
                    drawCallCounterCumulative:
                      w.engine._drawCalls?.current ?? null,
                    drawCallCounterStart: drawStart,
                    drawCallsPerFrameEstimated:
                      drawStart === null
                        ? null
                        : (w.engine._drawCalls.current - drawStart) /
                          frames.length,
                    activeMeshes: w.scene.getActiveMeshes().length,
                    totalVertices: w.scene.getTotalVertices(),
                    usedJSHeapBytes: performance.memory?.usedJSHeapSize ?? null,
                    renderer: ext
                      ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL)
                      : null,
                    viewport: { width: innerWidth, height: innerHeight },
                    cpuThrottle: 4,
                    physicalLowEndDevice: false,
                  });
                }
              }
              requestAnimationFrame(frame);
            }),
        );
        report.performance.push(sample);
        await snap(`performance-L${level}`);
      }
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
      return report.performance;
    },
  );
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (e) {
  report.failure = String(e);
  try {
    if (p && !p.isClosed()) await snap("failure");
  } catch {}
  throw e;
} finally {
  clearTimeout(guard);
  closing = true;
  report.finishedAt = new Date().toISOString();
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + "\n");
  await b.close();
}
console.log(
  JSON.stringify({
    passed: report.passed,
    steps: report.steps.map((s) => ({ name: s.name, passed: s.passed })),
    performance: report.performance,
    errors: report.errors,
    report: output,
  }),
);
