import type {
  BacktestPoint,
  BacktestSummary,
  ChartDataPoint,
  ComplexSummary,
  MonthlyPoint,
  PeerRecommendation,
  PredictionModelType,
  PredictionResult,
} from '../types/apt';
import { addMonths } from './format';

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function stdDev(arr: number[], avg?: number): number {
  if (arr.length < 2) return 0;
  const m = avg ?? mean(arr);
  const variance = arr.reduce((s, v) => s + (v - m) ** 2, 0) / (arr.length - 1);
  return Math.sqrt(variance);
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 3) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xs[i] - mx;
    const vy = ys[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  const denom = Math.sqrt(dx * dy);
  return denom === 0 ? 0 : num / denom;
}

/**
 * OLS 선형회귀: y = alpha + beta * x
 */
function fitLinearRegression(xs: number[], ys: number[]) {
  const n = xs.length;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let denom = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    denom += (xs[i] - mx) ** 2;
  }
  const beta = denom === 0 ? 1 : num / denom;
  const alpha = my - beta * mx;

  let sse = 0;
  for (let i = 0; i < n; i++) {
    const pred = alpha + beta * xs[i];
    sse += (ys[i] - pred) ** 2;
  }
  const residualStd = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
  return { alpha, beta, residualStd };
}

function toMonthMap(points: MonthlyPoint[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const pt of points) {
    map.set(pt.m, pt.p);
  }
  return map;
}

/**
 * 상급지(upper)가 lag개월 선행할 때, (upper[t - lag], target[t]) 쌍 추출
 */
function buildAlignedPairs(
  targetMap: Map<string, number>,
  upperMap: Map<string, number>,
  lagMonths: number,
  months: string[]
) {
  const pairs: { month: string; upper: number; target: number }[] = [];
  for (const m of months) {
    const targetVal = targetMap.get(m);
    const laggedMonth = addMonths(m, -lagMonths);
    const upperVal = upperMap.get(laggedMonth);
    if (targetVal != null && upperVal != null && upperVal > 0 && targetVal > 0) {
      pairs.push({ month: m, upper: upperVal, target: targetVal });
    }
  }
  return pairs;
}

/**
 * 대상 아파트보다 가격이 높은 상급지 후보 중, 시차 상관성이 높은 단지 자동 추천
 */
