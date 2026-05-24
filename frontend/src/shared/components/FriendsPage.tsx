/**
 * 친구 페이지 — 검색 + 친구 목록 + 받은/보낸 요청.
 *
 * 양방향 mutual 시스템: 친구 추가는 요청 → 상대 수락 → 친구 성립.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  acceptFriendRequest,
  cancelFriendRequest,
  fetchFriends,
  fetchIncomingRequests,
  fetchOutgoingRequests,
  rejectFriendRequest,
  removeFriend,
  searchUsers,
  sendFriendRequest,
  type Friend,
  type FriendRequestPublic,
  type SearchHit,
} from '../api/friends';
import { inviteFriendToTetris } from '../../games/tetris/multi';
import { PageHeader } from './PageHeader';
import { Skeleton } from './Skeleton';
import {
  HiOutlineHome,
  HiOutlineMagnifyingGlass,
  HiOutlineUserMinus,
  HiOutlineUserPlus,
  HiOutlineClock,
  HiOutlineCheck,
  HiOutlineXMark,
  HiOutlinePuzzlePiece,
} from 'react-icons/hi2';

type Props = {
  onVisitRoom: (roomCode: number) => void;
  /** 친구 초대 수락 후 곧바로 멀티 방으로 진입. */
  onJoinTetrisRoom?: (code: string, seed: number, yourIdx: number) => void;
};

type Tab = 'friends' | 'incoming' | 'outgoing';

