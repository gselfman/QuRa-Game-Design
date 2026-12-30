export function registerPwa() {
  if ((window as any).Capacitor?.isNativePlatform?.()) return;
  if (
    !["http:", "https:"].includes(location.protocol) ||
    !import.meta.env.PROD ||
    !("serviceWorker" in navigator) ||
    new URLSearchParams(location.search).has("qa")
  )
    return;
  addEventListener("load", () => {
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js", {
        scope: import.meta.env.BASE_URL,
      })
      .catch(() => {
        /* Optional offline cache never blocks the game. */
      });
  });
}
