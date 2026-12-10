import { useEffect, useMemo, useState } from 'react';
import { Building2, LineChart as LineChartIcon, ClipboardCheck, Database } from 'lucide-react';
import type {
  DataIndex,
  MonthlyPoint,
  PredictionModelType,
  SavedPrediction,
} from './types/apt';
import { loadAllEnabledRegions, loadDataIndex } from './utils/dataLoader';
import {
  computePrediction,
  recommendUpperPeers,
  runWalkForwardBacktest,
} from './utils/predictor';
import {
  deletePrediction,
  evaluatePredictions,
  loadSavedPredictions,
  savePrediction,
} from './utils/tracker';
import { ComplexSelector } from './components/ComplexSelector';
import { PredictionSummary } from './components/PredictionSummary';
import { PriceTrendChart } from './components/PriceTrendChart';
import { BacktestPanel } from './components/BacktestPanel';
import { PredictionTracker } from './components/PredictionTracker';

export default function App() {
  const [dataIndex, setDataIndex] = useState<DataIndex | null>(null);
  const [allSeries, setAllSeries] = useState<Map<string, MonthlyPoint[]>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'analyze' | 'tracker'>('analyze');
  const [targetId, setTargetId] = useState<string>('');
  const [upperId, setUpperId] = useState<string>('');
  const [modelType, setModelType] = useState<PredictionModelType>('ratio');
  const [lagMonths, setLagMonths] = useState<number>(1);
  const [lookbackMonths, setLookbackMonths] = useState<number>(36);

  const [savedPredictions, setSavedPredictions] = useState<SavedPrediction[]>(() =>
    loadSavedPredictions()
  );
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        setLoading(true);
        const idx = await loadDataIndex();
        const seriesMap = await loadAllEnabledRegions(idx.regions.map((r) => r.code));
        if (cancelled) return;

        setDataIndex(idx);
        setAllSeries(seriesMap);

        // 기본 선택: 과천푸르지오써밋(84㎡) 우선, 없으면 중위권 단지
        const defaultTarget =
          idx.complexes.find((c) => c.name.includes('과천푸르지오써밋') && c.areaBand === 84) ||
          idx.complexes[Math.floor(idx.complexes.length / 2)] ||
          idx.complexes[0];

        if (defaultTarget) {
          setTargetId(defaultTarget.id);
          const recs = recommendUpperPeers(defaultTarget, idx.complexes, seriesMap, 4);
          if (recs[0]) {
            setUpperId(recs[0].complex.id);
            setLagMonths(recs[0].bestLag);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '데이터 로딩 오류');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    init();
    return () => {
      cancelled = true;
    };
  }, []);

  const targetComplex = useMemo(
    () => dataIndex?.complexes.find((c) => c.id === targetId) ?? null,
    [dataIndex, targetId]
  );

  const upperComplex = useMemo(
    () => dataIndex?.complexes.find((c) => c.id === upperId) ?? null,
    [dataIndex, upperId]
  );

  const recommendations = useMemo(() => {
    if (!targetComplex || !dataIndex) return [];
    return recommendUpperPeers(targetComplex, dataIndex.complexes, allSeries, 6);
  }, [targetComplex, dataIndex, allSeries]);

  const handleSelectTarget = (nextTargetId: string) => {
    setTargetId(nextTargetId);
    setJustSaved(false);
    if (!dataIndex) return;
    const nextTarget = dataIndex.complexes.find((c) => c.id === nextTargetId);
    if (!nextTarget) return;
    const recs = recommendUpperPeers(nextTarget, dataIndex.complexes, allSeries, 4);
    if (recs[0]) {
      setUpperId(recs[0].complex.id);
      setLagMonths(recs[0].bestLag);
    } else {
      setUpperId('');
    }
  };

  const handleSelectUpper = (nextUpperId: string, suggestedLag?: number) => {
    setUpperId(nextUpperId);
    setJustSaved(false);
    if (suggestedLag != null) {
      setLagMonths(suggestedLag);
    }
  };

  const prediction = useMemo(() => {
    if (!targetComplex || !upperComplex) return null;
    const targetSeries = allSeries.get(targetComplex.id) || [];
    const upperSeries = allSeries.get(upperComplex.id) || [];
    return computePrediction({
      targetSeries,
      upperSeries,
      modelType,
      lagMonths,
      lookbackMonths,
    });
  }, [targetComplex, upperComplex, allSeries, modelType, lagMonths, lookbackMonths]);

  const backtest = useMemo(() => {
    if (!targetComplex || !upperComplex) return null;
    const targetSeries = allSeries.get(targetComplex.id) || [];
    const upperSeries = allSeries.get(upperComplex.id) || [];
    return runWalkForwardBacktest({
      targetSeries,
      upperSeries,
      modelType,
      lagMonths,
      lookbackMonths,
    });
  }, [targetComplex, upperComplex, allSeries, modelType, lagMonths, lookbackMonths]);

  const evaluatedPredictions = useMemo(
    () => evaluatePredictions(savedPredictions, allSeries),
    [savedPredictions, allSeries]
  );

  const handleSaveSnapshot = () => {
    if (!targetComplex || !upperComplex || !prediction) return;
    const entry: SavedPrediction = {
      id: `pred-${Date.now()}`,
      createdAt: new Date().toISOString(),
      targetId: targetComplex.id,
      targetName: targetComplex.name,
      targetRegion: targetComplex.regionName,
      targetAreaBand: targetComplex.areaBand,
      upperId: upperComplex.id,
      upperName: upperComplex.name,
      upperRegion: upperComplex.regionName,
      upperAreaBand: upperComplex.areaBand,
      baseMonth: prediction.baseMonth,
      upperPriceAtSave: prediction.upperCurrentPrice,
      targetPriceAtSave: prediction.targetCurrentPrice,
      predictedPrice: prediction.predictedPrice,
      bandLow: prediction.bandLow,
      bandHigh: prediction.bandHigh,
      modelType,
      lagMonths,
    };
    setSavedPredictions(savePrediction(entry));
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2500);
  };

  const handleDeletePrediction = (id: string) => {
    setSavedPredictions(deletePrediction(id));
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* 헤더 */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                상급지 기반 아파트 가격 예측 & 검증
              </h1>
              <p className="text-[11px] text-slate-500">
                강남 · 서초 · 과천 · 마포 · 분당 선행지표 비교 및 Walk-Forward 백테스트
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {dataIndex && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  dataIndex.source === 'molit'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                <Database className="h-3 w-3" />
                {dataIndex.source === 'molit' ? '국토부 실거래가' : '샘플 데이터 모드'}
              </span>
            )}

            <nav className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('analyze')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  activeTab === 'analyze'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LineChartIcon className="h-3.5 w-3.5" />
                가격 예측 & 백테스트
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('tracker')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  activeTab === 'tracker'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardCheck className="h-3.5 w-3.5" />
                예측 사후 체크 ({savedPredictions.length})
              </button>
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-6">
        {loading && (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            시계열 데이터를 불러오는 중입니다...
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!loading && !error && dataIndex && activeTab === 'analyze' && (
          <>
            <ComplexSelector
              regions={dataIndex.regions}
              complexes={dataIndex.complexes}
              targetId={targetId}
              upperId={upperId}
              recommendations={recommendations}
              modelType={modelType}
              lagMonths={lagMonths}
              lookbackMonths={lookbackMonths}
              onSelectTarget={handleSelectTarget}
              onSelectUpper={handleSelectUpper}
              onChangeModelType={setModelType}
              onChangeLagMonths={setLagMonths}
              onChangeLookbackMonths={setLookbackMonths}
            />

            {targetComplex && upperComplex && prediction ? (
              <>
                <PredictionSummary
                  target={targetComplex}
                  upper={upperComplex}
                  prediction={prediction}
                  justSaved={justSaved}
                  onSaveSnapshot={handleSaveSnapshot}
                />
                <PriceTrendChart
                  target={targetComplex}
                  upper={upperComplex}
                  prediction={prediction}
                />
                <BacktestPanel backtest={backtest} />
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
                비교할 상급지 아파트를 선택하면 예상 가격과 과거 검증 결과가 표시됩니다.
              </div>
            )}
          </>
        )}

        {!loading && !error && dataIndex && activeTab === 'tracker' && (
          <PredictionTracker
            items={evaluatedPredictions}
            onDelete={handleDeletePrediction}
          />
        )}
      </main>
    </div>
  );
}
