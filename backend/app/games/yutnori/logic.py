"""
윷놀이 — 2~4인 멀티 보드게임. 윷가락 4개 던지기 → 이동 → 잡기 / 업기 / 완주.

서버 권한 모델:
  - 모든 randomness (윷 결과) 와 게임 상태 mutation 은 서버에서만. 클라이언트는
    'throw 요청' / 'move(piece_id, throw_idx)' 만 보냄.
  - 치팅 방지: 클라이언트가 결과를 결정할 수 없으므로 화면을 조작해도 보드는 안 바뀜.
  - 게임 상태는 in-memory dict (room_code → GameState) + WebSocket broadcast.

핵심 규칙:
  - 윷 결과: 도(+1), 개(+2), 걸(+3), 윷(+4, 한 번 더), 모(+5, 한 번 더), 빽도(-1).
  - pending_throws 큐: 윷/모는 누적되며, 사용자가 어떤 throw 를 어떤 말에 적용할지 선택.
  - 잡기: 도착 칸에 상대 말이 있으면 → 그 말을 START 로 보내고 + 한 번 더 던질 권리.
  - 업기: 보드 위 같은 칸에 자기 말이 있으면 자동 stack — 다음 이동 시 함께 이동, 함께 잡힘.
    단 START(출발선) 의 말들은 stack 이 아니라 "대기 중인 개별 말" — 한 번에 하나만 출발.
  - 빽도: START 의 말엔 사용 불가 (음수 위치 방지).
  - 승리: 4개 말 모두 완주 (finished_count == 4) → phase=finished, winner 기록.

봇 휴리스틱 (choose_bot_move):
  - easy: 후보 균등 무작위.
  - normal: 잡기(+500) > 완주(+1000) > 진척도, 동률은 랜덤.
  - hard: normal + 위험 회피 (1~5칸 안 상대 → 감점) + 업기 보너스 + 상대 임박 시 완주 가중 +
    내가 뒤처지면 점수 ×1.15 공격 모드.

윷 확률 분포 (THROW_WEIGHTS):
  - 표준 이항분포 (도 25% / 개 37.5% / 걸 25% / 윷 6.25% / 모 6.25%) 에서 빽도 ~3% 를
    도 비중에서 떼어 추가 — 게임 다양성용 의도적 조정.

AFK 보호: 한 액션당 TURN_SECONDS(45s) 데드라인 → 초과 시 force_afk_skip 으로 자동 패스.
"""
from __future__ import annotations

import random
import secrets
import time

from . import board
from .types import (
    THROW_DISTANCE,
    GameState,
    Piece,
    Player,
    PlayerIdx,
    YutThrow,
    gives_extra_turn,
)

# 한 액션(던지기 또는 이동) 사이의 최대 허용 시간. 초과하면 AFK 패스.
TURN_SECONDS = 45.0


def _refresh_turn_deadline(state: GameState) -> None:
    """진행 중인 단계면 deadline 을 지금부터 TURN_SECONDS 뒤로, 아니면 None."""
    if state.phase in ("throw", "move"):
        state.turn_deadline_epoch = time.time() + TURN_SECONDS
    else:
        state.turn_deadline_epoch = None


# ---------- 게임 생성 ----------

def _generate_room_code() -> str:
    """사람이 입력하기 쉬운 4자 영문 대문자 코드 (헷갈리는 글자 제외)."""
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # I, O, 0, 1 제거
    return "".join(secrets.choice(alphabet) for _ in range(4))


def new_room(host_name: str, max_players: int = 2) -> GameState:
    """호스트가 만든 새 방. 추가 플레이어를 기다리는 상태."""
    if max_players < 2 or max_players > 4:
        max_players = 2
    code = _generate_room_code()
    host = Player(
        idx=0,
        name=host_name or "Player 1",
        pieces=[Piece(id=i, owner=0, position=board.START) for i in range(4)],
    )
    return GameState(
        room_code=code,
        players=[host],
        max_players=max_players,
        current_player=0,
        phase="waiting",
    )


