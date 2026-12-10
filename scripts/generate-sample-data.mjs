/**
 * API 키 없이도 웹앱의 모든 기능(상급지 자동 추천, 비율/시차 회귀 예측,
 * Walk-Forward 백테스팅, 사후 추적)을 바로 테스트할 수 있도록
 * 강남구·서초구·과천시·마포구·성남시 분당구 5개 지역의 현실적인 60개월 샘플 데이터를 생성합니다.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'regions.json');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const REGIONS_DIR = path.join(DATA_DIR, 'regions');

// 결정론적 난수 생성기 (실행할 때마다 일관된 샘플 생성)
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 2022-01 ~ 2026-12 (60개월) 기준 강남/서초 선행 지수 (1.00 = 2022-01 기준)
// 2022 상반기 고점 -> 2022 하반기~2023 초 하락 -> 2023 하반기 반등 -> 2024~2026 상승 흐름
function buildMarketIndex(months) {
  const anchors = [
    [0, 1.0],
    [4, 1.03],
    [12, 0.84],
    [16, 0.87],
    [22, 0.94],
    [26, 0.92],
    [33, 1.05],
    [40, 1.11],
    [48, 1.17],
    [54, 1.24],
    [59, 1.29],
  ];

  return months.map((_, idx) => {
    for (let i = 0; i < anchors.length - 1; i++) {
      const [x0, y0] = anchors[i];
      const [x1, y1] = anchors[i + 1];
      if (idx >= x0 && idx <= x1) {
        const t = (idx - x0) / (x1 - x0);
        // 부드러운 보간 + 미세한 계절성
        const smooth = y0 + (y1 - y0) * (t * t * (3 - 2 * t));
        return smooth + Math.sin(idx * 0.55) * 0.008;
      }
    }
    return 1.29;
  });
}

function generateMonths(startYear, startMonth, count) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(startYear, startMonth - 1 + i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    list.push(`${yyyy}-${mm}`);
  }
  return list;
}

// 5개 지역 대표 단지 정의 (basePrice: 2022-01 기준 만원, lag: 상급지 대비 후행 개월수, beta: 탄력성, recentGap: 최근 저평가/고평가 테스트용 오프셋)
const SAMPLE_COMPLEXES = [
  // 강남구 (11680) - Tier 1 선행지표
  { regionCode: '11680', dong: '대치동', name: '래미안대치팰리스', areaBand: 84, builtYear: 2015, basePrice: 315000, lag: 0, beta: 1.02, recentGap: 0.01 },
  { regionCode: '11680', dong: '대치동', name: '은마아파트', areaBand: 84, builtYear: 1979, basePrice: 255000, lag: 1, beta: 0.98, recentGap: -0.02 },
  { regionCode: '11680', dong: '개포동', name: '디에이치아너힐즈', areaBand: 84, builtYear: 2019, basePrice: 295000, lag: 0, beta: 1.04, recentGap: 0.02 },
  { regionCode: '11680', dong: '개포동', name: '래미안블레스티지', areaBand: 59, builtYear: 2019, basePrice: 225000, lag: 0, beta: 1.01, recentGap: 0.0 },
  { regionCode: '11680', dong: '도곡동', name: '도곡렉슬', areaBand: 84, builtYear: 2006, basePrice: 278000, lag: 1, beta: 0.99, recentGap: -0.01 },

  // 서초구 (11650) - Tier 1 선행지표
  { regionCode: '11650', dong: '반포동', name: '래미안원베일리', areaBand: 84, builtYear: 2023, basePrice: 365000, lag: 0, beta: 1.08, recentGap: 0.03 },
  { regionCode: '11650', dong: '반포동', name: '아크로리버파크', areaBand: 84, builtYear: 2016, basePrice: 350000, lag: 0, beta: 1.05, recentGap: 0.02 },
  { regionCode: '11650', dong: '반포동', name: '반포자이', areaBand: 84, builtYear: 2009, basePrice: 318000, lag: 0, beta: 1.01, recentGap: 0.0 },
  { regionCode: '11650', dong: '서초동', name: '서초그랑자이', areaBand: 84, builtYear: 2021, basePrice: 272000, lag: 1, beta: 0.98, recentGap: -0.015 },
  { regionCode: '11650', dong: '잠원동', name: '신반포자이', areaBand: 59, builtYear: 2018, basePrice: 245000, lag: 0, beta: 1.0, recentGap: 0.01 },

  // 과천시 (41290) - 강남/서초 바로 아래 준강남권 (1개월 시차 동조)
  { regionCode: '41290', dong: '중앙동', name: '과천푸르지오써밋', areaBand: 84, builtYear: 2020, basePrice: 198000, lag: 1, beta: 1.03, recentGap: -0.035 },
  { regionCode: '41290', dong: '원문동', name: '과천위버필드', areaBand: 84, builtYear: 2021, basePrice: 188000, lag: 1, beta: 1.01, recentGap: -0.045 },
  { regionCode: '41290', dong: '별양동', name: '래미안슈르', areaBand: 84, builtYear: 2008, basePrice: 158000, lag: 2, beta: 0.96, recentGap: -0.05 },
  { regionCode: '41290', dong: '중앙동', name: '과천푸르지오써밋', areaBand: 59, builtYear: 2020, basePrice: 152000, lag: 1, beta: 1.0, recentGap: -0.025 },
  { regionCode: '41290', dong: '갈현동', name: '과천자이', areaBand: 84, builtYear: 2021, basePrice: 184000, lag: 1, beta: 1.0, recentGap: 0.02 },

  // 마포구 (11440) - 강북 대표 상급지 (1~2개월 시차)
  { regionCode: '11440', dong: '아현동', name: '마포래미안푸르지오', areaBand: 84, builtYear: 2014, basePrice: 176000, lag: 1, beta: 0.97, recentGap: -0.04 },
  { regionCode: '11440', dong: '염리동', name: '마포프레스티지자이', areaBand: 84, builtYear: 2021, basePrice: 192000, lag: 1, beta: 1.0, recentGap: -0.02 },
  { regionCode: '11440', dong: '대흥동', name: '마포그랑자이', areaBand: 84, builtYear: 2020, basePrice: 185000, lag: 2, beta: 0.96, recentGap: 0.015 },
  { regionCode: '11440', dong: '아현동', name: '마포래미안푸르지오', areaBand: 59, builtYear: 2014, basePrice: 142000, lag: 1, beta: 0.95, recentGap: -0.03 },
  { regionCode: '11440', dong: '성산동', name: '성산시영', areaBand: 59, builtYear: 1986, basePrice: 112000, lag: 2, beta: 0.91, recentGap: -0.055 },

  // 성남시 분당구 (41135) - 경기 남부 대장 (1~2개월 시차)
  { regionCode: '41135', dong: '백현동', name: '판교푸르지오그랑블', areaBand: 84, builtYear: 2011, basePrice: 238000, lag: 1, beta: 1.02, recentGap: -0.02 },
  { regionCode: '41135', dong: '수내동', name: '파크타운서안', areaBand: 84, builtYear: 1993, basePrice: 152000, lag: 2, beta: 0.95, recentGap: -0.045 },
  { regionCode: '41135', dong: '정자동', name: '정든마을한진6차', areaBand: 84, builtYear: 1994, basePrice: 145000, lag: 2, beta: 0.94, recentGap: -0.035 },
  { regionCode: '41135', dong: '서현동', name: '시범한양', areaBand: 84, builtYear: 1991, basePrice: 156000, lag: 2, beta: 0.96, recentGap: 0.025 },
  { regionCode: '41135', dong: '야탑동', name: '장미마을현대', areaBand: 59, builtYear: 1993, basePrice: 98000, lag: 2, beta: 0.9, recentGap: -0.05 },
];

async function main() {
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf-8'));
  const enabledRegions = config.regions.filter((r) => r.enabled);
  const regionMap = new Map(enabledRegions.map((r) => [r.code, r]));

  const months = generateMonths(2022, 1, 60); // 2022-01 ~ 2026-12
  const marketIndex = buildMarketIndex(months);
  const rng = createRng(20261210);

  await fs.mkdir(REGIONS_DIR, { recursive: true });

  const regionBuckets = new Map();
  for (const r of enabledRegions) {
    regionBuckets.set(r.code, {
      regionCode: r.code,
      regionName: r.name,
      updatedAt: new Date().toISOString(),
      meta: {},
      series: {},
    });
  }

  const indexComplexes = [];

  for (const c of SAMPLE_COMPLEXES) {
    const region = regionMap.get(c.regionCode);
    if (!region) continue;

    const id = `${c.regionCode}-${c.name}-${c.areaBand}`;
    const bucket = regionBuckets.get(c.regionCode);
    bucket.meta[id] = {
      dong: c.dong,
      name: c.name,
      areaBand: c.areaBand,
      builtYear: c.builtYear,
    };

    const points = [];
    for (let i = 0; i < months.length; i++) {
      const laggedIdx = Math.max(0, i - c.lag);
      const baseIdxVal = marketIndex[laggedIdx];
      // 탄력성 적용: 1 + (index - 1) * beta
      let factor = 1 + (baseIdxVal - 1) * c.beta;

      // 최근 3개월에 단지별 괴리(저평가/고평가) 시나리오 자연스럽게 반영
      if (i >= months.length - 3) {
        const ramp = (i - (months.length - 4)) / 3;
        factor *= 1 + c.recentGap * ramp;
      }

      // 현실적인 월별 거래 노이즈 (±1.8%)
      const noise = (rng() - 0.5) * 0.036;
      const price = Math.round((c.basePrice * factor * (1 + noise)) / 500) * 500;
      const count = Math.max(1, Math.floor(2 + rng() * 9));
      const spread = Math.round((price * (0.012 + rng() * 0.015)) / 500) * 500;

      points.push({
        m: months[i],
        p: price,
        c: count,
        min: Math.max(10000, price - spread),
        max: price + spread,
      });
    }

    bucket.series[id] = points;

    const latest = points[points.length - 1];
    const recent12 = points.slice(-12);
    const avg12 = Math.round(
      recent12.reduce((sum, pt) => sum + pt.p, 0) / recent12.length
    );
    const totalTrades = points.reduce((sum, pt) => sum + pt.c, 0);

    indexComplexes.push({
      id,
      regionCode: c.regionCode,
      regionName: region.name,
      dong: c.dong,
      name: c.name,
      areaBand: c.areaBand,
      builtYear: c.builtYear,
      latestMonth: latest.m,
      latestPrice: latest.p,
      avgPrice12m: avg12,
      monthsCount: points.length,
      totalTrades,
    });
  }

  for (const [code, data] of regionBuckets.entries()) {
    await fs.writeFile(
      path.join(REGIONS_DIR, `${code}.json`),
      JSON.stringify(data, null, 2),
      'utf-8'
    );
  }

  indexComplexes.sort((a, b) => b.latestPrice - a.latestPrice);

  await fs.writeFile(
    path.join(DATA_DIR, 'index.json'),
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        source: 'sample',
        regions: enabledRegions.map(({ code, sido, name, tier }) => ({
          code,
          sido,
          name,
          tier,
        })),
        complexes: indexComplexes,
      },
      null,
      2
    ),
    'utf-8'
  );

  console.log(
    `✅ 샘플 데이터 생성 완료: ${enabledRegions.length}개 지역, ${indexComplexes.length}개 단지 (${months[0]} ~ ${months[months.length - 1]})`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
