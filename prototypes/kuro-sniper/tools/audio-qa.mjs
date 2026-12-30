import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs";
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5178/");
  const profiles = await page.evaluate(async () => {
    const { AudioDirector, WEAPON_SOUNDS } = await import("/src/audio.ts");
    const results = [];
    for (const family of Object.keys(WEAPON_SOUNDS)) {
      const audio = new AudioDirector(),
        ctx = new OfflineAudioContext(1, 44100 * 2.4, 44100);
      audio.ctx = ctx;
      audio.master = ctx.createGain();
      audio.master.gain.value = 0.3;
      audio.master.connect(ctx.destination);
      audio.weapon(family);
      const buffer = await ctx.startRendering(),
        data = buffer.getChannelData(0);
      let peak = 0,
        sum = 0,
        tail = 0;
      for (let i = 0; i < data.length; i++) {
        peak = Math.max(peak, Math.abs(data[i]));
        sum += data[i] * data[i];
        if (Math.abs(data[i]) > 0.0003) tail = i / 44100;
      }
      results.push({
        family,
        peak,
        rms: Math.sqrt(sum / data.length),
        tailS: tail,
      });
    }
    return results;
  });
  assert.equal(profiles.length, 6);
  assert(profiles.every((x) => x.peak > 0 && x.peak < 1 && x.rms > 0));
  assert(
    profiles.find((x) => x.family === "final").tailS >
      profiles.find((x) => x.family === "airgun").tailS,
  );
  fs.writeFileSync(
    "qa/v02-audio-report.json",
    JSON.stringify(
      {
        kind: "offline synthesized render; does not certify authenticity or subjective sound quality",
        profiles,
      },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(profiles));
} finally {
  await browser.close();
}
