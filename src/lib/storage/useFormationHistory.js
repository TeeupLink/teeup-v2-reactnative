import { useEffect, useRef, useState } from 'react';

import { formationHistoryStore } from './formationHistoryStore';

/**
 * 모임별 팀 편성 히스토리. useState 와 같은 [값, setter] 를 돌려주고,
 * 바뀔 때마다 기기에 저장한다. 화면을 다시 열면 저장된 히스토리를 불러온다.
 */
export function useFormationHistory(meetingId, store = formationHistoryStore) {
  const [history, setHistory] = useState([]);
  const loadedFor = useRef(null);

  useEffect(() => {
    let active = true;
    loadedFor.current = null;
    setHistory([]);
    store.load(meetingId).then((list) => {
      if (!active) return;
      loadedFor.current = meetingId;
      setHistory(list);
    });
    return () => {
      active = false;
    };
  }, [meetingId, store]);

  useEffect(() => {
    // 불러오기 전의 빈 배열로 저장본을 덮어쓰지 않는다.
    if (!meetingId || loadedFor.current !== meetingId) return;
    store.save(meetingId, history);
  }, [history, meetingId, store]);

  return [history, setHistory];
}
