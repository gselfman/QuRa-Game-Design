import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { GameCore, resolveImpact } from "../src/game.mjs";
import {
  CATALOG,
  normalizeEconomy,
  awardCash,
  purchase,
  toggleEquipment,
  stageChest,
  openSupplyChest,
  cashForHit,
  randomSeeded,
} from "../src/economy.mjs";
const balance = JSON.parse(
  fs.readFileSync(new URL("../src/balance.json", import.meta.url)),
);
const advance = (g, s) => {
  for (let t = 0; t < s; t += 1 / 120) g.update(Math.min(1 / 120, s - t));
};
function game(level = 1, options = {}) {
  const events = [],
    g = new GameCore(balance, (e) => events.push(e));
  g.configure({ seed: "expedition-regression", ...options });
  g.start(level);
  return { g, events };
}

test("Expert clones the stage at 130% distance, preserves source and applies true residual drop", () => {
  const { g } = game(9, { difficulty: "expert" }),
    original = balance.levels.find((l) => l.id === 9);
  assert.equal(g.level.distanceM, 1300);
  assert.equal(original.distanceM, 1000);
  assert.equal(g.level.flightTimeS, 1.35 * 1.3);
  assert(g.ballistics().dropM > 0);
  assert(g.ballistics().holdMilY > 0);
  const normal = game(9).g;
  assert.equal(normal.ballistics().dropM, 0);
  g.quiet = true;
  assert.equal(g.ballistics().dropM, 0);
  assert.equal(g.ballistics().driftM, 0);
});
test("prevailing crosswind varies in strength, freezes for the launched capsule, and match ammo lowers drift", () => {
  const { g } = game(9);
  g.time = 2;
  const prediction = g.ballistics();
  assert(Math.abs(prediction.windMps) > 0);
  assert(Math.abs(prediction.driftM) > 0);
  const ammo = game(9, { equipment: { ammo: true } }).g;
  ammo.time = g.time;
  assert(Math.abs(ammo.ballistics().driftM - prediction.driftM * 0.75) < 1e-10);
  const t = g.targets[0];
  assert(g.fire({ x: t.x, y: t.y, z: 0 }, { x: 0, y: 0, z: 1 }));
  const wind = g.shot.wind,
    drop = g.shot.drop;
  advance(g, 0.4);
  assert.equal(g.shot.wind, wind);
  assert.equal(g.shot.drop, drop);
  assert(g.shot.path.length > 3);
  assert(g.shot.point.y > t.y);
  g.time = 12;
  assert(g.windMps * prediction.windMps > 0);
  assert.notEqual(g.windMps, prediction.windMps);
});
test("the same ballistic correction lands a true Expert projectile at the target, rather than a UI-only marker", () => {
  const { g } = game(9, { difficulty: "expert" });
  g.time = 2;
  g.targets = g.targets.slice(0, 1);
  const t = g.targets[0],
    p = g.ballistics(),
    dx = t.x - p.driftM,
    dy = t.y - 1.5 + p.dropM,
    dz = g.level.distanceM,
    n = Math.hypot(dx, dy, dz);
  assert(g.fire({ x: 0, y: 1.5, z: 0 }, { x: dx / n, y: dy / n, z: dz / n }));
  advance(g, p.flightTimeS + 0.01);
  assert.equal(g.hits, 1);
  assert.equal(g.mistakes, 0);
});
test("breath and heartbeat create an identifiable quiet interval while holding never erases heartbeat", () => {
  const { g } = game();
  g.hold(true);
  g.time = 0.4;
  assert.equal(g.steadyWindow, true);
  const calm = g.aimSway();
  g.time = 0.02;
  assert.equal(g.steadyWindow, false);
  assert.notDeepEqual(g.aimSway(), calm);
  g.hold(false);
  assert.equal(g.steadyWindow, false);
});
test("paintball contestants offer discoverable glints and exposed hit windows; concealed bodies cannot be tagged", () => {
  const { g } = game(11);
  assert.equal(g.targets.length, 5);
  const t = g.targets[0];
  g.time = 0;
  g.update(0);
  assert(t.hidden);
  assert.equal(resolveImpact({ x: t.x, y: t.y }, [t], 1.05).kind, "miss");
  g.time = 5.1;
  g.update(0);
  assert(t.glint > 0);
  assert(t.hidden);
  g.time = 6.5;
  g.update(0);
  assert(!t.hidden);
  assert(t.aiming);
  assert.equal(resolveImpact({ x: t.x, y: t.y }, [t], 1.05).kind, "target");
});
test("cover protects from the actual incoming capsule and blocks the player trigger; exposure costs health", () => {
  const { g, events } = game(11);
  const from = { x: 1, y: 1, z: g.level.distanceM };
  g.incoming = [
    { id: "one", targetId: "C01", remaining: 0.02, flightS: 1.15, from },
  ];
  assert(g.setCover(true));
  assert.equal(g.fire({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: 1 }), false);
  advance(g, 0.03);
  assert.equal(g.playerHealth, 3);
  assert(events.some((e) => e.type === "paint-dodge"));
  g.setCover(false);
  g.incoming = [
    { id: "two", targetId: "C01", remaining: 0.02, flightS: 1.15, from },
  ];
  advance(g, 0.03);
  assert.equal(g.playerHealth, 2);
  assert(events.some((e) => e.type === "player-hit"));
});
test("paintball reload consumes finite reserve, freezes on pause, and cannot duplicate ammunition", () => {
  const { g } = game(11);
  g.ammo = 3;
  assert(g.reload());
  g.setPaused(true);
  advance(g, 3);
  assert.equal(g.reloadRemaining, 2.2);
  assert.equal(g.ammo, 3);
  g.setPaused(false);
  advance(g, 2.21);
  assert.equal(g.ammo, 12);
  assert.equal(g.magazines, 15);
  assert.equal(g.reload(), false);
});
test("paintball can be completed through five integrated trajectories; misses are not a three-shot campaign loss", () => {
  const { g, events } = game(11);
  g.quiet = true;
  for (let i = 0; i < 8; i++) g.resolve({ kind: "miss" });
  assert.equal(g.state, "playing");
  for (const t of g.targets) {
    g.time = 6.4 - ((g.targets.indexOf(t) * 2.45) % 13.2);
    if (g.time < 0) g.time += 13.2;
    g.update(0);
    t.hidden = false;
    const d = { x: t.x, y: t.y - 1.5, z: g.level.distanceM },
      n = Math.hypot(d.x, d.y, d.z);
    assert(
      g.fire({ x: 0, y: 1.5, z: 0 }, { x: d.x / n, y: d.y / n, z: d.z / n }),
    );
    advance(g, 1.61);
  }
  assert.equal(g.state, "won");
  assert.equal(g.hits, 5);
  assert.equal(events.filter((e) => e.type === "stage-clear").length, 1);
});
test("lure requires owned gear, is finite, and actually exposes hidden opponents", () => {
  const plain = game(11).g;
  assert.equal(plain.deployLure(), false);
  const { g } = game(11, { equipment: { lure: true } });
  g.update(0);
  assert(g.targets[0].hidden);
  assert(g.deployLure());
  g.update(0.01);
  assert(g.targets.every((t) => !t.hidden));
  assert.equal(g.deployLure(), false);
  g.setCover(true);
  advance(g, 6.1);
  assert.equal(g.lureRemaining, 0);
});
test("rare countershot is a seeded 1% attempt roll and a helmet or camouflage counters it once", () => {
  let count = 0;
  for (let i = 0; i < 10000; i++) {
    const { g } = game(1, { seed: "counter-seed-" + i });
    if (g.counter) count++;
  }
  assert(count > 65 && count < 135, `observed ${count}/10000`);
  for (const equipment of [{}, { helmet: true }, { camouflage: true }]) {
    const { g, events } = game(1, { equipment });
    g.counter = { phase: "warning", remaining: 0.01, targetId: "C01" };
    advance(g, 0.02);
    if (equipment.helmet || equipment.camouflage)
      assert.equal(g.state, "playing");
    else assert.equal(g.failReason, "countershot");
    assert.equal(events.filter((e) => e.type === "counter-shot").length, 1);
  }
});
test("cash checkpoints survive retries and loss without duplicate credit; practice cannot print dollars", () => {
  const initial = normalizeEconomy(null),
    run = { id: "a", cashEarned: 90, training: false };
  const once = awardCash(initial, run);
  assert.equal(once.wallet.dollars, 90);
  assert.equal(awardCash(once.wallet, run).added, 0);
  const next = awardCash(once.wallet, { ...run, cashEarned: 140 });
  assert.equal(next.wallet.dollars, 140);
  assert.equal(awardCash(next.wallet, { ...run, cashEarned: 50 }).added, 0);
  assert.equal(
    awardCash(initial, { ...run, training: true }).wallet.dollars,
    0,
  );
  assert.equal(initial.dollars, 0);
});
test("shop spends real saved cash, equips owned items, rejects overdraft/duplicates, and preserves unrelated ownership", () => {
  let w = normalizeEconomy({ dollars: 500 });
  const item = CATALOG.find((x) => x.id === "rangefinder");
  let result = purchase(w, item.id);
  assert(result.ok);
  assert.equal(result.wallet.dollars, 500 - item.price);
  assert(result.wallet.equipped.rangefinder);
  assert.equal(purchase(result.wallet, item.id).ok, false);
  w = toggleEquipment(result.wallet, item.id);
  assert.equal(w.equipped.rangefinder, false);
  assert(w.owned.rangefinder);
  assert.equal(purchase(normalizeEconomy(null), "optic").ok, false);
  assert.equal(w.dollars, 500 - item.price);
});
test("stage chests have deterministic previews, one claim and one opening per stage, and no training payouts", () => {
  const initial = normalizeEconomy(null),
    run = { attemptId: "fixed-attempt", level: 5, round: 2, training: false },
    first = stageChest(initial, run),
    again = stageChest(first.wallet, run);
  assert.deepEqual(first.chest, stageChest(initial, run).chest);
  assert.deepEqual(first.chest, again.chest);
  assert.equal(Object.keys(again.wallet.chests).length, 1);
  const opened = openSupplyChest(again.wallet, first.chest.id);
  assert(opened.reward.dollars > 0);
  assert.equal(openSupplyChest(opened.wallet, first.chest.id).reward, null);
  assert.equal(stageChest(initial, { ...run, training: true }).chest, null);
});
test("old, corrupt and fresh wallet fixtures are safe and never erase the separate XP save", () => {
  const old = {
      version: 2,
      xp: 500,
      attemptXp: { foo: 80 },
      chests: {},
      buffs: { "Боевой купол": 2 },
    },
    snapshot = structuredClone(old);
  assert.equal(normalizeEconomy(old).dollars, 0);
  assert.deepEqual(old, snapshot);
  const corrupt = normalizeEconomy({
    dollars: -2,
    totalEarned: Infinity,
    owned: { unknown: true, optic: true },
    equipped: { unknown: true, optic: true },
    chests: [],
  });
  assert.equal(corrupt.dollars, 0);
  assert.equal(corrupt.totalEarned, 0);
  assert.equal(corrupt.owned.unknown, undefined);
  assert(corrupt.equipped.optic);
});
test("clean first-level earnings afford instruments but premium optics still require more play", () => {
  const hitCash = Array.from({ length: 15 }, (_, i) =>
      cashForHit(1, i, true),
    ).reduce((a, b) => a + b, 0),
    minimumChestCash = 5 * 22,
    total = hitCash + minimumChestCash;
  assert(
    total >=
      CATALOG.find((x) => x.id === "anemometer").price +
        CATALOG.find((x) => x.id === "rangefinder").price,
  );
  assert(total < CATALOG.find((x) => x.id === "optic").price);
  assert(cashForHit(5, 5, true) > cashForHit(1, 0, false));
});

