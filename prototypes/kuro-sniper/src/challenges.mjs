import { normalizeEconomy, hashSeed } from "./economy.mjs";

// One-time local contracts. These are soft-currency achievements, not account rewards.
export const CONTRACTS = [
  {
    id: "clean-five",
    title: "Пять без промаха",
    description:
      "Попадите пять раз подряд, не допустив ни одного промаха в попытке.",
    dollars: 35,
    xp: 10,
  },
  {
    id: "spare-three",
    title: "Бережный боезапас",
    description: "Завершите рубеж, оставив хотя бы три капсулы в магазине.",
    dollars: 45,
    xp: 15,
  },
  {
    id: "steady-three",
    title: "Между ударами",
    description:
      "Трижды попадите, спустив курок с задержанным дыханием в спокойном промежутке.",
    dollars: 50,
    xp: 20,
  },
  {
    id: "streak-eight",
    title: "Твёрдая рука",
    description: "Соберите серию из восьми точных попаданий.",
    dollars: 60,
    xp: 20,
  },
  {
    id: "forest-clear",
    title: "Лесной следопыт",
    description: "Победите в лесном пейнтбольном противостоянии.",
    dollars: 100,
    xp: 30,
  },
  {
    id: "expert-clear",
    title: "За дальним рубежом",
    description: "Пройдите любой рубеж на сложности «Эксперт».",
    dollars: 100,
    xp: 30,
  },
];
const n = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
export function evaluateContracts(run = {}) {
  if (run.training || run.trial) return [];
  const hits = n(run.hits),
    won = run.won === true || run.state === "won",
    eligible = {
      "clean-five": hits >= 5 && n(run.mistakes) === 0,
      "spare-three": won && n(run.ammo) >= 3,
      "steady-three": n(run.steadyHits) >= 3,
      "streak-eight": n(run.maxStreak) >= 8,
      "forest-clear":
        won &&
        (run.mode === "paintball" || Number(run.levelId ?? run.level) === 11),
      "expert-clear": won && run.difficulty === "expert",
    };
  return CONTRACTS.filter((c) => eligible[c.id]);
}
export function claimContracts(current, run = {}) {
  const wallet = normalizeEconomy(current),
    rewards = [];
  if (!run.id || run.training || run.trial)
    return { wallet, rewards, dollarsAdded: 0, xpAdded: 0 };
  for (const c of evaluateContracts(run)) {
    if (wallet.contractClaims[c.id]) continue;
    wallet.contractClaims[c.id] = { runId: String(run.id) };
    wallet.dollars += c.dollars;
    wallet.totalEarned += c.dollars;
    rewards.push({ ...c });
  }
  return {
    wallet,
    rewards,
    dollarsAdded: rewards.reduce((a, c) => a + c.dollars, 0),
    xpAdded: rewards.reduce((a, c) => a + c.xp, 0),
  };
}
export function dailyChallenge(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (!Number.isFinite(d.getTime())) throw new TypeError("Valid date required");
  const dateUTC = d.toISOString().slice(0, 10),
    seed = "qura-daily-v1:" + dateUTC,
    levelId = 3 + (hashSeed(seed) % 7);
  return {
    id: seed,
    dateUTC,
    seed,
    levelId,
    difficulty: "standard",
    position: "balanced",
    equipment: {},
    title: "Рубеж дня",
    description:
      "Одинаковая дистанция, базовое оружие и ветер для всех локальных попыток этого дня. Снаряжение из лавки отключено. Рекорд хранится только в этом браузере.",
  };
}
export function localDailyRecord(current, challenge, run = {}) {
  const records =
      current && typeof current === "object" && !Array.isArray(current)
        ? structuredClone(current)
        : {},
    valid =
      challenge?.id &&
      run.dailyId === challenge.id &&
      Number(run.levelId ?? run.level) === challenge.levelId &&
      run.seed === challenge.seed &&
      run.difficulty === "standard" &&
      (run.position ?? "balanced") === "balanced" &&
      !run.training &&
      !run.trial &&
      !run.assisted &&
      !Object.values(run.equipment || {}).some(Boolean) &&
      (run.won === true || run.state === "won");
  if (!valid)
    return { records, accepted: false, record: records[challenge?.id] || null };
  const score = Math.floor(n(run.score)),
    shots = Math.floor(n(run.shots)),
    hits = Math.floor(n(run.hits)),
    mistakes = Math.floor(n(run.mistakes)),
    elapsedS = n(run.elapsedS);
  if (!shots || hits > shots || !elapsedS)
    return { records, accepted: false, record: records[challenge.id] || null };
  const record = {
    id: String(run.id || ""),
    dailyId: challenge.id,
    dateUTC: challenge.dateUTC,
    levelId: challenge.levelId,
    score,
    shots,
    hits,
    mistakes,
    elapsedS,
    accuracy: (hits / shots) * 100,
    category: "local-daily-fixed",
    localOnly: true,
  };
  const saved = records[challenge.id],
    previous =
      saved &&
      Number.isFinite(saved.score) &&
      Number.isFinite(saved.accuracy) &&
      Number.isFinite(saved.elapsedS)
        ? saved
        : null,
    better =
      !previous ||
      score > previous.score ||
      (score === previous.score &&
        (record.accuracy > previous.accuracy ||
          (record.accuracy === previous.accuracy &&
            (mistakes < previous.mistakes ||
              (mistakes === previous.mistakes &&
                elapsedS < previous.elapsedS)))));
  if (better) records[challenge.id] = record;
  return { records, accepted: !!better, record: records[challenge.id] };
}
