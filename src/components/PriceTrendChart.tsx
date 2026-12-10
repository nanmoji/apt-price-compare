import { useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ComplexSummary, PredictionResult } from '../types/apt';
import { formatEokShort, formatKoreanPrice } from '../utils/format';

interface Props {
  target: ComplexSummary;
  upper: ComplexSummary;
  prediction: PredictionResult;
}

export function PriceTrendChart({ target, upper, prediction }: Props) {
  const [chartMode, setChartMode] = useState<'price' | 'ratio'>('price');
  const [showUpper, setShowUpper] = useState(true);

  const chartData = prediction.series.map((pt) => ({
    ...pt,
    bandRange:
      pt.bandLow != null && pt.bandHigh != null
        ? [pt.bandLow, pt.bandHigh]
        : null,
  }));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            가격 추이 & 예측 밴드 비교
          </h3>
          <p className="text-xs text-slate-500">
            {chartMode === 'price'
              ? '상급지 가격 흐름으로 산출한 예상가(점선)와 실제 거래가(실선)를 비교합니다.'
              : '대상 아파트 ÷ 상급지 아파트 가격 비율(%) 추이입니다. 평균선 아래면 상대적 저평가 구간입니다.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {chartMode === 'price' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={showUpper}
                onChange={(e) => setShowUpper(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              상급지 시세 함께 보기
            </label>
          )}
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setChartMode('price')}
              className={`rounded-md px-3 py-1 font-medium transition ${
                chartMode === 'price'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              가격 추이
            </button>
            <button
              type="button"
              onClick={() => setChartMode('ratio')}
              className={`rounded-md px-3 py-1 font-medium transition ${
                chartMode === 'ratio'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              가격 비율 (%)
            </button>
          </div>
        </div>
      </div>

      <div className="h-[340px] w-full">
        {chartMode === 'price' ? (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#64748b' }}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={formatEokShort}
                tick={{ fontSize: 11, fill: '#64748b' }}
                domain={['auto', 'auto']}
                width={56}
              />
              <Tooltip
                formatter={(value: unknown, name: string) => {
                  if (Array.isArray(value)) {
                    return [
                      `${formatKoreanPrice(Number(value[0]))} ~ ${formatKoreanPrice(Number(value[1]))}`,
                      '신뢰구간 (±1σ)',
                    ];
                  }
                  return [formatKoreanPrice(Number(value)), name];
                }}
                labelFormatter={(label) => `${label} 기준`}
                contentStyle={{
                  borderRadius: '12px',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />

              <Area
                type="monotone"
                dataKey="bandRange"
                name="신뢰구간 (±1σ)"
                fill="#818cf8"
                fillOpacity={0.16}
                stroke="none"
                connectNulls
              />
              {showUpper && (
                <Line
                  type="monotone"
                  dataKey="upperActual"
                  name={`상급지: ${upper.name}`}
                  stroke="#94a3b8"
                  strokeWidth={2}
                  dot={false}
                  connectNulls
                />
              )}
              <Line
                type="monotone"
                dataKey="predicted"
                name="예상 적정가"
                stroke="#6366f1"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="targetActual"
                name={`대상 실제가: ${target.name}`}
                stroke="#0f172a"
                strokeWidth={2.5}
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={{ top: 10, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: '#64748b' }}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={(v) => `${v}%`}
                tick={{ fontSize: 11, fill: '#64748b' }}
                domain={['auto', 'auto']}
                width={52}
              />
              <Tooltip
                formatter={(value: unknown) => [
                  `${Number(value).toFixed(2)}%`,
                  `${target.name} ÷ ${upper.name}`,
                ]}
                labelFormatter={(label) => `${label} 기준`}
                contentStyle={{
                  borderRadius: '12px',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <ReferenceLine
                y={Number((prediction.meanRatio * 100).toFixed(2))}
                stroke="#6366f1"
                strokeDasharray="4 4"
                label={{
                  value: `평균 ${(prediction.meanRatio * 100).toFixed(1)}%`,
                  position: 'insideTopRight',
                  fill: '#4f46e5',
                  fontSize: 11,
                }}
              />
              <Line
                type="monotone"
                dataKey="ratio"
                name="가격 비율 (%)"
                stroke="#0284c7"
                strokeWidth={2.2}
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
