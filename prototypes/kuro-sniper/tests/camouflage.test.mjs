import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { GameCore } from "../src/game.mjs";
import {
  CATALOG,
  normalizeEconomy,
  purchase,
  toggleEquipment,
  stageChest,
} from "../src/economy.mjs";
const balance = JSON.parse(
  fs.readFileSync(new URL("../src/balance.json", import.meta.url)),
);
function game(equipment = {}, seed = "camo-test") {
  const events = [],
    g = new GameCore(balance, (e) => events.push(e));
  g.configure({ equipment, seed });
  g.start(11);
  g.counter = null;
  return { g, events };
}

test("new concealment suits have permanent earned prices and one shared equipment slot", () => {
  let wallet = normalizeEconomy({
    dollars: 7000,
    owned: { camouflage: true },
    equipped: { camouflage: true },
  });
  for (const [id, price] of [
    ["smock", 950],
    ["ghillie", 1350],
    ["invisible", 3200],
  ]) {
    const item = CATALOG.find((c) => c.id === id);
    assert.equal(item.price, price);
    assert.equal(item.slot, "camouflage");
    const before = wallet.dollars,
      r = purchase(wallet, id);
    assert(r.ok);
    wallet = r.wallet;
    assert.equal(wallet.dollars, before - price);
    assert.equal(
      CATALOG.filter((c) => c.slot === "camouflage" && wallet.equipped[c.id])
        .length,
      1,
    );
    assert(wallet.equipped[id]);
  }
  assert(wallet.owned.camouflage);
  wallet = toggleEquipment(wallet, "camouflage");
  assert(wallet.equipped.camouflage);
  assert.equal(wallet.equipped.invisible, false);
  assert.equal(purchase(wallet, "invisible").ok, false);
});
test("legacy camouflage saves are preserved and corrupt multi-equipped suits collapse to one", () => {
  const old = normalizeEconomy({
    dollars: 11,
    owned: { camouflage: true },
    equipped: { camouflage: true },
  });
  assert(old.equipped.camouflage);
  assert.equal(old.dollars, 11);
  const corrupt = normalizeEconomy({
    owned: { camouflage: true, ghillie: true, invisible: true },
    equipped: { camouflage: true, ghillie: true, invisible: true },
  });
  assert.equal(Object.values(corrupt.equipped).filter(Boolean).length, 1);
  assert(corrupt.equipped.invisible);
});
test("a detection decision is sampled once per warned volley, never once per render frame", () => {
  for (const gear of [
    {},
    { smock: true },
    { ghillie: true },
    { invisible: true },
  ]) {
    const { g } = game(gear);
    g.time = 8.6;
    const t = g.targets[0];
    g.updatePaintballTarget(t, 0);
    assert(g.paintThreat, "selection telegraphs a real acquisition instead of an instant volley");
    const duration = g.paintThreat.remaining;
    g.time += duration;
    g.updatePaintballThreat(duration);
    const incoming = g.incoming.length;
    for (let frame = 0; frame < 1000; frame++) g.updatePaintballTarget(t, 0);
    assert.equal(g.incoming.length, incoming);
    assert.equal(t.lastVolley, 0);
  }
});
test("seeded volley frequencies track 100%, 50%, 35%, 15% and a rare but nonzero 2%", () => {
  const samples = 10000,
    observed = {};
  for (const [id, expected] of [
    ["none", 1],
    ["camouflage", 0.5],
    ["smock", 0.35],
    ["ghillie", 0.15],
    ["invisible", 0.02],
  ]) {
    let count = 0;
    for (let i = 0; i < samples; i++) {
      const { g } = game(
        id === "none" ? {} : { [id]: true },
        "monte-camo-" + i,
      );
      g.time = 8.6;
      g.updatePaintballTarget(g.targets[0], 0);
      const duration = g.paintThreat.remaining;
      g.time += duration;
      g.updatePaintballThreat(duration);
      count += g.incoming.length;
    }
    observed[id] = count / samples;
    assert(Math.abs(observed[id] - expected) < 0.025, `${id}: ${observed[id]}`);
  }
  assert(observed.invisible > 0 && observed.invisible < observed.ghillie);
  assert(
    observed.ghillie < observed.smock && observed.smock < observed.camouflage,
  );
});
test("all camouflage levels protect against the rare countershot without changing ballistic power", () => {
  const plain = game().g;
  plain.time = 2;
  const baseline = plain.ballistics();
  for (const id of ["camouflage", "smock", "ghillie", "invisible"]) {
    const { g, events } = game({ [id]: true });
    g.time = 2;
    assert.deepEqual(g.ballistics(), baseline);
    g.counter = { phase: "warning", remaining: 0.001, targetId: "C01" };
    g.update(0.01);
    assert.equal(g.state, "playing");
    assert(events.some((e) => e.type === "counter-dodge"));
    assert.equal(g.effectiveCamouflage, id);
  }
});
test("premium concealment cannot drop from a cheap opening-stage chest", () => {
  for (let i = 0; i < 5000; i++) {
    const { chest } = stageChest(normalizeEconomy(null), {
      attemptId: "camo-loot-" + i,
      level: 1,
      round: 1,
    });
    assert(!["smock", "ghillie", "invisible"].includes(chest.item));
  }
});