export function FriendsPage({ onVisitRoom, onJoinTetrisRoom }: Props) {
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('friends');
  const trimmed = query.trim();

  const { data: friends = [], isLoading: friendsLoading } = useQuery({
    queryKey: ['friends'],
    queryFn: fetchFriends,
    staleTime: 30_000,
  });
  const { data: incoming = [], isLoading: incomingLoading } = useQuery({
    queryKey: ['friend-requests-incoming'],
    queryFn: fetchIncomingRequests,
    staleTime: 30_000,
  });
  const { data: outgoing = [], isLoading: outgoingLoading } = useQuery({
    queryKey: ['friend-requests-outgoing'],
    queryFn: fetchOutgoingRequests,
    staleTime: 30_000,
  });

  function invalidateAll() {
    qc.invalidateQueries({ queryKey: ['friends'] });
    qc.invalidateQueries({ queryKey: ['friends-search'] });
    qc.invalidateQueries({ queryKey: ['friend-requests-incoming'] });
    qc.invalidateQueries({ queryKey: ['friend-requests-outgoing'] });
    qc.invalidateQueries({ queryKey: ['notifications-unread'] });
  }

  const sendReq = useMutation({
    mutationFn: (userId: number) => sendFriendRequest(userId),
    onSuccess: invalidateAll,
  });
  const remove = useMutation({
    mutationFn: (userId: number) => removeFriend(userId),
    onSuccess: invalidateAll,
  });
  const accept = useMutation({
    mutationFn: (requestId: number) => acceptFriendRequest(requestId),
    onSuccess: invalidateAll,
  });
  const reject = useMutation({
    mutationFn: (requestId: number) => rejectFriendRequest(requestId),
    onSuccess: invalidateAll,
  });
  const cancel = useMutation({
    mutationFn: (requestId: number) => cancelFriendRequest(requestId),
    onSuccess: invalidateAll,
  });
  const invite = useMutation({
    mutationFn: (friendId: number) => inviteFriendToTetris(friendId),
    onSuccess: (res) => {
      // 호스트는 자동으로 방에 입장 (your_idx=0).
      onJoinTetrisRoom?.(res.code, res.seed, 0);
    },
  });

  const { data: searchResults = [], isFetching: searching } = useQuery({
    queryKey: ['friends-search', trimmed],
    queryFn: () => searchUsers(trimmed),
    enabled: trimmed.length >= 1,
    staleTime: 15_000,
  });

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="친구" title="친구와 함께 플레이" />

        {/* 검색 */}
        <div
          style={{
            marginTop: 16,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'var(--color-surface)',
            border: '1px solid var(--color-hairline)',
            borderRadius: 10,
            padding: '6px 12px',
          }}
        >
          <HiOutlineMagnifyingGlass size={16} style={{ color: 'var(--color-body-muted)', flexShrink: 0 }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="닉네임 · 이메일 앞부분 · 룸 코드로 검색"
            maxLength={40}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--color-ink-on-canvas)',
              fontSize: 14,
              padding: '6px 0',
            }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="ds-eyebrow"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--color-body-muted)',
                cursor: 'pointer',
                fontSize: 12,
              }}
            >
              지우기
            </button>
          )}
        </div>

        {/* 검색 결과 */}
        {trimmed.length >= 1 && (
          <section style={{ marginTop: 16 }}>
            <div className="ds-eyebrow" style={{ marginBottom: 8 }}>
              검색 결과 — "{trimmed}"
            </div>
            {searching && <Skeleton width="100%" height={60} radius={10} />}
            {!searching && searchResults.length === 0 && (
              <p className="ds-caption" style={{ opacity: 0.6 }}>
                일치하는 사용자가 없습니다.
              </p>
            )}
            <div className="ds-friends">
              {searchResults.map((hit) => (
                <SearchResultCard
                  key={hit.user_id}
                  hit={hit}
                  onVisit={() => onVisitRoom(hit.user_id)}
                  onSendRequest={() => sendReq.mutate(hit.user_id)}
                  onRemove={() => remove.mutate(hit.user_id)}
                  onAcceptIncoming={() => {
                    // 검색 결과 상에서는 request_id 를 모름 — incoming 목록에서 찾아 수락.
                    const req = incoming.find((r) => r.from_user_id === hit.user_id);
                    if (req) accept.mutate(req.id);
                  }}
                  onCancelOutgoing={() => {
                    const req = outgoing.find((r) => r.to_user_id === hit.user_id);
                    if (req) cancel.mutate(req.id);
                  }}
                  busy={sendReq.isPending || remove.isPending || accept.isPending || cancel.isPending}
                />
              ))}
            </div>
          </section>
        )}

        {/* 탭 */}
        <div
          style={{
            display: 'flex',
            gap: 6,
            flexWrap: 'wrap',
            marginTop: 24,
            marginBottom: 12,
          }}
        >
          <TabPill
            label={`친구 ${friends.length > 0 ? `(${friends.length})` : ''}`}
            active={tab === 'friends'}
            onClick={() => setTab('friends')}
          />
          <TabPill
            label={`받은 요청 ${incoming.length > 0 ? `(${incoming.length})` : ''}`}
            active={tab === 'incoming'}
            onClick={() => setTab('incoming')}
            highlight={incoming.length > 0}
          />
          <TabPill
            label={`보낸 요청 ${outgoing.length > 0 ? `(${outgoing.length})` : ''}`}
            active={tab === 'outgoing'}
            onClick={() => setTab('outgoing')}
          />
        </div>

        {/* 탭 내용 */}
        {tab === 'friends' && (
          <FriendsList
            friends={friends}
            isLoading={friendsLoading}
            onVisit={onVisitRoom}
            onRemove={(id) => remove.mutate(id)}
            removing={remove.isPending}
            onInvite={onJoinTetrisRoom ? (id) => invite.mutate(id) : undefined}
            invitingId={invite.isPending ? (invite.variables as number | undefined) : undefined}
          />
        )}
        {tab === 'incoming' && (
          <IncomingList
            items={incoming}
            isLoading={incomingLoading}
            onAccept={(id) => accept.mutate(id)}
            onReject={(id) => reject.mutate(id)}
            busy={accept.isPending || reject.isPending}
          />
        )}
        {tab === 'outgoing' && (
          <OutgoingList
            items={outgoing}
            isLoading={outgoingLoading}
            onCancel={(id) => cancel.mutate(id)}
            busy={cancel.isPending}
          />
        )}
      </div>
    </div>
  );
}

