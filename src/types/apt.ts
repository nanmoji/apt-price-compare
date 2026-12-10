export interface RegionMeta {
  code: string;
  sido: string;
  name: string;
  tier: number;
}

export interface ComplexSummary {
  id: string;
  regionCode: string;
  regionName: string;
  dong: string;
  name: string;
  areaBand: number;
  builtYear: number;
  latestMonth: string;
  latestPrice: number; // 만원
  avgPrice12m: number; // 만원
  monthsCount: number;
  totalTrades: number;
}

export interface DataIndex {
  generatedAt: string;
  source: 'sample' | 'molit';
  regions: RegionMeta[];
  complexes: ComplexSummary[];
}

export interface MonthlyPoint {
  m: string; // YYYY-MM
  p: number; // 중앙값 (만원)
  c: number; // 거래건수
  min: number;
  max: number;
}

export interface RegionSeriesFile {
  regionCode: string;
  regionName: string;
  updatedAt: string;
  meta: Record<
    string,
    { dong: string; name: string; areaBand: number; builtYear: number }
  >;
  series: Record<string, MonthlyPoint[]>;
}

export type PredictionModelType = 'ratio' | 'log_regression';

export interface PeerRecommendation {
  complex: ComplexSummary;
  priceRatio: number; // upper / target
  correlation: number; // Pearson r at bestLag
  bestLag: number; // 0 ~ 3개월
  overlapMonths: number;
  score: number;
}

export interface ChartDataPoint {
  month: string;
  targetActual: number | null;
  upperActual: number | null;
  predicted: number | null;
  bandLow: number | null;
  bandHigh: number | null;
  ratio: number | null;
}

export interface PredictionResult {
  modelType: PredictionModelType;
  lagMonths: number;
  lookbackMonths: number;
  baseMonth: string;
  upperCurrentPrice: number;
  targetCurrentPrice: number;
  predictedPrice: number;
  bandLow: number;
  bandHigh: number;
  gapAmount: number; // predicted - actual (양수면 저평가/상승여력)
  gapPercent: number;
  correlation: number;
  meanRatio: number; // target / upper
  stdRatio: number;
  regressionAlpha?: number;
  regressionBeta?: number;
  series: ChartDataPoint[];
}

export interface BacktestPoint {
  month: string;
  actual: number;
  predicted: number;
  bandLow: number;
  bandHigh: number;
  errorAmount: number;
  errorPercent: number;
  inBand: boolean;
  directionCorrect: boolean | null; // 3개월 후 실제 방향과 일치 여부
}

export interface BacktestSummary {
  evaluatedMonths: number;
  mape: number; // 평균 절대 오차율 (%)
  mae: number; // 평균 절대 오차 (만원)
  bandHitRate: number; // 신뢰구간 적중률 (%)
  within5PctRate: number; // ±5% 이내 적중률 (%)
  directionHitRate: number | null; // 방향성 적중률 (%)
  directionSamples: number;
  points: BacktestPoint[];
}

export interface SavedPrediction {
  id: string;
  createdAt: string;
  targetId: string;
  targetName: string;
  targetRegion: string;
  targetAreaBand: number;
  upperId: string;
  upperName: string;
  upperRegion: string;
  upperAreaBand: number;
  baseMonth: string; // 예측 기준월 (YYYY-MM)
  upperPriceAtSave: number;
  targetPriceAtSave: number;
  predictedPrice: number;
  bandLow: number;
  bandHigh: number;
  modelType: PredictionModelType;
  lagMonths: number;
  note?: string;
}

export interface EvaluatedPrediction extends SavedPrediction {
  status: 'waiting' | 'hit' | 'miss';
  latestActualMonth: string | null;
  latestActualPrice: number | null;
  monthsElapsed: number;
  errorAmount: number | null;
  errorPercent: number | null;
  inBand: boolean | null;
  directionCorrect: boolean | null;
}
