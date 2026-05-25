# Rerak Game Land

웹에서 즐기는 **9종 캐주얼 게임 모음** — 솔리테어 · 프리셀 · 테트리스(솔로+1:1) · 2048 · 로얄정원(Match-3) · 벽돌깨기 · 윷놀이 · 지뢰찾기 · 스도쿠. React 19 + TypeScript + Tailwind 프론트엔드, FastAPI + SQLAlchemy + PostgreSQL 백엔드의 모노레포.

🌐 **운영 사이트**: <https://rerak-game-land.vercel.app>

📱 **PWA** — 모바일 홈 화면에 설치 시 네이티브 앱처럼 실행. 오프라인 게임도 지원.

## 게임 목록

| 게임 | 모드 | 주요 기능 |
|---|---|---|
| 🃏 **클론다이크 솔리테어** | 싱글 | 4단계 난이도, 일일 챌린지, 힌트(substack 강조), 자동 완성, deal 휴리스틱으로 승률 향상 |
| ♣ **프리셀** | 싱글 | 슈퍼무브 `(F+1)×2^E`, 무한 되돌리기, 자동 회수(strict/forced 2 모드) |
| 🎮 **테트리스** | 싱글 + **1:1 멀티 + 관전** | 7-bag, SRS-ish kicks, T-spin 인식, HOLD/NEXT R3F 3D 미리보기, 라인공격, 채팅, 재대전 |
| 🔢 **2048** | 싱글 | 일일 챌린지, **리플레이 시스템**(seed+moves 만으로 재현, IndexedDB 자동 저장), 🎬 다시 보기 |
| 🌷 **로얄 정원 (Match-3)** | 싱글 | 8×8, 4종 특수타일(가로/세로/박스/무지개), 11종 콤보, cascade 보너스 |
| 🧱 **벽돌깨기** | 싱글 | 16레벨, 6종 아이템, 보스/폭발/무적 벽돌, 레이저, 패들 hit 위치 기반 반사각 |
| 🎲 **윷놀이** | **2~4인 멀티 + 봇** | 4자 방 코드, 표준 윷가락 확률 분포, 업기·잡기·한 번 더, 대각선 지름길, **3D R3F 윷가락** 던지기 |
| 💣 **지뢰찾기** | 싱글 | **No-Guess 보장**(80회 재시도로 순수 deduction 만으로 풀 수 있는 deal), 첫 클릭 8이웃 안전, chord, Web Worker |
| 🔢 **스도쿠** | 싱글 | **유일해 보장**(countSolutions limit=2), 후보 메모, 자동 채우기, 힌트, 완성 숫자 패드 자동 비활성화 |

### 게임 외 핵심 기능

- 🏆 **도전과제 시스템** — 게임 완료 시 자동 평가 + 토스트 잠금 해제 알림
- 📊 **통계 / 리더보드** — 게임별 누적 통계 + 일/주/월/전체 리더보드
- 📅 **일일 챌린지** — 매일 같은 시드로 모든 사용자에게 동일한 deal (1일 1회 기록)
- 🎯 **일일 미션** — 매일 자동 생성되는 게임별 목표
- 👥 **친구 시스템** — 친구 추가, 친구 방문, 테트리스 1:1 직접 초대
- 🔔 **알림** — 친구 요청, 도전과제 잠금 해제 등 인-앱 알림
- 🏠 **마이 룸 (Hub2D)** — 가구 배치 가능한 개인 공간, 친구 방문 가능
- 🛍 **상점 + 캐릭터** — 인-게임 코인 + 아바타 + 가구 구입 + 카드 디자인 잠금 해제
- 🌐 **오프라인 큐** — 네트워크 끊겨도 게임 결과를 IndexedDB 에 적재 → 재연결 시 자동 동기화
- 🎵 **글로벌 BGM 토글 FAB** + 📳 **햅틱 피드백** (Vibration API)
- ⏬ **PWA** — 홈 화면 설치, 오프라인 정적 자산 캐시, autoUpdate 서비스 워커
- 🌗 **4 테마 × 6 카드 디자인** — Modena × Cupertino 디자인 시스템, localStorage 영속화

