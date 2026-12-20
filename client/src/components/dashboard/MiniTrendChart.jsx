import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';

export default function MiniTrendChart({ data = [], dataKey, color = '#16a34a', unit = '' }) {
  const gradId = `mini-grad-${dataKey}`;

  if (!data || data.length === 0) {
    return (
      <div className="h-14 flex items-center justify-center text-xs text-stone-400">
        Collecting data…
      </div>
    );
  }

  return (
    <div className="h-14 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.32} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Tooltip
            contentStyle={{
              backgroundColor: 'rgba(18,28,22,0.92)',
              border: 'none',
              borderRadius: '10px',
              color: '#fff',
              fontSize: '12px',
              padding: '4px 8px',
            }}
            labelFormatter={() => ''}
            formatter={(val) => [`${val}${unit}`, '']}
          />
          <Area
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={2}
            fill={`url(#${gradId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
