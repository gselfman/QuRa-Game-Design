// Local soft-currency economy. No purchases, cash-out or account rewards.
export const CATALOG = [
  {
    id: "anemometer",
    title: "Анемометр",
    category: "Приборы",
    price: 90,
    description: "Показывает точную скорость ветра и порывы в м/с.",
    effect: "wind-meter",
  },
  {
    id: "rangefinder",
    title: "Лазерный дальномер",
    category: "Приборы",
    price: 240,
    description:
      "Измеряет дистанцию и показывает расчётную поправку на падение.",
    effect: "range",
  },
  {
    id: "optic",
    title: "Оптика Q / MIL",
    category: "Оптика",
    price: 650,
    description:
      "Полуторный запас увеличения и баллистический помощник. Поправку вносите вручную.",
    effect: "zoom",
  },
  {
    id: "ammo",
    title: "Матчевые капсулы",
    category: "Боезапас",
    price: 360,
    description:
      "Меньше снос ветром на 25%; расчёт прицела учитывает новые капсулы.",
    effect: "drift",
  },
  {
    id: "laser",
    title: "Лазерный указатель",
    category: "Приборы",
    price: 180,
    description:
      "Подсвечивает точку наведения в режиме поиска; не исправляет выстрел.",
    effect: "laser",
  },
  {
    id: "antiglare",
    title: "Антибликовые очки",
    category: "Защита",
    price: 240,
    description:
      "Быстрее восстанавливают обзор после водяного залпа, снижают блики.",
    effect: "glare",
  },
  {
    id: "helmet",
    title: "Защитная каска",
    category: "Защита",
    price: 450,
    description:
      "Один раз за попытку спасает от внезапного ответного выстрела; в пейнтболе добавляет защиту.",
    effect: "helmet",
  },
  {
    id: "camouflage",
    title: "Лесной камуфляж",
    category: "Маскировка",
    price: 850,
    description:
      "Удлиняет предупреждение противника и уменьшает число его залпов. Помогает избежать внезапного ответного выстрела.",
    effect: "camouflage",
    slot: "camouflage",
    attackProbability: 0.5,
  },
  {
    id: "smock",
    title: "Масхалат снайпера",
    category: "Маскировка",
    price: 950,
    description:
      "Снижает шанс ответной атаки до 35%. Не скрывает от каждого залпа. Защищает от редкого ответного выстрела.",
    effect: "camouflage",
    slot: "camouflage",
    attackProbability: 0.35,
    chestDrop: false,
  },
  {
    id: "ghillie",
    title: "Костюм «Леший»",
    category: "Маскировка",
    price: 1350,
    description:
      "Снижает шанс ответной атаки до 15%. Не скрывает от каждого залпа. Защищает от редкого ответного выстрела.",
    effect: "camouflage",
    slot: "camouflage",
    attackProbability: 0.15,
    chestDrop: false,
  },
  {
    id: "invisible",
    title: "Костюм «Невидимка»",
    category: "Маскировка",
    price: 3200,
    description:
      "Снижает шанс ответной атаки до 2%. Не скрывает от каждого залпа. Защищает от редкого ответного выстрела.",
    effect: "camouflage",
    slot: "camouflage",
    attackProbability: 0.02,
    chestDrop: false,
  },
  {
    id: "lure",
    title: "Мешочек зерна",
    category: "Приманки",
    price: 120,
    description:
      "Один раз за попытку выманивает спрятавшихся пейнтболисток на 6 секунд (клавиша G).",
    effect: "lure",
  },
  {
    id: "finish-brass",
    title: "Латунная отделка",
    category: "Стиль",
    price: 400,
    description:
      "Тёплые латунные детали оружия. Только внешний вид; точность и урон прежние.",
    effect: "cosmetic",
    slot: "finish",
  },
  {
    id: "finish-forest",
    title: "Лесная отделка",
    category: "Стиль",
    price: 550,
    description:
      "Зелёный узор на оружии. Только отделка, не даёт свойства камуфляжа.",
    effect: "cosmetic",
    slot: "finish",
  },
  {
    id: "engraving",
    title: "Гравировка QuRa",
    category: "Стиль",
    price: 700,
    description:
      "Именная декоративная планка QuRa. Без прибавки к боевым характеристикам.",
    effect: "cosmetic",
    slot: "engraving",
  },
];
const money = (n) =>
  Number.isFinite(Number(n)) ? Math.max(0, Math.floor(Number(n))) : 0;
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
export function normalizeEconomy(raw) {
  const r = obj(raw),
    owned = {},
    equipped = {};
  for (const c of CATALOG) {
    if (r.owned?.[c.id]) owned[c.id] = true;
    if (owned[c.id] && r.equipped?.[c.id]) equipped[c.id] = true;
  }
  const selectedSlots = new Map();
  for (const c of CATALOG)
    if (c.slot && equipped[c.id]) {
      const previous = selectedSlots.get(c.slot);
      if (previous) equipped[previous] = false;
      selectedSlots.set(c.slot, c.id);
    }
  const attemptCash = {};
  for (const [id, value] of Object.entries(obj(r.attemptCash)))
    attemptCash[id] = money(value);
  const chests = {};
  for (const [id, chest] of Object.entries(obj(r.chests)))
    if (chest && typeof chest === "object")
      chests[id] = { ...chest, opened: !!chest.opened };
  return {
    version: 1,
    dollars: money(r.dollars),
    totalEarned: money(r.totalEarned),
    owned,
    equipped,
    attemptCash,
    chests,
    stageClaims: { ...obj(r.stageClaims) },
    contractClaims: { ...obj(r.contractClaims) },
  };
}
export function awardCash(current, run) {
  const wallet = normalizeEconomy(current);
  if (run.training || !run.id) return { wallet, added: 0 };
  const earned = money(run.cashEarned),
    previous = wallet.attemptCash[run.id] || 0,
    added = Math.max(0, earned - previous);
  wallet.dollars += added;
  wallet.totalEarned += added;
  wallet.attemptCash[run.id] = Math.max(previous, earned);
  return { wallet, added };
}
export function purchase(current, id) {
  const wallet = normalizeEconomy(current),
    item = CATALOG.find((x) => x.id === id);
  if (!item) return { wallet, ok: false, reason: "Неизвестный предмет" };
  if (wallet.owned[id]) return { wallet, ok: false, reason: "Уже в арсенале" };
  if (wallet.dollars < item.price)
    return { wallet, ok: false, reason: "Недостаточно долларов" };
  wallet.dollars -= item.price;
  wallet.owned[id] = true;
  if (item.slot)
    for (const other of CATALOG)
      if (other.slot === item.slot) wallet.equipped[other.id] = false;
  wallet.equipped[id] = true;
  return { wallet, ok: true, item };
}
export function toggleEquipment(current, id) {
  const wallet = normalizeEconomy(current),
    item = CATALOG.find((c) => c.id === id);
  if (wallet.owned[id]) {
    const value = !wallet.equipped[id];
    if (value && item?.slot)
      for (const other of CATALOG)
        if (other.slot === item.slot) wallet.equipped[other.id] = false;
    wallet.equipped[id] = value;
  }
  return wallet;
}
export function hashSeed(value) {
  let h = 2166136261;
  for (const c of String(value)) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
export function randomSeeded(seed) {
  let s = hashSeed(seed);
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function stageChest(current, run) {
  const wallet = normalizeEconomy(current);
  if (run.training || !run.attemptId) return { wallet, chest: null };
  const id = `${run.attemptId}:L${run.level}:R${run.round}`;
  if (wallet.stageClaims[id])
    return { wallet, chest: wallet.chests[id] || null };
  wallet.stageClaims[id] = true;
  const rng = randomSeeded(id),
    roll = rng(),
    rarity = roll > 0.94 ? "epic" : roll > 0.7 ? "rare" : "field";
  const factor = rarity === "epic" ? 3 : rarity === "rare" ? 2 : 1,
    gearRoll = rng(),
    available = CATALOG.filter(
      (c) =>
        c.effect !== "cosmetic" && c.chestDrop !== false && !wallet.owned[c.id],
    );
  const gearChance = rarity === "epic" ? 0.35 : rarity === "rare" ? 0.12 : 0.03;
  const item =
    available.length && gearRoll < gearChance
      ? available[Math.floor(rng() * available.length)].id
      : null;
  const chest = {
    id,
    level: run.level,
    round: run.round,
    rarity,
    title:
      rarity === "epic"
        ? "Эпический трофей"
        : rarity === "rare"
          ? "Редкий трофей"
          : "Полевой сундук",
    dollars: (18 + Math.max(1, run.level) * 4) * factor,
    xp: (8 + Math.max(1, run.level) * 2) * factor,
    item,
    opened: false,
  };
  wallet.chests[id] = chest;
  return { wallet, chest };
}
export function openSupplyChest(current, id) {
  const wallet = normalizeEconomy(current),
    chest = wallet.chests[id];
  if (!chest || chest.opened) return { wallet, reward: null };
  chest.opened = true;
  wallet.dollars += money(chest.dollars);
  wallet.totalEarned += money(chest.dollars);
  let item = chest.item && CATALOG.find((c) => c.id === chest.item);
  let duplicateBonus = 0;
  if (item) {
    if (wallet.owned[item.id]) {
      duplicateBonus = Math.round(item.price * 0.45);
      wallet.dollars += duplicateBonus;
      wallet.totalEarned += duplicateBonus;
    } else {
      wallet.owned[item.id] = true;
      wallet.equipped[item.id] = true;
    }
  }
  return {
    wallet,
    reward: {
      dollars: money(chest.dollars) + duplicateBonus,
      xp: money(chest.xp),
      item: item?.id || null,
      duplicateBonus,
    },
  };
}
export function cashForHit(
  level,
  streakBefore,
  center = false,
  difficulty = "standard",
) {
  return Math.round(
    (12 + Math.max(0, level - 1) * 3) *
      (1 + Math.min(10, streakBefore) * 0.075) *
      (center ? 1.2 : 1) *
      (difficulty === "expert" ? 1.3 : 1),
  );
}

// Convenient UI aliases. All mutation helpers return a fresh wallet snapshot.
export const buyItem = purchase;
export const equipmentFor = (current) => ({
  ...normalizeEconomy(current).equipped,
});
export const checkpointCash = (current, run) =>
  awardCash(current, { ...run, cashEarned: run.cashEarned ?? run.earned });
export const awardStageChest = (current, run) =>
  stageChest(current, { ...run, attemptId: run.attemptId ?? run.id });
export const openStageChest = openSupplyChest;