모든 게임 결과는 사용자 계정에 저장 — `/api/games/complete` 단일 엔드포인트로 게임 타입 별 분기 + 도전과제 평가 + 미션 진척 + 경험치/레벨업 동시 처리.

## 폴더 구조

```
solitaire/
├── frontend/                         React 19 + Vite + Tailwind 4 + TS
│   └── src/
│       ├── games/
│       │   ├── solitaire/            클론다이크 (logic/hint/types + components)
│       │   ├── freecell/             프리셀
│       │   ├── tetris/               테트리스 (솔로 + multi.ts WebSocket + R3F 3D 미리보기)
│       │   ├── g2048/                2048 + replay.ts (IndexedDB)
│       │   ├── match3/               로얄 정원
│       │   ├── breakout/             벽돌깨기 + levels.ts
│       │   ├── yutnori/              윷놀이 (R3F 3D 윷가락)
│       │   ├── minesweeper/          지뢰찾기 + Web Worker (no-guess 검증)
│       │   └── sudoku/               스도쿠 + Web Worker (puzzle 생성)
│       └── shared/
│           ├── api/                  REST 클라이언트 (auth, games, achievements,
│           │                         daily, dailyMissions, friends, leaderboards,
│           │                         notifications, rooms, shop, character, guest,
│           │                         offlineQueue)
│           ├── auth/                 AuthContext (JWT, 토큰 갱신)
│           ├── cards/                카드 렌더 (CardView, CardBack, designs)
│           ├── character/            CharacterContext
│           ├── hub2d/                MyRoom · Hub2D · furniture · roomSocket
│           ├── components/           AppShell, Sidebar, GameHub, *Page, FAB, ...
│           └── themes/               디자인 토큰
├── backend/                          FastAPI + SQLAlchemy 2 + Alembic
│   └── app/
│       ├── games/
│       │   ├── solitaire/            daily_router · stats · difficulty
│       │   ├── freecell/             stats
│       │   ├── tetris/               stats + multi_stats
│       │   ├── tetris_multi/         router(WS) + room (in-memory)
│       │   ├── sudoku/               stats
│       │   ├── minesweeper/          stats
│       │   ├── breakout/             stats
│       │   └── yutnori/              router(WS) + room + logic + board + types + stats
│       ├── routers/                  auth, games, achievements, daily_missions,
│       │                             friends, leaderboards, meta, notifications,
│       │                             rooms (마이 룸), rooms_ws, shop, character
│       ├── shared/
│       │   ├── data/                 achievements · shop_catalog
│       │   ├── services/             achievements 평가, progression(레벨업),
│       │   │                         stats_compose, display_name
│       │   ├── models.py             User, Game, AchievementUnlock, ... (SQLAlchemy)
│       │   ├── schemas.py            Pydantic schemas
│       │   ├── security.py           JWT, bcrypt
│       │   ├── database.py           init_db + alembic upgrade head
│       │   └── config.py             env 변수 로드
│       ├── alembic/                  마이그레이션
│       └── main.py                   FastAPI app + 라우터 등록
├── DESIGN.md                         Modena × Cupertino 디자인 시스템
└── README.md
```

## 처음 한 번 설정

### 백엔드 (Python 3.11+)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

선택: Neon PostgreSQL 로 붙으려면 `backend/.env.example` 를 `.env` 로 복사 후 `DATABASE_URL` 입력. 안 채우면 로컬 SQLite (`backend/.data/solitaire.db`) 자동 사용.

### 프론트엔드 (Node 20+, pnpm 10+)

```powershell
cd frontend
pnpm install
```

> pnpm 미설치 시: `npm install -g pnpm` 또는 `corepack enable && corepack use pnpm@10`.

## 개발 서버 실행 (두 터미널)

**터미널 A — 백엔드:**

```powershell
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

- REST API: <http://localhost:8000/api>
- WebSocket: `ws://localhost:8000/ws/{yutnori|tetris-multi|rooms}/{code}`
- OpenAPI 문서: <http://localhost:8000/docs>

**터미널 B — 프론트엔드:**

