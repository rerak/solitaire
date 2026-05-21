# Solitaire 백엔드 (FastAPI)

## 처음 한 번 실행

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
```

## 개발 서버 실행

```powershell
.\.venv\Scripts\activate
uvicorn app.main:app --reload --port 8000
```

- API: <http://localhost:8000/api/health>
- OpenAPI 문서: <http://localhost:8000/docs>

## 폴더 구조

```
backend/
├── app/
│   ├── __init__.py
│   └── main.py        # FastAPI 인스턴스 + CORS + /api/health
├── requirements.txt
└── README.md
```

API 엔드포인트 (테마, 카드 디자인, 사용자 설정 등) 는 다음 단계에서 추가합니다.
