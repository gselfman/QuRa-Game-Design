import { henMotion, groundMotions } from "./hen-motion.mjs";
import { balloonMotion } from "./balloon-motion.mjs";
import { shotReward, maxScore } from "./rewards.mjs";
import { cashForHit, randomSeeded } from "./economy.mjs";
import { shotPointAt, shotDebrief } from "./bullet-flight.mjs";
export { maxScore } from "./rewards.mjs";
export const CAST = [
  {
    id: "C01",
    code: "ryaba",
    name: "Ряба",
    role: "Спокойная цель",
    color: "#d9a75d",
  },
  {
    id: "C03",
    code: "fool",
    name: "Дурочка",
    role: "Раскачивает мишень",
    color: "#a3d4b4",
  },
  {
    id: "C04",
    code: "professor",
    name: "Профессор",
    role: "Искривляет траекторию",
    color: "#76d8dd",
  },
  {
    id: "C02",
    code: "fighter",
    name: "Боевик",
    role: "Заливает оптику",
    color: "#e59578",
  },
  {
    id: "C06",
    code: "glamour",
    name: "Гламурочка",
    role: "Заставляет волноваться",
    color: "#e8a5c7",
  },
];

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function scopeFov(baseFov, height, diameter, magnification) {
  return (
    2 * Math.atan(((diameter / height) * Math.tan(baseFov / 2)) / magnification)
  );
}

export function resolveImpact(point, targets, diameter, time = null) {
  const ground = time === null ? null : groundMotions(targets, time);
  for (const target of targets) {
    if (target.penaltyUntil > 0) continue;
    if (target.paintball) {
      if (target.hidden || target.solved) continue;
      const radius = Math.hypot(
        (point.x - target.x) / 0.56,
        (point.y - target.y) / 0.64,
      );
      if (radius <= 1)
        return {
          kind: "target",
          targetId: target.id,
          center: radius <= 0.35,
          radius,
          paintball: true,
        };
      continue;
    }
    const radius =
      Math.hypot(
        point.x - target.x,
        (point.y - target.y) / (target.radiusScaleY ?? 1),
      ) /
      (diameter / 2);
    if (!target.solved && radius <= 1)
      return {
        kind: "target",
        targetId: target.id,
        center: radius <= 0.25,
        radius,
      };
    if (target.solved && target.bodyY !== 0.03) {
      if (time !== null) {
        const pose = ground.get(target.id),
          dx = Math.abs(point.x - pose.x),
          dy = point.y - pose.y;
        if (dx < 0.5 && dy > 0.06 && dy < 1.28)
          return { kind: "hen", targetId: target.id };
      }
      continue;
    }
    const dx = Math.abs(point.x - (target.bodyX ?? target.x)),
      dy = point.y - (target.bodyY ?? 1.45);
    if (dx < 0.56 && dy > 0.03 && dy < 1.3)
      return { kind: "hen", targetId: target.id };
  }
  return { kind: "miss" };
}

