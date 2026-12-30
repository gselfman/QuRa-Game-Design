import { chromium } from "@playwright/test";
import fs from "node:fs";
const b = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist"],
});
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto("http://127.0.0.1:5178/?qa=1");
  await p.waitForFunction(() => !!window.__KS_QA__, undefined, {
    timeout: 120000,
  });
  await p.click("#start");
  await p.waitForFunction(
    () => !!window.__KS_QA__.audio.samples["glamour-jazz"],
    undefined,
    { timeout: 15000 },
  );
  await p.evaluate(() => {
    const q = window.__KS_QA__;
    q.core.round = 5;
    q.core.setupRound();
    q.core.quiet = true;
    q.world.yaw = 0;
    q.core.sensory = "glamour";
    q.core.sensoryTimer = 5;
  });
  await p.waitForTimeout(700);
  console.log(
    await p.evaluate(() => {
      const q = window.__KS_QA__,
        w = q.world,
        b = w.gun.getHierarchyBoundingVectors();
      return {
        gun: w.gun.name,
        enabled: w.gun.isEnabled(),
        bounds: { min: b.min.asArray(), max: b.max.asArray() },
        gunMeshes: w.gun.getChildMeshes().filter((m) => m.isEnabled()).length,
        active: w.weaponScene.getActiveMeshes().length,
        glamourSample: !!q.audio.samples["glamour-jazz"],
      };
    }),
  );
  await p.screenshot({ path: "qa/v03-booth-ready.png" });
  await p.evaluate(() => {
    const q = window.__KS_QA__,
      stream = q.world.canvas.captureStream(30),
      destination = q.audio.ctx.createMediaStreamDestination();
    q.audio.master.connect(destination);
    for (const track of destination.stream.getAudioTracks())
      stream.addTrack(track);
    const type = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm";
    window.__demo = { chunks: [], destination, stream };
    const recorder = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: 4000000,
    });
    window.__demo.recorder = recorder;
    recorder.ondataavailable = (e) => {
      if (e.data.size) window.__demo.chunks.push(e.data);
    };
    recorder.start();
    q.world.aimAt("C04");
  });
  await p.locator("#fire").click();
  await p.waitForTimeout(4800);
  await p.evaluate(() => (window.__KS_QA__.core.sensory = "none"));
  await p.waitForTimeout(4200);
  const base64 = await p.evaluate(
    () =>
      new Promise((resolve) => {
        const d = window.__demo;
        d.recorder.onstop = async () => {
          const bytes = new Uint8Array(
            await new Blob(d.chunks, { type: "video/webm" }).arrayBuffer(),
          );
          let str = "";
          for (let i = 0; i < bytes.length; i += 32768)
            str += String.fromCharCode(...bytes.subarray(i, i + 32768));
          window.__KS_QA__.audio.master.disconnect(d.destination);
          d.stream.getTracks().forEach((t) => t.stop());
          resolve(btoa(str));
        };
        d.recorder.stop();
      }),
  );
  fs.writeFileSync("qa/v03-living-demo.webm", Buffer.from(base64, "base64"));
  console.log("Saved real-time gameplay and game audio");
} finally {
  await b.close();
}
