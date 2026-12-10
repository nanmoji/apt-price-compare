import { BookmarkPlus, TrendingUp, TrendingDown, CheckCircle2 } from 'lucide-react';
import type { ComplexSummary, PredictionResult } from '../types/apt';
import { formatKoreanPrice, formatPercent } from '../utils/format';

interface Props {
  target: ComplexSummary;
  upper: ComplexSummary;
  prediction: PredictionResult;
  justSaved: boolean;
  onSaveSnapshot: () => void;
}

export function PredictionSummary({
  target,
  upper,
  prediction,
  justSaved,
  onSaveSnapshot,
}: Props) {
  const isUndervalued = prediction.gapAmount > 0;
  const isNearFair = Math.abs(prediction.gapPercent) < 1.5;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {target.name} ({target.areaBand}㎡) 예상 가격 분석
          </h2>
          <p className="text-xs text-slate-500">
            상급지 <strong className="text-slate-700">{upper.name}</strong> ({upper.regionName}, 최근{' '}
            {formatKoreanPrice(prediction.upperCurrentPrice)}) 기준 ·{' '}
            {prediction.lagMonths > 0 ? `${prediction.lagMonths}개월 선행 반영` : '동시 비교'} · 기준월{' '}
            {prediction.baseMonth}
          </p>
        </div>

        <button
          type="button"
          onClick={onSaveSnapshot}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            justSaved
              ? 'bg-emerald-600 text-white'
              : 'bg-indigo-600 text-white hover:bg-indigo-700'
          }`}
        >
          {justSaved ? (
            <>
              <CheckCircle2 className="h-4 w-4" />
              예측 기록 저장됨!
            </>
          ) : (
            <>
              <BookmarkPlus className="h-4 w-4" />
              이 예측 기록하고 추후 체크하기
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* 카드 1: 현재 실거래가 */}
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div className="text-xs font-medium text-slate-500">대상 최근 실거래가</div>
          <div className="mt-1 text-xl font-extrabold text-slate-900">
            {formatKoreanPrice(prediction.targetCurrentPrice)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {target.regionName} {target.dong} · {prediction.baseMonth} 중앙값
          </div>
        </div>

        {/* 카드 2: 예상 적정가 */}
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-4">
          <div className="text-xs font-semibold text-indigo-700">
            상급지 기준 예상 적정가
          </div>
          <div className="mt-1 text-xl font-extrabold text-indigo-950">
            {formatKoreanPrice(prediction.predictedPrice)}
          </div>
          <div className="mt-1 text-[11px] text-indigo-700/80">
            신뢰구간(±1σ): {formatKoreanPrice(prediction.bandLow)} ~{' '}
            {formatKoreanPrice(prediction.bandHigh)}
          </div>
        </div>

        {/* 카드 3: 괴리율 */}
        <div
          className={`rounded-xl border p-4 ${
            isNearFair
              ? 'border-slate-200 bg-slate-50'
              : isUndervalued
                ? 'border-emerald-200 bg-emerald-50/70'
                : 'border-rose-200 bg-rose-50/70'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>현재가 대비 괴리</span>
            {!isNearFair &&
              (isUndervalued ? (
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              ) : (
                <TrendingDown className="h-4 w-4 text-rose-600" />
              ))}
          </div>
          <div
            className={`mt-1 text-xl font-extrabold ${
              isNearFair
                ? 'text-slate-800'
                : isUndervalued
                  ? 'text-emerald-700'
                  : 'text-rose-700'
            }`}
          >
            {formatPercent(prediction.gapPercent, 1)}
          </div>
          <div className="mt-1 text-[11px] font-medium text-slate-600">
            {isNearFair
              ? '적정 수준 (균형)'
              : isUndervalued
                ? `저평가 · 상승 여력 ${formatKoreanPrice(prediction.gapAmount)}`
                : `선반영 · 고평가 ${formatKoreanPrice(Math.abs(prediction.gapAmount))}`}
          </div>
        </div>

        {/* 카드 4: 동조성 통계 */}
        <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div className="text-xs font-medium text-slate-500">과거 동조성 & 비율</div>
          <div className="mt-1 text-xl font-extrabold text-slate-900">
            r = {prediction.correlation.toFixed(3)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            평균 비율 {(prediction.meanRatio * 100).toFixed(1)}% (±
            {(prediction.stdRatio * 100).toFixed(1)}%p)
          </div>
        </div>
      </div>
    </section>
  );
}