```powershell
cd frontend
pnpm dev
```

- 브라우저: <http://localhost:5173>
- Vite dev 서버가 `/api/*` 와 `/ws/*` 둘 다 백엔드(8000)로 프록시 ([frontend/vite.config.ts](frontend/vite.config.ts))

### 멀티플레이어 로컬 테스트

브라우저 두 개(시크릿 창 또는 다른 브라우저)에서 같은 URL 접속 → 한쪽 "방 만들기" → 다른 쪽 "방 참여" + 코드 입력.

- **윷놀이**: 2~4인. 코드 공유 또는 친구 초대 또는 봇(easy/normal/hard) 추가.
- **테트리스 1:1**: 코드 공유 또는 친구 초대. 같은 시드로 piece 순서 deterministic. **관전 모드** 도 지원.

### DB 스키마 변경 (alembic)

ORM 모델 ([backend/app/shared/models.py](backend/app/shared/models.py)) 수정 후:

```powershell
cd backend
alembic revision --autogenerate -m "describe the change"
# 생성된 alembic/versions/*.py 검토 — autogen 이 놓친 게 없는지 확인
alembic upgrade head
```

앱 시작 시 `init_db()` 가 자동으로 `alembic upgrade head` 실행 — 운영 deploy 시 별도 명령 불필요.

## 핵심 설계 결정

### 시드 RNG (mulberry32) — 결정성 보장

거의 모든 게임이 시드 가능한 `mulberry32` PRNG 를 사용. 같은 시드 + 같은 입력 시퀀스는 항상 동일한 결과:
- **일일 챌린지** — 날짜 해시를 시드로 → 전 세계 모든 사용자가 동일한 deal
- **2048 리플레이** — `(seed, moves[])` 만 저장 → 보드 스냅샷 없이도 1:1 재구성
- **테트리스 멀티** — 양쪽 클라이언트가 같은 시드 → piece 순서 일치 = "공정한 대전"

### 서버 권한 모델 (윷놀이)

클라이언트는 입력 (throw 요청, move 요청) 만 보내고 모든 randomness 와 상태 변경은 서버. 화면 조작으로는 보드를 못 바꿈 — 치팅 방지의 기본형.

### 테트리스 멀티 — relay 패턴

서버는 in-memory room state 만 보유, **게임 시뮬레이션은 X**. 양쪽 클라이언트가 자기 보드를 시뮬레이션하고 (1) 보드 상태 (~80ms throttle), (2) 라인 공격, (3) game_over 만 서버를 통해 상대에게 relay. WebSocket 채널 하나로 채팅 / 재대전 / 관전까지.

### No-Guess 지뢰찾기

첫 클릭 + 8이웃을 mine 후보에서 제외한 random 배치 후, 두 추론 규칙 (만족/강제) 만으로 끝까지 풀 수 있는지 검증. 안 되면 재배치 (최대 80회). 어려움 (24×16, 99) deal 은 검증이 무거워서 **Web Worker** 위임.

### 유일해 스도쿠

backtracking 으로 완전판 생성 후 한 칸씩 비우되, 매 제거마다 `countSolutions(limit=2)` 로 유일성 검사. 다중 해가 되면 되돌림. Hard (55 홀) puzzle 생성은 100~500ms 블로킹 → **Web Worker** 위임.

### 매 프레임 속도 정규화 (벽돌깨기)

아이템 효과로 공 속도가 변할 때 `(base × levelScale × stall × effectMult)` 를 매 프레임 정규화. 매 충돌 시 곱셈 누적되어 폭주하는 frame compounding 버그를 막음.

### 오프라인 큐

네트워크 끊겨도 게임 완료를 IndexedDB 에 적재 → 재연결 시 자동 flush. PWA 와 결합되어 비행기 모드에서도 게임 가능.

## 구현된 API

### REST

