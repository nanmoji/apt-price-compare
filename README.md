# 상급지 기반 아파트 가격 예측 & 검증 (`apt-price-compare`)

특정 아파트를 지정하면 그보다 상급지 아파트와의 과거 가격 추이(비율·시차 상관성)를 분석해 현재 상급지 가격 기준으로 예상 적정가를 산출하고, **과거 Walk-Forward 백테스팅**과 **사후 예측 추적**으로 예측 정확도를 검증하는 웹 서비스입니다.

## 현재 대상 지역 (초기 5개 시군구)
- 서울특별시 **강남구** (`11680`)
- 서울특별시 **서초구** (`11650`)
- 경기도 **과천시** (`41290`)
- 서울특별시 **마포구** (`11440`)
- 경기도 **성남시 분당구** (`41135`)

> `config/regions.json`에서 다른 수도권 시군구의 `"enabled": true`로 바꾸면 코드 수정 없이 수도권 전체로 바로 확장할 수 있습니다.

## 주요 기능
1. **상급지 자동 추천**: 대상 아파트보다 시세가 높은 단지 중, 0~3개월 선행 시차 상관계수가 높은 단지를 자동 추천
2. **가격 예측 모델**:
   - **과거 비율 (Ratio)**: `상급지 현재가 × 과거 평균 비율` 및 ±1σ 신뢰구간
   - **시차 로그회귀 (Lag Log-Linear Regression)**: 상급지 탄력성(β)과 선행 시차(k개월)를 반영한 예측
3. **과거 검증 (Walk-Forward 백테스트)**: 미래 데이터 누수 없이 매월 직전 데이터만으로 예측해 MAPE, MAE, ±5% 적중률, 3개월 후 방향성 적중률을 시각화
4. **내 예측 사후 체크**: 현재 예측 스냅샷을 저장해두고 이후 실거래가가 업데이트될 때 자동으로 적중 여부를 채점

## 로컬 실행 방법

```bash
pnpm install
pnpm run data:sample   # API 키 없이 5개 지역 60개월 샘플 데이터 생성
pnpm run dev           # 로컬 개발 서버 실행
```

## GitHub Pages 배포 및 실거래가 자동 수집 설정

1. **GitHub Pages 활성화**:
   - GitHub 저장소 `Settings → Pages → Build and deployment → Source`를 **GitHub Actions**로 변경
   - `main` 브랜치에 push하면 `.github/workflows/deploy.yml`이 자동 빌드·배포합니다.
2. **공공데이터포털 API 키 등록**:
   - [공공데이터포털](https://www.data.go.kr)에서 **`국토교통부_아파트 매매 실거래가 자료`** 활용신청 후 인증키 발급
   - GitHub 저장소 `Settings → Secrets and variables → Actions → New repository secret`에서 이름 `MOLIT_API_KEY`로 등록
3. **초기 과거 데이터 적재**:
   - GitHub `Actions → Update MOLIT Apartment Data → Run workflow`에서 `months`를 `36` 또는 `60`으로 입력해 실행하면 실제 실거래가로 전환됩니다.
   - 이후 매주 월·목 자동으로 최근 2개월 치가 증분 업데이트됩니다.
