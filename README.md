# LUPIN TAROT

> **Read the Cards. Understand Yourself.**
> 카드를 읽고, 마음을 이해하고, 나의 선택을 찾다.

78장 전체 타로 덱으로 지금의 자리를 읽고, 연애·직장·심리 세 관점을 나란히 비교한 뒤, 이번 주에 바로 해볼 수 있는 행동 세 가지를 정리해 주는 데모 타로 상담 웹앱입니다.

- 라이브: <https://nasunhwa2026.github.io/lupin-tarot/> (AI 프록시 미연결 시 78장 엔진으로 동작)
- AI 프록시: Netlify Functions — `OPENAI_API_KEY` 환경변수만 넣으면 실제 AI 상담으로 전환
- 정적 사이트 100% (빌드 없음) — GitHub Pages 그대로 배포, AI는 서버리스 함수가 담당

## 무엇이 들어 있나

| 기능 | 설명 |
| --- | --- |
| 78장 카드 데이터 | 메이저 22장 + 마이너 56장(완드/컵/소드/펜타클 각 14장). 카드마다 한국어·영문명, 정/역방향 키워드, 연애·직장·심리 관점 해석, 상담 조언 |
| 커스텀 카드 아트워크 | 카드마다 개별 생성되는 SVG. 메이저는 22종 상징 글리프, 마이너는 슈트 엠블럼 + 핍 배열, 코트 카드는 실루엣 |
| 셔플 & 3장 뽑기 | 78장 셔플 애니메이션 → 펼쳐진 21장 중 직접 3장 선택 → 카드별 정/역방향 자동 결정 |
| 4단계 상담 흐름 | ① 주제·고민(+예시 질문) ② 셔플·3장 ③ 카드 리딩 + 후속 질문 3개(이전 답변 기억) ④ 종합 리딩 |
| AI 리딩 (선택) | Netlify Functions 프록시 → OpenAI `gpt-4o-mini`. 성공 시 “✨ AI 상담사 실시간 리딩” 배지, 키 미설정·오류 시 78장 로컬 엔진으로 자동 폴백 |
| 3관점 비교 | 같은 카드를 연애·직장·심리 세 언어로 다시 읽어 탭으로 비교 |
| 행동 조언 | 카드 조언 + 마지막 답변의 실행 크기를 반영한 3가지 |
| 요약 카드 | 한 줄 요약·카드·행동 3가지, 클립보드 복사 |
| 상담 후 독서 안내 | 4단계 하단·푸터에 레인보우북스(크티) 링크 — 『인간 심리와 행동의 비밀』, 스토어 1~5탄 |
| 기록 | `localStorage`에 최근 30건 저장, 다시 보기, 개별 삭제, 전체 삭제 |
| 반응형 | PC(1440px) · 모바일(390px) 가로 스크롤 없이 동작 |

## 폴더 구조

```
lupin-tarot/
├── index.html
├── netlify.toml                # Netlify 배포·함수·/api/tarot 리다이렉트
├── netlify/functions/tarot.js  # OpenAI 프록시 (Node 18+, 의존성 없음)
├── assets/
│   ├── css/styles.css
│   ├── img/favicon.svg
│   └── js/
│       ├── cards-major.js      # 메이저 22장 데이터
│       ├── cards-minor.js      # 마이너 56장 데이터
│       ├── art.js              # 카드 SVG 아트워크 생성기
│       ├── engine.js           # 셔플·리딩·질문·종합 엔진
│       ├── openai-adapter.js   # AI 프록시 어댑터 (실패 시 자동 폴백)
│       └── app.js              # 화면 흐름·저장소
├── tests/                      # Playwright + 프록시 목 서버 검증 스크립트
├── preview_pc.png               # PC 1440px · 카드 선택 화면
├── preview_reading.png          # PC · 종합 리딩 (78장 엔진 폴백)
├── preview_mobile.png           # 모바일 390px · 카드 선택
├── preview_mobile_reading.png   # 모바일 390px · 종합 리딩
└── preview_ai_reading.png       # PC · AI 배지가 켜진 종합 리딩 (모킹 응답)
```

## 로컬에서 실행

```bash
cd lupin-tarot
python3 -m http.server 8080
# http://localhost:8080
```

ES 모듈을 쓰므로 `file://`로 열면 동작하지 않습니다. 반드시 HTTP 서버로 열어 주세요.

## 배포

GitHub Pages (`main` 브랜치 루트) 기준입니다.

```bash
git clone https://github.com/nasunhwa2026/lupin-tarot.git
# 파일 복사 후
git add -A && git commit -m "LUPIN TAROT MVP" && git push
```

저장소 Settings → Pages → Source: `Deploy from a branch` → `main` / `/ (root)`.