| 메서드 | 경로 | 인증 | 설명 |
|---|---|---|---|
| `GET` | `/api/health` | - | 헬스 체크 |
| `POST` | `/api/auth/register` | - | 회원가입 → 토큰 + 사용자 |
| `POST` | `/api/auth/login` | - | 로그인 → 토큰 + 사용자 |
| `GET` | `/api/auth/me` | ✅ | 현재 사용자 정보 |
| `POST` | `/api/games/complete` | ✅ | 게임 완료 보고 (전 게임 공통, 게임별 분기 + 도전과제/미션/경험치 동시 처리) |
| `GET` | `/api/games/stats` | ✅ | 전 게임 누적 통계 (솔리테어 + 프리셀 + 테트리스 + 2048 + match3 + breakout + 윷놀이 + 지뢰 + 스도쿠) |
| `GET` | `/api/games/recent` | ✅ | 최근 게임 기록 |
| `GET` | `/api/achievements` | ✅ | 도전과제 카탈로그 + 잠금 해제 현황 |
| `GET` | `/api/daily` | ✅ | 오늘의 일일 챌린지 (시드 + 시도 여부) |
| `GET` `POST` | `/api/daily-missions` | ✅ | 일일 미션 조회 + 진척도 |
| `GET` `POST` | `/api/friends*` | ✅ | 친구 목록 / 요청 / 수락 / 거절 / 해제 |
| `GET` | `/api/notifications` | ✅ | 인-앱 알림 |
| `GET` | `/api/leaderboards/{game}` | - | 게임별 리더보드 (일/주/월/전체) |
| `GET` `PUT` | `/api/character*` | ✅ | 캐릭터 / 아바타 |
| `GET` `POST` | `/api/shop*` | ✅ | 상점 카탈로그 + 구매 |
| `POST` `GET` | `/api/rooms*` | ✅ | 마이 룸 + 가구 배치 + 방문 |
| `GET` | `/api/meta/difficulties` | - | 난이도 카탈로그 |
| `POST` `GET` | `/api/yutnori/rooms*` | - | 윷놀이 방 만들기/참여 |
| `POST` `GET` | `/api/tetris-multi/rooms*` | - | 테트리스 멀티 방 만들기/참여/초대 |

### WebSocket

| 경로 | 설명 |
|---|---|
| `WS /ws/yutnori/{code}?player={0\|1\|2\|3}` | 윷놀이 실시간 — JSON 으로 throw / move / skip / bot / state 교환 |
| `WS /ws/tetris-multi/{code}` | 테트리스 1:1 — state relay (~80ms), attack lines, game_over, chat, rematch |
| `WS /ws/tetris-multi/{code}/spectate` | 테트리스 관전 모드 (양쪽 보드 + 채팅 수신만) |
| `WS /ws/rooms/{user_id}` | 마이 룸 실시간 (방문자, 가구 변경 broadcast) |

## 인증 / 보안 메모

- 비밀번호는 **bcrypt** 로 해싱 (원문은 절대 DB 에 없음)
- 액세스 토큰은 **JWT (HS256)** — 기본 만료 7일
- 운영에서는 `JWT_SECRET_KEY` 환경 변수를 고정 — 미설정 시 매 재시작마다 새 키 → 모든 토큰 무효화 (dev 안전장치)
- 로그인 실패 메시지 통일 ("이메일 또는 비밀번호가 올바르지 않습니다") — 이메일 존재 유무 노출 방지
- WebSocket 인증 — 쿼리스트링 `?token=` 또는 `?user_id=` (멀티는 게스트도 허용)

## 데이터베이스

| 환경 | DB |
|---|---|
| 로컬 dev | SQLite 파일 (`backend/.data/solitaire.db`) — `.gitignore` 등록 |
| 운영 | **Neon PostgreSQL** (Singapore 리전, 무료 등급) |

DB 전환은 `DATABASE_URL` 환경변수 하나로 — SQLAlchemy 가 dialect 자동 감지. 부분 유니크 인덱스(일일 챌린지 1일 1회)는 `sqlite_where` + `postgresql_where` 모두 지정해 두 dialect 호환.

## 기술 스택

