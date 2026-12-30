import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const base = process.env.KS_QA_URL || "http://127.0.0.1:5185/?qa=1";
const output =
  process.env.KS_QA_REPORT || "qa/v050/localization-layout-report.json";
fs.mkdirSync(path.dirname(output), { recursive: true });
const report = {
  base,
  locales: [],
  layouts: [],
  touch: {},
  errors: [],
  failures: [],
  limitations: [
    "Chrome viewport and CDP touch emulation; not physical-device performance, Safari or native app certification.",
  ],
  startedAt: new Date().toISOString(),
};
const browser = await chromium.launch({
  executablePath:
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--ignore-gpu-blocklist"],
});
let page,
  closing = false;
const watchdog = setTimeout(() => {
  report.failures.push("Exceeded five-minute QA budget");
  void browser.close();
}, 300000);
const screenshot = async (name) => {
  const file = output.replace(/\.json$/, `-${name}.png`);
  await page.screenshot({ path: file });
  return file;
};
const settle = () => page.waitForTimeout(100);
async function metrics(screen, coarse = false) {
  const data = await page.evaluate(
    ({ screen, coarse }) => {
      const visible = (e) =>
        !!e &&
        e.getBoundingClientRect().width > 0 &&
        e.getBoundingClientRect().height > 0 &&
        getComputedStyle(e).visibility !== "hidden" &&
        getComputedStyle(e).display !== "none";
      const rect = (e) => {
        const r = e.getBoundingClientRect();
        return {
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          right: r.right,
          bottom: r.bottom,
        };
      };
      const issues = [];
      if (
        document.documentElement.scrollWidth > innerWidth + 2 ||
        document.body.scrollWidth > innerWidth + 2
      )
        issues.push("horizontal-body-overflow");
      const rotate = document.getElementById("rotate");
      if (visible(rotate)) issues.push("blocking-rotate-overlay");
      const controls = [];
      if (screen === "game")
        for (const id of [
          "fire",
          "breath",
          "aim",
          "pause",
          "zoom-in",
          "zoom-out",
          "cover-action",
          "reload-action",
        ]) {
          const e = document.getElementById(id);
          if (!visible(e)) continue;
          const r = rect(e);
          controls.push({ id, ...r });
          if (
            r.x < -0.5 ||
            r.y < -0.5 ||
            r.right > innerWidth + 0.5 ||
            r.bottom > innerHeight + 0.5
          )
            issues.push("control-outside:" + id);
          if (coarse && (r.width < 43.5 || r.height < 43.5))
            issues.push(
              "touch-target-under44:" +
                id +
                ":" +
                Math.round(r.width) +
                "x" +
                Math.round(r.height),
            );
        }
      const panels = {
          shop: "#expedition-store",
          guide: "#field-guide",
          settings: "#settings .settings-card",
          levels: "#level-select",
        },
        selector = panels[screen],
        panel = selector && document.querySelector(selector);
      let scrolling = null;
      if (panel && visible(panel)) {
        const style = getComputedStyle(panel);
        scrolling = {
          ...rect(panel),
          scrollHeight: panel.scrollHeight,
          clientHeight: panel.clientHeight,
          overflowY: style.overflowY,
        };
        if (
          panel.scrollHeight > panel.clientHeight + 2 &&
          !["auto", "scroll"].includes(style.overflowY)
        )
          issues.push("panel-not-scrollable:" + screen);
      }
      const heading =
        screen === "home" && document.querySelector(".home-copy h1");
      let hero = null;
      if (heading) {
        hero = {
          ...rect(heading),
          scrollWidth: heading.scrollWidth,
          clientWidth: heading.clientWidth,
        };
        if (heading.scrollWidth > heading.clientWidth + 3)
          issues.push("hero-text-overflow");
      }
      return {
        screen,
        viewport: { width: innerWidth, height: innerHeight },
        coarse: matchMedia("(pointer:coarse)").matches,
        issues,
        controls,
        scrolling,
        hero,
      };
    },
    { screen, coarse },
  );
  return data;
}
async function navigateHome() {
  const menus = page.locator("#menus");
  if (await menus.evaluate((e) => e.classList.contains("hidden"))) {
    if (await page.locator("#result-home").isVisible())
      await page.locator("#result-home").click();
    else {
      await page.keyboard.press("Escape");
      await page.locator("#quit").click();
    }
  } else if (await page.locator("#store-back").isVisible())
    await page.locator("#store-back").click();
  else if (await page.locator("#guide-back").isVisible())
    await page.locator("#guide-back").click();
  else if (await page.locator("#settings:not(.hidden)").count())
    await page.locator("#settings .back-settings").click();
  else if (await page.locator("#level-select:not(.hidden)").count())
    await page.locator("#level-select .back-home").click();
  await settle();
}
async function openScreen(screen) {
  await navigateHome();
  if (screen === "shop") await page.locator("#store-open").click();
  if (screen === "guide")
    await page.locator("#guide-open").evaluate((e) => e.click());
  if (screen === "settings") await page.locator("#menu-settings").click();
  if (screen === "levels") await page.locator("#choose").click();
  if (screen === "game" || screen === "result") {
    await page.evaluate(() => {
      const q = window.__KS_QA__;
      q.start(11);
      q.freeze(true);
      q.core.counter = null;
      q.ads(true);
    });
    if (screen === "result") {
      await page.evaluate(() => window.__KS_QA__.core.lose("timeout"));
      await page
        .locator("#result-home")
        .waitFor({ state: "visible", timeout: 12000 });
    }
  }
  await settle();
}
try {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    deviceScaleFactor: 1,
    hasTouch: true,
    locale: "ru-RU",
  });
  await context.addInitScript(() => {
    if (!localStorage.getItem("qura-localization-qa")) {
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
        }),
      );
      localStorage.setItem("ks-language", "ru");
      localStorage.setItem("qura-localization-qa", "1");
    }
  });
  page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => report.errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") report.errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() >= 400) report.errors.push(`${r.status()} ${r.url()}`);
  });
  page.on("requestfailed", (r) => {
    if (!closing) report.errors.push(`${r.url()}: ${r.failure()?.errorText}`);
  });
  await page.goto(base, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForFunction(() => !!window.__KS_QA__?.i18n, undefined, {
    timeout: 120000,
  });
  for (const locale of ["ru", "en", "de", "es", "pt", "fr", "zh"]) {
    await navigateHome();
    await page.evaluate(
      (code) => window.__KS_QA__.i18n.setLocale(code),
      locale,
    );
    await settle();
    const screens = [];
    for (const screen of [
      "home",
      "shop",
      "guide",
      "settings",
      "levels",
      "game",
      "result",
    ]) {
      await openScreen(screen);
      const missing = await page.evaluate(() =>
        window.__KS_QA__.i18n.getMissingTranslations(),
      );
      screens.push({ screen, missing, layout: await metrics(screen, false) });
      if (screen === "shop" || screen === "result")
        await screenshot(`${locale}-${screen}`);
    }
    const missing = await page.evaluate(() =>
      window.__KS_QA__.i18n.getMissingTranslations(),
    );
    report.locales.push({
      locale,
      actual: await page.evaluate(() => window.__KS_QA__.i18n.getLocale()),
      missing,
      screens,
    });
    if (missing.length)
      report.failures.push(`Missing ${locale}: ${missing.join(", ")}`);
  }
  const sizes = [
    { width: 667, height: 375, locale: "fr", coarse: true },
    { width: 844, height: 390, locale: "pt", coarse: true },
    { width: 932, height: 430, locale: "de", coarse: true },
    { width: 390, height: 844, locale: "de", coarse: true },
    { width: 768, height: 1024, locale: "fr", coarse: true },
    { width: 1024, height: 768, locale: "pt", coarse: true },
    { width: 1280, height: 800, locale: "zh", coarse: false },
    { width: 1366, height: 768, locale: "en", coarse: false },
  ];
  for (const size of sizes) {
    await navigateHome();
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.evaluate(
      (code) => window.__KS_QA__.i18n.setLocale(code),
      size.locale,
    );
    await settle();
    const screens = [];
    for (const screen of [
      "home",
      "shop",
      "guide",
      "settings",
      "levels",
      "game",
    ]) {
      await openScreen(screen);
      const layout = await metrics(screen, size.coarse);
      screens.push(layout);
      for (const issue of layout.issues)
        report.failures.push(
          `${size.width}x${size.height}/${size.locale}/${screen}: ${issue}`,
        );
      if (
        (screen === "home" && size.width === 390) ||
        screen === "game" ||
        (screen === "shop" && size.width === 844)
      )
        await screenshot(`layout-${size.width}x${size.height}-${screen}`);
    }
    report.layouts.push({ ...size, screens });
  }
  // CDP drives multiple simultaneous physical touch points, not DOM-dispatched clicks.
  await page.setViewportSize({ width: 844, height: 390 });
  await page.evaluate(() => {
    const q = window.__KS_QA__;
    q.i18n.setLocale("en");
    q.start(4);
    q.freeze(true);
    q.ads(false);
  });
  await settle();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setTouchEmulationEnabled", {
    enabled: true,
    maxTouchPoints: 5,
  });
  const breath = await page.locator("#breath").boundingBox(),
    fire = await page.locator("#fire").boundingBox();
  assert(breath && fire);
  const hold = {
      x: breath.x + breath.width / 2,
      y: breath.y + breath.height / 2,
      id: 1,
    },
    drag = { x: 430, y: 205, id: 2 },
    trigger = {
      x: fire.x + fire.width / 2,
      y: fire.y + fire.height / 2,
      id: 3,
    };
  const before = await page.evaluate(() => ({
    yaw: window.__KS_QA__.world.yaw,
    ammo: window.__KS_QA__.core.ammo,
  }));
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [hold, drag],
  });
  await settle();
  const holding = await page.evaluate(() => window.__KS_QA__.core.holding);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [hold, { ...drag, x: drag.x + 35, y: drag.y - 10 }],
  });
  await settle();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [hold, { ...drag, x: drag.x + 35, y: drag.y - 10 }, trigger],
  });
  await settle();
  const during = await page.evaluate(() => ({
    yaw: window.__KS_QA__.world.yaw,
    ammo: window.__KS_QA__.core.ammo,
    holding: window.__KS_QA__.core.holding,
  }));
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await settle();
  const released = await page.evaluate(() => !window.__KS_QA__.core.holding);
  report.touch.multiInput = {
    before,
    during,
    holding,
    released,
    passed:
      holding &&
      during.holding &&
      Math.abs(during.yaw - before.yaw) > 0.00001 &&
      during.ammo === before.ammo - 1 &&
      released,
  };
  if (!report.touch.multiInput.passed)
    report.failures.push(
      "Simultaneous touch aim/breath/fire did not meet all conditions",
    );
  await page.evaluate(() => {
    const q = window.__KS_QA__;
    q.start(9);
    q.freeze(true);
    q.world.setZoom(96);
    q.ads(true);
  });
  await settle();
  const zoomBefore = await page.evaluate(
    () => window.__KS_QA__.world.magnification,
  );
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: 380, y: 205, id: 1 },
      { x: 460, y: 205, id: 2 },
    ],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [
      { x: 340, y: 205, id: 1 },
      { x: 500, y: 205, id: 2 },
    ],
  });
  await settle();
  const zoomAfter = await page.evaluate(
    () => window.__KS_QA__.world.magnification,
  );
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  report.touch.pinch = {
    before: zoomBefore,
    after: zoomAfter,
    passed: zoomAfter > zoomBefore * 1.05,
  };
  if (!report.touch.pinch.passed)
    report.failures.push("Pinch gesture did not increase optical zoom");
  await screenshot("touch-hud");
  report.passed = report.failures.length === 0 && report.errors.length === 0;
} catch (error) {
  report.failures.push(String(error));
  try {
    if (page && !page.isClosed()) await screenshot("fatal");
  } catch {}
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
    locales: report.locales.map((x) => ({
      locale: x.locale,
      missing: x.missing,
    })),
    layoutCases: report.layouts.length,
    touch: report.touch,
    failures: report.failures,
    errors: report.errors,
    report: output,
  }),
);
if (!report.passed) process.exitCode = 1;
