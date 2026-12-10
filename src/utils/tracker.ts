import type {
  EvaluatedPrediction,
  MonthlyPoint,
  SavedPrediction,
} from '../types/apt';
import { monthDiff } from './format';

const STORAGE_KEY = 'apt-price-compare:saved-predictions:v1';

// 처음 접속했을 때도 사후 체크 기능을 바로 체험할 수 있는 예시 스냅샷 2건
const SEED_PREDICTIONS: SavedPrediction[] = [
  {
    id: 'seed-gwacheon-202606',
    createdAt: '2026-06-15T09:00:00.000Z',
    targetId: '41290-과천푸르지오써밋-84',
    targetName: '과천푸르지오써밋',
    targetRegion: '과천시',
    targetAreaBand: 84,
    upperId: '11650-반포자이-84',
    upperName: '반포자이',
    upperRegion: '서초구',
    upperAreaBand: 84,
    baseMonth: '2026-06',
    upperPriceAtSave: 389500,
    targetPriceAtSave: 241000,
    predictedPrice: 245000,
    bandLow: 237000,
    bandHigh: 253000,
    modelType: 'ratio',
    lagMonths: 1,
    note: '예시 기록: 반포자이 상승 후 과천 키맞추기 체크',
  },
  {
    id: 'seed-mapo-202608',
    createdAt: '2026-08-10T09:00:00.000Z',
    targetId: '11440-마포래미안푸르지오-84',
    targetName: '마포래미안푸르지오',
    targetRegion: '마포구',
    targetAreaBand: 84,
    upperId: '11680-래미안대치팰리스-84',
    upperName: '래미안대치팰리스',
    upperRegion: '강남구',
    upperAreaBand: 84,
    baseMonth: '2026-08',
    upperPriceAtSave: 394000,
    targetPriceAtSave: 215000,
    predictedPrice: 220500,
    bandLow: 213500,
    bandHigh: 227500,
    modelType: 'log_regression',
    lagMonths: 1,
    note: '예시 기록: 대치팰리스 대비 마래푸 가격 예측',
  },
];

export function loadSavedPredictions(): SavedPrediction[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_PREDICTIONS));
      return SEED_PREDICTIONS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePrediction(item: SavedPrediction): SavedPrediction[] {
  const list = loadSavedPredictions();
  const next = [item, ...list];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function deletePrediction(id: string): SavedPrediction[] {
  const list = loadSavedPredictions().filter((item) => item.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
  return list;
}

/**
 * 저장된 예측 기록을 최신 실거래가 시계열과 대조해 적중 여부를 자동 채점
 */
export function evaluatePredictions(
  saved: SavedPrediction[],
  allSeries: Map<string, MonthlyPoint[]>
): EvaluatedPrediction[] {
  return saved.map((item) => {
    const targetSeries = allSeries.get(item.targetId) || [];
    const newerPoints = targetSeries.filter((pt) => pt.m > item.baseMonth);

    if (newerPoints.length === 0) {
      return {
        ...item,
        status: 'waiting',
        latestActualMonth: null,
        latestActualPrice: null,
        monthsElapsed: 0,
        errorAmount: null,
        errorPercent: null,
        inBand: null,
        directionCorrect: null,
      };
    }

    const latest = newerPoints[newerPoints.length - 1];
    const elapsed = monthDiff(item.baseMonth, latest.m);
    const errorAmount = item.predictedPrice - latest.p;
    const errorPercent = (errorAmount / latest.p) * 100;
    const inBand = latest.p >= item.bandLow && latest.p <= item.bandHigh;

    const expectedUp = item.predictedPrice > item.targetPriceAtSave;
    const actualUp = latest.p > item.targetPriceAtSave;
    const directionCorrect = expectedUp === actualUp;

    const hit = inBand || Math.abs(errorPercent) <= 5;

    return {
      ...item,
      status: hit ? 'hit' : 'miss',
      latestActualMonth: latest.m,
      latestActualPrice: latest.p,
      monthsElapsed: elapsed,
      errorAmount,
      errorPercent,
      inBand,
      directionCorrect,
    };
  });
}
