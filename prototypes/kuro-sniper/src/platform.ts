/** Explicit platform integration. Ordinary web builds never load a platform SDK. */
export type PlatformKind = "web" | "vk" | "yandex";
export type PlatformIdentity = {
  provider: PlatformKind;
  id: string;
  displayName?: string;
  authorized: boolean;
  assurance: "guest" | "platform-client-unverified";
  serverVerified: false;
};
type VKBridge = {
  send: (method: string, params?: Record<string, unknown>) => Promise<any>;
  subscribe?: (fn: (event: any) => void) => void;
  unsubscribe?: (fn: (event: any) => void) => void;
};
export type PlatformOptions = {
  platform?: PlatformKind;
  yandexHost?: "archive" | "external";
  onPause?: (reason: string) => void;
  onResume?: (reason: string) => void;
  vkBridge?: VKBridge;
  yandexSDK?: any;
};
const SAVE_KEY = "qura_sniper_profile_v1",
  VK_SDK = "https://unpkg.com/@vkontakte/vk-bridge@3.1.0/dist/browser.min.js";
const env = (import.meta as any).env || {};
const memory = new Map<string, string>();
const root = () => (typeof window === "undefined" ? {} : (window as any));
const scripts = new Map<string, Promise<void>>();
function loadSDK(src: string): Promise<void> {
  if (scripts.has(src)) return scripts.get(src)!;
  const promise = new Promise<void>((resolve, reject) => {
    if (typeof document === "undefined") {
      reject(new Error("Platform SDK requires a browser"));
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.quraSdk = "true";
    const timeout = setTimeout(() => {
      script.remove();
      reject(new Error("Platform SDK load timed out"));
    }, 12000);
    script.onload = () => {
      clearTimeout(timeout);
      resolve();
    };
    script.onerror = () => {
      clearTimeout(timeout);
      script.remove();
      reject(new Error("Platform SDK could not be loaded"));
    };
    document.head.append(script);
  });
  scripts.set(src, promise);
  return promise;
}
function localGet(key: string) {
  try {
    return typeof localStorage === "undefined"
      ? memory.get(key) || null
      : localStorage.getItem(key);
  } catch {
    return memory.get(key) || null;
  }
}
function localSet(key: string, value: string) {
  memory.set(key, value);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, value);
      return true;
    }
  } catch {
    /* Session memory is the explicit fallback; it is not cloud sync. */
  }
  return false;
}
function guestIdentity(): PlatformIdentity {
  let id = localGet("qura-platform-guest-id");
  if (!id) {
    id =
      globalThis.crypto?.randomUUID?.() ||
      `guest-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localSet("qura-platform-guest-id", id);
  }
  return {
    provider: "web",
    id,
    authorized: false,
    assurance: "guest",
    serverVerified: false,
  };
}
export function selectPlatform(
  search = typeof location === "undefined" ? "" : location.search,
  buildPlatform = env.VITE_PLATFORM,
): PlatformKind {
  const explicit = new URLSearchParams(search).get("platform") || buildPlatform;
  return explicit === "vk" || explicit === "yandex" ? explicit : "web";
}
export class PlatformAdapter {
  readonly kind: PlatformKind;
  ready = false;
  playing = false;
  hostPaused = false;
  private pauseReasons = new Set<string>();
  private identity: PlatformIdentity | null = null;
  private initializing: Promise<PlatformIdentity> | null = null;
  private vk: VKBridge | null = null;
  private ysdk: any = null;
  private player: any = null;
  private cleanup: Array<() => void> = [];
  constructor(private options: PlatformOptions = {}) {
    this.kind = options.platform || selectPlatform();
  }
  init(): Promise<PlatformIdentity> {
    if (this.identity) return Promise.resolve({ ...this.identity });
    if (this.initializing) return this.initializing;
    this.initializing = this.initialize();
    return this.initializing;
  }
  private async initialize(): Promise<PlatformIdentity> {
    if (this.kind === "vk") {
      if (!this.options.vkBridge && !root().vkBridge) await loadSDK(VK_SDK);
      const loaded = this.options.vkBridge || root().vkBridge;
      this.vk = (loaded?.default || loaded) as VKBridge;
      if (typeof this.vk?.send !== "function")
        throw new Error("VK Bridge is unavailable");
      await this.vk.send("VKWebAppInit");
      const user = await this.vk.send("VKWebAppGetUserInfo");
      if (!user?.id) throw new Error("VK did not provide a player identity");
      this.identity = {
        provider: "vk",
        id: String(user.id),
        displayName: [user.first_name, user.last_name]
          .filter(Boolean)
          .join(" ")
          .slice(0, 160),
        authorized: true,
        assurance: "platform-client-unverified",
        serverVerified: false,
      };
      const handler = (event: any) => {
        if (event.detail?.type === "VKWebAppViewHide")
          this.hostPause("vk-hidden");
        if (event.detail?.type === "VKWebAppViewRestore")
          this.hostResume("vk-restored");
      };
      this.vk.subscribe?.(handler);
      this.cleanup.push(() => this.vk?.unsubscribe?.(handler));
    } else if (this.kind === "yandex") {
      if (this.options.yandexSDK) this.ysdk = this.options.yandexSDK;
      else {
        if (!root().YaGames) {
          const archive =
            this.options.yandexHost === "archive" ||
            env.VITE_YANDEX_ARCHIVE === "1";
          await loadSDK(
            archive ? "/sdk.js" : "https://sdk.games.s3.yandex.net/sdk.js",
          );
        }
        if (typeof root().YaGames?.init !== "function")
          throw new Error("Yandex Games SDK is unavailable");
        this.ysdk = await root().YaGames.init();
      }
      this.player = await this.ysdk.getPlayer();
      const id = this.player.getUniqueID();
      if (!id) throw new Error("Yandex did not provide a player identity");
      const authorized = !!this.player.isAuthorized();
      this.identity = {
        provider: "yandex",
        id: String(id),
        displayName: authorized
          ? String(this.player.getName() || "").slice(0, 160)
          : undefined,
        authorized,
        assurance: "platform-client-unverified",
        serverVerified: false,
      };
      const pause = () => this.hostPause("yandex-pause"),
        resume = () => this.hostResume("yandex-resume");
      this.ysdk.on("game_api_pause", pause);
      this.ysdk.on("game_api_resume", resume);
      this.cleanup.push(() => {
        this.ysdk.off("game_api_pause", pause);
        this.ysdk.off("game_api_resume", resume);
      });
    } else this.identity = guestIdentity();
    if (typeof document !== "undefined") {
      const visibility = () =>
        document.hidden
          ? this.hostPause("document-hidden")
          : this.hostResume("document-visible");
      document.addEventListener("visibilitychange", visibility);
      this.cleanup.push(() =>
        document.removeEventListener("visibilitychange", visibility),
      );
    }
    return { ...this.identity! };
  }
  async getIdentity() {
    return { ...(await this.init()) };
  }
  async reportReady() {
    await this.init();
    if (this.ready) return;
    if (this.kind === "yandex") this.ysdk.features.LoadingAPI.ready();
    this.ready = true;
  }
  pause() {
    if (!this.playing) return;
    this.playing = false;
    if (this.kind === "yandex") this.ysdk?.features?.GameplayAPI?.stop();
  }
  resume() {
    if (!this.identity || this.hostPaused || this.playing) return;
    this.playing = true;
    if (this.kind === "yandex") this.ysdk?.features?.GameplayAPI?.start();
  }
  private hostPause(reason: string) {
    this.pauseReasons.add(reason.split("-")[0]);
    if (this.hostPaused) return;
    this.hostPaused = true;
    this.pause();
    this.options.onPause?.(reason);
  }
  private hostResume(reason: string) {
    this.pauseReasons.delete(reason.split("-")[0]);
    if (this.pauseReasons.size || !this.hostPaused) return;
    this.hostPaused = false;
    this.options.onResume?.(
      reason,
    ); /* The game decides when play actually resumes. */
  }
  async save(
    snapshot: Record<string, unknown>,
  ): Promise<{
    storage: "local" | "memory" | "vk" | "yandex";
    serverVerified: false;
  }> {
    await this.init();
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot))
      throw new TypeError("Save snapshot must be an object");
    const envelope = {
        schema: 1,
        savedAt: new Date().toISOString(),
        payload: snapshot,
      },
      json = JSON.stringify(envelope),
      bytes = new TextEncoder().encode(json).length;
    // 3.5 KB is this adapter's conservative single-key budget, not a claimed VK platform limit.
    const budget =
      this.kind === "vk" ? 3500 : this.kind === "yandex" ? 190000 : 500000;
    if (bytes > budget)
      throw new RangeError(
        `Snapshot exceeds ${this.kind} adapter budget (${bytes}/${budget} bytes). Compact old ledgers or use the game server.`,
      );
    if (this.kind === "vk") {
      await this.vk!.send("VKWebAppStorageSet", { key: SAVE_KEY, value: json });
      return { storage: "vk", serverVerified: false };
    }
    if (this.kind === "yandex") {
      await this.player.setData({ [SAVE_KEY]: envelope }, true);
      return { storage: "yandex", serverVerified: false };
    }
    const durable = localSet(SAVE_KEY, json);
    return { storage: durable ? "local" : "memory", serverVerified: false };
  }
  async load(): Promise<Record<string, unknown> | null> {
    await this.init();
    let envelope: any = null;
    if (this.kind === "vk") {
      const data = await this.vk!.send("VKWebAppStorageGet", {
        keys: [SAVE_KEY],
      });
      const value = data.keys?.find((row: any) => row.key === SAVE_KEY)?.value;
      if (value) envelope = JSON.parse(value);
    } else if (this.kind === "yandex") {
      const data = await this.player.getData([SAVE_KEY]);
      envelope = data?.[SAVE_KEY] ?? null;
    } else {
      const raw = localGet(SAVE_KEY);
      if (raw) envelope = JSON.parse(raw);
    }
    if (envelope === null) return null;
    if (
      envelope.schema !== 1 ||
      !envelope.payload ||
      typeof envelope.payload !== "object" ||
      Array.isArray(envelope.payload)
    )
      throw new Error("Saved platform profile has an unsupported schema");
    return structuredClone(envelope.payload);
  }
  dispose() {
    this.pause();
    for (const fn of this.cleanup.splice(0)) fn();
  }
}
export const createPlatformAdapter = (options: PlatformOptions = {}) =>
  new PlatformAdapter(options);
