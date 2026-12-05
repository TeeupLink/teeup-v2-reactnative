// 팀 편성 히스토리.
//
// 사용설명서: "히스토리 저장 — 이번 결과를 기록으로 남깁니다. 나중에 [편성 히스토리]에서 다시 봅니다".
// 서버(GET/POST /meetings/{id}/formation-history)에 모임별로 최근 20건이 남는다.
// 다른 기기·다른 운영진도 같은 기록을 본다. 개설자·클럽 리더·매니저만 읽고 쓸 수 있다.

import { useCallback, useEffect, useState } from 'react';

import { meetingsApi } from '@/lib/api/api';

export const FORMATION_HISTORY_LIMIT = 20;

function pad(n) {
  return String(n).padStart(2, '0');
}

// 서버는 KST 기준 naive ISO("2026-12-05T16:03:12")를 준다. 기기 시간대와 무관하게 그대로 보여준다.
export function formatHistoryTime(value) {
  if (!value || typeof value !== 'string') return value || '-';
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return value;
  return `${m[1]}.${m[2]}.${m[3]} ${pad(m[4])}:${pad(m[5])}`;
}

export function normalizeFormationHistory(list) {
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => item && Array.isArray(item.teams))
    .map((item) => ({ ...item, created_at: formatHistoryTime(item.created_at) }))
    .slice(0, FORMATION_HISTORY_LIMIT);
}

/**
 * 모임별 편성 히스토리. enabled 가 false 면(권한 없음) 서버를 부르지 않는다.
 * addHistory(teams) 는 서버에 저장하고 목록 맨 앞에 붙인다. 실패하면 에러를 던진다.
 */
export function useFormationHistory(meetingId, { enabled = true, api = meetingsApi } = {}) {
  const [history, setHistory] = useState([]);

  useEffect(() => {
    let active = true;
    setHistory([]);
    if (!meetingId || !enabled) return undefined;
    api
      .fetchFormationHistory(meetingId)
      .then((list) => {
        if (active) setHistory(normalizeFormationHistory(list));
      })
      .catch(() => {
        // 목록을 못 불러와도 편성 화면은 그대로 쓴다. 버튼만 안 보인다.
      });
    return () => {
      active = false;
    };
  }, [meetingId, enabled, api]);

  const addHistory = useCallback(
    async (teams) => {
      const saved = await api.createFormationHistory(meetingId, { teams });
      const [item] = normalizeFormationHistory([saved]);
      if (item) {
        setHistory((prev) => [item, ...prev.filter((h) => h.id !== item.id)].slice(0, FORMATION_HISTORY_LIMIT));
      }
      return item;
    },
    [meetingId, api]
  );

  return { history, addHistory };
}
