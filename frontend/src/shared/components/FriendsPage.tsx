/**
 * 친구 페이지 — 즐겨찾기로 추가한 룸 목록 + 닉네임 검색.
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addFriend,
  fetchFriends,
  removeFriend,
  searchUsers,
  type Friend,
  type SearchHit,
} from '../api/friends';
import { PageHeader } from './PageHeader';
import { Skeleton } from './Skeleton';
import {
  HiOutlineHome,
  HiOutlineMagnifyingGlass,
  HiOutlineUserMinus,
  HiOutlineUserPlus,
} from 'react-icons/hi2';

type Props = {
  onVisitRoom: (roomCode: number) => void;
};

export function FriendsPage({ onVisitRoom }: Props) {
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const trimmed = query.trim();

  const { data: friends = [], isLoading } = useQuery({
    queryKey: ['friends'],
    queryFn: fetchFriends,
    staleTime: 30_000,
  });
  const remove = useMutation({
    mutationFn: (userId: number) => removeFriend(userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['friends'] }),
  });
  const add = useMutation({
    mutationFn: (userId: number) => addFriend(userId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['friends'] });
      qc.invalidateQueries({ queryKey: ['friends-search'] });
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
        <PageHeader eyebrow="친구" title="즐겨찾기한 룸" />

        <div
          className="ds-friend-search"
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
          <HiOutlineMagnifyingGlass
            size={16}
            style={{ color: 'var(--color-body-muted)', flexShrink: 0 }}
          />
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
                  onAdd={() => add.mutate(hit.user_id)}
                  onRemove={() => remove.mutate(hit.user_id)}
                  busy={add.isPending || remove.isPending}
                />
              ))}
            </div>
          </section>
        )}

        {/* 친구 목록 */}
        <section style={{ marginTop: 24 }}>
          <div className="ds-eyebrow" style={{ marginBottom: 8 }}>
            내 친구 {friends.length > 0 ? `(${friends.length})` : ''}
          </div>
          {isLoading && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <Skeleton width="100%" height={64} radius={10} />
              <Skeleton width="100%" height={64} radius={10} />
            </div>
          )}
          {!isLoading && friends.length === 0 && (
            <p className="ds-caption" style={{ opacity: 0.6 }}>
              아직 친구가 없습니다. 위에서 검색해 친구를 추가해 보세요!
            </p>
          )}
          <div className="ds-friends">
            {friends.map((f) => (
              <FriendCard
                key={f.user_id}
                friend={f}
                onVisit={() => onVisitRoom(f.user_id)}
                onRemove={() => remove.mutate(f.user_id)}
                removing={remove.isPending}
              />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function SearchResultCard({
  hit,
  onVisit,
  onAdd,
  onRemove,
  busy,
}: {
  hit: SearchHit;
  onVisit: () => void;
  onAdd: () => void;
  onRemove: () => void;
  busy: boolean;
}) {
  return (
    <div className="ds-friend-card">
      <div className="ds-friend-card__main">
        <div className="ds-friend-card__name">{hit.display_name}</div>
        <div className="ds-friend-card__meta">
          <span className="ds-friend-card__level">Lv {hit.level}</span>
          <span className="ds-friend-card__code">룸 코드 #{hit.user_id}</span>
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
        {hit.is_friend ? (
          <button
            type="button"
            className="ds-btn ds-btn--secondary"
            onClick={onRemove}
            disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <HiOutlineUserMinus size={14} /> 친구 해제
          </button>
        ) : (
          <button
            type="button"
            className="ds-btn ds-btn--primary"
            onClick={onAdd}
            disabled={busy}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <HiOutlineUserPlus size={14} /> 친구 추가
          </button>
        )}
      </div>
    </div>
  );
}

function FriendCard({
  friend,
  onVisit,
  onRemove,
  removing,
}: {
  friend: Friend;
  onVisit: () => void;
  onRemove: () => void;
  removing: boolean;
}) {
  return (
    <div className="ds-friend-card">
      <div className="ds-friend-card__main">
        <div className="ds-friend-card__name">{friend.display_name}</div>
        <div className="ds-friend-card__meta">
          <span className="ds-friend-card__level">Lv {friend.level}</span>
          <span className="ds-friend-card__code">룸 코드 #{friend.user_id}</span>
        </div>
      </div>
      <div className="ds-friend-card__actions">
        <button
          type="button"
          className="ds-btn ds-btn--primary"
          onClick={onVisit}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <HiOutlineHome size={14} /> 방문
        </button>
        <button
          type="button"
          className="ds-btn ds-btn--secondary"
          onClick={onRemove}
          disabled={removing}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
        >
          <HiOutlineUserMinus size={14} /> 해제
        </button>
      </div>
    </div>
  );
}
