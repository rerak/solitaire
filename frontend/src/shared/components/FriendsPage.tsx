/**
 * 친구 페이지 — 즐겨찾기로 추가한 룸 목록. 클릭해서 그 사람 방 방문.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchFriends, removeFriend, type Friend } from '../api/friends';
import { PageHeader } from './PageHeader';
import { HiOutlineHome, HiOutlineUserMinus } from 'react-icons/hi2';

type Props = {
  onVisitRoom: (roomCode: number) => void;
};

export function FriendsPage({ onVisitRoom }: Props) {
  const qc = useQueryClient();
  const { data: friends = [], isLoading } = useQuery({
    queryKey: ['friends'],
    queryFn: fetchFriends,
    staleTime: 30_000,
  });
  const remove = useMutation({
    mutationFn: (userId: number) => removeFriend(userId),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['friends'] }),
  });

  return (
    <div className="ds-page">
      <div className="ds-page__inner">
        <PageHeader eyebrow="친구" title="즐겨찾기한 룸" />
        {isLoading && <p className="ds-caption">불러오는 중…</p>}
        {!isLoading && friends.length === 0 && (
          <p className="ds-caption" style={{ opacity: 0.6, marginTop: 16 }}>
            아직 친구가 없습니다. MyRoom 에서 친구 방을 방문해 ⭐ 즐겨찾기를 눌러보세요.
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
