// 팀 편성 히스토리를 기기에 남긴다.
//
// 사용설명서: "히스토리 저장 — 이번 결과를 기록으로 남깁니다. 나중에 [편성 히스토리]에서 다시 봅니다".
// 예전에는 화면 상태(useState)에만 쌓여 모임 상세를 떠나면 사라졌다.
// 서버 테이블 없이 모임별로 이 기기에 저장한다. 다른 기기·다른 운영진에게는 보이지 않는다.

let defaultStorage = null;
try {
  const imported = require('@react-native-async-storage/async-storage');
  defaultStorage = imported?.default || imported;
} catch {
  defaultStorage = null;
}

const memory = new Map();
const memoryStorage = {
  getItem: async (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: async (key, value) => {
    memory.set(key, value);
  },
  removeItem: async (key) => {
    memory.delete(key);
  },
};

export const FORMATION_HISTORY_LIMIT = 20;

export function formationHistoryKey(meetingId) {
  return `formation_history:${meetingId}`;
}

export function createFormationHistoryStore(storage = defaultStorage || memoryStorage) {
  return {
    async load(meetingId) {
      if (!meetingId) return [];
      try {
        const raw = await storage.getItem(formationHistoryKey(meetingId));
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    },
    async save(meetingId, history) {
      if (!meetingId) return;
      const list = Array.isArray(history) ? history.slice(0, FORMATION_HISTORY_LIMIT) : [];
      try {
        if (list.length === 0) {
          await storage.removeItem(formationHistoryKey(meetingId));
        } else {
          await storage.setItem(formationHistoryKey(meetingId), JSON.stringify(list));
        }
      } catch {
        // 저장 실패는 화면 동작을 막지 않는다. 이번 세션 동안은 화면 상태로 남는다.
      }
    },
  };
}

export const formationHistoryStore = createFormationHistoryStore();