export function recommendUpperPeers(
  target: ComplexSummary,
  allComplexes: ComplexSummary[],
  allSeries: Map<string, MonthlyPoint[]>,
  limit = 6
): PeerRecommendation[] {
  const targetSeries = allSeries.get(target.id);
  if (!targetSeries || targetSeries.length < 12) return [];

  const targetMap = toMonthMap(targetSeries);
  const targetMonths = targetSeries.map((pt) => pt.m);

  const candidates: PeerRecommendation[] = [];

  for (const candidate of allComplexes) {
    if (candidate.id === target.id) continue;
    // 대상 아파트보다 최근 시세가 최소 5% 이상 높은 단지를 상급지 후보로 간주
    const priceRatio = candidate.latestPrice / target.latestPrice;
    if (priceRatio < 1.05 || priceRatio > 3.2) continue;

    const upperSeries = allSeries.get(candidate.id);
    if (!upperSeries || upperSeries.length < 12) continue;

    const upperMap = toMonthMap(upperSeries);

    let bestLag = 0;
    let bestCorr = -1;
    let bestOverlap = 0;

    for (let lag = 0; lag <= 3; lag++) {
      const pairs = buildAlignedPairs(targetMap, upperMap, lag, targetMonths);
      if (pairs.length < 12) continue;
      const r = pearsonCorrelation(
        pairs.map((p) => p.upper),
        pairs.map((p) => p.target)
      );
      if (r > bestCorr) {
        bestCorr = r;
        bestLag = lag;
        bestOverlap = pairs.length;
      }
    }

    if (bestOverlap < 12 || bestCorr <= 0.3) continue;

    // 동일 평형대 가산점 + 높은 상관계수 + 적절한 가격 배수(1.15~2.0배 선호)
    const areaBonus = candidate.areaBand === target.areaBand ? 0.08 : 0;
    const overlapWeight = Math.min(1, bestOverlap / 36);
    const score = bestCorr * overlapWeight + areaBonus;

    candidates.push({
      complex: candidate,
      priceRatio,
      correlation: bestCorr,
      bestLag,
      overlapMonths: bestOverlap,
      score,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, limit);
}

/**
 * 상급지 현재 가격을 이용해 대상 아파트 가격 예측 및 전체 시계열 차트 데이터 생성
 */
export function computePrediction(params: {
  targetSeries: MonthlyPoint[];
  upperSeries: MonthlyPoint[];
  modelType: PredictionModelType;
  lagMonths: number;
  lookbackMonths: number; // 0이면 전체 기간 사용
}): PredictionResult | null {
  const { targetSeries, upperSeries, modelType, lagMonths, lookbackMonths } = params;
  if (targetSeries.length < 12 || upperSeries.length < 12) return null;

  const targetMap = toMonthMap(targetSeries);
  const upperMap = toMonthMap(upperSeries);

  const monthSet = new Set<string>();
  targetSeries.forEach((p) => monthSet.add(p.m));
  upperSeries.forEach((p) => monthSet.add(p.m));
  const allMonths = Array.from(monthSet).sort();

  const allPairs = buildAlignedPairs(targetMap, upperMap, lagMonths, allMonths);
  if (allPairs.length < 10) return null;

  const trainPairs =
    lookbackMonths > 0 ? allPairs.slice(-lookbackMonths) : allPairs;

  const ratios = trainPairs.map((p) => p.target / p.upper);
  const meanRatio = mean(ratios);
  const stdRatio = stdDev(ratios, meanRatio);
  const correlation = pearsonCorrelation(
    trainPairs.map((p) => p.upper),
    trainPairs.map((p) => p.target)
  );

  let regAlpha: number | undefined;
  let regBeta: number | undefined;
  let regResidualStd = 0;

  if (modelType === 'log_regression') {
    const xs = trainPairs.map((p) => Math.log(p.upper));
    const ys = trainPairs.map((p) => Math.log(p.target));
    const reg = fitLinearRegression(xs, ys);
    regAlpha = reg.alpha;
    regBeta = reg.beta;
    regResidualStd = reg.residualStd;
  }

  const predictFromUpper = (upperPrice: number) => {
    if (modelType === 'log_regression' && regAlpha != null && regBeta != null) {
      const logPred = regAlpha + regBeta * Math.log(upperPrice);
      const predicted = Math.round(Math.exp(logPred));
      const bandLow = Math.round(Math.exp(logPred - regResidualStd));
      const bandHigh = Math.round(Math.exp(logPred + regResidualStd));
      return { predicted, bandLow, bandHigh };
    }
    const predicted = Math.round(upperPrice * meanRatio);
    const bandLow = Math.round(upperPrice * Math.max(0.1, meanRatio - stdRatio));
    const bandHigh = Math.round(upperPrice * (meanRatio + stdRatio));
    return { predicted, bandLow, bandHigh };
  };

  // 현재 상급지 최신 가격으로 대상 아파트 가격 예상
  const latestUpper = upperSeries[upperSeries.length - 1];
  const latestTarget = targetSeries[targetSeries.length - 1];
  const currentPred = predictFromUpper(latestUpper.p);

  const gapAmount = currentPred.predicted - latestTarget.p;
  const gapPercent = (gapAmount / latestTarget.p) * 100;

  // 차트용 시계열 (과거 예측선 + 밴드 + 실제가)
  const series: ChartDataPoint[] = allMonths.map((month) => {
    const targetActual = targetMap.get(month) ?? null;
    const upperActual = upperMap.get(month) ?? null;
    const laggedUpper = upperMap.get(addMonths(month, -lagMonths));
    const predObj = laggedUpper != null ? predictFromUpper(laggedUpper) : null;
    const ratio =
      targetActual != null && upperActual != null && upperActual > 0
        ? Number(((targetActual / upperActual) * 100).toFixed(2))
        : null;

    return {
      month,
      targetActual,
      upperActual,
      predicted: predObj?.predicted ?? null,
      bandLow: predObj?.bandLow ?? null,
      bandHigh: predObj?.bandHigh ?? null,
      ratio,
    };
  });

  return {
    modelType,
    lagMonths,
    lookbackMonths,
    baseMonth: latestTarget.m,
    upperCurrentPrice: latestUpper.p,
    targetCurrentPrice: latestTarget.p,
    predictedPrice: currentPred.predicted,
    bandLow: currentPred.bandLow,
    bandHigh: currentPred.bandHigh,
    gapAmount,
    gapPercent,
    correlation,
    meanRatio,
    stdRatio,
    regressionAlpha: regAlpha,
    regressionBeta: regBeta,
    series,
  };
}

/**
 * Walk-Forward 백테스팅 (미래 데이터 누수 방지):
 * 각 평가 시점 t에서 반드시 t 이전(t-1까지) 데이터만으로 모델을 학습해 t 시점을 예측하고,
 * 실제 거래가와 비교해 오차율(MAPE/MAE), 신뢰구간 적중률, 방향성 적중률을 계산합니다.
 */
export function runWalkForwardBacktest(params: {
  targetSeries: MonthlyPoint[];
  upperSeries: MonthlyPoint[];
  modelType: PredictionModelType;
  lagMonths: number;
  lookbackMonths: number;
  minTrainMonths?: number;
}): BacktestSummary | null {
  const {
    targetSeries,
    upperSeries,
    modelType,
    lagMonths,
    lookbackMonths,
    minTrainMonths = 18,
  } = params;

  const targetMap = toMonthMap(targetSeries);
  const upperMap = toMonthMap(upperSeries);
  const allMonths = targetSeries.map((p) => p.m).sort();

  const aligned = buildAlignedPairs(targetMap, upperMap, lagMonths, allMonths);
  if (aligned.length <= minTrainMonths + 2) return null;

  const points: BacktestPoint[] = [];

  for (let i = minTrainMonths; i < aligned.length; i++) {
    const startIdx = lookbackMonths > 0 ? Math.max(0, i - lookbackMonths) : 0;
    const trainSlice = aligned.slice(startIdx, i);
    const evalItem = aligned[i];

    let predicted: number;
    let bandLow: number;
    let bandHigh: number;

    if (modelType === 'log_regression') {
      const xs = trainSlice.map((p) => Math.log(p.upper));
      const ys = trainSlice.map((p) => Math.log(p.target));
      const reg = fitLinearRegression(xs, ys);
      const logPred = reg.alpha + reg.beta * Math.log(evalItem.upper);
      predicted = Math.round(Math.exp(logPred));
      bandLow = Math.round(Math.exp(logPred - reg.residualStd));
      bandHigh = Math.round(Math.exp(logPred + reg.residualStd));
    } else {
      const ratios = trainSlice.map((p) => p.target / p.upper);
      const mRatio = mean(ratios);
      const sRatio = stdDev(ratios, mRatio);
      predicted = Math.round(evalItem.upper * mRatio);
      bandLow = Math.round(evalItem.upper * Math.max(0.1, mRatio - sRatio));
      bandHigh = Math.round(evalItem.upper * (mRatio + sRatio));
    }

    const errorAmount = predicted - evalItem.target;
    const errorPercent = (errorAmount / evalItem.target) * 100;
    const inBand = evalItem.target >= bandLow && evalItem.target <= bandHigh;

    // 방향성 적중 체크: 당시 시점(i)의 괴리(예상가 vs 실제가) 방향대로 3개월 후 실제가가 움직였는지
    let directionCorrect: boolean | null = null;
    if (i + 3 < aligned.length) {
      const futureActual = aligned[i + 3].target;
      const gapPct = ((predicted - evalItem.target) / evalItem.target) * 100;
      // 괴리가 ±1% 이상일 때만 유의미한 방향 시그널로 평가
      if (Math.abs(gapPct) >= 1.0) {
        const expectedUp = gapPct > 0;
        const actualUp = futureActual > evalItem.target;
        directionCorrect = expectedUp === actualUp;
      }
    }

    points.push({
      month: evalItem.month,
      actual: evalItem.target,
      predicted,
      bandLow,
      bandHigh,
      errorAmount,
      errorPercent,
      inBand,
      directionCorrect,
    });
  }

  if (points.length === 0) return null;

  const mape = mean(points.map((p) => Math.abs(p.errorPercent)));
  const mae = Math.round(mean(points.map((p) => Math.abs(p.errorAmount))));
  const bandHitRate =
    (points.filter((p) => p.inBand).length / points.length) * 100;
  const within5PctRate =
    (points.filter((p) => Math.abs(p.errorPercent) <= 5).length / points.length) *
    100;

  const dirEvaluated = points.filter((p) => p.directionCorrect !== null);
  const directionHitRate =
    dirEvaluated.length > 0
      ? (dirEvaluated.filter((p) => p.directionCorrect).length /
          dirEvaluated.length) *
        100
      : null;

  return {
    evaluatedMonths: points.length,
    mape,
    mae,
    bandHitRate,
    within5PctRate,
    directionHitRate,
    directionSamples: dirEvaluated.length,
    points,
  };
}
