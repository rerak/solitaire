import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { AppShell } from './shared/components/AppShell';
import { AuthGate } from './shared/components/AuthGate';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { PageSkeleton } from './shared/components/Skeleton';
import { GameHub } from './shared/components/GameHub';
import { LevelUpToast } from './shared/components/LevelUpToast';
import { AchievementToast } from './shared/components/AchievementToast';
import { OnboardingModal } from './shared/components/OnboardingModal';
import { OfflineIndicator } from './shared/components/OfflineIndicator';
import { BgmToggleFab } from './shared/components/BgmToggleFab';
import { EffectsLayer } from './shared/fx/EffectsLayer';
import type { NavKey } from './shared/components/Sidebar';
import type { GameId } from './shared/games/catalog';
import { GameNavContext } from './shared/games/hooks';
import { AuthProvider, useAuth } from './shared/auth/AuthContext';
import { CharacterProvider } from './shared/character/CharacterContext';
import { DEFAULT_THEME_ID, isValidThemeId } from './shared/themes';
import { SolitaireLobby } from './games/solitaire/components/SolitaireLobby';
import type { GameStartOpts } from './games/solitaire/components/GameBoard';
import {
  DEFAULT_CARD_DESIGN_ID,
  DEFAULT_CUSTOM_BACK,
  resolveCardDesign,
  type CustomCardBack,
} from './shared/cards/designs';
import { YutnoriLobby } from './games/yutnori/YutnoriLobby';
import { clearActiveYutnoriRoom, loadActiveYutnoriRoom } from './games/yutnori/session';
import { fetchYutnoriRoomInfo } from './games/yutnori/api';
import type { PlayerIdx } from './games/yutnori/types';

