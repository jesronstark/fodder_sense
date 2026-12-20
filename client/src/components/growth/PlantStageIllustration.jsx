import { motion } from 'framer-motion';

/**
 * Custom botanical SVG illustrations depicting each hydroponic fodder stage:
 * soaking -> germination -> sprouting -> growing -> ready (+ empty).
 */
export default function PlantStageIllustration({ stage = 'soaking' }) {
  return (
    <div className="w-full h-36 rounded-2xl bg-gradient-to-b from-sky-50/70 via-emerald-50/50 to-earth-100/80 dark:from-[#0f2318] dark:via-[#11241a] dark:to-[#1a2216] border border-earth-200/60 dark:border-emerald-900/70 flex items-end justify-center overflow-hidden relative px-4">
      {/* Subtle sun glow */}
      <div
        className={`absolute top-3 right-5 w-10 h-10 rounded-full blur-[2px] ${
          stage === 'ready'
            ? 'bg-amber-300/60 dark:bg-amber-400/25'
            : 'bg-yellow-200/50 dark:bg-emerald-400/15'
        }`}
      />

      <svg viewBox="0 0 240 120" className="w-full h-full max-w-[260px]" aria-hidden="true">
        {/* Hydroponic tray base */}
        <path
          d="M24 94 L216 94 L206 112 L34 112 Z"
          className="fill-stone-400 dark:fill-stone-700"
        />
        <rect
          x="20"
          y="88"
          width="200"
          height="9"
          rx="4"
          className="fill-stone-300 dark:fill-stone-600"
        />

        {/* Water film inside tray */}
        <rect
          x="30"
          y="86"
          width="180"
          height="5"
          rx="2.5"
          className="fill-sky-400/70"
        />

        {stage === 'empty' && (
          <text
            x="120"
            y="62"
            textAnchor="middle"
            className="fill-stone-400 dark:fill-stone-500 text-[12px] font-semibold"
          >
            Tray Empty — Ready to Sow
          </text>
        )}

        {stage === 'soaking' && (
          <g>
            {/* Water droplets */}
            {[60, 100, 140, 180].map((x, idx) => (
              <motion.path
                key={x}
                d={`M${x} 24 Q${x + 6} 36 ${x} 42 Q${x - 6} 36 ${x} 24`}
                className="fill-sky-400"
                initial={{ y: -8, opacity: 0.3 }}
                animate={{ y: 26, opacity: [0.3, 1, 0] }}
                transition={{ repeat: Infinity, duration: 2, delay: idx * 0.4 }}
              />
            ))}
            {/* Plump soaking seeds */}
            {[50, 72, 95, 118, 142, 165, 188].map((x) => (
              <ellipse key={x} cx={x} cy="83" rx="8" ry="5" className="fill-amber-500 dark:fill-amber-600" />
            ))}
          </g>
        )}

        {stage === 'germination' && (
          <g>
            {[48, 74, 100, 126, 152, 178, 198].map((x, idx) => (
              <g key={x}>
                {/* Tiny white radicle roots */}
                <path
                  d={`M${x} 84 Q${x - 4} 91 ${x + 2} 95`}
                  stroke="#f5f5f4"
                  strokeWidth="2"
                  fill="none"
                />
                {/* Seed coat */}
                <ellipse cx={x} cy="82" rx="7" ry="4.5" className="fill-amber-600" />
                {/* First pale green tip */}
                <motion.path
                  d={`M${x} 79 Q${x + (idx % 2 === 0 ? 4 : -4)} 71 ${x} 66`}
                  stroke="#84cc16"
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                  initial={{ pathLength: 0.6 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 1.2, delay: idx * 0.1 }}
                />
              </g>
            ))}
          </g>
        )}

        {stage === 'sprouting' && (
          <g>
            {/* Mat base */}
            <rect x="34" y="79" width="172" height="9" rx="4" className="fill-earth-200 dark:fill-stone-400" />
            {[45, 65, 85, 105, 125, 145, 165, 185].map((x, idx) => (
              <motion.g
                key={x}
                initial={{ scaleY: 0.85 }}
                animate={{ scaleY: [0.95, 1.03, 0.95] }}
                transition={{ repeat: Infinity, duration: 2.8, delay: idx * 0.15 }}
                style={{ transformOrigin: `${x}px 82px` }}
              >
                <path
                  d={`M${x} 81 Q${x - 2} 66 ${x + (idx % 2 ? 6 : -6)} 52`}
                  stroke="#22c55e"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d={`M${x} 80 Q${x + 5} 68 ${x + (idx % 2 ? -5 : 7)} 58`}
                  stroke="#4ade80"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  fill="none"
                />
              </motion.g>
            ))}
          </g>
        )}

        {stage === 'growing' && (
          <g>
            {/* Dense root mat */}
            <rect x="32" y="77" width="176" height="11" rx="4" className="fill-earth-100 dark:fill-stone-300" />
            {[40, 56, 72, 88, 104, 120, 136, 152, 168, 184, 198].map((x, idx) => (
              <motion.g
                key={x}
                animate={{ rotate: [0, idx % 2 ? 2.5 : -2.5, 0] }}
                transition={{ repeat: Infinity, duration: 3.4, delay: idx * 0.12 }}
                style={{ transformOrigin: `${x}px 80px` }}
              >
                <path
                  d={`M${x} 79 C${x - 4} 58, ${x + 5} 44, ${x + (idx % 2 ? 7 : -7)} ${30 + (idx % 3) * 4}`}
                  stroke="#16a34a"
                  strokeWidth="4"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d={`M${x} 79 C${x + 3} 62, ${x - 6} 48, ${x + (idx % 2 ? -5 : 6)} ${36 + (idx % 2) * 5}`}
                  stroke="#4ade80"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  fill="none"
                />
              </motion.g>
            ))}
          </g>
        )}

        {stage === 'ready' && (
          <g>
            {/* Thick white root carpet */}
            <rect x="30" y="76" width="180" height="12" rx="4" className="fill-stone-100 dark:fill-stone-200" />
            {[36, 50, 64, 78, 92, 106, 120, 134, 148, 162, 176, 190, 202].map((x, idx) => (
              <motion.g
                key={x}
                animate={{ rotate: [0, idx % 2 ? 2 : -2, 0] }}
                transition={{ repeat: Infinity, duration: 3.2, delay: idx * 0.08 }}
                style={{ transformOrigin: `${x}px 78px` }}
              >
                <path
                  d={`M${x} 78 C${x - 5} 52, ${x + 6} 34, ${x + (idx % 2 ? 8 : -8)} ${16 + (idx % 3) * 3}`}
                  stroke="#15803d"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d={`M${x} 78 C${x + 5} 54, ${x - 7} 36, ${x + (idx % 2 ? -6 : 6)} ${22 + (idx % 2) * 4}`}
                  stroke="#22c55e"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  fill="none"
                />
              </motion.g>
            ))}
            {/* Sparkles indicating ready harvest */}
            {[62, 124, 176].map((x, idx) => (
              <motion.circle
                key={x}
                cx={x}
                cy={14 + (idx % 2) * 8}
                r="3"
                className="fill-amber-400"
                animate={{ opacity: [0.2, 1, 0.2], scale: [0.8, 1.3, 0.8] }}
                transition={{ repeat: Infinity, duration: 1.8, delay: idx * 0.5 }}
              />
            ))}
          </g>
        )}
      </svg>
    </div>
  );
}
