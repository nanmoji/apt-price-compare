import { Trash2, CheckCircle2, Clock, XCircle } from 'lucide-react';
import type { EvaluatedPrediction } from '../types/apt';
import { formatKoreanPrice, formatPercent } from '../utils/format';

interface Props {
  items: EvaluatedPrediction[];
  onDelete: (id: string) => void;
}

export function PredictionTracker({ items, onDelete }: Props) {
  const evaluated = items.filter((i) => i.status !== 'waiting');
  const hitCount = evaluated.filter((i) => i.status === 'hit').length;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            내 예측 기록 사후 체크
          </h2>
          <p className="text-xs text-slate-500">
            저장해둔 예측가와 이후 신고된 최신 실거래가를 자동으로 대조해 적중 여부를 채점합니다. (브라우저 로컬 저장)
          </p>
        </div>

        {evaluated.length > 0 && (
          <div className="rounded-xl bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800">
            검증 완료 {evaluated.length}건 중 {hitCount}건 적중 (
            {((hitCount / evaluated.length) * 100).toFixed(0)}%)
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-sm text-slate-500">
          아직 저장된 예측 기록이 없습니다. 상단의{' '}
          <strong>“이 예측 기록하고 추후 체크하기”</strong> 버튼을 눌러 기록을 남겨보세요.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      {item.targetName} ({item.targetAreaBand}㎡)
                    </span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                      {item.targetRegion}
                    </span>
                    <span className="text-xs text-slate-400">← 상급지:</span>
                    <span className="text-xs font-semibold text-indigo-700">
                      {item.upperName} ({item.upperRegion})
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    예측 기준월 {item.baseMonth} ·{' '}
                    {item.modelType === 'ratio' ? '비율 모델' : '시차 로그회귀'} ·{' '}
                    {item.lagMonths}개월 선행
                    {item.note ? ` · ${item.note}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {item.status === 'waiting' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
                      <Clock className="h-3.5 w-3.5" />
                      신규 실거래 대기중
                    </span>
                  )}
                  {item.status === 'hit' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      예측 적중 ({item.monthsElapsed}개월 경과)
                    </span>
                  )}
                  {item.status === 'miss' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-700">
                      <XCircle className="h-3.5 w-3.5" />
                      밴드 이탈 ({item.monthsElapsed}개월 경과)
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    title="기록 삭제"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-3 text-xs sm:grid-cols-4">
                <div>
                  <div className="text-[11px] text-slate-500">저장 당시 실거래가</div>
                  <div className="font-semibold text-slate-800">
                    {formatKoreanPrice(item.targetPriceAtSave)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-indigo-600">당시 예상 적정가</div>
                  <div className="font-bold text-indigo-900">
                    {formatKoreanPrice(item.predictedPrice)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">
                    최신 실거래가 {item.latestActualMonth ? `(${item.latestActualMonth})` : ''}
                  </div>
                  <div className="font-bold text-slate-900">
                    {item.latestActualPrice != null
                      ? formatKoreanPrice(item.latestActualPrice)
                      : '아직 없음'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">예측 오차 / 방향</div>
                  <div className="font-semibold text-slate-800">
                    {item.errorPercent != null ? (
                      <>
                        {formatPercent(item.errorPercent, 1)} ·{' '}
                        {item.directionCorrect ? '방향 일치' : '방향 불일치'}
                      </>
                    ) : (
                      '-'
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
