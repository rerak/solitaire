/**
 * 게임 소개 정보 — 이름, 한 줄 목표, 조작법, 규칙을 한곳에서 관리.
 *
 * 허브 카드 / 로비 / 게임 화면 / 도움말 / 결과 화면이 모두 이 값을 읽으므로
 * 어디에서 보든 같은 게임이 같은 이름과 그림으로 보인다.
 */
import type { BgmTrack } from '../fx/sound';

export type GameId =
  | 'solitaire'
  | 'freecell'
  | 'tetris'
  | 'g2048'
  | 'match3'
  | 'breakout'
  | 'minesweeper'
  | 'sudoku'
  | 'wordoftheday'
  | 'yutnori';

export type GameInfo = {
  id: GameId;
  name: string;
  /** 허브 카드에 붙는 분류 */
  kind: string;
  /** 무엇을 하면 이기는 게임인지 한 줄로 */
  goal: string;
  /** 키보드/마우스 조작 */
  controls: string;
  /** 터치 조작 */
  touch: string;
  rules: string[];
  accent: string;
  bgm: BgmTrack | null;
  /** 나가기를 누르면 도착하는 곳의 이름 (로비가 있는 게임만) */
  lobbyLabel?: string;
  /** 한 판이 끝난 뒤 이어서 권할 게임 */
  next: [GameId, GameId];
};

