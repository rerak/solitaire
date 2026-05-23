"""
윷놀이 게임 로직 — 던지기, 이동, 잡기/업기, 승리 판정.

서버 권한 모델: 클라이언트는 입력(throw 요청, move 요청)만 보내고
실제 결과는 서버가 계산한다. 던지기는 서버가 random — 치팅 방지.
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


def choose_bot_move(state: GameState) -> tuple[int, int] | None:
    """
    봇의 이동 선택 — 단순 휴리스틱.
    Returns (piece_id, throw_idx) or None if no valid move.

    우선순위:
      1) 잡기 가능한 이동 선택 (가장 큰 진척도)
      2) 완주 가능한 이동
      3) 보드 위 가장 뒤처진 말을 가장 멀리 보냄
      4) 출발선에서 새 말 출발 (사용 가능한 가장 큰 throw)
    """
    if state.phase != "move" or not state.pending_throws:
        return None
    cur = state.players[state.current_player]
    if not cur.is_bot:
        return None

    movable = [p for p in cur.pieces if not p.finished]
    if not movable:
        return None

    best: tuple[int, int] | None = None
    best_score = -10**9

    for ti, throw in enumerate(state.pending_throws):
        distance = THROW_DISTANCE[throw]
        for piece in movable:
            if distance < 0 and piece.position == board.START:
                continue  # 출발선 빽도 불가
            # 같은 출발선 말 여러 개를 한 번에 움직이지 않음 — 첫 번째만 후보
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

            # 점수 계산
            score = 0
            # 완주
            if end_pos == board.GOAL:
                score += 1000
            # 잡기 가능 여부
            if end_pos != board.GOAL:
                opponents_here = [p for p in _pieces_at(state, end_pos) if p.owner != cur.idx]
                if opponents_here:
                    score += 500 + 50 * len(opponents_here)
            # 진척도 — 보드 진행 정도 (단순화: 도착 칸 번호 작을수록 골에 가까움이 아니라
            # board 의 자체 거리 함수를 쓰는 게 더 정확하지만 여기선 휴리스틱이라 충분)
            # START 에서 출발한 경우엔 진행 보너스
            if piece.position == board.START:
                score += 30 + distance * 5
            else:
                # 보드 위 → 더 멀리 갈수록 좋음
                score += distance * 10
            # 작은 throw 부터 쓰는 게 유리한 경우가 많음 (큰 throw 는 잡기/완주에 사용)
            score -= ti  # tiebreak

            if score > best_score:
                best_score = score
                best = (piece.id, ti)

    return best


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
