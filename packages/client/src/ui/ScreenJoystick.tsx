import { useEffect } from "react";
import { useStore } from "../store";

/**
 * Whole-screen virtual joystick: press-and-drag anywhere on the game canvas
 * (not on UI controls) to steer the character. Quick taps still pass through
 * to the click-to-walk handler in Scene.tsx.
 *
 * Stick output emitted via the same "virtual-stick" CustomEvent the input loop
 * already listens to, so no extra wiring is needed.
 */
export function ScreenJoystick() {
  useEffect(() => {
    let active = false;
    let pointerId: number | null = null;
    let startX = 0, startY = 0;
    let dragging = false;
    let lookId: number | null = null;
    let lookX = 0, lookY = 0;
    let lookStartX = 0, lookStartY = 0;
    let looking = false;
    const RADIUS = 90;          // distance after which stick is "full"
    const DRAG_THRESHOLD = 14;  // px move before we consider it a drag

    // Helper: should we ignore this pointer because the user is interacting with UI?
    function shouldIgnore(target: EventTarget | null): boolean {
      if (!(target instanceof Element)) return false;
      // Skip buttons, inputs, sliders, anchors
      if (target.closest("button, input, textarea, select, a")) return true;
      // Skip elements that opt-out via data attribute
      if (target.closest("[data-no-screen-joy]")) return true;
      return false;
    }

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (shouldIgnore(e.target)) return;
      // On touch in 3D, right-side canvas drags orbit; the left stick moves.
      // Do not capture UI controls, and track look separately for two thumbs.
      if (e.pointerType === "touch" && useStore.getState().viewMode === "3d" &&
          e.target instanceof HTMLCanvasElement) {
        if (lookId !== null) return;
        lookId = e.pointerId;
        lookX = lookStartX = e.clientX;
        lookY = lookStartY = e.clientY;
        looking = false;
        return;
      }
      if (e.pointerType === "touch" && useStore.getState().viewMode === "3d") return;
      if (pointerId !== null) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      active = true;
      dragging = false;
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerId === lookId) {
        if (!looking && Math.hypot(e.clientX - lookStartX, e.clientY - lookStartY) < 10) return;
        looking = true;
        window.dispatchEvent(new CustomEvent("drak-camera-drag", { detail: { dx: e.clientX - lookX, dy: e.clientY - lookY } }));
        lookX = e.clientX; lookY = e.clientY;
        return;
      }
      if (!active || e.pointerId !== pointerId) return;
      let dx = e.clientX - startX;
      let dy = e.clientY - startY;
      const d = Math.hypot(dx, dy);
      if (!dragging && d < DRAG_THRESHOLD) return; // still a tap
      dragging = true;
      // Clamp to radius
      let nx = dx, ny = dy;
      if (d > RADIUS) { nx = dx / d * RADIUS; ny = dy / d * RADIUS; }
      window.dispatchEvent(new CustomEvent("virtual-stick", { detail: { x: nx / RADIUS, y: ny / RADIUS } }));
    };

    const onUp = (e: PointerEvent) => {
      if (e.pointerId === lookId) { lookId = null; looking = false; return; }
      if (e.pointerId !== pointerId) return;
      active = false;
      pointerId = null;
      // ALWAYS reset stick on release — even quick taps — to clear any stale state
      window.dispatchEvent(new CustomEvent("virtual-stick", { detail: { x: 0, y: 0 } }));
      dragging = false;
    };

    // Also reset stick if the window loses focus (e.g. user switches tab while holding)
    const onBlur = () => {
      lookId = null; looking = false;
      if (active) {
        active = false;
        pointerId = null;
        dragging = false;
        window.dispatchEvent(new CustomEvent("virtual-stick", { detail: { x: 0, y: 0 } }));
      }
    };
    const onVisibility=()=>{if(document.hidden)onBlur();};
    const onTouchEnd=(e:TouchEvent)=>{if(e.touches.length===0)onBlur();};
    window.addEventListener("drak-taming-open", onBlur);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pagehide",onBlur);
    window.addEventListener("touchend",onTouchEnd,true);
    window.addEventListener("touchcancel",onTouchEnd,true);
    window.addEventListener("lostpointercapture",onUp,true);
    document.addEventListener("visibilitychange",onVisibility);

    // Capture phase so we receive the gesture BEFORE any element calls
    // stopPropagation (e.g. JoystickHint blocks bubble to prevent canvas click).
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointermove", onMove, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointermove", onMove, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
      window.removeEventListener("drak-taming-open", onBlur);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("pagehide",onBlur);
      window.removeEventListener("touchend",onTouchEnd,true);
      window.removeEventListener("touchcancel",onTouchEnd,true);
      window.removeEventListener("lostpointercapture",onUp,true);
      document.removeEventListener("visibilitychange",onVisibility);
      onBlur();
    };
  }, []);

  return null;
}