def add_guest(state: GameState, guest_name: str) -> int | None:
    """
    게스트 참가. 자리가 차면 게임 시작 (phase=throw).
    반환: 부여된 player_idx (0..max-1) 또는 None (자리 없음).
    """
    if len(state.players) >= state.max_players:
        return None
    idx = len(state.players)
    guest = Player(
        idx=idx,
        name=guest_name or f"Player {idx + 1}",
        pieces=[Piece(id=i, owner=idx, position=board.START) for i in range(4)],
    )
    state.players.append(guest)
    # 모든 자리가 차면 게임 시작
    if len(state.players) == state.max_players:
        state.phase = "throw"
        _refresh_turn_deadline(state)
    return idx


def add_bot(state: GameState, bot_name: str = "🤖 봇") -> int | None:
    """AI 봇을 게임에 참가시킴. add_guest 와 같지만 is_bot=True."""
    if len(state.players) >= state.max_players:
        return None
    idx = len(state.players)
    bot = Player(
        idx=idx,
        name=bot_name,
        pieces=[Piece(id=i, owner=idx, position=board.START) for i in range(4)],
        is_bot=True,
    )
    state.players.append(bot)
    if len(state.players) == state.max_players:
        state.phase = "throw"
        _refresh_turn_deadline(state)
    return idx


def choose_bot_move(
    state: GameState,
    difficulty: str = "normal",
) -> tuple[int, int] | None:
    """
    봇의 이동 선택. difficulty 별 휴리스틱:
      - easy: 진짜 무작위 — 유효 후보 중 1개 균등 선택 (가끔 좋은 수도 가능하지만 사람 같이 실수도 함)
      - normal: 잡기 우선 + 진척도 (균형형)
      - hard: normal + 위험 회피 + 업기 + 완주 임박 우대 + 상대 진척 견제 — 까다로움

    Returns (piece_id, throw_idx) or None if no valid move.
    """
    import random
    if state.phase != "move" or not state.pending_throws:
        return None
    cur = state.players[state.current_player]
    if not cur.is_bot:
        return None

    movable = [p for p in cur.pieces if not p.finished]
    if not movable:
        return None

    # hard 용 — 모든 상대 말 중 가장 골인에 가까운 (작은) 잔여거리.
    opp_min_dist_to_goal = _opponent_closest_to_goal(state, cur.idx)
    # hard 용 — 내 말 평균 진척
    my_avg_progress = _avg_progress(cur.pieces)

    candidates: list[tuple[int, int, int]] = []  # (score, piece_id, throw_idx)

    for ti, throw in enumerate(state.pending_throws):
        distance = THROW_DISTANCE[throw]
        for piece in movable:
            if distance < 0 and piece.position == board.START:
                continue
            if piece.position == board.START:
                first_at_start = next(
                    (p for p in cur.pieces if not p.finished and p.position == board.START),
                    None,
                )
                if piece is not first_at_start:
                    continue
            try:
                path = board.compute_path(piece.position, distance)
            except Exception:
                continue
            end_pos = path[-1]
            if distance < 0 and end_pos == piece.position:
                continue

            score = 0
            # 완주
            if end_pos == board.GOAL:
                score += 1000
                # hard: 후반에 완주는 더 가치 있음 (내 평균 진척 + 상대 임박일수록)
                if difficulty == "hard":
                    score += 200 * (1 if opp_min_dist_to_goal <= 8 else 0)
            # 잡기 가능 여부
            opponents_here: list[Piece] = []
            if end_pos != board.GOAL:
                opponents_here = [p for p in _pieces_at(state, end_pos) if p.owner != cur.idx]
                if opponents_here:
                    score += 500 + 50 * len(opponents_here)
                    # hard: 잡힌 상대가 멀리 가있던 말이면 추가 보너스 (큰 손실 입힘)
                    if difficulty == "hard":
                        for opp in opponents_here:
                            score += min(80, opp.position * 3)
            if piece.position == board.START:
                score += 30 + distance * 5
            else:
                score += distance * 10
            # hard: 잡힐 위치로 이동하는 건 회피 (상대 말이 1-5 칸 떨어진 곳에 있으면 감점)
            if difficulty == "hard" and end_pos != board.GOAL:
                risk = 0
                for opp_piece in (p for p in _other_pieces(state, cur.idx) if not p.finished and p.position != board.START):
                    # 상대가 1-5 칸 안에 우리 도착 지점에 도달 가능한지 — 단순화: 거리 차로 추정
                    diff = abs(opp_piece.position - end_pos)
                    if 1 <= diff <= 5:
                        risk += 1
                if risk > 0:
                    # 잡힐 위험 — 업혀있는 친구 수만큼 손실 배수
                    friends_with_me = sum(
                        1 for f in cur.pieces
                        if f is not piece and not f.finished and f.position == piece.position
                    )
                    score -= 80 + 60 * friends_with_me + 25 * (risk - 1)
            # hard: 같은 색 말이 같은 위치에 있으면 stack 보너스 (업기)
            if difficulty == "hard" and end_pos != board.GOAL and end_pos != board.START:
                friend_here = [p for p in _pieces_at(state, end_pos) if p.owner == cur.idx and p is not piece]
                if friend_here:
                    score += 60 + 20 * len(friend_here)
            # hard: 내가 뒤처지면 (avg_progress 낮으면) 공격적으로 — 진척 가중치 +30%
            if difficulty == "hard" and my_avg_progress < 15:
                score = int(score * 1.15)
            score -= ti

            candidates.append((score, piece.id, ti))

    if not candidates:
        return None

    if difficulty == "easy":
        # 진짜 무작위 — 균등 1개 선택
        c = random.choice(candidates)
        return (c[1], c[2])

    # normal / hard: 점수 최대 (최고 점수 동률은 무작위로 깨기)
    candidates.sort(key=lambda c: -c[0])
    best_score = candidates[0][0]
    top = [c for c in candidates if c[0] == best_score]
    c = random.choice(top)
    return (c[1], c[2])


