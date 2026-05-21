# Solitaire — 클론다이크 솔리테어

React + TypeScript + Tailwind 로 만든 솔리테어 게임. FastAPI 백엔드와 분리된 모노레포 구조.

## 폴더 구조

```
solitaire/
├── frontend/        React + Vite + Tailwind + TS — 게임 UI
├── backend/         FastAPI + SQLAlchemy — 인증 API
└── DESIGN.md        디자인 시스템 (Modena × Cupertino)
```

## 처음 한 번 설정

### 백엔드 (Python 3.11+)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

### 프론트엔드 (Node 20+)

```powershell
cd frontend
npm install
```

## 개발 서버 실행 (두 개를 동시에)

**터미널 A — 백엔드:**

```powershell
cd backend
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

API: <http://localhost:8000/api>
OpenAPI 문서: <http://localhost:8000/docs>

**터미널 B — 프론트엔드:**

```powershell
cd frontend
npm run dev
```

브라우저: <http://localhost:5173>

> Vite 의 dev 서버는 `/api/*` 를 자동으로 `localhost:8000` 으로 프록시한다 ([frontend/vite.config.ts](frontend/vite.config.ts)).

## 현재 구현된 API

| 메서드 | 경로 | 설명 |
|---|---|---|
| `GET` | `/api/health` | 헬스 체크 |
| `POST` | `/api/auth/register` | 회원가입 — `{email, password}` → 토큰 + 사용자 |
| `POST` | `/api/auth/login` | 로그인 — `{email, password}` → 토큰 + 사용자 |
| `GET` | `/api/auth/me` | 현재 사용자 (`Authorization: Bearer <token>`) |

## 보안 메모

- 비밀번호는 **bcrypt** 로 해싱해서 저장한다 (원문 비번은 절대 DB 에 없음).
- 액세스 토큰은 **JWT (HS256)** — 기본 만료 7일.
- 운영 환경에서는 환경 변수 `JWT_SECRET_KEY` 를 반드시 고정 값으로 설정한다. 미설정 시 매 재시작마다 새 키가 생성되어 모든 토큰이 무효화된다 (dev 전용 동작).
- 로그인 실패 메시지는 "이메일 또는 비밀번호가 올바르지 않습니다" 로 통일 — 이메일 존재 유무 노출 방지.

## 데이터베이스

SQLite 파일 — `backend/.data/solitaire.db`. `.gitignore` 에 등록되어 있어 커밋되지 않는다.