export const GAMES: Record<GameId, GameInfo> = {
  solitaire: {
    id: 'solitaire',
    name: '솔리테어',
    kind: '카드',
    goal: '같은 무늬끼리 A부터 K까지 모두 올리면 승리',
    controls: '드래그로 이동 · 더블클릭으로 올리기 · H 힌트 · R 되돌리기',
    touch: '카드를 누르고 옮길 곳을 누르기 · 두 번 눌러 올리기',
    rules: [
      '아래 줄에는 빨강과 검정을 번갈아, 숫자가 하나씩 작아지게 쌓아요.',
      '왼쪽 위 카드 더미를 누르면 새 카드가 나와요.',
      '빈 줄에는 K만 놓을 수 있어요.',
      '오른쪽 위 A 자리에 무늬별로 A부터 K까지 모두 올리면 이겨요.',
    ],
    accent: '#22d3ee',
    bgm: 'solitaire',
    lobbyLabel: '난이도 선택',
    next: ['freecell', 'sudoku'],
  },
  freecell: {
    id: 'freecell',
    name: '프리셀',
    kind: '카드',
    goal: '빈칸 4개를 활용해 모든 카드를 무늬별로 정리',
    controls: '드래그로 이동 · 더블클릭으로 올리기 · H 힌트 · R 되돌리기',
    touch: '카드를 누르고 옮길 곳을 누르기 · 두 번 눌러 올리기',
    rules: [
      '모든 카드가 처음부터 보여서 운보다 계획이 중요해요.',
      '왼쪽 위 빈칸 4개에는 카드를 한 장씩 잠시 둘 수 있어요.',
      '아래 줄에는 빨강과 검정을 번갈아, 숫자가 하나씩 작아지게 쌓아요.',
      '빈칸과 빈 줄이 많을수록 한 번에 여러 장을 옮길 수 있어요.',
    ],
    accent: '#a855f7',
    bgm: 'freecell',
    next: ['solitaire', 'minesweeper'],
  },
  tetris: {
    id: 'tetris',
    name: '테트리스',
    kind: '액션',
    goal: '떨어지는 블록으로 가로줄을 꽉 채워 지우기',
    controls: '← → 이동 · ↑ 회전 · ↓ 내리기 · Space 바로 떨어뜨리기 · Q 보관 · P 일시정지',
    touch: '아래 버튼으로 조작 · 판을 누르면 회전, 밀면 이동',
    rules: [
      '가로 한 줄이 꽉 차면 사라지고 점수를 얻어요.',
      '한 번에 여러 줄을 지울수록 점수가 커요.',
      '블록 하나를 보관해 두었다가 필요할 때 꺼낼 수 있어요.',
      '블록이 맨 위까지 쌓이면 게임이 끝나요.',
    ],
    accent: '#facc15',
    bgm: 'tetris',
    lobbyLabel: '모드 선택',
    next: ['breakout', 'g2048'],
  },
  g2048: {
    id: 'g2048',
    name: '2048',
    kind: '퍼즐',
    goal: '같은 숫자를 합쳐 2048 만들기',
    controls: '화살표 또는 WASD로 밀기 · Z 되돌리기',
    touch: '원하는 방향으로 밀기',
    rules: [
      '한 방향으로 밀면 모든 숫자가 끝까지 움직여요.',
      '같은 숫자 두 개가 만나면 하나로 합쳐져요.',
      '밀 때마다 새 숫자가 하나 나타나요.',
      '더 움직일 수 없으면 게임이 끝나요.',
    ],
    accent: '#f59e0b',
    bgm: 'g2048',
    next: ['match3', 'sudoku'],
  },
  match3: {
    id: 'match3',
    name: '로얄 정원',
    kind: '퍼즐',
    goal: '같은 꽃 3개를 한 줄로 맞춰 터뜨리기',
    controls: '꽃을 잡고 옆 칸으로 끌기',
    touch: '꽃을 옆 칸으로 밀기',
    rules: [
      '옆 칸과 자리를 바꿔 같은 꽃 3개 이상을 나란히 놓아요.',
      '정해진 이동 횟수 안에 최대한 많은 점수를 내요.',
      '4개 이상 맞추면 한 번에 많이 터지는 특수 꽃이 생겨요.',
    ],
    accent: '#fb7185',
    bgm: 'match3',
    next: ['g2048', 'breakout'],
  },
  breakout: {
    id: 'breakout',
    name: '벽돌깨기',
    kind: '액션',
    goal: '공을 튕겨 벽돌을 모두 깨기',
    controls: '마우스 또는 ← → 이동 · Space나 클릭으로 발사 · P 일시정지',
    touch: '좌우로 끌어 이동 · 짧게 눌러 발사',
    rules: [
      '공을 떨어뜨리면 목숨이 하나 줄어요.',
      '벽돌에서 떨어지는 아이템을 받으면 효과가 생겨요.',
      '세 스테이지를 모두 깨면 승리해요.',
    ],
    accent: '#f97316',
    bgm: 'breakout',
    next: ['tetris', 'match3'],
  },
  minesweeper: {
    id: 'minesweeper',
    name: '지뢰찾기',
    kind: '퍼즐',
    goal: '숫자를 단서로 지뢰를 피해 모든 칸 열기',
    controls: '왼쪽 클릭 열기 · 오른쪽 클릭 깃발',
    touch: '눌러서 열기 · 길게 누르거나 깃발 모드로 깃발',
    rules: [
      '숫자는 주변 8칸에 있는 지뢰 개수예요.',
      '지뢰가 있을 것 같은 칸에는 깃발을 꽂아 두세요.',
      '깃발을 숫자만큼 꽂은 뒤 숫자를 누르면 주변이 한 번에 열려요.',
      '첫 번째로 여는 칸은 항상 안전해요.',
    ],
    accent: '#94a3b8',
    bgm: 'minesweeper',
    next: ['sudoku', 'freecell'],
  },
  sudoku: {
    id: 'sudoku',
    name: '스도쿠',
    kind: '퍼즐',
    goal: '가로, 세로, 3×3 칸에 1~9를 한 번씩 채우기',
    controls: '칸 선택 후 숫자 키 · 화살표로 이동 · P 메모',
    touch: '칸을 누르고 숫자 누르기',
    rules: [
      '가로줄, 세로줄, 굵은 3×3 칸마다 1부터 9까지 한 번씩만 들어가요.',
      '검은 숫자는 처음부터 주어진 숫자라 바꿀 수 없어요.',
      '확실하지 않으면 메모를 켜고 후보 숫자를 작게 적어 두세요.',
    ],
    accent: '#60a5fa',
    bgm: 'sudoku',
    next: ['minesweeper', 'wordoftheday'],
  },
  wordoftheday: {
    id: 'wordoftheday',
    name: '오늘의 단어',
    kind: '단어',
    goal: '뜻이 가까운 단어를 따라가 비밀 단어 맞히기',
    controls: '단어를 입력하고 Enter',
    touch: '단어를 입력하고 추측 누르기',
    rules: [
      '비밀 단어는 매일 자정(한국 시간)에 바뀌고 모두에게 같아요.',
      '점수가 높을수록 비밀 단어와 뜻이 가까워요.',
      '가장 가까운 1,000단어 안에 들면 순위도 보여요.',
      '맞힌 뒤에도 다른 단어를 계속 넣어볼 수 있어요.',
    ],
    accent: '#34d399',
    bgm: null,
    next: ['sudoku', 'g2048'],
  },
  yutnori: {
    id: 'yutnori',
    name: '윷놀이',
    kind: '함께',
    goal: '윷을 던져 말 4개를 먼저 내보내기',
    controls: '윷 던지기 → 결과 선택 → 내 말 클릭',
    touch: '윷 던지기 → 결과 선택 → 내 말 누르기',
    rules: [
      '내 차례에 윷을 던지고, 나온 결과를 골라 말을 움직여요.',
      '내 말끼리 만나면 업혀서 함께 움직여요.',
      '상대 말을 잡거나 윷, 모가 나오면 한 번 더 던져요.',
      '말 4개를 모두 내보내면 이겨요.',
    ],
    accent: '#22c55e',
    bgm: 'yutnori',
    lobbyLabel: '방 선택',
    next: ['tetris', 'match3'],
  },
};

/** 허브에 보이는 순서 */
export const GAME_ORDER: GameId[] = [
  'solitaire',
  'tetris',
  'g2048',
  'match3',
  'breakout',
  'freecell',
  'sudoku',
  'minesweeper',
  'wordoftheday',
  'yutnori',
];
