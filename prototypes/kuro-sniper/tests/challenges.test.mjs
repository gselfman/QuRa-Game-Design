import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { GameCore } from "../src/game.mjs";
import {
  CONTRACTS,
  evaluateContracts,
  claimContracts,
  dailyChallenge,
  localDailyRecord,
} from "../src/challenges.mjs";
import {
  normalizeEconomy,
  purchase,
  toggleEquipment,
  CATALOG,
} from "../src/economy.mjs";
const balance = JSON.parse(
  fs.readFileSync(new URL("../src/balance.json", import.meta.url)),
);
const good = {
  id: "run-a",
  won: true,
  hits: 15,
  shots: 15,
  mistakes: 0,
  ammo: 3,
  steadyHits: 3,
  maxStreak: 15,
  difficulty: "standard",
};

test("contracts require actual relevant achievements and never pay for practice or item trials", () => {
  assert.equal(evaluateContracts({ hits: 4, mistakes: 0 }).length, 0);
  assert(evaluateContracts(good).some((c) => c.id === "steady-three"));
  assert.equal(evaluateContracts({ ...good, training: true }).length, 0);
  assert.equal(evaluateContracts({ ...good, trial: true }).length, 0);
  assert(
    !evaluateContracts({ ...good, steadyHits: 2 }).some(
      (c) => c.id === "steady-three",
    ),
  );
  assert(
    !evaluateContracts({ ...good, mistakes: 1 }).some(
      (c) => c.id === "clean-five",
    ),
  );
  assert(
    !evaluateContracts({ ...good, won: false }).some(
      (c) => c.id === "spare-three",
    ),
  );
});
test("contract rewards are once per profile across attempts, reloads and repeated clicks", () => {
  const initial = normalizeEconomy(null),
    first = claimContracts(initial, good);
  assert(first.dollarsAdded > 0);
  assert(first.xpAdded > 0);
  assert.equal(initial.dollars, 0);
  const restored = JSON.parse(JSON.stringify(first.wallet)),
    repeat = claimContracts(restored, good);
  assert.equal(repeat.dollarsAdded, 0);
  assert.equal(repeat.xpAdded, 0);
  assert.equal(
    claimContracts(repeat.wallet, { ...good, id: "run-b" }).rewards.length,
    0,
  );
  assert.equal(
    claimContracts(initial, { ...good, trial: true }).wallet.dollars,
    0,
  );
  assert.equal(claimContracts(initial, { ...good, id: "" }).rewards.length, 0);
});
test("forest and Expert contracts unlock independently and preserve existing wallet inventory", () => {
  const before = normalizeEconomy({
      dollars: 70,
      owned: { optic: true },
      equipped: { optic: true },
    }),
    result = claimContracts(before, {
      ...good,
      levelId: 11,
      mode: "paintball",
      difficulty: "expert",
    });
  assert(result.wallet.owned.optic);
  assert(result.wallet.equipped.optic);
  assert(result.rewards.some((c) => c.id === "forest-clear"));
  assert(result.rewards.some((c) => c.id === "expert-clear"));
  assert.equal(result.wallet.dollars, 70 + result.dollarsAdded);
});
test("daily selection uses the UTC date, fixed empty gear, balanced position and reproducible seed", () => {
  const one = dailyChallenge("2026-11-16T00:01:00Z"),
    two = dailyChallenge("2026-11-16T23:59:59Z"),
    offset = dailyChallenge("2026-11-17T02:59:59+03:00");
  assert.deepEqual(one, two);
  assert.deepEqual(one, offset);
  assert.notEqual(one.id, dailyChallenge("2026-11-17T00:00:00Z").id);
  assert.deepEqual(one.equipment, {});
  assert.equal(one.position, "balanced");
  assert(one.levelId >= 3 && one.levelId <= 9);
  assert.throws(() => dailyChallenge("corrupt-date"), TypeError);
  const a = new GameCore(balance),
    b = new GameCore(balance);
  for (const g of [a, b]) {
    g.configure(one);
    g.start(one.levelId);
    g.time = 4;
  }
  assert.equal(a.windMps, b.windMps);
  assert.deepEqual(a.counter, b.counter);
});
test("daily records remain local, separate, retain the best run and reject modified loadouts", () => {
  const challenge = dailyChallenge("2026-11-16"),
    run = {
      ...good,
      levelId: challenge.levelId,
      dailyId: challenge.id,
      seed: challenge.seed,
      position: "balanced",
      equipment: {},
      score: 350,
      elapsedS: 35,
    };
  const first = localDailyRecord({}, challenge, run);
  assert(first.accepted);
  assert(
    localDailyRecord({ [challenge.id]: { score: "corrupt" } }, challenge, run)
      .accepted,
  );
  assert.equal(first.record.localOnly, true);
  assert.equal(first.record.category, "local-daily-fixed");
  assert.equal(
    localDailyRecord(first.records, challenge, { ...run, score: 340 }).accepted,
    false,
  );
  assert.equal(
    localDailyRecord(first.records, challenge, { ...run, elapsedS: 30 })
      .accepted,
    true,
  );
  for (const altered of [
    { equipment: { ammo: true } },
    { assisted: true },
    { position: "stable" },
    { trial: true },
    { difficulty: "expert" },
    { seed: "other" },
    { dailyId: "other" },
    { hits: 16 },
  ])
    assert.equal(
      localDailyRecord({}, challenge, { ...run, ...altered }).accepted,
      false,
    );
});
test("cosmetic finishes require saved money, switch exclusively and do not alter ballistics or sway", () => {
  const cosmetics = CATALOG.filter((c) => c.effect === "cosmetic");
  assert.equal(cosmetics.length, 3);
  let w = normalizeEconomy({ dollars: 2000 });
  w = purchase(w, "finish-brass").wallet;
  w = purchase(w, "finish-forest").wallet;
  assert(w.owned["finish-brass"]);
  assert.equal(w.equipped["finish-brass"], false);
  assert.equal(w.equipped["finish-forest"], true);
  w = toggleEquipment(w, "finish-brass");
  assert.equal(w.equipped["finish-brass"], true);
  assert.equal(w.equipped["finish-forest"], false);
  const plain = new GameCore(balance),
    styled = new GameCore(balance);
  plain.configure({ seed: "same" });
  styled.configure({ seed: "same", equipment: w.equipped });
  for (const g of [plain, styled]) {
    g.start(9);
    g.time = 2;
  }
  assert.deepEqual(plain.ballistics(), styled.ballistics());
  assert.deepEqual(plain.aimSway(), styled.aimSway());
  assert.equal(plain.playerHealth, styled.playerHealth);
});
test("positions adjust the full breath and heartbeat sway while the profile defaults remain balanced", () => {
  const poses = {};
  for (const position of ["balanced", "stable", "high"]) {
    const g = new GameCore(balance);
    g.configure({ position });
    g.start(5);
    g.time = 0.2;
    poses[position] = g.aimSway();
  }
  assert(Math.abs(poses.stable.x / poses.balanced.x - 0.65) < 1e-10);
  assert(Math.abs(poses.stable.y / poses.balanced.y - 0.65) < 1e-10);
  assert(Math.abs(poses.high.y / poses.balanced.y - 1.2) < 1e-10);
  const g = new GameCore(balance);
  g.configure({ position: "unknown" });
  assert.equal(g.position, "balanced");
});
test("steady-hit contracts count the trigger heartbeat window, not the later arrival phase", () => {
  const events = [],
    g = new GameCore(balance, (e) => events.push(e));
  g.configure({ seed: "steady" });
  g.start(1);
  g.hold(true);
  g.time = 0.4;
  assert(g.steadyWindow);
  assert(g.fire({ x: 0, y: 0.88, z: 0 }, { x: 0, y: 0, z: 1 }));
  for (let i = 0; i < 30; i++) g.update(1 / 120);
  assert.equal(g.hits, 1);
  assert.equal(g.steadyHits, 1);
  assert.equal(events.find((e) => e.type === "hit").steady, true);
  g.start(1);
  assert.equal(g.steadyHits, 0);
});
