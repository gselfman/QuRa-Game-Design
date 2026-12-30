import { chromium } from "@playwright/test";
import fs from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const errors = [];
try {
  const p = await browser.newPage();
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto("http://127.0.0.1:5178/?qa=1");
  await p.waitForFunction(() => !!window.__KS_QA__, undefined, {
    timeout: 90000,
  });
  await p.locator("#start").click();
  await p.waitForFunction(
    () => Object.keys(window.__KS_QA__.audio.samples).length === 3,
  );
  const report = await p.evaluate(async () => {
    const a = window.__KS_QA__.audio;
    window.__KS_QA__.freeze(true);
    a.stop();
    a.abilityMusic(0, "glamour", true, false);
    const stems = { music: !!a.musicStem, gravity: !!a.gravityStem };
    a.abilityMusic(1, "none", false, false);
    await new Promise((r) => setTimeout(r, 300));
    const faded = {
      music: a.musicStem,
      gravity: a.gravityStem,
      active: a.active.size,
    };
    a.abilityMusic(2, "glamour", true, true);
    const adsMusicGain = a.musicStem.gain.gain.value;
    a.set(false);
    const muted = {
      active: a.active.size,
      music: a.musicStem,
      gravity: a.gravityStem,
      gain: a.master.gain.value,
    };
    a.set(true);
    a.abilityMusic(3, "glamour", true, false);
    return {
      loaded: Object.keys(a.samples),
      stems,
      faded,
      adsMusicGain,
      muted,
    };
  });
  assert(report.stems.music && report.stems.gravity);
  assert.equal(report.faded.music, null);
  assert.equal(report.faded.gravity, null);
  assert.equal(report.muted.active, 0);
  assert.equal(report.muted.gain, 0);
  await p.locator("#pause").click();
  assert.equal(await p.evaluate(() => window.__KS_QA__.audio.active.size), 0);
  assert.equal(errors.length, 0);
  fs.writeFileSync(
    "qa/v03-audio-lifecycle-report.json",
    JSON.stringify(
      { ...report, pause: "all sources stopped", errors },
      null,
      2,
    ),
  );
  console.log(JSON.stringify(report));
} finally {
  await browser.close();
}
