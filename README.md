# Rerak Game Land

웹에서 즐기는 게임 모음 — **솔리테어 + 테트리스 + 윷놀이**. React + TypeScript + Tailwind 프론트엔드, FastAPI + PostgreSQL 백엔드의 모노레포.

🌐 **운영 사이트**: <https://rerak-game-land.vercel.app>

## 게임 목록

| 게임 | 모드 | 주요 기능 |
|---|---|---|
| 🃏 **클론다이크 솔리테어** | 싱글 | 4단계 난이도, 일일 챌린지, 힌트 (H 단축키), 자동 완성, 4개 테마 × 6개 카드 디자인 |
| 🎮 **테트리스** | 싱글 | 7가지 테트로미노, 점수 기반 속도 가속, 다음 조각 미리보기, 키보드 조작 |
| 🎲 **윷놀이** | **2인 멀티 (WebSocket)** | 4자 방 코드, 도/개/걸/윷/모/빽도, 업기·잡기·한 번 더, 지름길 |

모든 게임 결과는 **사용자 계정에 저장** — 통계 페이지에서 게임별로 누적 확인 가능. 도전과제 10+개가 게임 완료 시 자동으로 잠금 해제됩니다.

## 폴더 구조

```
solitaire/
├── frontend/                  React + Vite + Tailwind + TS — UI
│   └── src/
│       ├── auth/              인증 컨텍스트
│       ├── api/               REST 클라이언트 (auth, games, achievements, ...)
│       ├── ws/                WebSocket 클라이언트 (윷놀이)
│       ├── components/        공용 컴포넌트 + 페이지 (사이드바, 로비, 통계, ...)
│       ├── game/              솔리테어 로직 (deck, moves, hint, autocomplete)
│       ├── games/
│       │   ├── tetris/        테트리스 (로직 + 컴포넌트)
│       │   └── yutnori/       윷놀이 (보드 좌표, 컴포넌트)
│       └── themes/            디자인 토큰 (테마/카드 디자인 카탈로그)
├── backend/                   FastAPI + SQLAlchemy
│   └── app/
│       ├── routers/           auth, games, achievements, daily, meta, yutnori
│       ├── services/          stats, achievements 평가
│       ├── games/yutnori/     윷놀이 도메인 (board, logic, room manager)
│       ├── data/              카탈로그 (difficulty, achievements)
│       └── models.py          User, Game, AchievementUnlock (SQLAlchemy)
├── DESIGN.md                  Modena × Cupertino 디자인 시스템 사양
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

선택: 로컬에서 Neon PostgreSQL 로 붙고 싶으면 `backend/.env.example` 를 `backend/.env` 로 복사하고 `DATABASE_URL` 채워 넣기. 안 채우면 자동으로 로컬 SQLite (`backend/.data/solitaire.db`) 사용.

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
- WebSocket: `ws://localhost:8000/ws/yutnori/{code}?player={0|1}`
- OpenAPI 문서: <http://localhost:8000/docs>

**터미널 B — 프론트엔드:**

```powershell
cd frontend
pnpm dev
```

- 브라우저: <http://localhost:5173>
- Vite dev 서버가 `/api/*` 와 `/ws/*` 둘 다 백엔드(8000)로 프록시 ([frontend/vite.config.ts](frontend/vite.config.ts))

### DB 스키마 변경 (alembic)

ORM 모델([backend/app/shared/models.py](backend/app/shared/models.py)) 을 수정한 뒤:

```powershell
cd backend
alembic revision --autogenerate -m "describe the change"
# 생성된 alembic/versions/*.py 를 검토 — autogen 이 놓친 게 없는지 확인
alembic upgrade head
```

앱 시작 시 `init_db()` 가 자동으로 `alembic upgrade head` 를 실행하므로 운영 deploy 시 별도 명령 불필요. 빈 DB 는 처음부터, 기존 DB 는 head 까지 적용.

### 윷놀이 멀티 로컬 테스트

브라우저 두 개(시크릿 창 또는 다른 브라우저)에서 같은 URL 접속 → 한쪽 "방 만들기" → 다른 쪽 "방 참여" + 코드 입력.

## 구현된 API

### REST

| 메서드 | 경로 | 인증 | 설명 |
|---|---|---|---|
| `GET` | `/api/health` | - | 헬스 체크 |
| `POST` | `/api/auth/register` | - | 회원가입 → 토큰 + 사용자 |
| `POST` | `/api/auth/login` | - | 로그인 → 토큰 + 사용자 |
| `GET` | `/api/auth/me` | ✅ | 현재 사용자 정보 |
| `POST` | `/api/games/complete` | ✅ | 게임 완료 보고 (solitaire/tetris 분기) |
| `GET` | `/api/games/stats` | ✅ | 게임별 통계 (solitaire + tetris) |
| `GET` | `/api/games/recent` | ✅ | 최근 20판 기록 |
| `GET` | `/api/achievements` | ✅ | 도전과제 카탈로그 + 잠금 해제 현황 |
| `GET` | `/api/daily` | ✅ | 오늘의 일일 챌린지 (시드 + 시도 여부) |
| `GET` | `/api/meta/difficulties` | - | 난이도 카탈로그 |
| `POST` | `/api/yutnori/rooms` | - | 윷놀이 방 만들기 |
| `POST` | `/api/yutnori/rooms/{code}/join` | - | 윷놀이 방 참여 |

