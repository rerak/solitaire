import { useEffect, useState } from 'react';
import { AchievementsPage } from './components/AchievementsPage';
import { AppShell } from './components/AppShell';
import { AuthGate } from './components/AuthGate';
import { GameBoard, type GameStartOpts } from './components/GameBoard';
import { GameHub } from './components/GameHub';
import { LobbyPage } from './components/LobbyPage';
import { SettingsPage } from './components/SettingsPage';
import { StatsPage } from './components/StatsPage';
import type { NavKey } from './components/Sidebar';
import { TetrisGame } from './games/tetris/TetrisGame';
import { YutnoriGame } from './games/yutnori/YutnoriGame';
import { YutnoriLobby } from './games/yutnori/YutnoriLobby';
import { clearActiveYutnoriRoom, loadActiveYutnoriRoom } from './games/yutnori/session';
import type { PlayerIdx } from './games/yutnori/types';
import { fetchYutnoriRoomInfo } from './api/yutnori';
import { AuthProvider, useAuth } from './auth/AuthContext';
import {
  DEFAULT_CARD_DESIGN_ID,
  DEFAULT_THEME_ID,
  getCardDesign,
} from './themes';

type View = NavKey;

/**
 * 현재 진행 중인 게임 / 화면.
 * null 이면 게임 허브.
 */
type GameView =
  | null
  | { kind: 'solitaire-lobby' }
  | { kind: 'solitaire-play'; opts: GameStartOpts }
  | { kind: 'tetris' }
  | { kind: 'yutnori-lobby' }
  | { kind: 'yutnori-play'; roomCode: string; playerIdx: PlayerIdx; displayName: string };

const LS_THEME = 'solitaire-theme';
const LS_DESIGN = 'solitaire-card-design';

function AppContent() {
  const { user, loading } = useAuth();
  const [view, setView] = useState<View>('lobby');
  const [game, setGame] = useState<GameView>(null);
  const [themeId, setThemeId] = useState<string>(
    () => localStorage.getItem(LS_THEME) ?? DEFAULT_THEME_ID,
  );
  const [cardDesignId, setCardDesignId] = useState<string>(
    () => localStorage.getItem(LS_DESIGN) ?? DEFAULT_CARD_DESIGN_ID,
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeId);
    localStorage.setItem(LS_THEME, themeId);
  }, [themeId]);

  useEffect(() => {
    localStorage.setItem(LS_DESIGN, cardDesignId);
  }, [cardDesignId]);

  // 로그인 후 진행 중이던 윷놀이 방이 있으면 자동 재입장.
  // 방이 이미 사라졌으면 (서버 재시작 / 완주) localStorage 도 정리.
  useEffect(() => {
    if (!user) return;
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
  }, [user]);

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
    <AppShell
      active={view}
      onNavigate={setView}
      gameInProgress={!!game && view !== 'lobby'}
      onResumeGame={() => setView('lobby')}
    >
      {renderView()}
    </AppShell>
  );

  function renderView() {
    if (view === 'settings') {
      return (
        <SettingsPage
          themeId={themeId}
          onThemeChange={setThemeId}
          cardDesignId={cardDesignId}
          onCardDesignChange={setCardDesignId}
        />
      );
    }
    if (view === 'stats') return <StatsPage />;
    if (view === 'achievements') return <AchievementsPage />;

    // "게임" 탭 — 진행 중인 게임이 있으면 그 게임 화면, 아니면 허브 / 로비 라우팅
    if (!game) {
      return (
        <GameHub
          onPlaySolitaire={() => setGame({ kind: 'solitaire-lobby' })}
          onPlayTetris={() => setGame({ kind: 'tetris' })}
          onPlayYutnori={() => setGame({ kind: 'yutnori-lobby' })}
        />
      );
    }
    if (game.kind === 'solitaire-lobby') {
      return (
        <LobbyPage
          onStartGame={(opts) => setGame({ kind: 'solitaire-play', opts })}
          onBackToHub={() => setGame(null)}
        />
      );
    }
    if (game.kind === 'solitaire-play') {
      return (
        <GameBoard
          design={getCardDesign(cardDesignId)}
          startOpts={game.opts}
          onEndGame={() => setGame(null)}
        />
      );
    }
    if (game.kind === 'tetris') {
      return <TetrisGame onEndGame={() => setGame(null)} />;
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
          onLeave={() => setGame(null)}
        />
      );
    }
    return null;
  }
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