def _opponent_closest_to_goal(state: GameState, my_idx: int) -> int:
    """상대 말 중 골인까지 잔여 거리가 가장 짧은 값. 없으면 큰 값."""
    best = 99
    for p in state.players:
        if p.idx == my_idx:
            continue
        for pc in p.pieces:
            if pc.finished:
                continue
            if pc.position == board.START:
                continue
            d = max(0, board.GOAL - pc.position)
            if d < best:
                best = d
    return best


def _avg_progress(pieces) -> float:
    """내 말의 평균 진척 — 완주한 말은 board.GOAL 로 카운트."""
    if not pieces:
        return 0.0
    total = 0.0
    for p in pieces:
        total += float(board.GOAL if p.finished else max(0, p.position))
    return total / len(pieces)


def _other_pieces(state: GameState, my_idx: int):
    """내 말이 아닌 모든 말 — hard 봇용."""
    for p in state.players:
        if p.idx == my_idx:
            continue
        yield from p.pieces


def reset_game(state: GameState) -> None:
    """
    같은 방, 같은 플레이어로 새 게임 시작 (재대국).
    승자/이름은 유지, 말/턴/페이즈만 초기 상태로.
    rematch_votes 도 비움.
    """
    for player in state.players:
        player.pieces = [Piece(id=i, owner=player.idx, position=board.START) for i in range(4)]
        player.finished_count = 0
    state.current_player = 0
    state.phase = "throw"
    state.pending_throws.clear()
    state.last_throw = None
    state.winner = None
    state.rematch_votes.clear()
    state.stats_recorded = False
    _refresh_turn_deadline(state)


def vote_rematch(state: GameState, player_idx: PlayerIdx) -> bool:
    """
    재대국 동의 투표. 모든 플레이어가 동의하면 reset_game 을 호출하고 True 반환.
    """
    if state.phase != "finished":
        return False
    state.rematch_votes.add(player_idx)
    if len(state.rematch_votes) >= len(state.players):
        reset_game(state)
        return True
    return False


# ---------- 윷 던지기 ----------

