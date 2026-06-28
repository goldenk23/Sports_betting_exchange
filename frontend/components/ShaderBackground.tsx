"use client";

// Static gradient backdrop for the auth screen.
//
// ponytail: the animated WebGL simplex-noise shader (ported from
// frontend_desktop/shader/code.html) was removed. On hybrid-GPU laptops where
// the browser can't get a hardware-accelerated context, Chromium falls back to
// SwiftShader (CPU software rendering); a full-screen per-pixel noise shader at
// 60fps then pegs every core and can freeze the whole OS. The build spec
// explicitly allows a static gradient fallback, so we just render that.
//
// Ceiling: no animation. Upgrade path: re-introduce the shader ONLY behind a
// guard that (1) reads WEBGL_debug_renderer_info and bails to this gradient if
// the renderer is software/SwiftShader, (2) caps the drawing buffer resolution,
// (3) throttles to ~30fps, and (4) pauses on `document.hidden`.

export default function ShaderBackground() {
  return (
    <div className="fixed inset-0 -z-10 bg-gradient-to-br from-[#0e1a16] via-background to-[#0e0e10]">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-background/40 to-background/90" />
    </div>
  );
}
