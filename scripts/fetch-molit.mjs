/**
 * 국토교통부 아파트 매매 실거래가 Open API 수집 및 월별 중앙값 집계 스크립트
 *
 * 사용법:
 *   MOLIT_API_KEY="발급받은키" node scripts/fetch-molit.mjs --months=2
 *   MOLIT_API_KEY="발급받은키" node scripts/fetch-molit.mjs --months=60 --regions=11680,41290
 *
 * 참고:
 *   - 기존 public/data/regions/{code}.json 데이터가 있으면 병합(증분 업데이트)합니다.
 *   - 해제 거래(cdealType='O')와 직거래(dealingGbn='직거래')는 노이즈 방지를 위해 제외합니다.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'regions.json');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const REGIONS_DIR = path.join(DATA_DIR, 'regions');

const API_BASE =
  'https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade';

function parseArgs(argv) {
  const args = { months: 2, regions: null, delayMs: 250 };
  for (const arg of argv.slice(2)) {
    if (arg.startsWith('--months=')) {
      args.months = Math.max(1, Number(arg.split('=')[1]) || 2);
    } else if (arg.startsWith('--regions=')) {
      args.regions = arg
        .split('=')[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg.startsWith('--delay=')) {
      args.delayMs = Math.max(50, Number(arg.split('=')[1]) || 250);
    }
  }
  return args;
}

function getRecentMonths(count) {
  const now = new Date();
  const months = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    months.push({ yyyymm: `${yyyy}${mm}`, label: `${yyyy}-${mm}` });
  }
  return months.reverse();
}

function extractTag(xml, tagNames) {
  for (const tag of tagNames) {
    const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`);
    const m = xml.match(re);
    if (m) return m[1].trim();
  }
  return '';
}

function parseItemsFromXml(xml) {
  const resultCode = extractTag(xml, ['resultCode']);
  if (resultCode && resultCode !== '00' && resultCode !== '000') {
    const msg = extractTag(xml, ['resultMsg']);
    throw new Error(`MOLIT API Error (${resultCode}): ${msg}`);
  }
  const items = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
  for (const match of itemMatches) {
    const block = match[1];
    const cdealType = extractTag(block, ['cdealType', '해제여부']);
    const dealingGbn = extractTag(block, ['dealingGbn', '거래유형']);
    if (cdealType === 'O' || dealingGbn === '직거래') continue;

    const aptName = extractTag(block, ['aptNm', '아파트']).replace(/\s+/g, ' ').trim();
    const dong = extractTag(block, ['umdNm', '법정동']).trim();
    const areaRaw = parseFloat(extractTag(block, ['excluUseAr', '전용면적']));
    const amountRaw = extractTag(block, ['dealAmount', '거래금액']).replace(/,/g, '');
    const price = parseInt(amountRaw, 10);
    const builtYear = parseInt(extractTag(block, ['buildYear', '건축년도']), 10) || 0;

    if (!aptName || !Number.isFinite(areaRaw) || !Number.isFinite(price) || price <= 0) {
      continue;
    }

    items.push({ aptName, dong, area: areaRaw, price, builtYear });
  }
  return items;
}

function toAreaBand(area) {
  const standards = [49, 59, 74, 84, 99, 114, 135, 155, 180];
  for (const std of standards) {
    if (Math.abs(area - std) <= 4.5) return std;
  }
  return Math.round(area / 5) * 5;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
  }
  return sorted[mid];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchMonthRegion(apiKey, regionCode, yyyymm) {
  // serviceKey가 이미 인코딩된 키인지 여부에 따라 안전하게 처리
  const encodedKey = apiKey.includes('%') ? apiKey : encodeURIComponent(apiKey);
  const url = `${API_BASE}?serviceKey=${encodedKey}&LAWD_CD=${regionCode}&DEAL_YMD=${yyyymm}&pageNo=1&numOfRows=9999`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${regionCode} ${yyyymm}`);
  }
  const xml = await res.text();
  return parseItemsFromXml(xml);
}

async function loadExistingRegionFile(filePath, region) {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw);
    // 샘플 데이터 파일이면 병합하지 않고 실제 국토부 데이터로 새로 시작
    if (parsed.source !== 'molit') {
      throw new Error('replace sample data');
    }
    return parsed;
  } catch {
    return {
      regionCode: region.code,
      regionName: region.name,
      source: 'molit',
      updatedAt: new Date().toISOString(),
      meta: {},
      series: {},
    };
  }
}

async function main() {
  const apiKey = process.env.MOLIT_API_KEY;
  if (!apiKey) {
    console.error('❌ MOLIT_API_KEY 환경변수가 설정되지 않았습니다.');
    console.error('   예시: MOLIT_API_KEY="YOUR_KEY" node scripts/fetch-molit.mjs --months=2');
    process.exit(1);
  }

  const args = parseArgs(process.argv);
  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf-8'));
  const targetRegions = config.regions.filter((r) =>
    args.regions ? args.regions.includes(r.code) : r.enabled
  );

  if (targetRegions.length === 0) {
    console.error('❌ 수집할 지역이 없습니다. config/regions.json을 확인하세요.');
    process.exit(1);
  }

  const months = getRecentMonths(args.months);
  await fs.mkdir(REGIONS_DIR, { recursive: true });

  console.log(
    `📦 수집 시작: ${targetRegions.map((r) => r.name).join(', ')} (${months.length}개월)`
  );

  const allComplexes = [];

  for (const region of targetRegions) {
    const regionFile = path.join(REGIONS_DIR, `${region.code}.json`);
    const regionData = await loadExistingRegionFile(regionFile, region);
    if (!regionData.meta) regionData.meta = {};

    for (const { yyyymm, label } of months) {
      try {
        const items = await fetchMonthRegion(apiKey, region.code, yyyymm);
        const grouped = new Map();

        for (const item of items) {
          const areaBand = toAreaBand(item.area);
          const id = `${region.code}-${item.aptName}-${areaBand}`;
          if (!grouped.has(id)) {
            grouped.set(id, {
              prices: [],
              dong: item.dong,
              name: item.aptName,
              areaBand,
              builtYear: item.builtYear,
            });
          }
          grouped.get(id).prices.push(item.price);
        }

        for (const [id, info] of grouped.entries()) {
          regionData.meta[id] = {
            dong: info.dong,
            name: info.name,
            areaBand: info.areaBand,
            builtYear: info.builtYear,
          };

          const prevSeries = (regionData.series[id] || []).filter((p) => p.m !== label);
          prevSeries.push({
            m: label,
            p: median(info.prices),
            c: info.prices.length,
            min: Math.min(...info.prices),
            max: Math.max(...info.prices),
          });
          prevSeries.sort((a, b) => a.m.localeCompare(b.m));
          regionData.series[id] = prevSeries;
        }

        console.log(`  ✓ ${region.name} (${label}): ${items.length}건 거래 집계`);
      } catch (err) {
        console.warn(`  ⚠ ${region.name} (${label}) 실패: ${err.message}`);
      }
      await sleep(args.delayMs);
    }

    regionData.updatedAt = new Date().toISOString();
    await fs.writeFile(regionFile, JSON.stringify(regionData, null, 2), 'utf-8');

    // 최소 6개월 이상 거래 기록이 있는 단지만 인덱스에 포함
    for (const [id, points] of Object.entries(regionData.series)) {
      if (points.length < 6) continue;
      const meta = regionData.meta[id] || {};
      const latest = points[points.length - 1];
      const recent12 = points.slice(-12);
      const avg12 = Math.round(
        recent12.reduce((sum, pt) => sum + pt.p, 0) / recent12.length
      );
      const totalTrades = points.reduce((sum, pt) => sum + pt.c, 0);

      allComplexes.push({
        id,
        regionCode: region.code,
        regionName: region.name,
        dong: meta.dong || '',
        name: meta.name || id,
        areaBand: meta.areaBand || 84,
        builtYear: meta.builtYear || 0,
        latestMonth: latest.m,
        latestPrice: latest.p,
        avgPrice12m: avg12,
        monthsCount: points.length,
        totalTrades,
      });
    }
  }

  allComplexes.sort((a, b) => b.latestPrice - a.latestPrice);

  const indexPayload = {
    generatedAt: new Date().toISOString(),
    source: 'molit',
    regions: targetRegions.map(({ code, sido, name, tier }) => ({
      code,
      sido,
      name,
      tier,
    })),
    complexes: allComplexes,
  };

  await fs.writeFile(
    path.join(DATA_DIR, 'index.json'),
    JSON.stringify(indexPayload, null, 2),
    'utf-8'
  );

  console.log(`✅ 완료! 총 ${allComplexes.length}개 단지-평형 시계열 저장됨.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
