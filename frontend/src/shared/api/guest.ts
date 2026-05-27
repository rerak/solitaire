/**
 * 게스트 모드 — 백엔드를 손대지 않고 클라이언트만으로 동작.
 *
 * 동작 원리: 토큰 자리에 GUEST_TOKEN (sentinel 문자열) 을 저장.
 * apiRequest 는 이 토큰을 보면 서버에 보내지 않고 미리 정의된 mock 응답을
 * 즉시 돌려준다. 그래서 게임의 complete/통계 호출이 throw 하지 않고
 * 자연스럽게 "저장 안 됨" 으로 흘러간다.
 *
 * 안 되는 것: 윷놀이 멀티(웹소켓), 캐릭터 영구 저장, 통계 페이지/도전과제 페이지에
 * 실제 데이터 표시 — 게스트는 진행 불가하다는 표시만 보여준다.
 */
import type {
  CombinedStatsPublic,
  GameCompleteResponse,
  GamePublic,
} from './games';

export const GUEST_TOKEN = '__guest__';

export function isGuestToken(token: string | null): boolean {
  return token === GUEST_TOKEN;
}

const EMPTY_STATS: CombinedStatsPublic = {
  solitaire: {
    total_games: 0,
    total_wins: 0,
    win_rate: 0,
    current_streak: 0,
    best_streak: 0,
    fastest_win_seconds: null,
    by_difficulty: [],
    daily_attempt_count: 0,
    daily_won_count: 0,
    daily_consecutive_days: 0,
  },
  tetris: {
    total_games: 0,
    best_score: null,
    average_score: 0,
    total_lines: 0,
    best_lines: null,
    highest_level: null,
    longest_duration_seconds: null,
  },
  yutnori: {
    total_games: 0,
    total_wins: 0,
    win_rate: 0,
    best_player_count: null,
  },
  breakout: {
    total_games: 0,
    total_wins: 0,
    best_score: null,
    average_score: 0,
    total_bricks: 0,
    best_bricks: null,
    highest_level: null,
    total_items: 0,
  },
  freecell: {
    total_games: 0,
    total_wins: 0,
    win_rate: 0,
    fastest_win_seconds: null,
    best_moves: null,
  },
  wordoftheday: {
    total_wins: 0,
    best_guess_count: null,
    average_guess_count: 0,
    current_streak: 0,
    best_streak: 0,
  },
};

function emptyGame(): GamePublic {
  return {
    id: 0,
    game_type: 'solitaire',
    difficulty: 'normal',
    won: false,
    moves: 0,
    duration_seconds: 0,
    is_daily: false,
    daily_date: null,
    score: null,
    lines: null,
    tetris_level: null,
    completed_at: new Date().toISOString(),
  };
}

/**
 * 게스트 토큰일 때 path 별로 mock 응답을 돌려준다.
 * 알 수 없는 path 면 null — 호출부가 throw 처리.
 */
