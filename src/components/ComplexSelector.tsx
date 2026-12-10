import { useMemo, useState } from 'react';
import { Search, Sparkles, SlidersHorizontal } from 'lucide-react';
import type {
  ComplexSummary,
  PeerRecommendation,
  PredictionModelType,
  RegionMeta,
} from '../types/apt';
import { formatKoreanPrice } from '../utils/format';

interface Props {
  regions: RegionMeta[];
  complexes: ComplexSummary[];
  targetId: string;
  upperId: string;
  recommendations: PeerRecommendation[];
  modelType: PredictionModelType;
  lagMonths: number;
  lookbackMonths: number;
  onSelectTarget: (id: string) => void;
  onSelectUpper: (id: string, suggestedLag?: number) => void;
  onChangeModelType: (m: PredictionModelType) => void;
  onChangeLagMonths: (lag: number) => void;
  onChangeLookbackMonths: (months: number) => void;
}

export function ComplexSelector({
  regions,
  complexes,
  targetId,
  upperId,
  recommendations,
  modelType,
  lagMonths,
  lookbackMonths,
  onSelectTarget,
  onSelectUpper,
  onChangeModelType,
  onChangeLagMonths,
  onChangeLookbackMonths,
}: Props) {
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const filteredTargets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return complexes.filter((c) => {
      if (regionFilter !== 'ALL' && c.regionCode !== regionFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.dong.toLowerCase().includes(q) ||
        c.regionName.toLowerCase().includes(q)
      );
    });
  }, [complexes, regionFilter, query]);

  const targetComplex = complexes.find((c) => c.id === targetId);
  const manualUpperCandidates = useMemo(() => {
    if (!targetComplex) return complexes;
    return complexes.filter(
      (c) => c.id !== targetComplex.id && c.latestPrice >= targetComplex.latestPrice * 1.02
    );
  }, [complexes, targetComplex]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. 대상 아파트 선택 */}
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-800">
            1. 가격을 예측할 대상 아파트 선택
          </label>

          <div className="mb-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setRegionFilter('ALL')}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                regionFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              전체
            </button>
            {regions.map((r) => (
              <button
                key={r.code}
                type="button"
                onClick={() => setRegionFilter(r.code)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                  regionFilter === r.code
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {r.name}
              </button>
            ))}
          </div>

          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="단지명 또는 동 이름 검색 (예: 과천, 마포, 분당)"
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <select
            value={targetId}
            onChange={(e) => onSelectTarget(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            {filteredTargets.map((c) => (
              <option key={c.id} value={c.id}>
                [{c.regionName} {c.dong}] {c.name} ({c.areaBand}㎡) — 최근{' '}
                {formatKoreanPrice(c.latestPrice)}
              </option>
            ))}
          </select>
        </div>

        {/* 2. 상급지 비교 아파트 선택 */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              2. 비교할 상급지 아파트 선택 (자동 추천)
            </label>
            <span className="text-xs text-slate-500">
              과거 시차 상관계수 높은 순
            </span>
          </div>

          {recommendations.length > 0 ? (
            <div className="mb-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {recommendations.slice(0, 4).map((rec) => {
                const active = rec.complex.id === upperId;
                return (
                  <button
                    key={rec.complex.id}
                    type="button"
                    onClick={() => onSelectUpper(rec.complex.id, rec.bestLag)}
                    className={`rounded-xl border p-2.5 text-left transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600'
                        : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold text-slate-900">
                        {rec.complex.name} ({rec.complex.areaBand}㎡)
                      </span>
                      <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                        r={rec.correlation.toFixed(2)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {rec.complex.regionName} ·{' '}
                        {formatKoreanPrice(rec.complex.latestPrice)}
                      </span>
                      <span className="font-medium text-slate-700">
                        {rec.bestLag > 0 ? `${rec.bestLag}개월 선행` : '동시'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mb-2.5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
              선택한 아파트가 현재 데이터셋에서 최상위 가격대입니다. 다른 단지를 대상으로 선택해 보세요.
            </div>
          )}

          <select
            value={upperId}
            onChange={(e) => onSelectUpper(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          >
            <option value="">-- 상급지 직접 선택 --</option>
            {manualUpperCandidates.map((c) => (
              <option key={c.id} value={c.id}>
                [{c.regionName} {c.dong}] {c.name} ({c.areaBand}㎡) — 최근{' '}
                {formatKoreanPrice(c.latestPrice)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 3. 예측 모델 파라미터 */}
      <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-xs">
        <div className="flex items-center gap-1.5 font-semibold text-slate-700">
          <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" />
          모델 설정
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">예측 방식:</span>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onChangeModelType('ratio')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                modelType === 'ratio'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              과거 비율 (Ratio)
            </button>
            <button
              type="button"
              onClick={() => onChangeModelType('log_regression')}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                modelType === 'log_regression'
                  ? 'bg-white text-indigo-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              시차 로그회귀
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">선행 시차:</span>
          <select
            value={lagMonths}
            onChange={(e) => onChangeLagMonths(Number(e.target.value))}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-800"
          >
            <option value={0}>0개월 (동시)</option>
            <option value={1}>1개월 선행</option>
            <option value={2}>2개월 선행</option>
            <option value={3}>3개월 선행</option>
          </select>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-slate-500">학습 기간:</span>
          <select
            value={lookbackMonths}
            onChange={(e) => onChangeLookbackMonths(Number(e.target.value))}
            className="rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-800"
          >
            <option value={0}>전체 기간 (최대 5년)</option>
            <option value={36}>최근 3년 (36개월)</option>
            <option value={24}>최근 2년 (24개월)</option>
          </select>
        </div>
      </div>
    </section>
  );
}