// 무거운 컴포넌트는 lazy-load — 첫 화면(허브)에 필요 없는 것 우선.
// 게임 컴포넌트, 설정/통계/리더보드 페이지, MyRoom 이 각각 별도 청크.
const AchievementsPage = lazy(() =>
  import('./shared/components/AchievementsPage').then((m) => ({ default: m.AchievementsPage })),
);
const LeaderboardsPage = lazy(() =>
  import('./shared/components/LeaderboardsPage').then((m) => ({ default: m.LeaderboardsPage })),
);
const NotificationsPage = lazy(() =>
  import('./shared/components/NotificationsPage').then((m) => ({ default: m.NotificationsPage })),
);
const FriendsPage = lazy(() =>
  import('./shared/components/FriendsPage').then((m) => ({ default: m.FriendsPage })),
);
const SettingsPage = lazy(() =>
  import('./shared/components/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const StatsPage = lazy(() =>
  import('./shared/components/StatsPage').then((m) => ({ default: m.StatsPage })),
);
const DailyChallengePage = lazy(() =>
  import('./shared/components/DailyChallengePage').then((m) => ({ default: m.DailyChallengePage })),
);
const ShopPage = lazy(() =>
  import('./shared/components/ShopPage').then((m) => ({ default: m.ShopPage })),
);
const GameBoard = lazy(() =>
  import('./games/solitaire/components/GameBoard').then((m) => ({ default: m.GameBoard })),
);
const TetrisGame = lazy(() =>
  import('./games/tetris/TetrisGame').then((m) => ({ default: m.TetrisGame })),
);
const TetrisLobby = lazy(() =>
  import('./games/tetris/TetrisLobby').then((m) => ({ default: m.TetrisLobby })),
);
const TetrisMultiLobby = lazy(() =>
  import('./games/tetris/TetrisMultiLobby').then((m) => ({ default: m.TetrisMultiLobby })),
);
const TetrisMultiGame = lazy(() =>
  import('./games/tetris/TetrisMultiGame').then((m) => ({ default: m.TetrisMultiGame })),
);
const TetrisMultiSpectate = lazy(() =>
  import('./games/tetris/TetrisMultiSpectate').then((m) => ({ default: m.TetrisMultiSpectate })),
);
const BreakoutGame = lazy(() =>
  import('./games/breakout/BreakoutGame').then((m) => ({ default: m.BreakoutGame })),
);
const FreeCellGame = lazy(() =>
  import('./games/freecell/FreeCellGame').then((m) => ({ default: m.FreeCellGame })),
);
const Game2048 = lazy(() =>
  import('./games/g2048/Game2048').then((m) => ({ default: m.Game2048 })),
);
const Match3Game = lazy(() =>
  import('./games/match3/Match3Game').then((m) => ({ default: m.Match3Game })),
);
const MinesweeperGame = lazy(() =>
  import('./games/minesweeper/MinesweeperGame').then((m) => ({ default: m.MinesweeperGame })),
);
const SudokuGame = lazy(() =>
  import('./games/sudoku/SudokuGame').then((m) => ({ default: m.SudokuGame })),
);
const WordOfTheDayGame = lazy(() =>
  import('./games/wordoftheday/WordOfTheDayGame').then((m) => ({ default: m.WordOfTheDayGame })),
);
const MyRoom = lazy(() =>
  import('./shared/hub2d/MyRoom').then((m) => ({ default: m.MyRoom })),
);
const YutnoriGame = lazy(() =>
  import('./games/yutnori/YutnoriGame').then((m) => ({ default: m.YutnoriGame })),
);

function LoadingFallback() {
  return <PageSkeleton cards={6} />;
}

type View = NavKey;

/**
 * 현재 진행 중인 게임 / 화면.
 * null 이면 게임 허브.
 */
type GameView =
  | null
  | { kind: 'solitaire-lobby' }
  | { kind: 'solitaire-play'; opts: GameStartOpts }
  | { kind: 'tetris-lobby' }
  | { kind: 'tetris'; initialMode?: 'classic' | 'sprint40' | 'marathon100' | 'daily' }
  | { kind: 'tetris-multi-lobby' }
  | { kind: 'tetris-multi-play'; roomCode: string; seed: number; yourIdx: number }
  | { kind: 'tetris-multi-spectate'; roomCode: string }
  | { kind: 'breakout' }
  | { kind: 'freecell' }
  | { kind: 'g2048'; initialMode?: 'classic' | 'daily' }
  | { kind: 'match3'; initialMode?: 'classic' | 'daily' }
  | { kind: 'minesweeper' }
  | { kind: 'sudoku' }
  | { kind: 'wordoftheday' }
  | { kind: 'yutnori-lobby' }
  | { kind: 'yutnori-play'; roomCode: string; playerIdx: PlayerIdx; displayName: string }
  | { kind: 'myroom'; visitingRoomCode: number | null };

/** 게임을 처음 열 때의 화면 — 난이도나 모드를 골라야 하는 게임은 로비부터. */
const ENTRY: Record<GameId, NonNullable<GameView>> = {
  solitaire: { kind: 'solitaire-lobby' },
  tetris: { kind: 'tetris-lobby' },
  yutnori: { kind: 'yutnori-lobby' },
  breakout: { kind: 'breakout' },
  freecell: { kind: 'freecell' },
  g2048: { kind: 'g2048' },
  match3: { kind: 'match3' },
  minesweeper: { kind: 'minesweeper' },
  sudoku: { kind: 'sudoku' },
  wordoftheday: { kind: 'wordoftheday' },
};

const LS_THEME = 'solitaire-theme';
const LS_DESIGN = 'solitaire-card-design';
const LS_CUSTOM_BACK = 'solitaire-card-design-custom';

function loadCustomBack(): CustomCardBack {
  try {
    const raw = localStorage.getItem(LS_CUSTOM_BACK);
    if (!raw) return DEFAULT_CUSTOM_BACK;
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CUSTOM_BACK, ...parsed };
  } catch {
    return DEFAULT_CUSTOM_BACK;
  }
}

