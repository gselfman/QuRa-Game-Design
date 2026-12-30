import { chromium } from "@playwright/test";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const p = await browser.newPage();
  await p.goto("http://127.0.0.1:5178/kuro-prototype-info.json");
  const outputs = await p.evaluate(async () => {
    const { AudioDirector } = await import("/src/audio.ts");
    const result = [];
    for (const kind of ["glamour", "gravity"]) {
      const rate = 44100,
        duration = 5.4,
        ctx = new OfflineAudioContext(1, Math.ceil(rate * duration), rate),
        audio = new AudioDirector();
      audio.ctx = ctx;
      audio.master = ctx.createGain();
      audio.master.connect(ctx.destination);
      const tasks = [];
      for (let t = 0.02; t < 4.7; t += 0.16) {
        tasks.push(
          ctx.suspend(t).then(() => {
            audio.abilityMusic(
              ctx.currentTime,
              kind === "glamour" ? "glamour" : "none",
              kind === "gravity",
              false,
            );
            return ctx.resume();
          }),
        );
      }
      const rendering = ctx.startRendering();
      await Promise.all(tasks);
      const buffer = await rendering,
        data = buffer.getChannelData(0),
        bytes = new Uint8Array(44 + data.length * 2),
        v = new DataView(bytes.buffer);
      const str = (offset, s) => {
        for (let i = 0; i < s.length; i++)
          v.setUint8(offset + i, s.charCodeAt(i));
      };
      str(0, "RIFF");
      v.setUint32(4, bytes.length - 8, true);
      str(8, "WAVE");
      str(12, "fmt ");
      v.setUint32(16, 16, true);
      v.setUint16(20, 1, true);
      v.setUint16(22, 1, true);
      v.setUint32(24, rate, true);
      v.setUint32(28, rate * 2, true);
      v.setUint16(32, 2, true);
      v.setUint16(34, 16, true);
      str(36, "data");
      v.setUint32(40, data.length * 2, true);
      let peak = 0,
        sum = 0;
      for (let i = 0; i < data.length; i++) {
        const fade =
          i > data.length - rate * 0.35
            ? (data.length - i) / (rate * 0.35)
            : Math.min(1, i / (rate * 0.02));
        const value = Math.max(-1, Math.min(1, data[i] * fade));
        peak = Math.max(peak, Math.abs(value));
        sum += value * value;
        v.setInt16(44 + i * 2, value * 32767, true);
      }
      let binary = "";
      for (let i = 0; i < bytes.length; i += 32768)
        binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
      result.push({
        name: kind === "glamour" ? "glamour-jazz" : "gravity-field",
        base64: btoa(binary),
        peak,
        rms: Math.sqrt(sum / data.length),
        seconds: duration,
      });
    }
    return result;
  });
  const report = [];
  for (const a of outputs) {
    assert(a.peak > 0 && a.peak < 1);
    assert(a.rms > 0.001);
    fs.writeFileSync(
      `public/assets/audio/${a.name}.wav`,
      Buffer.from(a.base64, "base64"),
    );
    const { base64, ...meta } = a;
    report.push(meta);
  }
  fs.writeFileSync(
    "qa/v03-ability-audio-report.json",
    JSON.stringify(
      {
        source:
          "Original prototype arrangements synthesized locally with Web Audio; no borrowed songs or weapon recordings",
        cues: report,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