## AI로 전환하기 (Netlify Functions 프록시)

데모는 카드 조합 엔진(`engine.js`)이 즉시 상담문을 만듭니다. AI 응답을 켜려면 사이트를 Netlify에 올리고 환경변수만 넣으면 됩니다. **브라우저에는 API 키를 넣지 않습니다.**

### 1) Netlify에 사이트 연결

1. Netlify → **Add new site → Import an existing project** → GitHub `nasunhwa2026/lupin-tarot` 선택
2. Build command: 비움 / Publish directory: `.` — `netlify.toml`이 함수 디렉터리(`netlify/functions`), Node 20, `/api/tarot` 리다이렉트를 자동 적용합니다. (동기 함수 실행 한도는 Netlify 기본값 60초, 프론트 타임아웃은 22초)
3. **Site configuration → Environment variables** 에 추가

| 변수 | 필수 | 설명 |
| --- | --- | --- |
| `OPENAI_API_KEY` | ✅ | OpenAI API 키. 없으면 함수가 `503 { fallback: true }`를 돌려주고 화면은 로컬 엔진으로 동작합니다. |
| `OPENAI_MODEL` | – | 기본 `gpt-4o-mini` |
| `ALLOWED_ORIGINS` | – | 쉼표 구분 CORS 허용 목록. 비우면 `*`. GitHub Pages에서 부를 때는 `https://nasunhwa2026.github.io` |
| `AI_RATE_LIMIT_PER_MIN` | – | IP당 분당 요청 수. 기본 `12` |

4. Deploy 후 `https://<사이트>.netlify.app/.netlify/functions/tarot` (GET) 이 `{"ok":true,"configured":true,...}` 를 주면 준비 완료. 같은 주소의 사이트에서 상담을 끝까지 진행하면 금빛 **“✨ AI 상담사 실시간 리딩”** 배지가 켜집니다.

### 2) GitHub Pages에서도 AI를 쓰고 싶다면

GitHub Pages는 정적 호스팅이라 함수가 없습니다. Pages 사이트는 그대로 로컬 엔진으로 100% 동작하고, AI까지 쓰려면 `assets/js/openai-adapter.js`의 주소만 Netlify 주소로 바꿉니다.

```js
export const AI_CONFIG = {
  enabled: true,
  endpoint: 'https://<사이트>.netlify.app/.netlify/functions/tarot',
  ...
};
```

이때 Netlify의 `ALLOWED_ORIGINS`에 `https://nasunhwa2026.github.io`를 넣어 주세요.

### 동작 규칙

- 프록시는 **messages를 그대로 중계하지 않습니다.** `theme·concern·cards·answers·final` 구조화 필드만 검증해 받고 시스템 프롬프트와 프롬프트를 서버에서 직접 만듭니다(무료 LLM 릴레이 방지).
- 입력은 길이 제한·허용 필드만 통과, 본문 12KB 제한, IP당 분당 요청 제한(인스턴스 메모리), CORS 화이트리스트를 적용합니다.
- 응답 JSON은 화면 스키마(`overview`, `pull`, `headline`, `oneLine`, `perspectives.love/work/mind`, `actions[3]`)와 맞춰 정규화하며, 어긋나면 `502`로 돌려보내 프론트가 로컬 엔진으로 폴백합니다.
- 상태 코드: `503 AI_NOT_CONFIGURED`(키 없음) · `429 RATE_LIMITED` · `504 AI_TIMEOUT` · `502 AI_*` — 모두 `fallback: true`라 사용자는 끊김 없이 리딩을 받습니다.

## 데이터·프라이버시

- 상담 기록은 브라우저 `localStorage`(`lupin-tarot:history:v1`)에만 저장되며 서버로 전송되지 않습니다.
- 입력한 고민은 저장 전까지 메모리에만 존재하고, 저장 시 기록에 함께 남습니다. 기록 삭제 시 함께 삭제됩니다.
- 리딩은 오락·성찰 목적이며 의료·법률·투자 판단을 대신하지 않습니다.

## 테스트

```bash
# 의존성: Python 3 + playwright (chromium)
python3 tests/run_all.py
```

- 실제 페이지 전체 흐름(PC 1440×1200 · 모바일 390×844): 주제 → 셔플 → 3장 → 질문 3개 → 종합 → 저장/다시 보기
- 프록시 시나리오: 미설정(503 폴백) · 정상 AI 응답(배지·렌더링) · 업스트림 오류(폴백)
- `netlify/functions/tarot.js`를 브라우저 샌드박스에서 실행해 입력 검증·레이트 리밋·CORS·스키마 정규화 확인
- 결과 스크린샷: `preview_pc.png`, `preview_mobile.png`, `preview_reading.png`, `preview_ai_reading.png`
