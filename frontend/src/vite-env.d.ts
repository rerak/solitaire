/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 운영 환경에서 백엔드 베이스 URL. Vercel 빌드 시 주입. */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
