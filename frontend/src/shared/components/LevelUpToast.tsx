/**
 * 화면 우하단 토스트. AuthContext.lastReward 가 set 되면 잠깐 나타났다 사라짐.
 * leveled_up == true 면 "레벨업!" 강조, 아니면 XP 적립만 간단히 표시.
 */
import { useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';
import { playSfx } from '../fx/sound';

const SOURCE_LABEL: Record<string, string> = {
  'solitaire-win': '솔리테어 승리',
  'solitaire-daily-win': '오늘의 챌린지 클리어',
  'solitaire-loss': '솔리테어 플레이',
  'freecell-win': 'FreeCell 승리',
  'freecell-loss': 'FreeCell 플레이',
  'tetris-score': '테트리스 결과',
  'tetris-multi-win': '테트리스 대전 승리',
  'tetris-multi-loss': '테트리스 대전 패배',
  '2048-score': '2048 결과',
  'match3-score': '로얄 정원 결과',
  'minesweeper-win': '지뢰찾기 클리어',
  'minesweeper-loss': '지뢰찾기 플레이',
  'sudoku-win': '스도쿠 완성',
  'sudoku-loss': '스도쿠 플레이',
  'yutnori-win': '윷놀이 승리',
  'yutnori-loss': '윷놀이 플레이',
  'breakout-run': '벽돌깨기 결과',
};

export function LevelUpToast() {
  const { lastReward } = useAuth();
  useEffect(() => {
    if (lastReward?.leveled_up) playSfx('levelUp');
  }, [lastReward]);
  if (!lastReward) return null;
  const label = SOURCE_LABEL[lastReward.source] ?? '게임 완료';
  const isLevelUp = lastReward.leveled_up;
  return (
    <div className={`ds-xp-toast ${isLevelUp ? 'ds-xp-toast--levelup' : ''}`} role="status">
      {isLevelUp && <div className="ds-xp-toast__crown">⭐</div>}
      <div className="ds-xp-toast__body">
        {isLevelUp ? (
          <>
            <div className="ds-xp-toast__title">레벨 업!</div>
            <div className="ds-xp-toast__sub">
              Lv {lastReward.new_level} · +{lastReward.amount} XP — {label}
            </div>
          </>
        ) : (
          <>
            <div className="ds-xp-toast__title">+{lastReward.amount} XP</div>
            <div className="ds-xp-toast__sub">{label}</div>
          </>
        )}
      </div>
    </div>
  );
}
