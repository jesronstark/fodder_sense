export default function WaterTankGraphic({ level = 0, minLevel = 20, warningLevel = 35, size = 'md' }) {
  const safeLevel = Math.max(0, Math.min(100, Number(level) || 0));
  const isCritical = safeLevel < minLevel;
  const isWarning = !isCritical && safeLevel < warningLevel;

  const fillColor = isCritical ? '#ef4444' : isWarning ? '#f59e0b' : '#0ea5e9';
  const fillLight = isCritical ? '#fca5a5' : isWarning ? '#fcd34d' : '#7dd3fc';

  const dims = size === 'sm' ? 'w-14 h-20' : 'w-20 h-28';

  return (
    <div
      className={`relative ${dims} rounded-2xl border-2 border-stone-300 dark:border-emerald-800 bg-stone-100/80 dark:bg-[#0d1611] overflow-hidden shrink-0 shadow-inner`}
      aria-label={`Water tank at ${safeLevel} percent`}
    >
      {/* Rising water body */}
      <div
        className="absolute left-0 right-0 bottom-0 transition-all duration-700 ease-out"
        style={{ height: `${safeLevel}%`, backgroundColor: fillColor }}
      >
        {/* Animated surface wave */}
        <svg
          className="w-[200%] h-3 -mt-2.5 animate-wave"
          viewBox="0 0 200 16"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 8 Q 25 0, 50 8 T 100 8 T 150 8 T 200 8 L 200 16 L 0 16 Z"
            fill={fillLight}
            opacity="0.7"
          />
          <path
            d="M0 10 Q 25 4, 50 10 T 100 10 T 150 10 T 200 10 L 200 16 L 0 16 Z"
            fill={fillColor}
          />
        </svg>
      </div>

      {/* Minimum safety threshold line */}
      <div
        className="absolute left-0 right-0 border-t border-dashed border-red-500/80 pointer-events-none"
        style={{ bottom: `${minLevel}%` }}
        title={`Safety minimum: ${minLevel}%`}
      />

      {/* Graduation marks */}
      <div className="absolute right-1.5 inset-y-2 flex flex-col justify-between pointer-events-none">
        <span className="w-2 h-[1.5px] bg-stone-400/70 rounded" />
        <span className="w-1.5 h-[1.5px] bg-stone-400/50 rounded" />
        <span className="w-2 h-[1.5px] bg-stone-400/70 rounded" />
        <span className="w-1.5 h-[1.5px] bg-stone-400/50 rounded" />
        <span className="w-2 h-[1.5px] bg-stone-400/70 rounded" />
      </div>
    </div>
  );
}