function TabPill({
  label,
  active,
  onClick,
  highlight,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  highlight?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        padding: '6px 14px',
        background: active ? 'var(--color-primary)' : 'var(--color-canvas-elevated)',
        color: active ? '#fff' : 'var(--color-ink-on-canvas)',
        border: `1px solid ${active ? 'var(--color-primary)' : 'var(--color-hairline)'}`,
        borderRadius: 999,
        cursor: 'pointer',
        fontSize: 13,
        fontWeight: 600,
        whiteSpace: 'nowrap',
        boxShadow: !active && highlight ? '0 0 0 2px color-mix(in srgb, var(--color-primary) 35%, transparent)' : undefined,
      }}
    >
      {label}
    </button>
  );
}

// === Sub-components ===

function FriendsList({
  friends,
  isLoading,
  onVisit,
  onRemove,
  removing,
  onInvite,
  invitingId,
}: {
  friends: Friend[];
  isLoading: boolean;
  onVisit: (id: number) => void;
  onRemove: (id: number) => void;
  removing: boolean;
  onInvite?: (id: number) => void;
  invitingId?: number;
}) {
  if (isLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Skeleton width="100%" height={64} radius={10} />
        <Skeleton width="100%" height={64} radius={10} />
      </div>
    );
  }
  if (friends.length === 0) {
    return (
      <p className="ds-caption" style={{ opacity: 0.6 }}>
        아직 친구가 없습니다. 위에서 검색해 친구 요청을 보내보세요!
      </p>
    );
  }
  return (
    <div className="ds-friends">
      {friends.map((f) => (
        <div key={f.user_id} className="ds-friend-card">
          <div className="ds-friend-card__main">
            <div className="ds-friend-card__name">{f.display_name}</div>
            <div className="ds-friend-card__meta">
              <span className="ds-friend-card__level">Lv {f.level}</span>
              <span className="ds-friend-card__code">룸 코드 #{f.user_id}</span>
            </div>
          </div>
          <div className="ds-friend-card__actions">
            <button
              type="button"
              className="ds-btn ds-btn--primary"
              onClick={() => onVisit(f.user_id)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <HiOutlineHome size={14} /> 방문
            </button>
            {onInvite && (
              <button
                type="button"
                className="ds-btn ds-btn--primary"
                onClick={() => onInvite(f.user_id)}
                disabled={invitingId === f.user_id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'linear-gradient(135deg, #7c3aed, #ec4899)',
                  borderColor: 'transparent',
                  color: '#fff',
                }}
                title="테트리스 1:1 대전에 친구를 초대합니다"
              >
                <HiOutlinePuzzlePiece size={14} /> {invitingId === f.user_id ? '초대 중…' : '테트리스 초대'}
              </button>
            )}
            <button
              type="button"
              className="ds-btn ds-btn--secondary"
              onClick={() => onRemove(f.user_id)}
              disabled={removing}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <HiOutlineUserMinus size={14} /> 해제
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function IncomingList({
  items,
  isLoading,
  onAccept,
  onReject,
  busy,
}: {
  items: FriendRequestPublic[];
  isLoading: boolean;
  onAccept: (id: number) => void;
  onReject: (id: number) => void;
  busy: boolean;
}) {
  if (isLoading) return <Skeleton width="100%" height={64} radius={10} />;
  if (items.length === 0) {
    return (
      <p className="ds-caption" style={{ opacity: 0.6 }}>
        받은 친구 요청이 없습니다.
      </p>
    );
  }
  return (
    <div className="ds-friends">
      {items.map((req) => (
        <div key={req.id} className="ds-friend-card">
          <div className="ds-friend-card__main">
            <div className="ds-friend-card__name">{req.from_display_name}</div>
            <div className="ds-friend-card__meta">
              <span className="ds-friend-card__level">Lv {req.from_level}</span>
              <span className="ds-friend-card__code">룸 코드 #{req.from_user_id}</span>
            </div>
          </div>
          <div className="ds-friend-card__actions">
            <button
              type="button"
              className="ds-btn ds-btn--primary"
              onClick={() => onAccept(req.id)}
              disabled={busy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <HiOutlineCheck size={14} /> 수락
            </button>
            <button
              type="button"
              className="ds-btn ds-btn--secondary"
              onClick={() => onReject(req.id)}
              disabled={busy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <HiOutlineXMark size={14} /> 거절
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function OutgoingList({
  items,
  isLoading,
  onCancel,
  busy,
}: {
  items: FriendRequestPublic[];
  isLoading: boolean;
  onCancel: (id: number) => void;
  busy: boolean;
}) {
  if (isLoading) return <Skeleton width="100%" height={64} radius={10} />;
  if (items.length === 0) {
    return (
      <p className="ds-caption" style={{ opacity: 0.6 }}>
        보낸 친구 요청이 없습니다.
      </p>
    );
  }
  return (
    <div className="ds-friends">
      {items.map((req) => (
        <div key={req.id} className="ds-friend-card">
          <div className="ds-friend-card__main">
            <div className="ds-friend-card__name">{req.to_display_name}</div>
            <div className="ds-friend-card__meta">
              <span className="ds-friend-card__level">Lv {req.to_level}</span>
              <span className="ds-friend-card__code">룸 코드 #{req.to_user_id}</span>
              <span style={{ color: 'var(--color-body-muted)', fontSize: 12 }}>
                <HiOutlineClock size={12} style={{ display: 'inline', marginRight: 2 }} />
                대기 중
              </span>
            </div>
          </div>
          <div className="ds-friend-card__actions">
            <button
              type="button"
              className="ds-btn ds-btn--secondary"
              onClick={() => onCancel(req.id)}
              disabled={busy}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <HiOutlineXMark size={14} /> 취소
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function SearchResultCard({
  hit,
  onVisit,
  onSendRequest,
  onRemove,
  onAcceptIncoming,
  onCancelOutgoing,
  busy,
}: {
  hit: SearchHit;
  onVisit: () => void;
  onSendRequest: () => void;
  onRemove: () => void;
  onAcceptIncoming: () => void;
  onCancelOutgoing: () => void;
  busy: boolean;
}) {
  return (
    <div className="ds-friend-card">
      <div className="ds-friend-card__main">
        <div className="ds-friend-card__name">{hit.display_name}</div>
        <div className="ds-friend-card__meta">
          <span className="ds-friend-card__level">Lv {hit.level}</span>
          <span className="ds-friend-card__code">룸 코드 #{hit.user_id}</span>
          {hit.relationship === 'outgoing_pending' && (
            <span style={{ color: 'var(--color-body-muted)', fontSize: 12 }}>
              <HiOutlineClock size={12} style={{ display: 'inline', marginRight: 2 }} />
              요청 대기 중
            </span>
          )}
          {hit.relationship === 'incoming_pending' && (
            <span style={{ color: 'var(--color-primary)', fontSize: 12, fontWeight: 600 }}>
              친구 요청을 받음
            </span>
          )}
        </div>
      </div>
      <div className="ds-friend-card__actions">
        <button
          type="button"
          className="ds-btn ds-btn--ghost-light"
          onClick={onVisit}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <HiOutlineHome size={14} /> 방문
        </button>
        {hit.relationship === 'friend' && (
          <button
            type="button"
            className="ds-btn ds-btn--secondary"
            onClick={onRemove}
            disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <HiOutlineUserMinus size={14} /> 친구 해제
          </button>
        )}
        {hit.relationship === 'outgoing_pending' && (
          <button
            type="button"
            className="ds-btn ds-btn--secondary"
            onClick={onCancelOutgoing}
            disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <HiOutlineXMark size={14} /> 요청 취소
          </button>
        )}
        {hit.relationship === 'incoming_pending' && (
          <button
            type="button"
            className="ds-btn ds-btn--primary"
            onClick={onAcceptIncoming}
            disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <HiOutlineCheck size={14} /> 수락
          </button>
        )}
        {hit.relationship === 'none' && (
          <button
            type="button"
            className="ds-btn ds-btn--primary"
            onClick={onSendRequest}
            disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <HiOutlineUserPlus size={14} /> 친구 요청
          </button>
        )}
      </div>
    </div>
  );
}