### 프론트엔드
- **React 19** + **TypeScript 6** + **Vite 8** + **pnpm**
- **Tailwind CSS 4.3** + 디자인 토큰 (CSS 변수)
- **@tanstack/react-query** — 서버 상태 캐싱
- **@react-three/fiber** + **three** — 테트리스 NEXT/HOLD 3D 미리보기, 윷놀이 3D 윷가락
- **vite-plugin-pwa** — 매니페스트 + 서비스 워커 (autoUpdate, runtime 이미지 캐싱)
- **react-icons** — 아이콘
- 표준 Web APIs: **WebSocket**, **IndexedDB**, **Web Workers**, **Vibration API**

### 백엔드
- **FastAPI 0.115** + **uvicorn**
- **SQLAlchemy 2.0** + **Alembic 1.18**
- **pydantic 2.9**
- **bcrypt 4.2** + **PyJWT 2.10**
- **psycopg2-binary** — PostgreSQL 드라이버

## 배포 (3-tier, 전부 무료)

| 계층 | 호스팅 | 비용 |
|---|---|---|
| 프론트엔드 | **Vercel** (Hobby) | 무료 |
| 백엔드 | **Render** Web Service (Free) | 무료 |
| 데이터베이스 | **Neon** PostgreSQL (Free) | 무료 |

세 서비스 모두 GitHub 자동 연동 — `master` 브랜치 push → Vercel + Render 자동 재배포 (변경 폴더 감지).

### 운영 환경 변수

**Render (backend)**:
- `DATABASE_URL` — Neon connection string (`postgresql://...?sslmode=require`)
- `JWT_SECRET_KEY` — 64자 랜덤 문자열 (`python -c "import secrets; print(secrets.token_urlsafe(48))"` 로 생성)
- `CORS_ORIGINS` — `https://rerak-game-land.vercel.app,http://localhost:5173`
- `PYTHON_VERSION` — `3.11.9` (pydantic-core wheel 호환 핀)

**Vercel (frontend)**:
- `VITE_API_URL` — `https://rerak-game-land.onrender.com` (빌드 시 번들에 주입되어 `/api/*` 와 `/ws/*` 요청 기준 URL)

### 알려진 운영 제약

- **Render 무료 등급은 15분 무활동 시 잠듦** — 첫 요청 시 ~30초 콜드 스타트. 활성 게임 중에는 사실상 발생 X. 본격 운영 시 유료 등급 권장.
- **Neon 무료 등급도 비활성 시 일시정지** — 잠시 후 자동 깨어남, 데이터 보존.
- **JWT 토큰은 클라이언트 localStorage 보관** — XSS 노출 위험. 신뢰 코드만 import.

## 브랜치 전략

```
master  ──────  운영 배포 트리거 (Vercel + Render 자동)
  └─ dev  ───  통합 브랜치 (feature 들이 모이는 곳)
       ├─ feat/*    각 기능 브랜치 (예: feat/yutnori, feat/tetris-multi)
       └─ fix/*     각 버그 수정 브랜치
```

워크플로우:
1. `feat/xxx` 또는 `fix/xxx` 에서 작업 + 커밋 + 푸시
2. 완성되면 `dev` 로 머지
3. 통합 테스트 OK 면 `master` 로 머지 → Vercel/Render 자동 배포

## 디자인 시스템

**Modena × Cupertino** — 페라리의 따뜻한 다크 캔버스와 애플의 절제된 타이포그래피의 하이브리드. 자세한 토큰/컴포넌트 사양은 [DESIGN.md](DESIGN.md).

- **4 테마** — Modena × Cupertino, Cupertino Pearl, Monaco Night, Paddock Green. CSS 변수 오버라이드로 전체 인터페이스 즉시 재페인트
- **6 카드 디자인** — Rosso Classic, Cupertino Minimal, Racing Bold, Midnight Pinstripe, Tifosi Flat, Cavallino Mesh. 카드 뒷면 패턴 + 앞면 변형(classic / racing / minimal)
- 선택은 localStorage 영속화

## 빌드 / 린트 / 포맷

```powershell
cd frontend
pnpm build           # tsc -b + vite build (PWA 생성 포함)
pnpm lint            # eslint
pnpm format          # prettier 자동 적용
pnpm format:check    # prettier 검사만
```

## 라이선스

개인 학습/취미 프로젝트. 별도 라이선스 표기 없음.
