export function WebGLFallback() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-gradient-to-b from-[#020611] via-[#040e22] to-[#061329]"
    >
      {/* Central cyan glow mimicking the monolith cube */}
      <div
        className="absolute left-1/2 top-[44%] h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-55 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(0,183,255,0.16) 45%, rgba(2,6,17,0) 75%)',
        }}
      />
      {/* Subtle cube silhouette */}
      <div className="absolute left-1/2 top-[44%] h-40 w-40 -translate-x-1/2 -translate-y-1/2 rotate-45 border border-sky-400/40 bg-sky-500/10 shadow-[0_0_60px_rgba(0,183,255,0.35)]" />
      {/* Horizon reflection band */}
      <div
        className="absolute inset-x-0 bottom-0 h-[36vh] opacity-60"
        style={{
          background:
            'linear-gradient(to bottom, rgba(0,183,255,0.12) 0%, rgba(2,6,17,0.95) 65%)',
        }}
      />
    </div>
  )
}
