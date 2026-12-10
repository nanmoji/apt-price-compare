/**
 * 만원 단위 숫자를 한국 부동산 표기("24억 5,000만" 등)로 변환
 */
export function formatKoreanPrice(manwon: number | null | undefined): string {
  if (manwon == null || !Number.isFinite(manwon)) return '-';
  const sign = manwon < 0 ? '-' : '';
  const abs = Math.round(Math.abs(manwon));
  const eok = Math.floor(abs / 10000);
  const rest = abs % 10000;

  if (eok > 0 && rest > 0) {
    return `${sign}${eok}억 ${rest.toLocaleString('ko-KR')}만`;
  }
  if (eok > 0) {
    return `${sign}${eok}억`;
  }
  return `${sign}${rest.toLocaleString('ko-KR')}만`;
}

/**
 * 차트 축용 간결한 억 단위 표기 ("24.5억")
 */
export function formatEokShort(manwon: number): string {
  if (!Number.isFinite(manwon)) return '';
  return `${(manwon / 10000).toFixed(1)}억`;
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return '-';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(digits)}%`;
}

export function monthDiff(fromMonth: string, toMonth: string): number {
  const [y1, m1] = fromMonth.split('-').map(Number);
  const [y2, m2] = toMonth.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1);
}

export function addMonths(month: string, offset: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
