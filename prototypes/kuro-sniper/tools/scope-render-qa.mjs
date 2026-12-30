import { chromium } from "@playwright/test";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const base = process.env.KS_QA_URL || "http://127.0.0.1:5178/";
const report = { cases: [], errors: [], contextLossDiagnostics: [] };
let losingContext = false;
for (const mode of [
  { name: "metal-retina", headed: false, width: 1067, height: 610, dpr: 2 },
  {
    name: "webgl1-mobile",
    headed: false,
    width: 844,
    height: 390,
    dpr: 1,
    webgl1: true,
  },
]) {
  const b = await chromium.launch({
    executablePath:
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: !mode.headed,
    args: ["--ignore-gpu-blocklist"],
  });
  try {
    const p = await b.newPage({
      viewport: { width: mode.width, height: mode.height },
      deviceScaleFactor: mode.dpr,
    });
    p.on("pageerror", (e) =>
      (losingContext ? report.contextLossDiagnostics : report.errors).push(
        String(e).slice(0, 300),
      ),
    );
    p.on("console", (m) => {
      if (m.type() === "error" && !/CONTEXT_LOST_WEBGL/.test(m.text()))
        (losingContext ? report.contextLossDiagnostics : report.errors).push(
          m.text().slice(0, 300),
        );
    });
    p.on("response", (r) => {
      if (r.status() >= 400) report.errors.push(r.status() + " " + r.url());
    });
    if (mode.webgl1)
      await p.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === "webgl2" ? null : get.call(this, type, ...args);
        };
      });
    await p.goto(base + "?qa=1");
    await p.waitForFunction(() => !!window.__KS_QA__, undefined, {
      timeout: 90000,
    });
    await p.bringToFront();
    const device = await p.evaluate(() => {
      const w = window.__KS_QA__.world,
        g = w.engine._gl,
        e = g.getExtension("WEBGL_debug_renderer_info");
      return {
        webgl: w.engine.webGLVersion,
        renderer: e && g.getParameter(e.UNMASKED_RENDERER_WEBGL),
      };
    });
    if (mode.webgl1) assert.equal(device.webgl, 1);
    async function sample() {
      return p.evaluate(async () => {
        const w = window.__KS_QA__.world,
          s = w.scope.getSize(),
          stats = (a) => {
            let sum = 0,
              sq = 0;
            for (let i = 0; i < a.length; i += 4) {
              sum += a[i];
              sq += a[i] * a[i];
            }
            const n = a.length / 4;
            return {
              mean: sum / n,
              sd: Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)),
            };
          };
        const canvas = new Uint8Array(
          await w.engine.readPixels(
            w.engine.getRenderWidth() / 2 - 48,
            w.engine.getRenderHeight() / 2 - 48,
            96,
            96,
          ),
        );
        const texture = new Uint8Array(
          await w.scope.readPixels(
            0,
            0,
            null,
            true,
            false,
            s.width / 2 - 48,
            s.height / 2 - 48,
            96,
            96,
          ),
        );
        return {
          level: w.level.id,
          ads: w.ads,
          canvas: stats(canvas),
          texture: stats(texture),
          size: s.width,
          frames: w.scopeStatus.frames,
        };
      });
    }
    async function visible() {
      const clip = await p.evaluate(() => ({
        x: Math.floor(innerWidth / 2) - 48,
        y: Math.floor(innerHeight / 2) - 48,
        width: 96,
        height: 96,
      }));
      const png = await p.screenshot({ clip });
      return JSON.parse(
        execFileSync(
          "python3",
          [
            "-c",
            'import sys,io,json;from PIL import Image,ImageStat;im=Image.open(io.BytesIO(sys.stdin.buffer.read())).convert("RGB");s=ImageStat.Stat(im);print(json.dumps({"mean":s.mean[0],"sd":s.stddev[0]}))',
          ],
          { input: png, encoding: "utf8" },
        ),
      );
    }
    async function detailed(checkVisible = false) {
      let r;
      for (let n = 0; n < 20; n++) {
        r = await sample();
        if (checkVisible) {
          r.visible = await visible();
          if (r.visible.sd > 12) return r;
        } else if (r.texture.sd > 5) {
          if (r.canvas.sd > 5) return r;
          r.visible = await visible();
          if (r.visible.sd > 12) return r;
        }
        await p.waitForTimeout(100);
      }
      await p.screenshot({ path: `qa/v041-${mode.name}-failure.png` });
      assert.fail("Blank scope: " + JSON.stringify(r));
    }

    // Keep the primary camera's previous active set empty before EVERY target pass.
    // This reproduced a solid brown lens in 0.4.0. It must never control the new optics.
    await p.evaluate(() => {
      const w = window.__KS_QA__.world;
      w.scene.onBeforeRenderTargetsRenderObservable.add(() =>
        w.scene.getActiveMeshes().reset(),
      );
    });
    const levels = [];
    for (let id = 2; id <= 10; id++) {
      await p.evaluate((id) => {
        const q = window.__KS_QA__;
        q.start(id);
        q.freeze(true);
        q.ads(true);
      }, id);
      await p.waitForTimeout(350);
      const result = await detailed(id === 2);
      levels.push(result);
      if ([2, 3, 9, 10].includes(id))
        await p.screenshot({ path: `qa/v041-${mode.name}-L${id}.png` });
    }
    fs.writeFileSync(
      "qa/v041-partial-report.json",
      JSON.stringify({ mode: mode.name, device, levels }, null, 2),
    );
    // Main-camera projection must remain unchanged. Retain screenshot patches too;
    // asynchronous material/mipmap readiness can change RGB while geometry stays fixed.
    await p.evaluate(() => {
      const q = window.__KS_QA__;
      q.start(3);
      q.freeze(true);
      q.ads(false);
    });
    await p.waitForTimeout(200);
    const outside = () =>
      p.screenshot({
        clip: {
          x: 10,
          y: Math.floor(mode.height * 0.45),
          width: 30,
          height: 30,
        },
      });
    const projectionBefore = await p.evaluate(() =>
      window.__KS_QA__.world.camera.getProjectionMatrix().asArray(),
    );
    const before = await outside();
    await p.evaluate(() => window.__KS_QA__.ads(true));
    await p.waitForTimeout(300);
    const after = await outside();
    fs.writeFileSync(`qa/v041-${mode.name}-periphery-before.png`, before);
    fs.writeFileSync(`qa/v041-${mode.name}-periphery-after.png`, after);
    const projectionAfter = await p.evaluate(() =>
      window.__KS_QA__.world.camera.getProjectionMatrix().asArray(),
    );
    assert.deepEqual(
      projectionAfter,
      projectionBefore,
      "primary camera projection changed",
    );
    // Resize, change pixel density and replace the target texture several times.
    await p.evaluate(() => {
      const q = window.__KS_QA__;
      q.start(2);
      q.freeze(true);
      q.ads(true);
    });
    const resize = [];
    for (const [width, height, dpr] of [
      [844, 390, 1],
      [1300, 760, 2],
      [1067, 610, 1.25],
    ]) {
      const cdp = await p.context().newCDPSession(p);
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: dpr,
        mobile: false,
      });
      await p.waitForTimeout(250);
      resize.push(await detailed());
      await cdp.detach();
    }
    // The field shader must also keep a detailed image when the anomaly is active.
    await p.evaluate(() => {
      const q = window.__KS_QA__;
      q.start(3);
      q.freeze(true);
      q.core.round = 3;
      q.core.setupRound();
      q.core.quiet = false;
      q.core.time = 2;
      q.core.update(0.01);
      q.world.aimAt("C04");
      q.ads(true);
    });
    await p.waitForTimeout(250);
    const field = await detailed(true);
    // Actual WebGL loss/restore, not just a reload: cached sampler is rebound on restore.
    await p.evaluate(() => {
      const q = window.__KS_QA__;
      q.start(2);
      q.freeze(true);
      q.ads(true);
    });
    await p.waitForTimeout(200);
    losingContext = true;
    const loses = await p.evaluate(() => {
      const e =
        window.__KS_QA__.world.engine._gl.getExtension("WEBGL_lose_context");
      if (!e) return false;
      e.loseContext();
      setTimeout(() => e.restoreContext(), 250);
      return true;
    });
    let restored = null;
    if (loses) {
      await p.waitForFunction(
        () => window.__KS_QA__.world.scopeStatus.contextRestores > 0,
        undefined,
        { timeout: 90000 },
      );
      await p.waitForTimeout(500);
      restored = await detailed(true);
    }
    losingContext = false;
    report.cases.push({
      mode: mode.name,
      device,
      levels,
      periphery: "main camera projection identical; screenshot pair retained",
      resize,
      activeField: field,
      restored,
    });
    fs.writeFileSync(
      "qa/v041-scope-render-report.json",
      JSON.stringify(report, null, 2),
    );
    console.log(
      "PASS",
      mode.name,
      levels.map((x) => x.level),
      restored ? "context restored" : "extension unavailable",
    );
  } finally {
    await b.close();
  }
}
fs.writeFileSync(
  "qa/v041-scope-render-report.json",
  JSON.stringify(report, null, 2),
);
assert.equal(report.errors.length, 0, report.errors.join("\n"));
console.log(
  JSON.stringify({ cases: report.cases.length, errors: report.errors }),
);