### WebSocket

| 경로 | 설명 |
|---|---|
| `WS /ws/yutnori/{code}?player={0\|1}` | 윷놀이 실시간 게임 — JSON 메시지로 throw / move / skip / state 교환 ([routers/yutnori.py](backend/app/routers/yutnori.py) docstring 참고) |

## 인증 / 보안 메모

- 비밀번호는 **bcrypt** 로 해싱해서 저장 (원문 비번은 절대 DB 에 없음)
- 액세스 토큰은 **JWT (HS256)** — 기본 만료 7일
- 운영 환경에서는 `JWT_SECRET_KEY` 환경 변수를 반드시 고정 값으로 설정 (미설정 시 매 재시작마다 새 키 → 모든 토큰 무효화. dev 안전장치)
- 로그인 실패 메시지는 "이메일 또는 비밀번호가 올바르지 않습니다" 로 통일 — 이메일 존재 유무 노출 방지

## 데이터베이스

| 환경 | DB |
|---|---|
| 로컬 dev | SQLite 파일 (`backend/.data/solitaire.db`) — `.gitignore` 등록 |
| 운영 | **Neon PostgreSQL** (Singapore 리전, 무료 등급) |

DB 전환은 `DATABASE_URL` 환경변수 하나로 — SQLAlchemy 가 dialect 자동 감지. 부분 유니크 인덱스(일일 챌린지 1일 1회)는 두 dialect 모두 호환되도록 `sqlite_where` + `postgresql_where` 둘 다 지정.

## 배포 (3-tier)

| 계층 | 호스팅 | 비용 |
|---|---|---|
| 프론트엔드 | **Vercel** (Hobby) | 무료 |
| 백엔드 | **Render** Web Service (Free) | 무료 |
| 데이터베이스 | **Neon** PostgreSQL (Free) | 무료 |

세 서비스 모두 GitHub 자동 연동:
- `master` 브랜치 push → Vercel + Render 자동 재배포 (변경 폴더 감지)
- Vercel: `frontend/` 변경 시
- Render: `backend/` 변경 시

### 운영 환경 변수

**Render (backend)**:
- `DATABASE_URL` = Neon connection string (`postgresql://...?sslmode=require`)
- `JWT_SECRET_KEY` = 64자 랜덤 문자열 (`python -c "import secrets; print(secrets.token_urlsafe(48))"` 로 생성)
- `CORS_ORIGINS` = `https://rerak-game-land.vercel.app,http://localhost:5173`
- `PYTHON_VERSION` = `3.11.9` (pydantic-core wheel 호환 위해 핀)

**Vercel (frontend)**:
- `VITE_API_URL` = `https://rerak-game-land.onrender.com` — 빌드 시 번들에 주입되어 `/api/*` 와 `/ws/*` 요청 기준 URL 이 됨

### 알려진 운영 제약

- **Render 무료 등급은 15분 무활동 시 잠듦** — 첫 요청 시 ~30초 콜드 스타트. 윷놀이 게임 중에 잠들면 WebSocket 연결이 끊김 (활성 게임 중엔 사실상 발생 X). 본격 운영 시 유료 등급 권장.
- **Neon 무료 등급도 비활성 시 일시정지** — 잠시 후 자동 깨어남, 데이터는 보존.
- **JWT 토큰은 클라이언트 localStorage 보관** — XSS 노출 시 탈취 위험. 신뢰할 수 있는 코드만 import.

## 브랜치 전략

```
master  ──────  운영 배포 트리거 (Vercel + Render 자동)
  └─ dev  ───  통합 브랜치 (feature 들이 모이는 곳)
       └─ feat/*    각 기능 브랜치 (예: feat/yutnori)
       └─ fix/*     각 버그 수정 브랜치 (예: fix/solitaire)
```

워크플로우:
1. `feat/xxx` 또는 `fix/xxx` 에서 작업 + 커밋 + 푸시
2. 완성되면 `dev` 로 머지 (`git checkout dev && git merge feat/xxx`)
3. 통합 테스트 OK 면 `master` 로 머지 (`git checkout master && git merge dev`)
4. push → Vercel/Render 자동 배포

## 디자인 시스템

**Modena × Cupertino** — 페라리의 따뜻한 다크 캔버스와 애플의 절제된 타이포그래피의 하이브리드. 자세한 토큰/컴포넌트 사양은 [DESIGN.md](DESIGN.md) 참고.

- 4개 테마 (Modena × Cupertino, Cupertino Pearl, Monaco Night, Paddock Green) — CSS 변수 오버라이드로 전체 인터페이스 즉시 재페인트
- 6개 솔리테어 카드 디자인 (Rosso Classic, Cupertino Minimal, Racing Bold, Midnight Pinstripe, Tifosi Flat, Cavallino Mesh) — 카드 뒷면 패턴 + 앞면 변형(classic / racing / minimal)
- 선택은 localStorage 영속화

## 라이선스

개인 학습/취미 프로젝트. 별도 라이선스 표기 없음.
