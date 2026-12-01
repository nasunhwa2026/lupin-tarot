# LUPIN TAROT

> **Read the Cards. Understand Yourself.**
> 카드를 읽고, 마음을 이해하고, 나의 선택을 찾다.

78장 전체 타로 덱으로 지금의 자리를 읽고, 연애·직장·심리 세 관점을 나란히 비교한 뒤, 이번 주에 바로 해볼 수 있는 행동 세 가지를 정리해 주는 데모 타로 상담 웹앱입니다.

- 라이브: <https://nasunhwa2026.github.io/lupin-tarot/>
- 정적 사이트 100% (빌드 없음, 의존성 없음) — GitHub Pages 그대로 배포

## 무엇이 들어 있나

| 기능 | 설명 |
| --- | --- |
| 78장 카드 데이터 | 메이저 22장 + 마이너 56장(완드/컵/소드/펜타클 각 14장). 카드마다 한국어·영문명, 정/역방향 키워드, 연애·직장·심리 관점 해석, 상담 조언 |
| 커스텀 카드 아트워크 | 카드마다 개별 생성되는 SVG. 메이저는 22종 상징 글리프, 마이너는 슈트 엠블럼 + 핍 배열, 코트 카드는 실루엣 |
| 셔플 & 3장 뽑기 | 78장 셔플 애니메이션 → 펼쳐진 21장 중 직접 3장 선택 → 카드별 정/역방향 자동 결정 |
| 4단계 상담 흐름 | ① 주제·고민(+예시 질문) ② 셔플·3장 ③ 카드 리딩 + 후속 질문 3개(이전 답변 기억) ④ 종합 리딩 |
| 3관점 비교 | 같은 카드를 연애·직장·심리 세 언어로 다시 읽어 탭으로 비교 |
| 행동 조언 | 카드 조언 + 마지막 답변의 실행 크기를 반영한 3가지 |
| 상담 요약 카드 | 한 줄 요약·카드·행동 3가지, 클립보드 복사 |
| 기록 | `localStorage`에 최근 30건 저장, 다시 보기, 개별 삭제, 전체 삭제 |
| 반응형 | PC(1440px) · 모바일(390px) 가로 스크롤 없이 동작 |

## 폴더 구조

```
lupin-tarot/
├── index.html
├── assets/
│   ├── css/styles.css
│   ├── img/favicon.svg
│   └── js/
│       ├── cards-major.js      # 메이저 22장 데이터
│       ├── cards-minor.js      # 마이너 56장 데이터
│       ├── art.js              # 카드 SVG 아트워크 생성기
│       ├── engine.js           # 셔플·리딩·질문·종합 엔진
│       ├── openai-adapter.js   # AI 전환 어댑터 (기본 비활성)
│       └── app.js              # 화면 흐름·저장소
├── preview_pc.png               # PC 1440px · 카드 선택 화면
├── preview_reading.png          # PC 1440px · 종합 리딩
├── preview_mobile.png           # 모바일 390px · 카드 선택
└── preview_mobile_reading.png   # 모바일 390px · 종합 리딩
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

## AI로 전환하기

데모는 카드 조합 엔진(`engine.js`)이 즉시 상담문을 만듭니다. AI 응답으로 바꾸려면 `assets/js/openai-adapter.js`의 설정만 수정하면 됩니다.

```js
export const AI_CONFIG = {
  enabled: true,
  proxyUrl: '/.netlify/functions/tarot',  // 권장: 서버리스 프록시
  apiKey: '',                             // 프록시 사용 시 비워 둠
  model: 'gpt-4o-mini'
};
```

- **브라우저에 API 키를 직접 넣지 마세요.** 정적 사이트에서는 키가 그대로 노출됩니다.
- 프록시 함수는 `SYSTEM_PROMPT`와 `buildPrompt()`를 그대로 재사용하고, OpenAI 응답의 `choices[0].message.content`를 `{ text }`로 돌려주면 됩니다.
- AI 호출이 실패하거나 응답이 형식에 맞지 않으면 자동으로 로컬 엔진 결과로 대체됩니다.

## 데이터·프라이버시

- 상담 기록은 브라우저 `localStorage`(`lupin-tarot:history:v1`)에만 저장되며 서버로 전송되지 않습니다.
- 입력한 고민은 저장 전까지 메모리에만 존재하고, 저장 시 기록에 함께 남습니다. 기록 삭제 시 함께 삭제됩니다.
- 리딩은 오락·성찰 목적이며 의료·법률·투자 판단을 대신하지 않습니다.

## 테스트

Playwright + Chromium으로 PC(1440×1200)·모바일(390×844)에서
`1단계 → 셔플 → 3장 선택 → 후속 질문 3개 → 종합 리딩 → 기록 저장/다시 보기` 흐름을 클릭 테스트합니다.
스크린샷: `preview_pc.png`, `preview_mobile.png`, `preview_reading.png`.
