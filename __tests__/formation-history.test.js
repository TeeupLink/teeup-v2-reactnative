import { act, renderHook, waitFor } from '@testing-library/react-native';

import { createSaveHistoryHandler } from '@/lib/handler/meetings';
import {
  FORMATION_HISTORY_LIMIT,
  formatHistoryTime,
  normalizeFormationHistory,
  useFormationHistory,
} from '@/lib/util/formationHistory';

const TEAMS = [[{ id: 1 }, { id: 2 }], [{ id: 3 }]];

function fakeApi(initial = []) {
  let nextId = 100;
  return {
    fetchFormationHistory: jest.fn(async () => initial),
    createFormationHistory: jest.fn(async (meetingId, { teams }) => ({
      id: (nextId += 1),
      meeting_id: meetingId,
      title: '편성 9',
      teams,
      created_at: '2026-12-05T16:03:12',
    })),
  };
}

describe('팀 편성 히스토리 (사용설명서: 나중에 다시 본다, 서버 저장)', () => {
  it('서버 시각을 기기 시간대와 무관하게 그대로 보여준다', () => {
    expect(formatHistoryTime('2026-12-05T16:03:12')).toBe('2026.12.05 16:03');
    expect(formatHistoryTime(null)).toBe('-');
  });

  it('편성안이 없는 항목은 버리고 최대 개수까지만 남긴다', () => {
    const many = Array.from({ length: FORMATION_HISTORY_LIMIT + 3 }, (_, i) => ({ id: i, teams: TEAMS }));
    expect(normalizeFormationHistory([...many, { id: 'x' }])).toHaveLength(FORMATION_HISTORY_LIMIT);
    expect(normalizeFormationHistory(null)).toEqual([]);
  });

  it('화면을 열면 서버에서 불러온다', async () => {
    const api = fakeApi([{ id: 1, title: '편성 1', teams: TEAMS, created_at: '2026-12-05T09:00:00' }]);
    const { result } = renderHook(() => useFormationHistory(42, { api }));
    await waitFor(() => expect(result.current.history).toHaveLength(1));
    expect(api.fetchFormationHistory).toHaveBeenCalledWith(42);
    expect(result.current.history[0].created_at).toBe('2026.12.05 09:00');
  });

  it('권한이 없으면 서버를 부르지 않는다', async () => {
    const api = fakeApi();
    const { result } = renderHook(() => useFormationHistory(42, { enabled: false, api }));
    await act(async () => {});
    expect(api.fetchFormationHistory).not.toHaveBeenCalled();
    expect(result.current.history).toEqual([]);
  });

  it('저장하면 서버에 보내고 목록 맨 앞에 붙인다', async () => {
    const api = fakeApi([{ id: 1, title: '편성 1', teams: TEAMS }]);
    const { result } = renderHook(() => useFormationHistory(42, { api }));
    await waitFor(() => expect(result.current.history).toHaveLength(1));
    await act(async () => {
      await result.current.addHistory(TEAMS);
    });
    expect(api.createFormationHistory).toHaveBeenCalledWith(42, { teams: TEAMS });
    expect(result.current.history.map((h) => h.id)).toEqual([101, 1]);
  });

  it('저장 버튼: 성공·실패를 알린다', async () => {
    const alert = jest.fn();
    const ok = createSaveHistoryHandler({
      previewTeams: TEAMS,
      addFormationHistory: jest.fn(async () => ({ title: '편성 2' })),
      alert,
    });
    await ok();
    expect(alert).toHaveBeenCalledWith('저장 완료', '편성 2을(를) 히스토리에 저장했습니다.');

    const fail = createSaveHistoryHandler({
      previewTeams: TEAMS,
      addFormationHistory: jest.fn(async () => {
        throw new Error('권한 없음');
      }),
      alert,
    });
    await fail();
    expect(alert).toHaveBeenLastCalledWith('오류', '권한 없음');
  });

  it('편성안이 비면 아무것도 하지 않는다', async () => {
    const add = jest.fn();
    await createSaveHistoryHandler({ previewTeams: [], addFormationHistory: add, alert: jest.fn() })();
    expect(add).not.toHaveBeenCalled();
  });
});
