import { ShieldCheck, Info } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BacktestSummary } from '../types/apt';
import {
  formatEokShort,
  formatKoreanPrice,
  formatPercent,
} from '../utils/format';

interface Props {
  backtest: BacktestSummary | null;
}

export function BacktestPanel({ backtest }: Props) {
  if (!backtest) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-bold text-slate-900">
          과거 검증 (Walk-Forward 백테스트)
        </h3>
        <p className="mt-2 text-xs text-slate-500">
          백테스트를 수행하려면 두 단지의 공통 거래 기간이 최소 20개월 이상 필요합니다.
        </p>
      </section>
    );
  }

  const recentRows = [...backtest.points].reverse().slice(0, 12);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <ShieldCheck className="h-5 w-5 text-emerald-600" />
            과거 검증: 이 상급지로 예측했을 때 얼마나 맞았을까?
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            미래 데이터를 전혀 보지 않고(Walk-Forward) 매월 직전 데이터만으로 예측한{' '}
            <strong>{backtest.evaluatedMonths}개월</strong> 검증 결과입니다.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">
          <Info className="h-3.5 w-3.5" />
          Data Leakage 방지 적용
        </div>
      </div>

      {/* 핵심 지표 4개 */}
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
          <div className="text-xs text-slate-500">평균 오차율 (MAPE)</div>
          <div className="mt-1 text-xl font-extrabold text-slate-900">
            ±{backtest.mape.toFixed(2)}%
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            낮을수록 정확 (5% 이내 우수)
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5">
          <div className="text-xs text-slate-500">평균 오차 금액 (MAE)</div>
          <div className="mt-1 text-xl font-extrabold text-slate-900">
            {formatKoreanPrice(backtest.mae)}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            월별 예측가 vs 실제가 차이
          </div>
        </div>

        <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3.5">
          <div className="text-xs text-emerald-800">±5% 이내 적중률</div>
          <div className="mt-1 text-xl font-extrabold text-emerald-900">
            {backtest.within5PctRate.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-700">
            신뢰구간(±1σ) 적중: {backtest.bandHitRate.toFixed(1)}%
          </div>
        </div>

        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5">
          <div className="text-xs text-indigo-800">방향성 적중률 (3개월 후)</div>
          <div className="mt-1 text-xl font-extrabold text-indigo-900">
            {backtest.directionHitRate != null
              ? `${backtest.directionHitRate.toFixed(1)}%`
              : '-'}
          </div>
          <div className="mt-0.5 text-[11px] text-indigo-700">
            괴리 시그널 {backtest.directionSamples}회 기준
          </div>
        </div>
      </div>

      {/* 백테스트 차트 */}
      <div className="mb-5 h-[260px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={backtest.points}
            margin={{ top: 8, right: 16, left: 4, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis
              dataKey="month"
              tick={{ fontSize: 11, fill: '#64748b' }}
              minTickGap={20}
            />
            <YAxis
              tickFormatter={formatEokShort}
              tick={{ fontSize: 11, fill: '#64748b' }}
              domain={['auto', 'auto']}
              width={56}
            />
            <Tooltip
              formatter={(value: unknown, name: string) => [
                formatKoreanPrice(Number(value)),
                name,
              ]}
              labelFormatter={(label) => `${label} 검증`}
              contentStyle={{
                borderRadius: '12px',
                borderColor: '#e2e8f0',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Line
              type="monotone"
              dataKey="predicted"
              name="사전 예측가 (Walk-Forward)"
              stroke="#6366f1"
              strokeWidth={2}
              strokeDasharray="4 4"
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="actual"
              name="실제 실거래가"
              stroke="#059669"
              strokeWidth={2.3}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* 최근 12개월 상세 검증 테이블 */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2 pr-3 font-semibold">평가월</th>
              <th className="py-2 pr-3 font-semibold">실제 거래가</th>
              <th className="py-2 pr-3 font-semibold">사전 예측가</th>
              <th className="py-2 pr-3 font-semibold">오차 (예측-실제)</th>
              <th className="py-2 pr-3 font-semibold">±5% 적중</th>
              <th className="py-2 font-semibold">3개월 방향</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {recentRows.map((row) => {
              const within5 = Math.abs(row.errorPercent) <= 5;
              return (
                <tr key={row.month} className="hover:bg-slate-50/70">
                  <td className="py-2 pr-3 font-medium text-slate-800">
                    {row.month}
                  </td>
                  <td className="py-2 pr-3 font-semibold text-slate-900">
                    {formatKoreanPrice(row.actual)}
                  </td>
                  <td className="py-2 pr-3 text-indigo-700">
                    {formatKoreanPrice(row.predicted)}
                  </td>
                  <td
                    className={`py-2 pr-3 font-medium ${
                      within5 ? 'text-slate-600' : 'text-rose-600'
                    }`}
                  >
                    {formatKoreanPrice(row.errorAmount)} (
                    {formatPercent(row.errorPercent, 1)})
                  </td>
                  <td className="py-2 pr-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        within5
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {within5 ? '적중' : '오차초과'}
                    </span>
                  </td>
                  <td className="py-2 text-slate-600">
                    {row.directionCorrect === null
                      ? '-'
                      : row.directionCorrect
                        ? '✅ 일치'
                        : '❌ 불일치'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
