import "./mobile.css";
/** Mobile viewport changes must resize the renderer without changing saved aim. */
export function initMobile(getWorld: () => any) {
  let raf = 0;
  const resize = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const v = visualViewport;
      document.documentElement.style.setProperty(
        "--app-height",
        (v?.height || innerHeight) + "px",
      );
      document.documentElement.style.setProperty(
        "--app-width",
        (v?.width || innerWidth) + "px",
      );
      getWorld()?.resize();
    });
  };
  addEventListener("resize", resize);
  visualViewport?.addEventListener("resize", resize);
  addEventListener("orientationchange", resize);
  resize();
  const full = document.createElement("button");
  full.id = "fullscreen-toggle";
  full.className = "icon-button";
  full.setAttribute("aria-label", "Полный экран");
  full.title = "Полный экран";
  full.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/></svg>';
  document.querySelector(".nav-tools")?.append(full);
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      resize();
    } catch {
      full.style.display = "none";
    }
  };
  const canvas = getWorld()?.canvas as HTMLCanvasElement;
  if (!canvas) return;
  const fingers = new Map<number, { x: number; y: number }>();
  let distance = 0;
  const remove = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (fingers.size < 2) distance = 0;
  };
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "touch")
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    },
    { capture: true },
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (!fingers.has(e.pointerId)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size !== 2) return;
      const [a, b] = [...fingers.values()],
        next = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 0 && getWorld()?.ads) getWorld().zoomBy(next / distance);
      distance = next;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true, passive: false },
  );
  for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
    canvas.addEventListener(name, remove as EventListener, { capture: true });
}
