export default function WaterGauge({
  level = 0,
  minLevel = 20,
  warningLevel = 35,
  waterLevelCm = null,
}) {
  const safe = Math.max(0, Math.min(100, Number(level) || 0));
  const isCritical = safe < minLevel;
  const isWarning = !isCritical && safe < warningLevel;
  const strokeColor = isCritical ? '#ef4444' : isWarning ? '#f59e0b' : '#0ea5e9';
  const statusLabel = isCritical ? 'Critical Low' : isWarning ? 'Low Warning' : 'Healthy Level';

  // Semicircle arc math
  const r = 82;
  const cx = 110;
  const cy = 105;
  const circumference = Math.PI * r;
  const dashOffset = circumference * (1 - safe / 100);

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 220 130" className="w-full max-w-[260px]" aria-label={`Water level gauge: ${safe}%`}>
        {/* Background track */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="18"
          strokeLinecap="round"
          className="text-stone-200 dark:text-emerald-950"
        />
        {/* Value arc */}
        <path
          d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
          fill="none"
          stroke={strokeColor}
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: 'stroke-dashoffset 0.7s ease-out, stroke 0.3s ease' }}
        />
        {/* Center text */}
        <text
          x={cx}
          y={cy - 18}
          textAnchor="middle"
          className="fill-stone-900 dark:fill-stone-50 font-extrabold text-[34px] tabular-nums"
        >
          {Math.round(safe)}%
        </text>
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          className="fill-stone-500 dark:fill-stone-400 font-semibold text-[11px]"
        >
          {statusLabel}
        </text>
      </svg>

      <div className="grid grid-cols-3 gap-3 w-full mt-2 text-center">
        <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/30">
          <p className="text-[11px] font-medium text-red-700 dark:text-red-400">Min Safe</p>
          <p className="text-sm font-bold text-red-800 dark:text-red-300 tabular-nums">{minLevel}%</p>
        </div>
        <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30">
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">Warning</p>
          <p className="text-sm font-bold text-amber-800 dark:text-amber-300 tabular-nums">{warningLevel}%</p>
        </div>
        <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30">
          <p className="text-[11px] font-medium text-sky-700 dark:text-sky-400">Depth</p>
          <p className="text-sm font-bold text-sky-800 dark:text-sky-300 tabular-nums">
            {waterLevelCm !== null ? `${waterLevelCm} cm` : '—'}
          </p>
        </div>
      </div>
    </div>
  );
}