# 윷가락 4개 던지기 표준 확률 (이항 분포):
#   도(1): 25%    - 평1면
#   개(2): 37.5%  - 평2면
#   걸(3): 25%    - 평3면
#   윷(4): 6.25%  - 평4면
#   모(0): 6.25%  - 평0면
# 빽도는 윷가락 1개에 표식이 있어 도(1) 결과 중 일부가 빽도가 된다.
# 여기서는 표식 윷가락이 단독으로 위로 올라온 도(약 6.25%) 의 약 1/2 인 ~3% 로
# 백도로 변환 — 게임 다양성을 위해 의도적으로 조금 높임.
THROW_WEIGHTS: list[tuple[YutThrow, float]] = [
    (YutThrow.DO, 0.22),       # 도 - 표식 윷이 안 올라온 경우만
    (YutThrow.GAE, 0.375),     # 개
    (YutThrow.GEOL, 0.25),     # 걸
    (YutThrow.YUT, 0.0625),    # 윷
    (YutThrow.MO, 0.0625),     # 모
    (YutThrow.BACK_DO, 0.03),  # 빽도 - 표식 윷 단독 표면
]


def throw_yut(rng: random.Random | None = None) -> YutThrow:
    """무작위 윷 던지기."""
    r = rng or random
    return r.choices(
        [t for t, _ in THROW_WEIGHTS],
        weights=[w for _, w in THROW_WEIGHTS],
    )[0]


def perform_throw(state: GameState, rng: random.Random | None = None) -> YutThrow:
    """
    현재 플레이어의 턴에서 윷 한 번 던지기.
    결과를 pending_throws 에 추가.
    윷/모 가 나오면 phase 는 그대로 throw (한 번 더).
    그 외엔 phase 를 move 로 — pending_throws 를 모두 소진해야 다음 턴.
    """
    if state.phase not in ("throw",):
        raise ValueError("지금은 던질 수 없는 단계입니다.")
    result = throw_yut(rng)
    state.last_throw = result
    state.pending_throws.append(result)
    if not gives_extra_turn(result):
        state.phase = "move"
    _refresh_turn_deadline(state)
    return result


# ---------- 말 이동 ----------

def list_movable_pieces(state: GameState, distance: int) -> list[Piece]:
    """현재 플레이어의 말 중 distance 만큼 이동 가능한 것들."""
    p = state.players[state.current_player]
    result = []
    for piece in p.pieces:
        if piece.finished:
            continue
        # 빽도(-1)는 START 위치에 있는 말엔 사용 불가
        if distance < 0 and piece.position == board.START:
            continue
        result.append(piece)
    return result


def has_any_valid_move(state: GameState) -> bool:
    """
    현재 플레이어가 pending_throws 중 하나라도 사용해 어떤 말이라도 이동할 수
    있는지. 모두 빽도인데 보드에 말이 없는 경우 등에서 False — 이때 클라이언트는
    "이동 불가 → 턴 넘기기" 안내를 띄울 수 있다.
    """
    if not state.pending_throws:
        return True
    for throw in state.pending_throws:
        distance = THROW_DISTANCE[throw]
        if list_movable_pieces(state, distance):
            return True
    return False


def _pieces_at(state: GameState, pos: int) -> list[Piece]:
    """해당 위치에 있는 모든 (완주 안 한) 말."""
    if pos == board.GOAL:
        return []
    out = []
    for pl in state.players:
        for pc in pl.pieces:
            if not pc.finished and pc.position == pos:
                out.append(pc)
    return out


