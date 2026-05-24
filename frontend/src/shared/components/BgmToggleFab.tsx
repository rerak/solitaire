/**
 * 화면 어디서든 한 번 탭으로 BGM on/off 토글하는 floating 버튼.
 *
 * - 위치: 좌하단 (사이드바 위, 모바일 하단바 위로). safe-area 회피.
 * - 상태: localStorage 기반 (sound.ts 의 isBgmEnabled). 변경 시 즉시 반영.
 * - 켜질 때: 현재 페이지/게임에 맞는 BGM 재생. 꺼질 때: 즉시 stop.
 * - Settings 페이지에도 같은 토글이 있지만 한 번에 접근 가능하도록 글로벌 FAB 도 제공.
 */
import { useEffect, useState } from 'react';
import {
  isBgmEnabled,
  setBgmEnabled as setBgmEnabledLs,
  stopBgm,
  playBgm,
  type BgmTrack,
} from '../fx/sound';

/** 화면(URL) 으로 추정하는 현재 BGM 트랙 — Settings 와 동일한 'hub' fallback. */
function guessCurrentTrack(): BgmTrack {
  if (typeof window === 'undefined') return 'hub';
  const p = window.location.pathname.toLowerCase();
  // 페이지가 SPA 라 URL 만으로 판단은 부정확 — 'hub' 가 가장 무난한 기본.
  if (p.includes('tetris')) return 'tetris';
  if (p.includes('solitaire')) return 'solitaire';
  if (p.includes('myroom')) return 'myroom';
  return 'hub';
}

export function BgmToggleFab() {
  const [on, setOn] = useState<boolean>(() => isBgmEnabled());

  // 다른 곳 (Settings) 에서 토글되면 동기화 — storage 이벤트는 같은 탭에선 안 뜨므로
  // window focus 시 한 번 다시 읽음.
  useEffect(() => {
    function sync() {
      setOn(isBgmEnabled());
    }
    window.addEventListener('focus', sync);
    return () => window.removeEventListener('focus', sync);
  }, []);

  function toggle() {
    const next = !on;
    setBgmEnabledLs(next);
    setOn(next);
    if (next) {
      // 현재 페이지에 맞는 트랙 재생.
      playBgm(guessCurrentTrack());
    } else {
      stopBgm();
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="ds-bgm-fab"
      aria-label={on ? 'BGM 끄기' : 'BGM 켜기'}
      title={on ? 'BGM 끄기 (현재 켜짐)' : 'BGM 켜기 (현재 꺼짐)'}
    >
      <span aria-hidden style={{ fontSize: 18, lineHeight: 1 }}>
        {on ? '🔊' : '🔇'}
      </span>
    </button>
  );
}
