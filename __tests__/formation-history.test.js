import { createSaveHistoryHandler } from '@/lib/handler/meetings';
import {
  FORMATION_HISTORY_LIMIT,
  createFormationHistoryStore,
  formationHistoryKey,
} from '@/lib/storage/formationHistoryStore';

function fakeStorage() {
  const data = new Map();
  return {
    data,
    getItem: jest.fn(async (k) => (data.has(k) ? data.get(k) : null)),
    setItem: jest.fn(async (k, v) => {
      data.set(k, v);
    }),
    removeItem: jest.fn(async (k) => {
      data.delete(k);
    }),
  };
}

describe('팀 편성 히스토리 저장 (사용설명서: 나중에 다시 본다)', () => {
  it('모임별로 저장하고 다시 불러온다', async () => {
    const storage = fakeStorage();
    const store = createFormationHistoryStore(storage);
    const history = [{ id: 1, title: '편성 1', teams: [[{ id: 7 }]] }];
    await store.save(42, history);
    expect(await store.load(42)).toEqual(history);
    expect(await store.load(43)).toEqual([]);
    expect(storage.data.has(formationHistoryKey(42))).toBe(true);
  });

  it('최대 개수까지만 남긴다', async () => {
    const store = createFormationHistoryStore(fakeStorage());
    const many = Array.from({ length: FORMATION_HISTORY_LIMIT + 5 }, (_, i) => ({ id: i }));
    await store.save(1, many);
    expect(await store.load(1)).toHaveLength(FORMATION_HISTORY_LIMIT);
  });

  it('비면 저장본을 지운다', async () => {
    const storage = fakeStorage();
    const store = createFormationHistoryStore(storage);
    await store.save(5, [{ id: 1 }]);
    await store.save(5, []);
    expect(storage.data.has(formationHistoryKey(5))).toBe(false);
  });

  it('깨진 저장본은 빈 목록으로 읽는다', async () => {
    const storage = fakeStorage();
    storage.data.set(formationHistoryKey(9), '{not json');
    expect(await createFormationHistoryStore(storage).load(9)).toEqual([]);
  });

  it('히스토리 저장 버튼은 최신 것을 앞에 붙이고 최대 개수를 지킨다', () => {
    let state = Array.from({ length: FORMATION_HISTORY_LIMIT }, (_, i) => ({ id: i }));
    const setFormationHistory = (fn) => {
      state = fn(state);
    };
    createSaveHistoryHandler({ previewTeams: [[{ id: 1 }]], setFormationHistory })();
    expect(state).toHaveLength(FORMATION_HISTORY_LIMIT);
    expect(state[0].teams).toEqual([[{ id: 1 }]]);
  });
});