export function guestMockResponse(path: string, method: string): unknown | null {
  // 게임 완료 — DB 저장 없이 빈 통계 반환. 게임 종료 화면은 정상 흐름.
  if (path === '/api/games/complete' && method === 'POST') {
    const resp: GameCompleteResponse = {
      game: emptyGame(),
      stats: EMPTY_STATS,
      newly_unlocked: [],
      xp_reward: null,
      progression: null,
    };
    return resp;
  }
  if (path === '/api/games/stats') return EMPTY_STATS;
  if (path === '/api/games/recent') return [];
  if (path.startsWith('/api/achievements')) {
    return { achievements: [], unlocked_count: 0, total_count: 0 };
  }
  // 캐릭터: GET 은 기본값, PUT 은 그냥 echo (저장 안 함).
  if (path === '/api/character') {
    return {
      skin_color: '#fcd5b5',
      hair_color: '#3a2a1a',
      top_color: '#3b82f6',
      bottom_color: '#1f2937',
      hair_style: 'short',
      accessory: 'none',
    };
  }
  // 일일 챌린지 — 게스트는 시도 가능하지만 저장 안 됨. 결정적 seed 한 개.
  if (path === '/api/daily') {
    const today = new Date().toISOString().slice(0, 10);
    // 날짜 문자열을 결정적 seed 로 — 같은 날엔 같은 보드.
    const seed = Array.from(today).reduce((a, c) => a * 31 + c.charCodeAt(0), 7);
    return {
      date: today,
      seed: Math.abs(seed) % 1_000_000,
      difficulty: 'normal',
      attempted: false,
      won: false,
      duration_seconds: null,
      moves: null,
    };
  }
  // /api/meta/* — 인증 불필요한 카탈로그라 어차피 mock 안 필요하지만 안전망.
  if (path.startsWith('/api/meta/')) {
    return null; // 실제 서버로 보내도록
  }
  // 게스트도 안 읽은 방명록 카운트는 0 으로 noop — 사이드바 배지가 throw 안 하도록.
  if (path === '/api/rooms/guestbook/unread-count') {
    return { count: 0 };
  }
  // 통합 알림 — 게스트는 빈 목록.
  if (path === '/api/notifications') return [];
  if (path === '/api/notifications/unread') return { count: 0 };
  if (path === '/api/notifications/seen' && method === 'POST') return { marked: 0 };
  // 친구 — 게스트는 친구 시스템 사용 불가.
  if (path === '/api/friends') return [];
  if (path.startsWith('/api/friends/check/')) return { is_friend: false };
  if (path.startsWith('/api/friends/') && (method === 'POST' || method === 'DELETE')) {
    return null; // 차단
  }
  // 룸 layout — 게스트는 빈 배치로 (편집 불가)
  if (path === '/api/rooms/layout' && method === 'PUT') {
    return { items: [] };
  }
  if (path.endsWith('/layout') && method === 'GET') {
    return { items: [] };
  }
  // 다른 유저의 룸 정보 — 게스트는 친구 방문 불가. 명시적으로 차단.
  if (path.startsWith('/api/rooms/')) {
    return null; // null 이면 위에서 throw "게스트는 사용할 수 없는 기능"
  }
  // 리더보드 — 게스트도 볼 순 있지만 빈 목록.
  if (path === '/api/leaderboards') {
    return {
      categories: [
        { game_type: 'tetris', metric: 'best_score', label: '테트리스 — 최고 점수', higher_is_better: true, entries: [] },
        { game_type: 'tetris', metric: 'best_lines', label: '테트리스 — 최다 라인', higher_is_better: true, entries: [] },
        { game_type: 'g2048', metric: 'best_score', label: '2048 — 최고 점수', higher_is_better: true, entries: [] },
        { game_type: 'g2048', metric: 'best_lines', label: '2048 — 최고 타일', higher_is_better: true, entries: [] },
        { game_type: 'match3', metric: 'best_score', label: '로얄 정원 — 최고 점수', higher_is_better: true, entries: [] },
        { game_type: 'breakout', metric: 'best_score', label: '벽돌깨기 — 최고 점수', higher_is_better: true, entries: [] },
        { game_type: 'breakout', metric: 'highest_level', label: '벽돌깨기 — 도달 스테이지', higher_is_better: true, entries: [] },
        { game_type: 'solitaire', metric: 'fastest_win', label: '솔리테어 — 가장 빠른 승리', higher_is_better: false, entries: [] },
        { game_type: 'freecell', metric: 'fastest_win', label: 'FreeCell — 가장 빠른 승리', higher_is_better: false, entries: [] },
        { game_type: 'freecell', metric: 'fewest_moves', label: 'FreeCell — 최소 손수', higher_is_better: false, entries: [] },
        { game_type: 'sudoku', metric: 'fastest_win', label: '스도쿠 — 가장 빠른 완성', higher_is_better: false, entries: [] },
        { game_type: 'minesweeper', metric: 'fastest_win', label: '지뢰찾기 — 가장 빠른 승리', higher_is_better: false, entries: [] },
        { game_type: 'yutnori', metric: 'wins', label: '윷놀이 — 승리 횟수', higher_is_better: true, entries: [] },
        { game_type: 'tetris-multi', metric: 'wins', label: '테트리스 대전 — 승리 횟수', higher_is_better: true, entries: [] },
        { game_type: 'tetris-multi', metric: 'best_score', label: '테트리스 대전 — 최고 점수', higher_is_better: true, entries: [] },
        { game_type: 'wordoftheday', metric: 'fewest_moves', label: '오늘의 단어 — 최소 추측 횟수', higher_is_better: false, entries: [] },
        { game_type: 'wordoftheday', metric: 'wins', label: '오늘의 단어 — 누적 정답 횟수', higher_is_better: true, entries: [] },
      ],
    };
  }
  // 일일 미션 — 게스트는 진행 안 됨 (저장 안 되니까). 미션 목록만 노출, current=0.
  if (path === '/api/daily-missions') {
    const missions = [
      { game_type: 'solitaire', label: '솔리테어 한 판 플레이' },
      { game_type: 'freecell', label: 'FreeCell 한 판 플레이' },
      { game_type: 'tetris', label: '테트리스 한 판 플레이' },
      { game_type: 'breakout', label: '벽돌깨기 한 판 플레이' },
      { game_type: 'wordoftheday', label: '오늘의 단어 정답 맞히기' },
      { game_type: 'yutnori', label: '윷놀이 한 판 플레이' },
    ];
    return missions.map((m) => ({
      ...m,
      threshold: 1,
      current: 0,
      completed: false,
    }));
  }
  // /api/auth/me — 게스트는 이 호출을 시도하지 않지만 안전망.
  return null;
}
