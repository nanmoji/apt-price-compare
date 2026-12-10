import type { DataIndex, MonthlyPoint, RegionSeriesFile } from '../types/apt';

const baseUrl = import.meta.env.BASE_URL || '/';

let indexCache: DataIndex | null = null;
const regionCache = new Map<string, RegionSeriesFile>();

export async function loadDataIndex(): Promise<DataIndex> {
  if (indexCache) return indexCache;
  const res = await fetch(`${baseUrl}data/index.json`);
  if (!res.ok) {
    throw new Error(`인덱스 데이터를 불러오지 못했습니다 (${res.status})`);
  }
  indexCache = (await res.json()) as DataIndex;
  return indexCache;
}

export async function loadRegionSeries(regionCode: string): Promise<RegionSeriesFile> {
  const cached = regionCache.get(regionCode);
  if (cached) return cached;

  const res = await fetch(`${baseUrl}data/regions/${regionCode}.json`);
  if (!res.ok) {
    throw new Error(`지역(${regionCode}) 시계열 데이터를 불러오지 못했습니다 (${res.status})`);
  }
  const data = (await res.json()) as RegionSeriesFile;
  regionCache.set(regionCode, data);
  return data;
}

export async function loadAllEnabledRegions(
  regionCodes: string[]
): Promise<Map<string, MonthlyPoint[]>> {
  const files = await Promise.all(regionCodes.map((code) => loadRegionSeries(code)));
  const allSeries = new Map<string, MonthlyPoint[]>();
  for (const file of files) {
    for (const [id, points] of Object.entries(file.series)) {
      allSeries.set(id, points);
    }
  }
  return allSeries;
}