def move_piece(
    state: GameState,
    piece_id: int,
    throw_idx: int,
) -> tuple[bool, str]:
    """
    현재 플레이어의 piece_id 말을 pending_throws[throw_idx] 만큼 이동.

    Returns:
        (captured, message)
        captured=True 면 잡기 발생 (한 번 더 던질 권리).
    """
    if state.phase != "move":
        return False, "지금은 이동할 수 없는 단계입니다."
    if throw_idx < 0 or throw_idx >= len(state.pending_throws):
        return False, "잘못된 throw 선택입니다."

    cur_player = state.players[state.current_player]
    piece = next((p for p in cur_player.pieces if p.id == piece_id), None)
    if piece is None or piece.finished:
        return False, "이동할 수 없는 말입니다."

    throw = state.pending_throws[throw_idx]
    distance = THROW_DISTANCE[throw]
    if distance < 0 and piece.position == board.START:
        return False, "출발선에 있는 말은 빽도를 쓸 수 없습니다."

    # 업기 규칙 — 출발선(START)에 있는 말들은 stack 이 아니라 "대기 중인 개별 말"
    # 이므로 한 번에 하나만 출발. 보드 위(START 외)에서 같은 칸에 자기 말이
    # 모여 있으면 이미 업힌 stack 으로 함께 이동.
    if piece.position == board.START:
        moving = [piece]
    else:
        moving = [
            p
            for p in cur_player.pieces
            if p.position == piece.position and not p.finished
        ]

    # 경로 계산 (start 는 piece.position)
    path = board.compute_path(piece.position, distance)
    end_pos = path[-1]

    # 빽도로 더 갈 곳이 없어 출발 대기 상태로 되돌아간 경우는 무효 처리
    # (예: 21 에서 빽도 → 5(외곽) 가 아닌 출발선 진입을 막음. 현재 prev 테이블
    # 상 보드를 벗어나지는 않지만, 방어적으로 체크.)
    if distance < 0 and end_pos == piece.position:
        return False, "이 위치에서 빽도를 쓸 수 없습니다."

    # 잡기 검사: 도착 지점에 상대 말이 있으면 다 잡아서 START 로 보냄
    captured = False
    if end_pos != board.GOAL:
        opponents_here = [p for p in _pieces_at(state, end_pos) if p.owner != cur_player.idx]
        if opponents_here:
            captured = True
            for op in opponents_here:
                op.position = board.START

    # 이동 적용 (업힌 말 모두)
    for m in moving:
        if end_pos == board.GOAL:
            m.position = board.GOAL
            m.finished = True
            cur_player.finished_count += 1
        else:
            m.position = end_pos

    # 사용한 throw 제거
    state.pending_throws.pop(throw_idx)

    # 승리 판정
    if cur_player.finished_count >= 4:
        state.winner = cur_player.idx
        state.phase = "finished"
        _refresh_turn_deadline(state)
        return captured, "승리!"

    # 잡으면 한 번 더 던질 권리
    if captured:
        state.phase = "throw"
        _refresh_turn_deadline(state)
        return captured, "상대 말을 잡았습니다. 한 번 더 던지세요."

    # 아직 사용 안 한 throw 가 남았으면 계속 move 단계
    if state.pending_throws:
        _refresh_turn_deadline(state)
        return False, "추가 이동을 진행하세요."

    # throw 다 썼으면 다음 플레이어
    state.current_player = (state.current_player + 1) % len(state.players)
    state.phase = "throw"
    state.last_throw = None
    _refresh_turn_deadline(state)
    return False, "다음 플레이어 차례."


def end_turn_skip(state: GameState) -> None:
    """
    이동 가능한 말이 하나도 없을 때(예: 빽도 + 모든 말이 출발선) 사용자가
    수동으로 throw 를 버리고 턴 넘기기.
    """
    if state.phase != "move":
        return
    state.pending_throws.clear()
    state.current_player = (state.current_player + 1) % len(state.players)
    state.phase = "throw"
    state.last_throw = None
    _refresh_turn_deadline(state)


def force_afk_skip(state: GameState) -> PlayerIdx | None:
    """
    현재 플레이어가 시간 안에 액션하지 않았을 때 자동 패스.
    pending_throws 를 버리고 다음 플레이어로 넘김.
    Returns: AFK 로 패스당한 player_idx (호출자가 알림 메시지에 사용).
             게임이 진행 중이 아니면 None.
    """
    if state.phase not in ("throw", "move"):
        return None
    afk_idx = state.current_player
    state.pending_throws.clear()
    state.current_player = (state.current_player + 1) % len(state.players)
    state.phase = "throw"
    state.last_throw = None
    _refresh_turn_deadline(state)
    return afk_idx
