// Contract tests use SDK-shaped fakes, not actual platform authentication.
import fs from "node:fs";
import assert from "node:assert/strict";
import ts from "../node_modules/typescript/lib/typescript.js";
const source = fs.readFileSync(
  new URL("../src/platform.ts", import.meta.url),
  "utf8",
);
const js = ts.transpileModule(source, {
  compilerOptions: {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ES2022,
  },
}).outputText;
const { createPlatformAdapter, selectPlatform } = await import(
  "data:text/javascript;base64," + Buffer.from(js).toString("base64")
);
assert.equal(selectPlatform(""), "web");
assert.equal(selectPlatform("?vk_user_id=123"), "web");
assert.equal(selectPlatform("?platform=yandex"), "yandex");
assert.equal(selectPlatform("?platform=vk"), "vk");
assert.equal(selectPlatform("?platform=unknown"), "web");
const guest = createPlatformAdapter({ platform: "web" });
assert.equal((await guest.getIdentity()).assurance, "guest");
await guest.save({ wallet: { dollars: 120 } });
assert.equal((await guest.load()).wallet.dollars, 120);
assert.equal((await guest.getIdentity()).serverVerified, false);
await guest.reportReady();
assert(guest.ready);
const calls = [],
  data = new Map(),
  vkHandlers = [];
let paused = 0,
  resumed = 0;
const vk = createPlatformAdapter({
  platform: "vk",
  onPause: () => paused++,
  onResume: () => resumed++,
  vkBridge: {
    send: async (method, params) => {
      calls.push(method);
      if (method === "VKWebAppGetUserInfo")
        return { id: 123, first_name: "Test", last_name: "Player" };
      if (method === "VKWebAppStorageSet") {
        data.set(params.key, params.value);
        return { result: true };
      }
      if (method === "VKWebAppStorageGet")
        return {
          keys: params.keys.map((key) => ({ key, value: data.get(key) || "" })),
        };
      return {};
    },
    subscribe: (f) => vkHandlers.push(f),
    unsubscribe: (f) => vkHandlers.splice(vkHandlers.indexOf(f), 1),
  },
});
await vk.init();
assert.deepEqual(calls.slice(0, 2), ["VKWebAppInit", "VKWebAppGetUserInfo"]);
assert.equal((await vk.getIdentity()).assurance, "platform-client-unverified");
assert.equal((await vk.getIdentity()).serverVerified, false);
await vk.save({ level: 4 });
assert.equal((await vk.load()).level, 4);
await assert.rejects(vk.save({ oversize: "x".repeat(3600) }), RangeError);
vk.resume();
vkHandlers[0]({ detail: { type: "VKWebAppViewHide" } });
assert(!vk.playing);
assert.equal(paused, 1);
vkHandlers[0]({ detail: { type: "VKWebAppViewRestore" } });
assert.equal(resumed, 1);
assert(!vk.playing);
vk.dispose();
assert.equal(vkHandlers.length, 0);
const events = {},
  metrics = [],
  cloud = {};
const player = {
  isAuthorized: () => true,
  getUniqueID: () => "yandex-player",
  getName: () => "Test",
  setData: async (value) => Object.assign(cloud, value),
  getData: async () => structuredClone(cloud),
};
const yandex = createPlatformAdapter({
  platform: "yandex",
  yandexSDK: {
    getPlayer: async () => player,
    on: (name, fn) => (events[name] = fn),
    off: (name) => delete events[name],
    features: {
      LoadingAPI: { ready: () => metrics.push("ready") },
      GameplayAPI: {
        start: () => metrics.push("start"),
        stop: () => metrics.push("stop"),
      },
    },
  },
});
await yandex.init();
await yandex.reportReady();
await yandex.reportReady();
assert.deepEqual(metrics, ["ready"]);
yandex.resume();
events.game_api_pause();
assert(!yandex.playing);
events.game_api_resume();
yandex.resume();
await yandex.save({ xp: 88 });
assert.equal((await yandex.load()).xp, 88);
assert.equal((await yandex.getIdentity()).serverVerified, false);
yandex.dispose();
assert.equal(Object.keys(events).length, 0);
const fail = createPlatformAdapter({
  platform: "vk",
  vkBridge: {
    send: async () => {
      throw Error("Host unavailable");
    },
  },
});
await assert.rejects(fail.init(), /Host unavailable/);
console.log(
  JSON.stringify({
    passed: true,
    scope: "SDK contract fakes only",
    webGuest: true,
    explicitPlatformSelection: true,
    vkInitIdentityStorageLifecycle: true,
    yandexIdentityStorageReadyLifecycle: true,
    failureDoesNotFakeLogin: true,
    productionPlatformAuthTested: false,
  }),
);