function AppContent() {
  const { user, loading, isGuest } = useAuth();
  const [view, setView] = useState<View>('lobby');
  const [game, setGame] = useState<GameView>(null);
  // 오늘의 챌린지에서 시작한 판이면, 나갈 때 그 목록으로 돌아간다.
  const [fromDaily, setFromDaily] = useState(false);
  const gameNav = useMemo(
    () => ({
      openGame: (id: GameId) => {
        setFromDaily(false);
        setView('lobby');
        setGame(ENTRY[id]);
      },
      canOpen: (id: GameId) => id !== 'yutnori' || !isGuest,
      fromDaily,
    }),
    [isGuest, fromDaily],
  );

  /** 게임에서 나가기 — 들어온 곳(챌린지 / 로비 / 게임 목록)으로. */
  function leaveGame(to: GameView) {
    if (fromDaily) {
      setFromDaily(false);
      setGame(null);
      setView('daily');
    } else {
      setGame(to);
    }
  }

  // 화면이 바뀌면 항상 맨 위부터.
  const screen = view === 'lobby' ? (game?.kind ?? 'hub') : view;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  const [themeId, setThemeId] = useState<string>(() => {
    // 옛 클래식 테마 id (modena-cupertino 등) 가 localStorage 에 남아 있으면
    // 카탈로그에서 사라졌으므로 기본값으로 폴백.
    const saved = localStorage.getItem(LS_THEME);
    return saved && isValidThemeId(saved) ? saved : DEFAULT_THEME_ID;
  });
  const [cardDesignId, setCardDesignId] = useState<string>(
    () => localStorage.getItem(LS_DESIGN) ?? DEFAULT_CARD_DESIGN_ID,
  );
  const [customBack, setCustomBack] = useState<CustomCardBack>(loadCustomBack);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    localStorage.setItem(LS_THEME, themeId);
  }, [themeId]);

  // 탭이 백그라운드로 가면 무거운 CSS 애니메이션 (무지개 회전, 도전과제 토스트 펄스 등) 일시정지.
  // 모바일에서 BGM/게임 외 백그라운드 페인트 비용 절감.
  useEffect(() => {
    function onVisibility() {
      if (document.hidden) {
        document.body.classList.add('ds-anim-paused');
      } else {
        document.body.classList.remove('ds-anim-paused');
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    localStorage.setItem(LS_DESIGN, cardDesignId);
  }, [cardDesignId]);

  useEffect(() => {
    localStorage.setItem(LS_CUSTOM_BACK, JSON.stringify(customBack));
  }, [customBack]);

  // 로그인 후 진행 중이던 윷놀이 방이 있으면 자동 재입장.
  // 방이 이미 사라졌으면 (서버 재시작 / 완주) localStorage 도 정리.
  // 게스트는 윷놀이 멀티가 막혀있으니 자동 재입장 시도도 건너뜀 — 이전 세션의
  // 흔적이 남아있으면 그냥 정리만 한다.
  useEffect(() => {
    if (!user) return;
    if (isGuest) {
      clearActiveYutnoriRoom();
      return;
    }
    const saved = loadActiveYutnoriRoom();
    if (!saved) return;
    let cancelled = false;
    fetchYutnoriRoomInfo(saved.roomCode)
      .then(() => {
        if (cancelled) return;
        setView('lobby');
        setGame({
          kind: 'yutnori-play',
          roomCode: saved.roomCode,
          playerIdx: saved.playerIdx,
          displayName: saved.displayName,
        });
      })
      .catch(() => {
        if (!cancelled) clearActiveYutnoriRoom();
      });
    return () => {
      cancelled = true;
    };
  }, [user, isGuest]);

  if (loading) {
    return (
      <div className="ds-auth-shell">
        <div className="ds-caption">불러오는 중…</div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  return (
    <>
      <AppShell
        active={view}
        onNavigate={setView}
        gameInProgress={!!game && view !== 'lobby'}
        onResumeGame={() => setView('lobby')}
        onGoHome={() => {
          setFromDaily(false);
          setView('lobby');
          setGame(null);
        }}
      >
        <ErrorBoundary>
          <GameNavContext.Provider value={gameNav}>
            <Suspense fallback={<LoadingFallback />}>
              <div key={screen} className="ds-screen">
                {renderView()}
              </div>
            </Suspense>
          </GameNavContext.Provider>
        </ErrorBoundary>
      </AppShell>
      <EffectsLayer />
      <LevelUpToast />
      <AchievementToast />
      <OnboardingModal />
      <OfflineIndicator />
      <BgmToggleFab />
    </>
  );

  function renderView() {
    if (view === 'settings') {
      return (
        <SettingsPage
          themeId={themeId}
          onThemeChange={setThemeId}
          cardDesignId={cardDesignId}
          onCardDesignChange={setCardDesignId}
          customBack={customBack}
          onCustomBackChange={setCustomBack}
          onGoToShop={() => setView('shop')}
        />
      );
    }
    if (view === 'stats') return <StatsPage />;
    if (view === 'daily') {
      return (
        <DailyChallengePage
          onPlaySolitaireDaily={() => {
            const today = new Date();
            const seed =
              today.getUTCFullYear() * 10000 +
              (today.getUTCMonth() + 1) * 100 +
              today.getUTCDate();
            const dateStr = today.toISOString().slice(0, 10);
            setFromDaily(true);
            setView('lobby');
            setGame({
              kind: 'solitaire-play',
              opts: {
                difficulty: 'normal',
                isDaily: true,
                seed,
                dailyDate: dateStr,
                // 솔리테어 데일리는 모든 플레이어에게 동일한 조건 — 항상 draw 1.
                drawCount: 1,
              },
            });
          }}
          onPlayTetrisDaily={() => {
            setFromDaily(true);
            setView('lobby');
            setGame({ kind: 'tetris', initialMode: 'daily' });
          }}
          onPlay2048Daily={() => {
            setFromDaily(true);
            setView('lobby');
            setGame({ kind: 'g2048', initialMode: 'daily' });
          }}
          onPlayMatch3Daily={() => {
            setFromDaily(true);
            setView('lobby');
            setGame({ kind: 'match3', initialMode: 'daily' });
          }}
        />
      );
    }
    if (view === 'shop') return <ShopPage />;
    if (view === 'leaderboards') return <LeaderboardsPage />;
    if (view === 'notifications')
      return (
        <NotificationsPage
          onJoinTetrisRoom={(code, seed, yourIdx) => {
            setView('lobby');
            setGame({ kind: 'tetris-multi-play', roomCode: code, seed, yourIdx });
          }}
        />
      );
    if (view === 'friends') {
      return (
        <FriendsPage
          onVisitRoom={(roomCode) => {
            setView('lobby');
            setGame({ kind: 'myroom', visitingRoomCode: roomCode });
          }}
          onJoinTetrisRoom={(code, seed, yourIdx) => {
            setView('lobby');
            setGame({ kind: 'tetris-multi-play', roomCode: code, seed, yourIdx });
          }}
        />
      );
    }
    if (view === 'achievements') return <AchievementsPage />;

    // "게임" 탭 — 진행 중인 게임이 있으면 그 게임 화면, 아니면 허브 / 로비 라우팅
    if (!game) {
      return (
        <GameHub
          onOpen={gameNav.openGame}
          onEnterMyRoom={() => setGame({ kind: 'myroom', visitingRoomCode: null })}
          onGoDaily={() => setView('daily')}
          onGoNotifications={() => setView('notifications')}
        />
      );
    }
    if (game.kind === 'myroom') {
      return (
        <MyRoom
          visitingRoomCode={game.visitingRoomCode}
          onVisit={(roomCode) => setGame({ kind: 'myroom', visitingRoomCode: roomCode })}
          onBackHome={() => setGame({ kind: 'myroom', visitingRoomCode: null })}
          onBackToHub={() => setGame(null)}
        />
      );
    }
    if (game.kind === 'solitaire-lobby') {
      return (
        <SolitaireLobby
          onStartGame={(opts) => setGame({ kind: 'solitaire-play', opts })}
          onBackToHub={() => setGame(null)}
        />
      );
    }
    if (game.kind === 'solitaire-play') {
      return (
        <GameBoard
          design={resolveCardDesign(cardDesignId, customBack)}
          startOpts={game.opts}
          onEndGame={() => leaveGame({ kind: 'solitaire-lobby' })}
        />
      );
    }
    if (game.kind === 'tetris-lobby') {
      return (
        <TetrisLobby
          onPlaySolo={(mode) => setGame({ kind: 'tetris', initialMode: mode })}
          onPlayMulti={() => setGame({ kind: 'tetris-multi-lobby' })}
          onBack={() => setGame(null)}
        />
      );
    }
    if (game.kind === 'tetris') {
      return (
        <TetrisGame
          onEndGame={() => leaveGame({ kind: 'tetris-lobby' })}
          initialMode={game.initialMode}
        />
      );
    }
    if (game.kind === 'tetris-multi-lobby') {
      return (
        <TetrisMultiLobby
          onJoined={(code, seed, yourIdx) =>
            setGame({ kind: 'tetris-multi-play', roomCode: code, seed, yourIdx })
          }
          onSpectate={(code) => setGame({ kind: 'tetris-multi-spectate', roomCode: code })}
          onBack={() => setGame({ kind: 'tetris-lobby' })}
        />
      );
    }
    if (game.kind === 'tetris-multi-play') {
      return (
        <TetrisMultiGame
          roomCode={game.roomCode}
          seed={game.seed}
          yourIdx={game.yourIdx}
          onLeave={() => setGame({ kind: 'tetris-lobby' })}
        />
      );
    }
    if (game.kind === 'tetris-multi-spectate') {
      return (
        <TetrisMultiSpectate
          roomCode={game.roomCode}
          onLeave={() => setGame({ kind: 'tetris-multi-lobby' })}
        />
      );
    }
    if (game.kind === 'breakout') {
      return <BreakoutGame onEndGame={() => setGame(null)} />;
    }
    if (game.kind === 'freecell') {
      return (
        <FreeCellGame
          design={resolveCardDesign(cardDesignId, customBack)}
          onEndGame={() => setGame(null)}
        />
      );
    }
    if (game.kind === 'g2048') {
      return <Game2048 onEndGame={() => leaveGame(null)} initialMode={game.initialMode} />;
    }
    if (game.kind === 'match3') {
      return <Match3Game onEndGame={() => leaveGame(null)} initialMode={game.initialMode} />;
    }
    if (game.kind === 'minesweeper') {
      return <MinesweeperGame onEndGame={() => setGame(null)} />;
    }
    if (game.kind === 'sudoku') {
      return <SudokuGame onEndGame={() => setGame(null)} />;
    }
    if (game.kind === 'wordoftheday') {
      return <WordOfTheDayGame onEndGame={() => setGame(null)} />;
    }
    if (game.kind === 'yutnori-lobby') {
      return (
        <YutnoriLobby
          onJoined={(roomCode, playerIdx, displayName) =>
            setGame({ kind: 'yutnori-play', roomCode, playerIdx, displayName })
          }
          onBackToHub={() => setGame(null)}
        />
      );
    }
    if (game.kind === 'yutnori-play') {
      return (
        <YutnoriGame
          roomCode={game.roomCode}
          playerIdx={game.playerIdx}
          displayName={game.displayName}
          onLeave={() => setGame({ kind: 'yutnori-lobby' })}
        />
      );
    }
    return null;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <CharacterProvider>
        <AppContent />
      </CharacterProvider>
    </AuthProvider>
  );
}