export class GameCore {
  constructor(balance, onEvent = (_event) => {}) {
    this.balance = balance;
    this.onEvent = onEvent;
    this.level = balance.levels[0];
    this.loadout = balance.loadouts[0];
    this.difficulty = "standard";
    this.position = "balanced";
    this.positionSwayMultiplier = 1;
    this.steadyHits = 0;
    this.equipment = {};
    this.seed = null;
    this.cashEarned = 0;
    this.stageCount = 0;
    this.playerHealth = 3;
    this.lensShieldUntil = 0;
    this.windProfile = {
      sign: 1, bearingDeg: 90, phase: 0, slowPhase: 1.4, base: 0.72,
    };
    this.paintThreat = null;
    this.enemyNextAt = 0;
    this.exposedAt = 0;
    this.enemyVolleySerial = 0;
    this.covered = false;
    this.incoming = [];
    this.reloadRemaining = 0;
    this.magazines = 0;
    this.lureRemaining = 0;
    this.lureUsed = false;
    this.counter = null;
    this.helmetUsed = false;
    this.time = 0;
    this.state = "menu";
    this.paused = false;
    this.training = false;
    this.quiet = false;
    this.targets = [];
    this.score = 0;
    this.xp = 0;
    this.elapsedS = 0;
    this.maxStreak = 0;
    this.failReason = "";
    this.ammo = 18;
    this.mistakes = 0;
    this.round = 1;
    this.shots = 0;
    this.hits = 0;
    this.centers = 0;
    this.streak = 0;
    this.breath = 100;
    this.holding = false;
    this.holdTime = 0;
    this.lockout = 0;
    this.stress = 0;
    this.pulse = 72;
    this.water = 0;
    this.reduceSway = false;
    this.assisted = false;
    this.wiping = 0;
    this.shot = null;
    this.cooldown = 0;
    this.recoveryDelay = 0;
    this.transition = 0;
    this.phase = "rest";
    this.sensory = "none";
    this.sensoryTimer = 0;
    this.abilityClock = 0;
    this.abilityIndex = 0;
    this.lastResult = null;
    this.lastShot = null;
  }
  emit(type, data = {}) {
    this.onEvent({ type, ...data });
  }
  configure(options = {}) {
    this.difficulty = options.difficulty === "expert" ? "expert" : "standard";
    this.position = ["stable", "high"].includes(options.position)
      ? options.position
      : "balanced";
    this.positionSwayMultiplier =
      this.position === "stable" ? 0.65 : this.position === "high" ? 1.2 : 1;
    this.equipment = { ...(options.equipment || {}) };
    this.seed = options.seed ?? null;
  }
  start(levelId = 1, training = false) {
    const spec =
        this.balance.levels.find((x) => x.id === levelId) ||
        this.balance.levels[0],
      distanceFactor = this.difficulty === "expert" ? 1.3 : 1;
    this.level = {
      ...spec,
      baseDistanceM: spec.distanceM,
      distanceM: spec.distanceM * distanceFactor,
      flightTimeS: spec.flightTimeS * distanceFactor,
    };
    const loadout = this.balance.loadouts.find(
      (x) => x.id === this.level.loadoutId,
    );
    this.loadout = {
      ...loadout,
      maxMagnification:
        loadout.maxMagnification *
        (this.equipment.optic && loadout.optic !== "reflex" ? 1.5 : 1),
    };
    this.cashEarned = 0;
    this.steadyHits = 0;
    this.stageCount = 0;
    this.playerHealth = 3;
    this.lensShieldUntil = 0;
    this.covered = false;
    this.incoming = [];
    this.reloadRemaining = 0;
    this.magazines = this.level.mode === "paintball" ? 24 : 0;
    this.lureRemaining = 0;
    this.lureUsed = false;
    this.helmetUsed = false;
    this.detectionSeed = this.seed ?? crypto.randomUUID();
    const weather = randomSeeded(
      `qura-weather:${this.detectionSeed}:${this.level.id}`,
    );
    const windSign = weather() < 0.5 ? -1 : 1;
    this.windProfile = {
      sign: windSign,
      bearingDeg: windSign > 0 ? 90 : 270,
      phase: weather() * Math.PI * 2,
      slowPhase: weather() * Math.PI * 2,
      base: 0.64 + weather() * 0.16,
    };
    this.paintThreat = null;
    this.enemyNextAt = this.difficulty === "expert" ? 0 : 8;
    this.exposedAt = 0;
    this.enemyVolleySerial = 0;
    const rng = randomSeeded(this.seed ?? crypto.randomUUID());
    this.counter =
      rng() < 0.01
        ? { at: 8 + rng() * 12, phase: "waiting", remaining: 0, targetId: null }
        : null;
    this.attemptId = crypto.randomUUID();
    this.assisted = this.reduceSway;
    this.training = training;
    this.score = 0;
    this.xp = 0;
    this.elapsedS = 0;
    this.maxStreak = 0;
    this.failReason = "";
    this.ammo =
      this.level.mode === "paintball"
        ? 12
        : this.level.mode === "balloons"
          ? this.balance.rules.finale.ammo
          : 18;
    this.mistakes = 0;
    this.round = 1;
    this.shots = 0;
    this.hits = 0;
    this.centers = 0;
    this.streak = 0;
    this.breath = 100;
    this.stress = 0;
    this.pulse = 72;
    this.water = 0;
    this.wiping = 0;
    this.holding = false;
    this.lockout = 0;
    this.holdTime = 0;
    this.time = 0;
    this.shot = null;
    this.cooldown = 0;
    this.recoveryDelay = 0;
    this.transition = 0;
    this.paused = false;
    this.lastResult = null;
    this.lastShot = null;
    this.state = "playing";
    this.abilityClock = 0;
    this.sensory = "none";
    this.sensoryTimer = 0;
    this.abilityIndex = 0;
    this.setupRound();
    this.emit("start", { levelId: this.level.id, training });
  }
  setupRound() {
    const finale = this.level.mode === "balloons",
      paintball = this.level.mode === "paintball",
      count = finale || paintball ? 5 : this.round,
      spacing = paintball ? 5.4 : finale ? 8 : 1.9;
    this.targets = CAST.slice(0, count).map((c, i) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      baseX: (i - (count - 1) / 2) * spacing,
      x: (i - (count - 1) / 2) * spacing,
      y: finale ? 2.8 : 0.88,
      bodyY: finale ? 0.03 : 1.45,
      radiusScaleY: finale ? 1.18 : 1,
      solved: false,
      solvedAt: -1,
      penaltyUntil: 0,
      ability: 0,
    }));
    if (paintball)
      for (const [i, t] of this.targets.entries())
        Object.assign(t, {
          paintball: true,
          bodyY: 0.03,
          bodyX: t.baseX,
          y: 0.78,
          hidden: true,
          exposure: 0,
          glint: 0,
          aiming: false,
          telegraph: 0,
          helmet: true,
          facing: i % 2 ? 1 : -1,
          lastVolley: -1,
        });
    this.sensory = "none";
    this.sensoryTimer = 0;
    this.abilityClock = 0;
    this.emit("round", { round: this.round, targets: this.targets });
  }
  setAssistance(value) {
    this.reduceSway = value;
    if (value && ["playing", "transition"].includes(this.state))
      this.assisted = true;
  }
  get mistakeLimit() {
    return this.level.mode === "paintball"
      ? 99
      : this.level.mode === "balloons"
        ? this.balance.rules.finale.mistakesToFail
        : this.balance.rules.mistakesToFail;
  }
  get timeLimitS() {
    return this.level.timeLimitS ?? 60;
  }
  get remainingS() {
    return this.training
      ? Infinity
      : Math.max(0, this.timeLimitS - this.elapsedS);
  }
  get maxScore() {
    const hits = ["balloons", "paintball"].includes(this.level.mode) ? 5 : 15;
    return Array.from({ length: hits }, (_, i) =>
      Math.round(
        shotReward(this.level.id, i, 0, true).earned *
          (this.difficulty === "expert" ? 1.3 : 1),
      ),
    ).reduce((a, b) => a + b, 0);
  }
  get wind() {
    if (this.quiet) return 0;
    const w = this.windProfile;
    // Sample one prevailing crosswind per attempt. Gusts change its strength,
    // rather than reversing a sine wave's direction every ten seconds.
    const gust = Math.pow(Math.max(0, Math.sin(this.time * 0.095 + w.phase)), 6);
    const magnitude = clamp(
      w.base +
        Math.sin(this.time * 0.071 + w.slowPhase) * 0.08 +
        Math.sin(this.time * 0.29 + w.phase) * 0.045 +
        gust * 0.16,
      0.42,
      1,
    );
    return this.level.windStrength * w.sign * magnitude;
  }
  get windBearingDeg() {
    // Direction of travel/screen drift: 90° right, 270° left.
    return this.windProfile.bearingDeg;
  }
  get peekGraceRemaining() {
    if (this.level.mode !== "paintball" || this.covered) return 0;
    return Math.max(
      0,
      this.exposedAt + (this.difficulty === "expert" ? 0.7 : 1.65) - this.time,
    );
  }
  get enemyHitProbability() {
    return this.difficulty === "expert" ? 0.85 : 0.5;
  }
  get effectiveCamouflage() {
    return (
      ["invisible", "ghillie", "smock", "camouflage"].find(
        (id) => this.equipment[id],
      ) || null
    );
  }
  get enemyAttackProbability() {
    return (
      { invisible: 0.02, ghillie: 0.15, smock: 0.35, camouflage: 0.5 }[
        this.effectiveCamouflage
      ] ?? 1
    );
  }
  get windMps() {
    return this.wind * 6;
  }
  get windDirection() {
    return this.windMps >= 0 ? "→" : "←";
  }
  get heartbeatPhase() {
    return ((((this.time * this.pulse) / 60) % 1) + 1) % 1;
  }
  get steadyWindow() {
    return (
      this.holding && this.heartbeatPhase > 0.24 && this.heartbeatPhase < 0.74
    );
  }
  ballistics() {
    const flightTimeS = this.level.flightTimeS,
      paintball = this.level.mode === "paintball",
      coupling = (paintball ? 0.35 : 0.23) * (this.equipment.ammo ? 0.75 : 1);
    const driftM = this.quiet
      ? 0
      : 0.5 * this.windMps * coupling * flightTimeS * flightTimeS;
    const distanceRatio =
        this.level.distanceM /
        (this.level.baseDistanceM || this.level.distanceM),
      baseFlight = flightTimeS / distanceRatio;
    const fullDrop = this.quiet ? 0 : 4.905 * flightTimeS * flightTimeS,
      zeroDrop = this.quiet
        ? 0
        : 4.905 * baseFlight * baseFlight * distanceRatio,
      dropM = fullDrop - zeroDrop;
    return {
      windMps: this.windMps,
      windBearingDeg: this.windBearingDeg,
      direction: this.windDirection,
      distanceM: this.level.distanceM,
      driftM,
      dropM,
      fullDrop,
      zeroDrop,
      flightTimeS,
      holdMilX: (-driftM / this.level.distanceM) * 1000,
      holdMilY: (dropM / this.level.distanceM) * 1000,
      velocityMps: this.level.distanceM / flightTimeS,
    };
  }
  setCover(value) {
    if (
      this.level.mode !== "paintball" ||
      !["playing", "transition"].includes(this.state) ||
      this.paused
    )
      return false;
    const next = !!value;
    if (next === this.covered) return true;
    this.covered = next;
    if (next) {
      if (this.paintThreat)
        this.emit("paint-lost", {
          targetId: this.paintThreat.targetId,
          reason: "cover",
        });
      this.paintThreat = null;
    } else this.exposedAt = this.time;
    this.hold(false);
    this.emit("cover", { covered: this.covered });
    return true;
  }
  reload() {
    if (
      this.level.mode !== "paintball" ||
      this.state !== "playing" ||
      this.paused ||
      this.reloadRemaining > 0 ||
      this.magazines <= 0 ||
      this.ammo >= 12 ||
      this.shot
    )
      return false;
    this.reloadRemaining = 2.2;
    this.hold(false);
    this.emit("reload");
    return true;
  }
  deployLure() {
    if (
      this.level.mode !== "paintball" ||
      this.state !== "playing" ||
      this.paused ||
      !this.equipment.lure ||
      this.lureUsed
    )
      return false;
    this.lureUsed = true;
    this.lureRemaining = 6;
    this.emit("lure");
    return true;
  }
  get professorActive() {
    return (
      !this.quiet &&
      this.targets.some(
        (t) =>
          t.code === "professor" &&
          !t.solved &&
          !t.penaltyUntil &&
          t.ability > 0.1,
      )
    );
  }
  target(id) {
    return this.targets.find((t) => t.id === id);
  }
  hold(value) {
    if (!value) {
      if (this.holding) this.recoveryDelay = 0.6;
      this.holding = false;
      this.holdTime = 0;
      return;
    }
    if (
      this.state === "playing" &&
      !this.paused &&
      this.breath >= 25 &&
      this.lockout <= 0 &&
      !this.wiping &&
      !this.covered &&
      this.reloadRemaining <= 0
    ) {
      this.holding = true;
      this.holdTime = 0;
      this.emit("breath");
    }
  }
  wipe() {
    if (
      this.state === "playing" &&
      !this.paused &&
      this.water > 0.02 &&
      !this.wiping &&
      !this.shot
    ) {
      this.wiping = 1.2;
      this.hold(false);
      this.emit("wipe");
      return true;
    }
    return false;
  }
  setPaused(value) {
    if (["playing", "transition"].includes(this.state)) {
      this.paused = value;
      this.hold(false);
      this.emit("pause", { paused: value });
    }
  }
  aimSway() {
    if (this.quiet) return { x: 0, y: 0 };
    const a = this.level.targetDiameterM / 2 / this.level.distanceM;
    const base = a * (0.5 + this.stress * 0.28) * (this.reduceSway ? 0.45 : 1);
    const h = this.holding ? 0.2 : 1;
    const heartbeat = Math.pow(
      Math.max(0, Math.sin(((this.time * this.pulse) / 60) * Math.PI * 2)),
      12,
    );
    const position = this.positionSwayMultiplier || 1;
    return {
      x: Math.sin(this.time * 1.28) * base * 0.45 * h * position,
      y:
        (Math.sin(this.time * 1.57) * base * h +
          heartbeat * a * 0.17 * (this.holding ? 0.6 : 1)) *
        position,
    };
  }
  fire(origin, direction) {
    if (
      this.state !== "playing" ||
      this.paused ||
      this.covered ||
      this.reloadRemaining > 0 ||
      this.shot ||
      this.cooldown > 0 ||
      this.wiping ||
      (!this.training && this.ammo <= 0)
    )
      return false;
    if (direction.z <= 0.1) return false;
    this.ammo = Math.max(0, this.ammo - 1);
    this.shots++;
    this.cooldown = this.loadout.cooldownS;
    const travel = (this.level.distanceM - origin.z) / direction.z;
    const ballistic = this.ballistics(),
      wind = ballistic.driftM;
    const directX = origin.x + direction.x * travel;
    const prof = this.targets.find(
      (t) => t.code === "professor" && !t.solved && !t.penaltyUntil,
    );
    const field =
      this.professorActive && prof && Math.abs(directX - prof.x) < 0.9
        ? this.level.targetDiameterM * 0.38 * this.level.abilityIntensity
        : 0;
    this.shot = {
      steady: this.steadyWindow,
      origin: { ...origin },
      direction: { ...direction },
      time: 0,
      duration: this.level.flightTimeS,
      travel,
      wind,
      field,
      drop: ballistic.fullDrop,
      zeroDrop: ballistic.zeroDrop,
      point: { ...origin },
      path: [{ ...origin }],
    };
    this.emit("fire", { ballistics: ballistic, steady: this.steadyWindow });
    return true;
  }
  update(dt, inOptics = false) {
    if (!this.paused && ["won", "lost"].includes(this.state)) {
      this.time += dt;
      for (const t of this.targets)
        t.penaltyUntil = Math.max(0, t.penaltyUntil - dt);
      return;
    }
    if (this.paused || !["playing", "transition"].includes(this.state)) return;
    if (!this.training) dt = Math.min(dt, this.remainingS);
    this.elapsedS += dt;
    this.time += dt;
    this.updateTactics(dt);
    if (this.state === "lost") return;
    this.lockout = Math.max(0, this.lockout - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.recoveryDelay = Math.max(0, this.recoveryDelay - dt);
    if (this.holding) {
      this.holdTime += dt;
      this.breath = Math.max(0, this.breath - 25 * dt);
      if (this.breath <= 0 || this.holdTime >= 3) {
        this.holding = false;
        this.holdTime = 0;
        this.lockout = 2;
        this.recoveryDelay = 0.6;
        this.emit("exhale");
      }
    } else if (!this.recoveryDelay)
      this.breath = Math.min(100, this.breath + 20 * dt);
    this.stress = clamp(
      this.stress -
        dt * (inOptics ? 0.025 : 0.08) +
        (this.sensory === "glamour"
          ? dt * 0.22 * this.level.abilityIntensity
          : 0),
      0,
      1,
    );
    const bpm = clamp(
      72 +
        28 * this.stress +
        (this.sensory === "glamour" ? 28 * this.level.abilityIntensity : 0),
      60,
      120,
    );
    this.pulse = lerp(this.pulse, bpm, 1 - Math.exp(-dt / 2));
    this.water = Math.max(
      0,
      this.water - dt * (this.equipment.antiglare ? 0.065 : 0.04),
    );
    if (this.wiping > 0) {
      this.wiping = Math.max(0, this.wiping - dt);
      this.water = Math.max(0, this.water - dt * 1.05);
      if (this.wiping === 0) this.emit("wiped");
    }
    for (const t of this.targets) {
      if (t.penaltyUntil) {
        t.penaltyUntil = Math.max(0, t.penaltyUntil - dt);
        if (!t.penaltyUntil) this.emit("returned", { targetId: t.id });
      }
      t.ability = 0;
      t.x = t.solved ? (t.fallX ?? t.baseX) : t.baseX;
      t.y =
        this.level.mode === "balloons"
          ? 2.8
          : t.solved
            ? (t.fallY ?? 0.88)
            : 0.88;
      if (this.level.mode === "paintball") {
        this.updatePaintballTarget(t, this.targets.indexOf(t));
        continue;
      }
      if (this.level.mode === "balloons") {
        const motion = balloonMotion(t.code, this.time, t.baseX);
        Object.assign(
          t,
          this.quiet
            ? {
                ...motion,
                x: t.baseX,
                bodyX: t.baseX,
                y: 2.8,
                velocityX: 0,
                stepPhase: 0,
                mode: "look",
                facing: 1,
              }
            : motion,
        );
        continue;
      }
      if (t.solved || t.penaltyUntil || this.quiet) continue;
      if (t.code === "fool") {
        const phase = this.time % 5.7;
        t.ability = phase > 0.7 && phase < 3.7 ? 1 : 0;
        if (t.ability) {
          t.x +=
            Math.sin((phase - 0.7) * 3.3) *
            this.level.targetDiameterM *
            0.75 *
            this.level.abilityIntensity;
          t.y +=
            Math.sin((phase - 0.7) * 6.6) * 0.045 * this.level.abilityIntensity;
        }
      }
      if (t.code === "professor")
        t.ability = this.time % 7 > 1 && this.time % 7 < 4 ? 1 : 0;
    }
    if (!this.quiet && !["balloons", "paintball"].includes(this.level.mode))
      this.updateSensory(dt);
    if (this.shot) {
      const s = this.shot;
      s.time = Math.min(s.duration, s.time + dt);
      const f = s.time / s.duration;
      s.point = shotPointAt(s, f);
      s.path.push({ ...s.point });
      if (s.path.length > 80) s.path.shift();
      if (s.time >= s.duration) {
        const result = resolveImpact(
          s.point,
          this.targets,
          this.level.targetDiameterM,
          this.time,
        );
        s.result = result;
        s.debrief = shotDebrief(s.point, this.targets, result);
        s.resolved = true;
        this.lastShot = s;
        this.shot = null;
        this.resolve({ ...result, steady: s.steady });
      }
    }
    if (this.state === "transition") {
      this.transition -= dt;
      if (this.transition <= 0) {
        this.round++;
        this.state = "playing";
        this.setupRound();
      }
    }
    if (
      !this.training &&
      this.remainingS <= 1e-8 &&
      ["playing", "transition"].includes(this.state)
    ) {
      this.elapsedS = this.timeLimitS;
      this.state = "lost";
      this.failReason = "timeout";
      this.shot = null;
      this.paintThreat = null;
      this.incoming = [];
      this.hold(false);
      this.emit("lost", { reason: "timeout" });
    }
  }
  updatePaintballTarget(t, index) {
    const cycle = 13.2,
      offset = index * 2.45,
      phase = (this.time + offset) % cycle,
      lap = Math.floor((this.time + offset) / cycle),
      revealed = this.lureRemaining > 0;
    t.x = t.baseX + Math.sin(this.time * 0.45 + index) * 0.28;
    t.bodyX = t.x;
    t.bodyY = 0.03;
    t.y = 0.8 + Math.sin(this.time * 1.1 + index) * 0.025;
    t.glimmer = phase >= 4.8 && phase < 5.7;
    t.glint =
      !t.solved && t.glimmer ? Math.sin(((phase - 4.8) / 0.9) * Math.PI) : 0;
    t.aiming = !t.solved && phase >= 5.7 && phase < 7.7;
    t.telegraph = t.aiming ? (phase - 5.7) / 2 : 0;
    t.hidden = !revealed && phase < 5.7;
    t.exposure = t.solved ? 0 : t.hidden ? 0 : 1;
    t.facing = index % 2 ? 1 : -1;
    t.cyclePhase = phase;
    if (this.paintThreat?.targetId === t.id && !t.solved && !t.hidden) {
      t.aiming = true;
      t.telegraph = clamp(
        1 - this.paintThreat.remaining / this.paintThreat.duration,
        0,
        1,
      );
      t.glint = Math.max(t.glint, 0.25 + 0.35 * Math.sin(t.telegraph * Math.PI));
    }
    if (
      !this.quiet &&
      !t.solved &&
      this.state === "playing" &&
      phase >= 5.7 &&
      phase < (this.difficulty === "expert" ? 10 : 9) &&
      t.lastVolley !== lap &&
      !this.covered &&
      !this.paintThreat &&
      this.time >= this.enemyNextAt &&
      this.incoming.length < (this.difficulty === "expert" ? 2 : 1)
    ) {
      const duration =
        (this.difficulty === "expert" ? 0.7 : 1.65) +
        (this.effectiveCamouflage ? 0.7 : 0);
      const remaining = Math.max(duration, this.peekGraceRemaining);
      this.paintThreat = {
        targetId: t.id, lap, phase: "aiming",
        duration: remaining, remaining, fireAt: this.time + remaining,
        sourceX: t.x, sourceY: 1, sourceZ: this.level.distanceM,
      };
      this.emit("paint-warning", {
        targetId: t.id, duration: remaining, remaining,
        sourceX: t.x, sourceY: 1, sourceZ: this.level.distanceM,
        fireAt: this.time + remaining,
      });
    }
  }
  updatePaintballThreat(dt) {
    const threat = this.paintThreat;
    if (!threat) return;
    const t = this.target(threat.targetId);
    const index = this.targets.indexOf(t);
    const phase = (this.time + Math.max(0, index) * 2.45) % 13.2;
    const lap = Math.floor((this.time + Math.max(0, index) * 2.45) / 13.2);
    if (
      !t || t.solved || this.covered ||
      (this.lureRemaining <= 0 && (phase < 5.7 || lap !== threat.lap))
    ) {
      this.paintThreat = null;
      this.emit("paint-lost", {
        targetId: threat.targetId,
        reason: this.covered ? "cover" : t?.solved ? "solved" : "concealed",
      });
      return;
    }
    threat.remaining = Math.max(0, threat.remaining - dt);
    threat.sourceX = t.x;
    if (threat.remaining > 0) return;
    this.paintThreat = null;
    t.lastVolley = threat.lap;
    this.enemyNextAt = this.time + (this.difficulty === "expert" ? 1.8 : 4.8);
    const probability = this.enemyAttackProbability;
    if (
      probability < 1 &&
      randomSeeded(`qura-detection:${this.detectionSeed}:${t.id}:${threat.lap}`)() >= probability
    ) {
      this.emit("concealment", {
        targetId: t.id,
        camouflage: this.effectiveCamouflage,
        attackProbability: probability,
      });
      return;
    }
    const rng = randomSeeded(
      `qura-paint-aim:${this.detectionSeed}:${t.id}:${threat.lap}`,
    );
    const willHit = rng() < this.enemyHitProbability;
    const missSide = rng() < 0.5 ? -1 : 1;
    const to = willHit
      ? { x: 0, y: 1.45, z: 0 }
      : { x: missSide * (1.25 + rng() * 0.85), y: 0.55 + rng() * 0.65, z: -0.5 };
    const from = { x: t.x, y: 1, z: this.level.distanceM };
    const flightS = this.difficulty === "expert" ? 0.9 : 1.35;
    const id = `${t.id}:${threat.lap}:${this.enemyVolleySerial++}`;
    this.incoming.push({
      id, targetId: t.id, remaining: flightS, flightS,
      willHit, from, to, point: { ...from },
    });
    this.emit("paint-fire", {
      id, targetId: t.id, flightS, willHit,
      from: { ...from }, to: { ...to },
      sourceX: from.x, sourceY: from.y, sourceZ: from.z,
    });
  }
  updateTactics(dt) {
    this.lureRemaining = Math.max(0, this.lureRemaining - dt);
    if (this.reloadRemaining > 0) {
      this.reloadRemaining = Math.max(0, this.reloadRemaining - dt);
      if (this.reloadRemaining === 0) {
        const count = Math.min(12 - this.ammo, this.magazines);
        this.ammo += count;
        this.magazines -= count;
        this.emit("reloaded", { ammo: this.ammo });
      }
    }
    this.updatePaintballThreat(dt);
    for (const shot of this.incoming) {
      shot.remaining -= dt;
      const f = clamp(1 - shot.remaining / shot.flightS, 0, 1);
      const to = shot.to ?? { x: 0, y: 1.45, z: 0 };
      shot.point = { x: lerp(shot.from.x, to.x, f), y: lerp(shot.from.y, to.y, f), z: lerp(shot.from.z, to.z, f) };
      if (shot.remaining <= 0) {
        if (shot.willHit === false) this.emit("paint-miss", { targetId: shot.targetId, point: { ...shot.point } });
        else if (!this.covered && !this.quiet && !this.training) {
          if (this.equipment.helmet && !this.helmetUsed) {
            this.helmetUsed = true;
            this.emit("armor-block");
          } else {
            this.playerHealth = Math.max(0, this.playerHealth - 1);
            this.stress = Math.min(1, this.stress + 0.25);
            const lensRoll = randomSeeded(`qura-lens:${this.detectionSeed}:${shot.id}`)();
            const lensHit = this.difficulty === "expert" || (this.time >= this.lensShieldUntil && lensRoll < 0.5);
            if (lensHit) {
              this.water = this.difficulty === "expert" ? Math.min(1, this.water + 0.5) : Math.min(0.42, this.water + 0.34);
              if (this.difficulty !== "expert") this.lensShieldUntil = this.time + 5;
            }
            this.emit("player-hit", { health: this.playerHealth, lensHit });
            if (this.playerHealth <= 0) this.lose("paintball");
          }
        } else this.emit("paint-dodge", { targetId: shot.targetId, point: { ...shot.point } });
      }
    }
    this.incoming = this.incoming.filter((s) => s.remaining > 0);
    if (
      this.counter &&
      !this.training &&
      !this.quiet &&
      this.state === "playing"
    ) {
      const c = this.counter;
      if (c.phase === "waiting" && this.time >= c.at) {
        const t = this.targets.find((t) => !t.solved);
        if (t) {
          c.phase = "warning";
          c.remaining = 1.5 + (this.effectiveCamouflage ? 1 : 0);
          c.targetId = t.id;
          this.emit("counter-warning", {
            targetId: t.id,
            remaining: c.remaining,
          });
        }
      } else if (c.phase === "warning") {
        c.remaining -= dt;
        if (c.remaining <= 0) {
          c.phase = "done";
          this.emit("counter-shot", { targetId: c.targetId });
          if (this.covered || this.effectiveCamouflage) {
            this.emit("counter-dodge");
          } else if (this.equipment.helmet && !this.helmetUsed) {
            this.helmetUsed = true;
            this.emit("armor-block");
          } else this.lose("countershot");
        }
      }
    }
  }
  lose(reason) {
    if (!["playing", "transition"].includes(this.state)) return;
    this.state = "lost";
    this.failReason = reason;
    this.shot = null;
    this.paintThreat = null;
    this.incoming = [];
    this.hold(false);
    this.emit("lost", { reason });
  }
  updateSensory(dt) {
    this.abilityClock += dt;
    if (this.sensoryTimer > 0) {
      this.sensoryTimer -= dt;
      if (this.sensory === "water-warning" && this.sensoryTimer <= 0) {
        if (
          this.targets.some(
            (t) => t.code === "fighter" && !t.solved && !t.penaltyUntil,
          )
        ) {
          this.water = Math.min(1, this.water + 0.92);
          this.emit("water");
        }
        this.sensory = "none";
        this.abilityClock = 0;
      } else if (this.sensory === "glamour-warning" && this.sensoryTimer <= 0) {
        if (
          this.targets.some(
            (t) => t.code === "glamour" && !t.solved && !t.penaltyUntil,
          )
        ) {
          this.sensory = "glamour";
          this.sensoryTimer = 4.5;
          this.emit("show");
        } else {
          this.sensory = "none";
          this.abilityClock = 0;
        }
      } else if (this.sensoryTimer <= 0) {
        this.sensory = "none";
        this.abilityClock = 0;
      }
      return;
    }
    if (this.abilityClock < 5 || this.state !== "playing") return;
    const candidates = this.targets.filter(
      (t) =>
        !t.solved && !t.penaltyUntil && ["fighter", "glamour"].includes(t.code),
    );
    if (!candidates.length) return;
    const c = candidates[this.abilityIndex++ % candidates.length];
    this.sensory = c.code === "fighter" ? "water-warning" : "glamour-warning";
    this.sensoryTimer = 1;
    this.emit("warning", { code: c.code });
  }
  resolve(result) {
    if (this.state !== "playing") return;
    const t = this.target(result.targetId);
    if (result.kind === "target" && (!t || t.solved)) return;
    if (result.kind === "target" && t && !t.solved) {
      t.fallX = t.x;
      t.fallY = t.y;
      t.solved = true;
      t.solvedAt = this.time;
      t.ability = 0;
      this.hits++;
      if (result.steady) this.steadyHits++;
      if (result.center) this.centers++;
      const reward = shotReward(
        this.level.id,
        this.streak,
        this.mistakes,
        result.center,
      );
      if (this.difficulty === "expert") {
        reward.earned = Math.round(reward.earned * 1.3);
        reward.xp = Math.round(reward.xp * 1.3);
      }
      const earned = reward.earned;
      const dollars = this.training
        ? 0
        : cashForHit(
            this.level.id,
            this.streak,
            result.center,
            this.difficulty,
          );
      this.cashEarned += dollars;
      this.score += earned;
      this.xp += reward.xp;
      this.streak++;
      this.maxStreak = Math.max(this.maxStreak, this.streak);
      this.stress = Math.max(0, this.stress - 0.08);
      if (
        (t.code === "fighter" && this.sensory.startsWith("water")) ||
        (t.code === "glamour" && this.sensory.startsWith("glamour"))
      ) {
        this.sensory = "none";
        this.sensoryTimer = 0;
        this.abilityClock = 0;
      }
      this.lastResult = { ...result, ...reward, dollars };
      this.emit("hit", {
        ...result,
        ...reward,
        dollars,
        cashEarned: this.cashEarned,
      });
      if (this.targets.every((x) => x.solved)) {
        this.stageCount++;
        this.emit("stage-clear", {
          round: this.round,
          level: this.level.id,
          attemptId: this.attemptId,
          training: this.training,
        });
        if (
          this.round === 5 ||
          ["balloons", "paintball"].includes(this.level.mode)
        ) {
          this.state = "won";
          this.paintThreat = null;
          this.incoming = [];
          this.hold(false);
          this.emit("won", { score: this.score });
        } else {
          this.state = "transition";
          this.transition = 1.6;
          this.emit("round-clear", { round: this.round });
        }
      }
    } else {
      this.mistakes++;
      this.streak = 0;
      this.stress = clamp(
        this.stress + (result.kind === "hen" ? 0.18 : 0.12),
        0,
        1,
      );
      if (result.kind === "hen" && t) {
        this.score = Math.max(
          0,
          this.score -
            Math.round(10 * shotReward(this.level.id, 0, 0).levelFactor),
        );
        t.penaltyUntil = 1.8;
      }
      this.lastResult = result;
      this.emit(result.kind === "hen" ? "hen" : "miss", result);
      if (!this.training && this.mistakes >= this.mistakeLimit) {
        this.state = "lost";
        this.failReason = "mistakes";
        this.hold(false);
        this.emit("lost");
      }
      if (this.training && this.ammo <= 0) this.ammo = 18;
    }
  }
}
