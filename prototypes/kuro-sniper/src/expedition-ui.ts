import { getLocale } from "./i18n";
import { fieldReticle } from "./reticle-v052.mjs";
import { shotAdvice } from "./shot-advice.mjs";
import { fieldText, threatText } from "./field-copy-v052";
import { controlIcon } from "./control-icons";
import {
  CONTRACTS,
  claimContracts,
  dailyChallenge,
  localDailyRecord,
} from "./challenges.mjs";
import { assetUrl } from "./asset-url";
import { GameCore, scopeFov } from "./game.mjs";
import {
  CATALOG,
  normalizeEconomy,
  purchase,
  toggleEquipment,
  awardCash,
  stageChest,
  openSupplyChest,
  cashForHit,
} from "./economy.mjs";
import "./expedition.css";

type Bridge = {
  core: () => any;
  world: () => any;
  audio: any;
  toast: (text: string) => void;
  home: () => void;
  refresh: () => void;
  xp: (id: string, n: number) => void;
  start: (id: number, training: boolean) => void;
};
const q = (id: string) => document.getElementById(id)!;
const money = (n: number) => "$ " + Math.floor(n).toLocaleString(getLocale());
export function gearArt(id: string) {
  const photo: Record<string, string> = {
    anemometer: "anemometer",
    rangefinder: "rangefinder",
    optic: "optic",
    ammo: "ammo",
    antiglare: "antiglare",
    helmet: "helmet",
    camouflage: "camouflage",
    lure: "lure",
    engraving: "engraving",
    "finish-brass": "engraving",
    smock: "smock-comparison",
    ghillie: "ghillie-comparison",
    invisible: "invisible-comparison",
  };
  if (id === "finish-forest")
    return (
      '<img class="gear-photo" src="' +
      assetUrl("/assets/models/renders/precision.webp") +
      '" loading="lazy" alt="' +
      (CATALOG.find((x) => x.id === id)?.title || "QuRa") +
      '">'
    );
  if (photo[id])
    return (
      '<img class="gear-photo" src="' +
      assetUrl("/assets/gear-v05/" + photo[id] + ".webp") +
      '" loading="lazy" decoding="async" alt="' +
      (CATALOG.find((x) => x.id === id)?.title || "QuRa") +
      '">' +
      (["smock", "ghillie", "invisible"].includes(id)
        ? '<button class="camo-compare-open" data-comparison="' +
          id +
          '">Как скрывает ↗</button>'
        : "")
    );
  const defs =
    '<defs><linearGradient id="steel" x2="0" y2="1"><stop stop-color="#b9c9c4"/><stop offset=".3" stop-color="#45514c"/><stop offset=".6" stop-color="#202c29"/><stop offset="1" stop-color="#68736b"/></linearGradient><linearGradient id="glass" x2="1" y2="1"><stop stop-color="#9af3df"/><stop offset=".35" stop-color="#316e74"/><stop offset=".7" stop-color="#192e45"/><stop offset="1" stop-color="#bb82d4"/></linearGradient><linearGradient id="cloth" x2="1" y2="1"><stop stop-color="#8d9963"/><stop offset="1" stop-color="#354c35"/></linearGradient><linearGradient id="brass" x2="0" y2="1"><stop stop-color="#f9dfa1"/><stop offset=".5" stop-color="#b58c43"/><stop offset="1" stop-color="#72592d"/></linearGradient></defs>';
  const drawings: Record<string, string> = {
    optic:
      '<path d="M72 127v25h30v-25m142-2v27h30v-27" stroke="#36403c" stroke-width="12"/><rect x="65" y="72" width="224" height="50" rx="8" fill="url(#steel)"/><path d="M61 60h47v74H61zm171 0h62v74h-62z" fill="url(#steel)" stroke="#7c8781"/><ellipse cx="294" cy="97" rx="15" ry="37" fill="#161f20"/><ellipse cx="297" cy="96" rx="11" ry="29" fill="url(#glass)"/><rect x="160" y="52" width="38" height="28" rx="4" fill="url(#steel)"/><path d="M166 55v20m8-20v20m8-20v20m8-20v20M238 65v64m6-64v64m6-64v64m6-64v64" stroke="#b0b6aa" stroke-width="1" opacity=".55"/>',
    anemometer:
      '<rect x="142" y="76" width="69" height="99" rx="13" fill="url(#cloth)" stroke="#a8b493" stroke-width="3"/><circle cx="177" cy="55" r="39" fill="#26362f" stroke="#81927c" stroke-width="8"/><path d="M177 30l7 23 19 14-24-5-19 17 10-23-15-20 23 10z" fill="url(#steel)"/><circle cx="177" cy="55" r="7" fill="url(#brass)"/><rect x="153" y="107" width="47" height="31" rx="3" fill="#b7c894"/><text x="177" y="127" text-anchor="middle" fill="#35482d" font-size="17" font-family="monospace">3.8</text><circle cx="177" cy="155" r="6" fill="#d3b86e"/>',
    rangefinder:
      '<path d="M113 57h133l17 87-140 15-24-60z" fill="url(#cloth)" stroke="#8a977d" stroke-width="3"/><rect x="127" y="65" width="91" height="72" rx="8" fill="#2a3632"/><ellipse cx="124" cy="113" rx="24" ry="37" fill="#27342f"/><ellipse cx="120" cy="111" rx="17" ry="28" fill="url(#glass)"/><ellipse cx="243" cy="101" rx="17" ry="25" fill="#25352e"/><ellipse cx="245" cy="100" rx="10" ry="16" fill="url(#glass)"/><rect x="147" y="44" width="50" height="18" rx="5" fill="#24352d"/><path d="M154 71v61m7-61v61m7-61v61m7-61v61m7-61v61m7-61v61m7-61v61" stroke="#4e5e50" stroke-width="2"/>',
    ammo: Array.from(
      { length: 5 },
      (_, i) =>
        `<g transform="translate(${98 + i * 36} ${(i % 2) * 8})"><path d="M0 148V73q0-24 10-39 10 15 10 39v75z" fill="url(#brass)" stroke="#8b6a36"/><path d="M0 73q0-24 10-39 10 15 10 39" fill="#b2bdbe"/><path d="M-2 143h24v7H-2zm1-12h22" stroke="#e1c277" fill="#836737"/></g>`,
    ).join(""),
    laser:
      '<g transform="rotate(-10 180 100)"><rect x="87" y="81" width="168" height="46" rx="8" fill="url(#steel)"/><ellipse cx="257" cy="104" rx="12" ry="24" fill="#202c27"/><ellipse cx="261" cy="104" rx="6" ry="12" fill="#ff5135"/><rect x="137" y="64" width="40" height="23" rx="5" fill="#293b32"/><path d="M110 85v38m7-38v38m7-38v38m7-38v38" stroke="#aab1a1" opacity=".4"/><path d="M267 104h63" stroke="#ff6043" stroke-width="2" opacity=".7"/></g>',
    antiglare:
      '<path d="M65 81q32-20 91 0l17 8 18-8q60-20 99 0l-15 60q-32 19-75-3l-15-37h-21l-14 37q-51 24-76-3z" fill="#44463b" stroke="#8b8b68" stroke-width="7"/><path d="M77 88q28-14 72 0l-10 42q-35 17-54-2zm126 0q42-13 72 0l-10 41q-27 17-53-1z" fill="url(#glass)"/><path d="M68 85L41 58m246 28 26-28" stroke="#5d6250" stroke-width="10"/>',
    helmet:
      '<path d="M84 126q1-89 94-91 93 1 98 91l-29 12-136 1z" fill="url(#cloth)" stroke="#a5b08a" stroke-width="3"/><path d="M85 124q96 28 192 0v15q-99 31-192 0z" fill="#384333"/><path d="M117 147q12 40 60 41 47-3 63-41" fill="none" stroke="#4a5139" stroke-width="8"/><path d="M122 65l35-17 26 18 42-1 26 38-42 9-44-13-42 11z" fill="#6d7952" opacity=".8"/><rect x="163" y="165" width="31" height="18" rx="4" fill="url(#steel)"/>',
    camouflage:
      '<path d="M116 54l42-20h43l43 20 57 59-33 33-27-24 9 65H105l10-65-29 25-32-34z" fill="url(#cloth)" stroke="#697754" stroke-width="3"/><path d="M155 35l23 41 24-41M176 76v105" stroke="#343e2c" stroke-width="5"/><path d="M103 80l32-9 13 27-23 24-30-10m98-26 31-19 27 21-14 29-34-5m-88 40 31-14 18 30-29 18m44-20 35-10 20 26-17 19" fill="#344f35"/><path d="M113 50l18 11m86-8 12 17m-36 56 18 10m-75-16 13 13" stroke="#b1ad78" stroke-width="8"/>',
    lure: '<path d="M145 58l-9-33 41 13 39-12-13 34q62 64 43 109-65 30-126-2-26-45 25-109z" fill="url(#brass)" stroke="#d0b680" stroke-width="2"/><path d="M140 57q37 10 68-1" fill="none" stroke="#5b4b2d" stroke-width="8"/><path d="M155 93q-22 34-10 58m45-68q31 33 23 64" stroke="#e4c995" stroke-width="3" fill="none"/><ellipse cx="181" cy="129" rx="22" ry="28" fill="#6a7d47"/><path d="M178 147v-34m0 12-10-6m10 17 10-7" stroke="#d3d3a2" fill="none" stroke-width="3"/>',
  };
  if (id.startsWith("finish-") || id === "engraving")
    drawings[id] =
      '<path d="M39 141l54-20 27-27h120l13 13-27 21H112l-26 30-45 10z" fill="url(#cloth)" stroke="#36422e" stroke-width="3"/><rect x="113" y="91" width="155" height="14" rx="4" fill="url(#steel)"/><rect x="250" y="94" width="65" height="7" rx="2" fill="url(#steel)"/><rect x="139" y="67" width="99" height="19" rx="4" fill="url(#steel)"/><ellipse cx="238" cy="76" rx="7" ry="13" fill="url(#glass)"/><path d="M151 84v12m69-12v12m-57 14v20h20v-20m-2-2 17 10v12" stroke="#39483c" fill="none" stroke-width="5"/><path d="M51 148l30-7m-28 15 24-7" stroke="#c2b27a" stroke-width="2"/>';
  return `<svg viewBox="0 0 360 200" class="gear-art" role="img" aria-label="${CATALOG.find((x) => x.id === id)?.title || "Снаряжение"}">${defs}<ellipse cx="180" cy="178" rx="105" ry="10" fill="#141c18" opacity=".3"/>${drawings[id] || drawings.optic}</svg>`;
}
export class ExpeditionUI {
  wallet: any = normalizeEconomy(null);
  prefs: any = {
    difficulty: "standard",
    position: "balanced",
    closedEye: false,
    bulletCam: true,
    music: true,
    musicVolume: 28,
    physiologyVolume: 85,
  };
  daily: any = null;
  pendingDaily: any = null;
  trialId: string | null = null;
  pendingTrial: string | null = null;
  category = "Все";
  reticleStamp = "";
  private zoomPresetStamp = "";
  lastCinematic = false;
  private rotorAngle = 0;
  private rotorTime = 0;
  balance: any;
  constructor(
    private bridge: Bridge,
    balance: any,
  ) {
    this.balance = balance;
    try {
      this.wallet = normalizeEconomy(
        JSON.parse(localStorage.getItem("ks-economy-v1") || "null"),
      );
      this.prefs = {
        ...this.prefs,
        ...JSON.parse(localStorage.getItem("ks-expedition-prefs") || "{}"),
      };
    } catch {}
    this.prefs.difficulty =
      this.prefs.difficulty === "expert" ? "expert" : "standard";
    this.prefs.position = ["stable", "high"].includes(this.prefs.position)
      ? this.prefs.position
      : "balanced";
    this.prefs.musicVolume = Number.isFinite(Number(this.prefs.musicVolume))
      ? Math.max(0, Math.min(100, Number(this.prefs.musicVolume)))
      : 28;
    this.prefs.physiologyVolume = Number.isFinite(Number(this.prefs.physiologyVolume)) ? Math.max(0, Math.min(100, Number(this.prefs.physiologyVolume))) : 85;
    this.prefs.music = this.prefs.music !== false;
    this.prefs.bulletCam = this.prefs.bulletCam !== false;
    document.documentElement.style.setProperty(
      "--store-wood",
      `url("${new URL(assetUrl("/assets/materials/wood-color.webp"), document.baseURI).href}")`,
    );
    q("menus").insertAdjacentHTML(
      "beforeend",
      `<section class="menu-view expedition-page hidden" id="expedition-store"></section><section class="menu-view expedition-page hidden" id="field-guide"></section>`,
    );
    document
      .querySelector(".nav-tools")!
      .insertAdjacentHTML(
        "afterbegin",
        `<button class="nav-store" id="store-open">${controlIcon("store")}<span>ЛАВКА</span> <b id="menu-dollars">$ 0</b></button><button class="nav-guide" id="guide-open" aria-label="Арсенал и учебник">${controlIcon("guide")}<span>АРСЕНАЛ</span></button>`,
      );
    document
      .querySelector(".home-copy .start-row")!
      .insertAdjacentHTML(
        "afterend",
        '<div class="expedition-home"><button id="duel-open">Лесная дуэль <span>НОВЫЙ РЕЖИМ</span></button><button id="daily-open">Рубеж дня ↗</button><button id="home-guide">Учебник стрелка ↗</button></div>',
      );
    document
      .querySelector("#level-select .section-heading")!
      .insertAdjacentHTML(
        "afterend",
        `<div class="difficulty-picker"><span>СЛОЖНОСТЬ</span><button data-difficulty="standard">Классика</button><button data-difficulty="expert">Эксперт <small>+30% к дистанции · +30% $</small></button></div>`,
      );
    q("level-select")
      .querySelector(".difficulty-picker")!
      .insertAdjacentHTML(
        "afterend",
        '<div class="position-picker"><button data-position="balanced">Стойка <small>Баланс обзора и устойчивости</small></button><button data-position="stable">Упор <small>−35% покачивания · узкий обзор</small></button><button data-position="high">Помост <small>Широкий обзор · +20% покачивания</small></button></div>',
      );
    q("settings")
      .querySelector(".settings-card")!
      .insertAdjacentHTML(
        "beforeend",
        `<label><span>Музыка<small>Оригинальная тема QuRa</small></span><input id="setting-music" type="checkbox"></label><label><span>Громкость музыки</span><input id="setting-music-volume" type="range" min="0" max="100"></label><label><span>Камера пули<small>Короткий повтор · B — пропустить</small></span><input id="setting-bulletcam" type="checkbox"></label>`,
      );
    q("settings").querySelector(".settings-card")!.insertAdjacentHTML(
      "beforeend",
      '<label data-i18n-ignore="true"><span id="physiology-label"></span><input id="setting-physiology-volume" type="range" min="0" max="100"></label>',
    );
    q("settings").querySelector(".settings-card")!.insertAdjacentHTML(
      "beforeend",
      `<div class="controls-reference"><h3>Управление</h3><div><kbd data-i18n-ignore="true">⇧ Shift</kbd><span>Удерживайте · задержать дыхание</span></div><div><kbd data-i18n-ignore="true">Q / RMB</kbd><span>ПРИЦЕЛ</span></div><div><kbd data-i18n-ignore="true">Space</kbd><span>ВЫСТРЕЛ</span></div><div><kbd data-i18n-ignore="true">C</kbd><span>УКРЫТИЕ</span></div><div><kbd data-i18n-ignore="true">R</kbd><span>ПЕРЕЗАРЯДКА</span></div><div><kbd data-i18n-ignore="true">F</kbd><span>ОБЗОР</span></div><p>Колесо — зум</p></div>`,
    );
    q("hud").insertAdjacentHTML(
      "beforeend",
      `<div id="scope-surround" class="hidden"></div><div class="field-instruments" id="field-instruments"><div class="instrument-heading"><span>Q / FIELD INSTRUMENTS</span><b id="run-dollars">$ 0</b></div><div class="wind-reader"><svg viewBox="0 0 64 64" class="anemometer" aria-hidden="true"><circle cx="32" cy="32" r="27"/><g id="wind-rotor"><path d="M32 32 32 10M32 32l19 11M32 32 13 43"/><circle cx="32" cy="10" r="7"/><circle cx="51" cy="43" r="7"/><circle cx="13" cy="43" r="7"/></g><circle cx="32" cy="32" r="4"/></svg><div><small>ВЕТЕР</small><strong id="wind-speed">— м/с</strong><span id="wind-bearing">По флажку</span></div></div><div class="range-reader"><span>ДАЛЬНОСТЬ</span><strong id="range-distance">— м</strong></div><div id="correction-readout">Поправки — по сетке MIL</div></div><div id="timing-window"><i></i><span>ВЫДОХ · МЕЖДУ УДАРАМИ</span></div><div class="duel-status hidden" id="duel-status"><b id="player-health">● ● ●</b><span id="incoming-warning">Ищите блики оптики</span></div><div class="duel-controls" id="duel-controls"><button id="cover-action" aria-label="Удерживайте C · укрытие" title="Удерживайте C · укрытие">${controlIcon("cover")}<span>УКРЫТИЕ</span><kbd class="key-hint" data-i18n-ignore="true">C</kbd></button><button id="reload-action" aria-label="Перезарядка · R">${controlIcon("reload")}<span id="reload-label">ПЕРЕЗАРЯДКА</span><kbd class="key-hint" data-i18n-ignore="true">R</kbd></button><button id="lure-action" aria-label="Приманка · G">${controlIcon("lure")}<span>ПРИМАНКА</span><kbd class="key-hint" data-i18n-ignore="true">G</kbd></button></div><div id="cover-shade"></div><div id="paint-hit-screen"></div><div id="bullet-cinematic" class="hidden"><span id="flight-phase">Q / FLIGHT CAMERA</span><div class="flight-result"><b id="flight-verdict">ПОЛЁТ ПУЛИ</b><small id="flight-correction"></small></div><button id="skip-bullet" aria-label="Пропустить">${controlIcon("skip")}<span>Пропустить</span><kbd data-i18n-ignore="true">B</kbd></button></div>`,
    );
    q("hud").insertAdjacentHTML("beforeend", '<div id="shot-coach" class="hidden" data-i18n-ignore="true" role="status" aria-live="polite"></div>');
    q("scope-housing").insertAdjacentHTML(
      "beforeend",
      '<svg id="mil-reticle" aria-hidden="true"></svg>',
    );
    q("zoom-controls").insertAdjacentHTML(
      "beforeend",
      '<button id="scope-eye-toggle" data-i18n-ignore="true" aria-label="Scope vision"></button><div id="zoom-presets"></div><input id="zoom-slider" type="range" aria-label="Кратность прицела" min="0" max="100" step="0.5"><small>КОЛЕСО / PINCH</small>',
    );
    q("store-open").onclick = () => this.openShop();
    q("guide-open").onclick = () => this.openGuide();
    q("home-guide").onclick = () => this.openGuide();
    q("daily-open").onclick = () => this.openDaily();
    document.querySelectorAll<HTMLButtonElement>("[data-position]").forEach(
      (b) =>
        (b.onclick = () => {
          this.prefs.position = b.dataset.position;
          this.savePrefs();
          this.syncDifficulty();
        }),
    );
    q("duel-open").onclick = () => {
      q("choose").click();
      setTimeout(
        () =>
          document
            .querySelector<HTMLButtonElement>('[data-level="11"]')
            ?.click(),
        0,
      );
    };
    document.querySelectorAll<HTMLButtonElement>("[data-difficulty]").forEach(
      (b) =>
        (b.onclick = () => {
          this.prefs.difficulty = b.dataset.difficulty;
          this.savePrefs();
          this.bridge.refresh();
          this.syncDifficulty();
        }),
    );
    q("settings")
      .querySelector(".settings-card")!
      .insertAdjacentHTML(
        "beforeend",
        '<label data-i18n-ignore="true"><span id="scope-vision-label"></span><select id="setting-scope-vision"></select></label>',
      );
    q("scope-eye-toggle").onclick = () => {
      this.prefs.closedEye = !this.prefs.closedEye;
      this.savePrefs();
      this.renderVision();
    };
    q("setting-scope-vision").onchange = (e) => {
      this.prefs.closedEye = (e.target as HTMLSelectElement).value === "closed";
      this.savePrefs();
      this.renderVision();
    };
    addEventListener("languagechanged", () => this.renderVision());
    const renderPhysiology=()=>{ q("physiology-label").innerHTML=fieldText(0)+'<small>'+fieldText(1)+'</small>'; q("setting-physiology-volume").setAttribute("aria-label",fieldText(0)); };
    addEventListener("languagechanged",renderPhysiology);
    renderPhysiology();
    q("setting-physiology-volume").addEventListener("input",(e)=>{this.prefs.physiologyVolume=Number((e.target as HTMLInputElement).value);this.savePrefs();});
    this.renderVision();
    q("setting-music").addEventListener("change", (e) => {
      this.prefs.music = (e.target as HTMLInputElement).checked;
      this.savePrefs();
    });
    q("setting-music-volume").addEventListener("input", (e) => {
      this.prefs.musicVolume = Number((e.target as HTMLInputElement).value);
      this.savePrefs();
    });
    q("setting-bulletcam").addEventListener("change", (e) => {
      this.prefs.bulletCam = (e.target as HTMLInputElement).checked;
      this.savePrefs();
    });
    const cover = q("cover-action");
    cover.onpointerdown = (e) => {
      e.preventDefault();
      cover.setPointerCapture(e.pointerId);
      this.cover(true);
    };
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
      cover.addEventListener(event, () => this.cover(false));
    q("reload-action").onclick = () => this.bridge.core().reload();
    q("lure-action").onclick = () => this.lure();
    q("skip-bullet").onclick = () => this.bridge.world().cancelBulletCam();
    q("zoom-slider").addEventListener("input", (e) => {
      const c = this.bridge.core(),
        min = this.bridge.world().minZoom,
        max = this.bridge.world().maxZoom;
      this.bridge
        .world()
        .setZoom(
          min *
            Math.pow(
              max / min,
              Number((e.target as HTMLInputElement).value) / 100,
            ),
        );
      this.bridge.audio.play("zoom");
    });
    q("zoom-presets").onclick = (e) => {
      const button = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-zoom]");
      if (!button) return;
      this.bridge.world().setZoom(Number(button.dataset.zoom));
      this.bridge.audio.play("zoom");
    };
    addEventListener("keydown", (e) => {
      const c = this.bridge.core();
      if (!c || !q("menus").classList.contains("hidden") || c.paused) return;
      if (["KeyC", "KeyR", "KeyG", "KeyB"].includes(e.code)) e.preventDefault();
      if (e.code === "KeyC") this.cover(true);
      if (e.code === "KeyR" && !e.repeat) c.reload();
      if (e.code === "KeyG" && !e.repeat) this.lure();
      if (e.code === "KeyB") this.bridge.world().cancelBulletCam();
    });
    addEventListener("keyup", (e) => {
      if (e.code === "KeyC") this.cover(false);
    });
    for (const chest of Object.values(this.wallet.chests) as any[])
      if (chest.opened) this.bridge.xp("supply:" + chest.id, chest.xp || 0);
    for (const [id] of Object.entries(this.wallet.contractClaims || {})) {
      const spec = CONTRACTS.find((x) => x.id === id);
      if (spec) this.bridge.xp("contract:" + id, spec.xp);
    }
    this.syncDifficulty();
    this.savePrefs();
    this.syncWallet();
  }
  private persist(wallet: any) {
    try {
      localStorage.setItem("ks-economy-v1", JSON.stringify(wallet));
      this.wallet = wallet;
      this.syncWallet();
      return true;
    } catch {
      this.bridge.toast(
        "Не удалось сохранить доллары: проверьте свободное место браузера.",
      );
      return false;
    }
  }
  savePrefs() {
    try {
      localStorage.setItem("ks-expedition-prefs", JSON.stringify(this.prefs));
    } catch {}
    const a = this.bridge.audio;
    a.setMusicEnabled(this.prefs.music);
    a.setMusicVolume(this.prefs.musicVolume / 100);
    a.setPhysiologyVolume(this.prefs.physiologyVolume / 100);
    (q("setting-physiology-volume") as HTMLInputElement).value=String(this.prefs.physiologyVolume);
    const w = this.bridge.world();
    if (w) w.bulletFollowEnabled = this.prefs.bulletCam;
    (q("setting-music") as HTMLInputElement).checked = this.prefs.music;
    (q("setting-music-volume") as HTMLInputElement).value = String(
      this.prefs.musicVolume,
    );
    (q("setting-bulletcam") as HTMLInputElement).checked = this.prefs.bulletCam;
  }
  renderVision() {
    const world=this.bridge.world();if(world)world.closedEye=this.prefs.closedEye;
    const labels: any = {
      ru: ["Обзор в прицеле", "Оба глаза открыты", "Второй глаз закрыт"],
      en: ["Scope vision", "Both eyes open", "One eye closed"],
      es: ["Visión de la mira", "Ambos ojos abiertos", "Un ojo cerrado"],
      pt: ["Visão da mira", "Dois olhos abertos", "Um olho fechado"],
      de: ["Visieransicht", "Beide Augen offen", "Ein Auge geschlossen"],
      fr: ["Vue dans la lunette", "Deux yeux ouverts", "Un œil fermé"],
      zh: ["瞄准视野", "双眼睁开", "闭上一只眼"],
    };
    const l = labels[getLocale()] || labels.en;
    q("scope-vision-label").textContent = l[0];
    q("setting-scope-vision").innerHTML =
      '<option value="open">' +
      l[1] +
      '</option><option value="closed">' +
      l[2] +
      "</option>";
    (q("setting-scope-vision") as HTMLSelectElement).value = this.prefs
      .closedEye
      ? "closed"
      : "open";
    const eye = q("scope-eye-toggle");
    eye.innerHTML = controlIcon(this.prefs.closedEye ? "eyeClosed" : "eye");
    eye.setAttribute("aria-label", `${l[0]} · ${this.prefs.closedEye ? l[2] : l[1]}`);
    eye.setAttribute("title", this.prefs.closedEye ? l[2] : l[1]);
    eye.setAttribute("aria-pressed", String(this.prefs.closedEye));
  }
  syncDifficulty() {
    document
      .querySelectorAll<HTMLButtonElement>("[data-position]")
      .forEach((b) =>
        b.classList.toggle(
          "selected",
          b.dataset.position === this.prefs.position,
        ),
      );
    document
      .querySelectorAll<HTMLButtonElement>("[data-difficulty]")
      .forEach((b) =>
        b.classList.toggle(
          "selected",
          b.dataset.difficulty === this.prefs.difficulty,
        ),
      );
  }
  syncWallet() {
    q("menu-dollars").textContent = money(this.wallet.dollars);
  }
  configure() {
    this.daily = this.pendingDaily;
    this.trialId = this.pendingTrial;
    this.pendingDaily = null;
    this.pendingTrial = null;
    const equipment: Record<string, boolean> = this.daily
      ? {}
      : {
          ...this.wallet.equipped,
          ...(this.trialId ? { [this.trialId]: true } : {}),
        };
    const trial = CATALOG.find((item) => item.id === this.trialId);
    if (trial?.slot) {
      for (const item of CATALOG) {
        if (item.slot === trial.slot && item.id !== trial.id)
          equipment[item.id] = false;
      }
    }
    const position = this.daily ? "balanced" : this.prefs.position;
    this.bridge.core().configure({
      difficulty: this.daily ? "standard" : this.prefs.difficulty,
      equipment,
      position,
      seed: this.daily?.seed,
    });
    this.bridge.world().setPosition(position);
    this.bridge.world().bulletFollowEnabled = this.prefs.bulletCam;
  }
  applyStyle() {
    const equipment = this.bridge.core().equipment;
    this.bridge
      .world()
      .applyCosmetic(
        equipment.engraving
          ? "engraving"
          : equipment["finish-forest"]
            ? "finish-forest"
            : equipment["finish-brass"]
              ? "finish-brass"
              : null,
      );
  }
  finish() {
    const c = this.bridge.core(),
      run = {
        id: c.attemptId,
        won: c.state === "won",
        level: c.level.id,
        levelId: c.level.id,
        mode: c.level.mode,
        hits: c.hits,
        shots: c.shots,
        mistakes: c.mistakes,
        ammo: c.ammo,
        steadyHits: c.steadyHits,
        maxStreak: c.maxStreak,
        training: c.training,
        trial: !!this.trialId,
        difficulty: c.difficulty,
        position: c.position,
        equipment: c.equipment,
        seed: c.seed,
        assisted: c.assisted,
        score: c.score,
        elapsedS: c.elapsedS,
        dailyId: this.daily?.id,
      };
    const claimed = claimContracts(this.wallet, run);
    if (claimed.rewards.length && this.persist(claimed.wallet)) {
      for (const r of claimed.rewards) this.bridge.xp("contract:" + r.id, r.xp);
      this.bridge.toast(
        "Контракт выполнен: " + claimed.rewards.map((r) => r.title).join(" · "),
      );
    }
    if (this.daily) {
      let records: any = {};
      try {
        records = JSON.parse(localStorage.getItem("ks-daily-v1") || "{}");
      } catch {}
      const r = localDailyRecord(records, this.daily, run);
      try {
        localStorage.setItem("ks-daily-v1", JSON.stringify(r.records));
      } catch {}
    }
  }
  openDaily() {
    this.show("field-guide");
    const d = dailyChallenge(),
      l = this.balance.levels.find((x: any) => x.id === d.levelId);
    let best: any = null;
    try {
      best = JSON.parse(localStorage.getItem("ks-daily-v1") || "{}")[d.id];
    } catch {}
    q("field-guide").innerHTML =
      '<div class="guide-heading"><button id="daily-back">← НАЗАД</button><span>Q / DAILY CHALLENGE · ' +
      d.dateUTC +
      " UTC</span><h2>Один день. Один рубеж.</h2><p>" +
      l.environmentTitle +
      " · " +
      l.distanceM +
      ' м · классическая стойка</p></div><div class="daily-card"><b>ОДИНАКОВЫЕ УСЛОВИЯ</b><p>Базовое оружие, стандартная дистанция, без покупного снаряжения. Погода и поведение повторяются в каждой попытке. Рубеж обновляется в полночь UTC.</p><strong>' +
      (best
        ? "Ваш рекорд: " + best.score + " очков"
        : "Сегодня вы ещё не проходили этот рубеж") +
      '</strong><button class="primary" id="daily-start">Начать рубеж дня →</button><small>Рекорды сохраняются в этом браузере. Общего сетевого рейтинга пока нет.</small></div>';
    q("daily-back").onclick = this.bridge.home;
    q("daily-start").onclick = () => {
      this.pendingDaily = d;
      this.bridge.start(d.levelId, false);
    };
  }
  checkpoint() {
    const c = this.bridge.core(),
      r = awardCash(this.wallet, {
        id: c.attemptId,
        cashEarned: c.cashEarned,
        training: c.training,
      });
    if (r.added) this.persist(r.wallet);
    return r.added;
  }
  stage(event: any) {
    const c = this.bridge.core(),
      r = stageChest(this.wallet, {
        attemptId: c.attemptId,
        level: c.level.id,
        round: event.round,
        training: c.training,
      });
    if (r.chest && this.persist(r.wallet))
      this.bridge.toast(`${r.chest.title} в лавке · доллары сохранены`);
  }
  cover(value: boolean) {
    const c = this.bridge.core();
    if (c?.state === "playing") {
      c.setCover(value);
    }
  }
  lure() {
    if (!this.bridge.core().deployLure())
      this.bridge.toast("Приманка нужна в лесной дуэли. Купить можно в лавке.");
  }
  private show(id: string) {
    document
      .querySelectorAll<HTMLElement>("#menus>.menu-view")
      .forEach((n) => n.classList.toggle("hidden", n.id !== id));
    this.bridge.audio.start();
  }
  openShop() {
    this.show("expedition-store");
    const pending = (Object.values(this.wallet.chests) as any[]).filter(
      (c) => !c.opened,
    );
    q("expedition-store").innerHTML =
      `<div class="store-top"><button class="store-back" id="store-back">← НАЗАД</button><div class="store-sign"><span>QuRa / СНАРЯЖЕНИЕ С ХАРАКТЕРОМ</span><h2>Лавка меткого стрелка</h2></div><div class="store-wallet"><small>ВАШ ЗАПАС</small><b>${money(this.wallet.dollars)}</b><span>Сохраняется после поражения</span></div></div><div class="store-intro"><span>СОБЕРИТЕ СВОЙ НАБОР</span><p>Первый прибор — за меткость. Серьёзная оптика — за выдержку.</p><div class="store-tabs">${["Все", ...new Set(CATALOG.map((c) => c.category))].map((x) => `<button data-category="${x}" class="${x === this.category ? "selected" : ""}">${x}</button>`).join("")}</div></div><div class="shop-shelves">${CATALOG.filter(
        (c) => this.category === "Все" || c.category === this.category,
      )
        .map(
          (c, i) =>
            `<article class="product-card ${this.wallet.owned[c.id] ? "owned" : ""}"><div class="product-art"><span class="sku">Q / ${String(CATALOG.indexOf(c) + 1).padStart(3, "0")}</span>${gearArt(c.id)}${this.wallet.equipped[c.id] ? '<span class="equipped-badge">В НАБОРЕ ✓</span>' : ""}</div><div class="product-body"><span class="product-category">${c.category}</span><h3>${c.title}</h3><p>${c.description}</p><button class="product-trial" data-trial="${c.id}">Испытать бесплатно ↗</button><div class="product-buy"><b class="price-tag">${this.wallet.owned[c.id] ? "ВАШЕ" : money(c.price)}</b><button data-buy="${c.id}" ${!this.wallet.owned[c.id] && this.wallet.dollars < c.price ? "disabled" : ""}>${this.wallet.owned[c.id] ? (this.wallet.equipped[c.id] ? "Снять" : "Надеть") : this.wallet.dollars < c.price ? "Копим ещё " + money(c.price - this.wallet.dollars) : "Купить"}</button></div></div></article>`,
        )
        .join(
          "",
        )}</div><div class="store-bottom"><div><b>Сундуки за этапы <span>${pending.length}</span></b><small>Деньги, XP и редкое снаряжение. Повторных списаний и таймера сгорания нет.</small></div><div class="supply-chests">${
        pending
          .slice(-8)
          .reverse()
          .map(
            (c) =>
              `<button data-supply="${c.id}" class="supply-${c.rarity}"><span>▣</span><b>${c.title}</b><small>Рубеж ${c.level} · этап ${c.round}</small></button>`,
          )
          .join("") || "<p>Пройдите этап, чтобы получить первый сундук.</p>"
      }</div><div class="contract-board"><h3>Контракты стрелка</h3>${CONTRACTS.map((c) => `<div class="${this.wallet.contractClaims[c.id] ? "completed" : ""}"><b>${this.wallet.contractClaims[c.id] ? "✓ " : ""}${c.title}</b><span>${c.description}</span><strong>+${c.dollars} · +${c.xp} XP</strong></div>`).join("")}</div><p class="shop-rule">Игровые доллары за точные попадания. Снаряжение покупается навсегда и включается в набор перед следующим стартом. Покупки за реальные деньги отсутствуют.</p></div>`;
    q("store-back").onclick = this.bridge.home;
    document
      .querySelectorAll<HTMLButtonElement>("[data-comparison]")
      .forEach(
        (b) => (b.onclick = () => this.openComparison(b.dataset.comparison!)),
      );
    document.querySelectorAll<HTMLButtonElement>("[data-trial]").forEach(
      (b) =>
        (b.onclick = () => {
          this.pendingTrial = b.dataset.trial!;
          this.bridge.start(
            [
              "helmet",
              "camouflage",
              "smock",
              "ghillie",
              "invisible",
              "lure",
            ].includes(this.pendingTrial)
              ? 11
              : 4,
            true,
          );
          this.bridge.toast(
            "Испытание снаряжения: без покупки, наград и расхода долларов",
          );
        }),
    );
    document.querySelectorAll<HTMLButtonElement>("[data-category]").forEach(
      (b) =>
        (b.onclick = () => {
          this.category = b.dataset.category!;
          this.openShop();
        }),
    );
    document.querySelectorAll<HTMLButtonElement>("[data-buy]").forEach(
      (b) =>
        (b.onclick = () => {
          const id = b.dataset.buy!;
          if (this.wallet.owned[id]) {
            let next: any = toggleEquipment(this.wallet, id);
            if (id.startsWith("finish-") || id === "engraving") {
              for (const k of ["finish-brass", "finish-forest", "engraving"])
                if (k !== id) next.equipped[k] = false;
            }
            this.persist(next);
            this.bridge.audio.play("click");
          } else {
            const r = purchase(this.wallet, id);
            if (r.ok && this.persist(r.wallet))
              this.bridge.audio.play("purchase");
          }
          this.openShop();
        }),
    );
    document.querySelectorAll<HTMLButtonElement>("[data-supply]").forEach(
      (b) =>
        (b.onclick = () => {
          const r = openSupplyChest(this.wallet, b.dataset.supply!);
          if (r.reward && this.persist(r.wallet)) {
            this.bridge.xp("supply:" + b.dataset.supply, r.reward.xp);
            this.bridge.audio.play("chest");
            this.openShop();
            const label = CATALOG.find((x) => x.id === r.reward.item)?.title;
            const reveal = document.createElement("div");
            reveal.className = "loot-reveal";
            reveal.innerHTML = `<span>СУНДУК ОТКРЫТ</span><b>+${money(r.reward.dollars)} · +${r.reward.xp} XP</b>${label ? `<strong>${label}${r.reward.duplicateBonus ? " · компенсация за повтор" : ""}</strong>` : ""}<button>В запас!</button>`;
            q("expedition-store").append(reveal);
            reveal.querySelector("button")!.onclick = () => reveal.remove();
          }
        }),
    );
  }
  openComparison(id: string) {
    const item = CATALOG.find((c) => c.id === id);
    if (!item) return;
    const dialog = document.createElement("dialog");
    dialog.className = "camo-comparison-viewer";
    dialog.innerHTML =
      "<header><h2>" +
      item.title +
      '</h2><button>Закрыть</button></header><div class="comparison-labels"><span>Без костюма</span><span>В костюме</span></div><img src="' +
      assetUrl("/assets/gear-v05/" + id + "-comparison.webp") +
      '" alt="Сравнение маскировки"><p>' +
      item.description +
      "</p>";
    document.body.append(dialog);
    dialog.querySelector("button")!.onclick = () => {
      dialog.close();
      dialog.remove();
    };
    dialog.addEventListener("cancel", () => dialog.remove());
    dialog.showModal();
  }
  openGuide() {
    this.show("field-guide");
    const headings = [
      "Начните с выдоха",
      "Читайте ветер",
      "Сетка MIL",
      "Поиск и укрытие",
    ];
    const texts = [
      "Удерживайте ⇧ Shift или кнопку дыхания слева. Индикатор станет зелёным в спокойном промежутке между ударами. Запас задержки ограничен: отпустите кнопку и восстановите дыхание.",
      "Флажок показывает направление. Анемометр из лавки показывает скорость в м/с. Чем дольше полёт, тем сильнее снос. Наводите против ветра; матчевые капсулы уменьшают снос на четверть.",
      "В линзе нанесены деления в миллирадианах. На 100 м один MIL соответствует 10 см игровой сцены, на 1000 м — одному метру. Дальномер даёт расчёт поправки; оптика Q / MIL показывает ожидаемую точку. Поправку вносите сами.",
      "В лесу ищите короткие блики среди стволов. Дождитесь открытого окна, отметьте защищённую курочку пейнтболом. На сигнал опасности удерживайте C или «Укрытие». Из укрытия стрелять нельзя. R — перезарядка; купленная приманка G открывает цели на шесть секунд.",
    ];
    q("field-guide").innerHTML =
      `<div class="guide-heading"><button id="guide-back">← НАЗАД</button><span>Q / FIELD NOTES · ИГРОВАЯ МОДЕЛЬ</span><h2>Школа меткого стрелка</h2><p>Наблюдай. Выдыхай. Лови момент.</p></div><div class="guide-lessons">${headings.map((h, i) => `<article><b>0${i + 1}</b><h3>${h}</h3><p>${texts[i]}</p></article>`).join("")}</div><div class="guide-table-title"><h3>Арсенал QuRa</h3><p>Параметры относятся к нашей игре. Оружие пристреляно под свою стандартную дистанцию; в «Эксперте» дополнительное падение нужно компенсировать.</p></div><div class="weapon-library">${this.balance.loadouts
        .map((w: any) => {
          const levels = this.balance.levels.filter(
            (l: any) => l.loadoutId === w.id,
          );
          const c = new GameCore(this.balance);
          c.configure({
            difficulty: this.prefs.difficulty,
            equipment: this.wallet.equipped,
          });
          c.start(levels[0]?.id || 1, true);
          const b = c.ballistics();
          return `<article class="weapon-sheet"><span class="weapon-number">Q / ${w.family.toUpperCase()}</span><div class="weapon-silhouette"><img class="weapon-render" src="${assetUrl("/assets/models/renders/" + w.family + ".webp")}" alt="${w.audioReference || w.title}" loading="lazy"></div><h3>${w.audioReference || w.title}</h3><p>${w.title}</p><dl><div><dt>Рубежи</dt><dd>${levels.map((l: any) => l.id).join(" · ")}</dd></div><div><dt>Дистанция</dt><dd>${levels.map((l: any) => Math.round(l.distanceM * (this.prefs.difficulty === "expert" ? 1.3 : 1))).join(" / ")} м</dd></div><div><dt>Оптика</dt><dd>${w.optic === "reflex" ? 1 : Math.min(2, w.maxMagnification)}–${Math.round(w.maxMagnification * (this.wallet.equipped.optic && w.optic !== "reflex" ? 1.5 : 1))}×</dd></div><div><dt>Темп</dt><dd>выстрел / ${w.cooldownS} с</dd></div><div><dt>Полёт на первом рубеже</dt><dd>${b.flightTimeS.toFixed(2)} с</dd></div><div><dt>Условная скорость</dt><dd>${Math.round(b.velocityMps)} м/с</dd></div></dl><p class="weapon-tip">${w.optic === "reflex" ? "Красная точка 1×. Точность определяется вашим наведением и фазой дыхания." : `Стандартная вертикальная пристрелка — ${levels[0]?.distanceM} м. Переключайте масштаб для поиска, затем уточняйте по сетке. Погрешность наведения меняется вместе с дыханием и пульсом, скрытого случайного разброса нет.`}</p></article>`;
        })
        .join(
          "",
        )}</div><div class="guide-footer">За попадание: $12 на первом рубеже, серия до ×1.75, центр ×1.2. «Эксперт»: дистанции ×1.3 и деньги ×1.3. Доллары зарабатываются и при неудачной попытке. Редкая пасхалка (1% попыток) предупреждает перед ответным выстрелом: в дуэли уйдите в укрытие, в кампании помогут каска или камуфляж.</div>`;
    q("guide-back").onclick = this.bridge.home;
  }
  updateCinematic() {
    const cinematic = !!this.bridge.world()?.cinematic;
    q("bullet-cinematic").classList.toggle("hidden", !cinematic);
    q("hud").classList.toggle("cinematic-mode", cinematic);
    this.bridge.audio.setBulletCam(cinematic);
    this.lastCinematic = cinematic;
    this.renderFlightTelemetry();
  }
  update() {
    const c = this.bridge.core(),
      w = this.bridge.world();
    if (!c || !w) return;
    q("scope-surround").classList.toggle(
      "hidden",
      !this.prefs.closedEye || !w.ads || c.level.id === 1 || !!w.cinematic,
    );
    const notice=w.lastShotNotice;
    const coach=q("shot-coach");
    const showCoach=!!notice&&!w.cinematic&&c.time-notice.arrivedAt<8;
    coach.classList.toggle("hidden",!showCoach);
    if(showCoach)coach.textContent=shotAdvice(notice,getLocale());
    const b = c.ballistics(),
      gear = c.equipment || {},
      paint = c.level.mode === "paintball";
    q("run-dollars").textContent = `+${money(c.cashEarned || 0)}`;
    q("wind-speed").textContent = gear.anemometer
      ? Math.abs(b.windMps).toFixed(1) + " м/с"
      : "— м/с";
    q("wind-bearing").textContent =
      b.windMps === 0
        ? "Штиль"
        : b.windMps > 0
          ? "Слева → направо"
          : "Справа ← налево";
    this.rotorAngle +=
      Math.max(0, c.time - this.rotorTime) * Math.abs(b.windMps) * 85;
    this.rotorTime = c.time;
    q("wind-rotor").setAttribute(
      "transform",
      `rotate(${this.rotorAngle % 360} 32 32)`,
    );
    q("range-distance").textContent = gear.rangefinder
      ? Math.round(b.distanceM) + " м"
      : "— м";
    q("correction-readout").textContent =
      gear.rangefinder && gear.anemometer
        ? `Поправка ${b.holdMilX < 0 ? "←" : "→"} ${Math.abs(b.holdMilX).toFixed(2)} · ↑ ${b.holdMilY.toFixed(2)} MIL`
        : "Приборы и оптика — в лавке";
    q("timing-window").classList.toggle("ready", c.steadyWindow);
    q("timing-window").classList.toggle("holding", c.holding);
    q("timing-window").querySelector("span")!.textContent = c.steadyWindow
      ? "ТИХОЕ ОКНО · ВЫСТРЕЛ"
      : c.holding
        ? "ДЫХАНИЕ ЗАДЕРЖАНО"
        : "ВЫДОХ · МЕЖДУ УДАРАМИ";
    q("duel-status").classList.toggle("hidden", !paint);
    q("duel-controls").classList.toggle("paintball", paint);
    q("player-health").textContent =
      "● ".repeat(Math.max(0, c.playerHealth)) +
      "○ ".repeat(3 - Math.max(0, c.playerHealth));
    q("incoming-warning").textContent = threatText(c,w.yaw);
    q("incoming-warning").setAttribute("data-i18n-ignore","true");
    q("duel-status").classList.toggle("acquiring",!!c.paintThreat&&!c.covered);
    q("duel-status").classList.toggle("danger", c.incoming.length > 0);
    q("cover-action").classList.toggle("active", c.covered);
    q("cover-shade").classList.toggle("active", c.covered);
    q("reload-label").textContent =
      c.reloadRemaining > 0 ? "ЗАРЯЖАЕМ…" : `ЗАПАС ${c.magazines}`;
    q("lure-action").classList.toggle("hidden", !gear.lure || c.lureUsed);
    const cinematic = !!w.cinematic;
    q("bullet-cinematic").classList.toggle("hidden", !cinematic);
    q("hud").classList.toggle("cinematic-mode", cinematic);
    this.bridge.audio.setBulletCam(cinematic);
    this.lastCinematic = cinematic;
    const mag = w.displayMagnification || w.magnification;
    q("zoom-value").textContent =
      `${mag < 10 ? mag.toFixed(1) : Math.round(mag)}×`;
    const min = w.minZoom,
      max = w.maxZoom;
    (q("zoom-slider") as HTMLInputElement).value =
      max > min
        ? String(
            (Math.log((w.magnification || min) / min) / Math.log(max / min)) *
              100,
          )
        : "0";
    this.renderZoomPresets(min, max, w.magnification);
    this.reticle(b, gear, mag);
  }
  private renderFlightTelemetry() {
    const t = this.bridge.world()?.flightTelemetry;
    if (!t) return;
    const labels: Record<string, string[]> = {
      ru: ["ВЫХОД ИЗ СТВОЛА", "ПОЛЁТ ПУЛИ", "ПОПАДАНИЕ В МИШЕНЬ", "ПРОМАХ", "ШТРАФ · КУРОЧКА", "Поправка для следующего выстрела", "м", "см"],
      en: ["MUZZLE EXIT", "BULLET FLIGHT", "TARGET HIT", "MISS", "PENALTY · HEN", "Correction for the next shot", "m", "cm"],
      es: ["SALIDA DEL CAÑÓN", "VUELO DEL PROYECTIL", "BLANCO ACERTADO", "FALLO", "PENALIZACIÓN · GALLINA", "Corrección para el próximo disparo", "m", "cm"],
      pt: ["SAÍDA DO CANO", "VOO DO PROJÉTIL", "ALVO ATINGIDO", "ERRO", "PENALIDADE · GALINHA", "Correção para o próximo disparo", "m", "cm"],
      de: ["MÜNDUNGSAUSTRITT", "GESCHOSSFLUG", "ZIELTREFFER", "FEHLSCHUSS", "STRAFE · HUHN", "Korrektur für den nächsten Schuss", "m", "cm"],
      fr: ["SORTIE DU CANON", "VOL DU PROJECTILE", "CIBLE TOUCHÉE", "RATÉ", "PÉNALITÉ · POULE", "Correction pour le prochain tir", "m", "cm"],
      zh: ["离开枪口", "弹丸飞行", "命中靶标", "未命中", "处罚 · 击中母鸡", "下次射击修正", "米", "厘米"],
    };
    const l = labels[getLocale()] || labels.en;
    const finished = t.phase === "impact" || t.phase === "miss";
    for (const id of ["flight-phase", "flight-verdict", "flight-correction"])
      q(id).setAttribute("data-i18n-ignore", "true");
    q("flight-phase").textContent = `Q / FLIGHT CAMERA · ${Math.round(t.distanceM || 0)} ${l[6]} · ${Math.round((t.progress || 0) * 100)}%`;
    q("flight-verdict").textContent = !finished ? t.phase === "muzzle" ? l[0] : l[1] : t.outcome === "target" ? l[2] : t.outcome === "hen" ? l[4] : l[3];
    const unit = (value: number) => Math.abs(value) < 1 ? `${(Math.abs(value) * 100).toFixed(1)} ${l[7]}` : `${Math.abs(value).toFixed(2)} ${l[6]}`;
    q("flight-correction").textContent = finished && t.outcome === "miss" && Number.isFinite(t.correctionX) && Number.isFinite(t.correctionY)
      ? `${l[5]}: ${t.correctionX < 0 ? "←" : "→"} ${unit(t.correctionX)} · ${t.correctionY < 0 ? "↓" : "↑"} ${unit(t.correctionY)}` : "";
  }
  private renderZoomPresets(min: number, max: number, mag: number) {
    const stamp = `${min}:${max}`;
    if (this.zoomPresetStamp !== stamp) {
      this.zoomPresetStamp = stamp;
      const values = [...new Set([min, 2, 10, 30, 100, max])]
        .filter((v) => v >= min && v <= max).sort((a, b) => a - b);
      q("zoom-presets").innerHTML = values.map((value) =>
        `<button data-zoom="${value}" aria-label="${value}×">${Number(value.toFixed(1))}×</button>`).join("");
    }
    q("zoom-presets").querySelectorAll<HTMLButtonElement>("[data-zoom]").forEach((button) => {
      const selected = Math.abs(mag - Number(button.dataset.zoom)) < 0.05;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  }
  reticle(b: any, gear: any, mag: number) {
    const lens = q("scope-housing"),
      d = lens.getBoundingClientRect().width,
      w = this.bridge.world();
    if (d < 10) return;
    const stamp = [
      d,
      mag.toFixed(1),
      b.driftM.toFixed(2),
      b.dropM.toFixed(2),
      !!gear.optic,
      w.canvas.clientHeight,
      w.camera.fov,
      b.distanceM,
      b.flightTimeS.toFixed(2),
      getLocale(),
    ].join(":");
    if (stamp === this.reticleStamp) return;
    this.reticleStamp = stamp;
    const fov=scopeFov(w.camera.fov,w.canvas.clientHeight||innerHeight,d,mag);
    const result=fieldReticle({diameter:d,fov,distanceM:b.distanceM,flightTimeS:b.flightTimeS,windCoupling:this.bridge.core().level.mode==='paintball'?.35:.23,driftM:b.driftM,dropM:b.dropM,assist:!!(gear.optic&&gear.rangefinder&&gear.anemometer),unit:getLocale()==='ru'?'м':getLocale()==='zh'?'米':'m'});
    q("mil-reticle").setAttribute("viewBox",`0 0 ${d} ${d}`);
    q("mil-reticle").innerHTML=result.svg;
    q("mil-reticle").dataset.metreStep=String(result.metreStep);
    q("mil-reticle").dataset.range=String(b.distanceM);
  }
}