test("paintball glint/cover duel is winnable with physical crosswind, finite magazines and no automatic target assistance", () => {
  const { g } = game(11);
  g.counter = null;
  let guard = 0;
  while (g.state === "playing" && guard++ < 30000) {
    g.setCover(true);
    const p = g.ballistics(),
      arrival = g.time + p.flightTimeS;
    const target = g.targets.find((t, index) => {
      const a = (arrival + index * 2.45) % 13.2;
      return !t.solved && !t.hidden && a > 6 && a < 10.5;
    });
    if (target && !g.shot && g.cooldown <= 0) {
      const index = g.targets.indexOf(target),
        x = target.baseX + Math.sin(arrival * 0.45 + index) * 0.28 - p.driftM,
        y = 0.8 + Math.sin(arrival * 1.1 + index) * 0.025 + p.dropM,
        d = { x, y: y - 1.5, z: g.level.distanceM },
        n = Math.hypot(d.x, d.y, d.z);
      g.setCover(false);
      assert(
        g.fire({ x: 0, y: 1.5, z: 0 }, { x: d.x / n, y: d.y / n, z: d.z / n }),
      );
      g.setCover(true);
    }
    g.update(1 / 120);
  }
  assert.equal(g.state, "won");
  assert.equal(g.hits, 5);
  assert.equal(g.playerHealth, 3);
  assert.equal(g.ammo, 7);
  assert(g.elapsedS < 80);
});
