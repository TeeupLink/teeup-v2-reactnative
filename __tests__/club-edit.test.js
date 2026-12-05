import { clubManageSections } from '@/constants/clubConstants';
import {
  buildClubEditForm,
  buildClubUpdatePayload,
  validateClubEditForm,
} from '@/lib/util/clubUtils';

const club = {
  name: '강남 골프회',
  type: 'REGULAR',
  description: '주말 라운딩',
  member_count: 20,
  sido_code: '11',
  gungu_codes: ['11680', '11650'],
  contact_info: '010-1234-5678',
  additional_info: null,
};

describe('클럽 정보 수정 (사용설명서: 리더 권한)', () => {
  it('관리 메뉴의 클럽 정보 수정은 리더 전용이다', () => {
    const edit = clubManageSections.find((s) => s.id === 'edit');
    expect(edit).toMatchObject({ route: 'edit', leaderOnly: true });
  });

  it('불러온 값으로 폼을 채운다 (연락처는 숫자만)', () => {
    expect(buildClubEditForm(club)).toEqual({
      name: '강남 골프회',
      type: 'REGULAR',
      description: '주말 라운딩',
      memberCount: '20',
      sidoCode: '11',
      gunguCodes: ['11680', '11650'],
      contact: '01012345678',
      additionalInfo: '',
    });
  });

  it('바뀐 게 없으면 보낼 것도 없다', () => {
    const form = buildClubEditForm(club);
    expect(buildClubUpdatePayload(form, form)).toEqual({});
  });

  it('바뀐 필드만 보낸다', () => {
    const initial = buildClubEditForm(club);
    const form = { ...initial, name: ' 새 이름 ', description: '평일 라운딩' };
    expect(buildClubUpdatePayload(form, initial)).toEqual({ name: '새 이름', description: '평일 라운딩' });
  });

  it('시/군/구 순서만 바뀐 건 변경이 아니다', () => {
    const initial = buildClubEditForm(club);
    const form = { ...initial, gunguCodes: ['11650', '11680'] };
    expect(buildClubUpdatePayload(form, initial)).toEqual({});
  });

  it('시/도를 바꾸면 시/군/구를 같이 보낸다 (백엔드 요구)', () => {
    const initial = buildClubEditForm(club);
    const form = { ...initial, sidoCode: '41', gunguCodes: ['41135'] };
    expect(buildClubUpdatePayload(form, initial)).toEqual({ sido_code: '41', gungu_codes: ['41135'] });
  });

  it('필수값과 범위를 검사한다', () => {
    const initial = buildClubEditForm(club);
    const errors = validateClubEditForm(
      { ...initial, name: '  ', gunguCodes: [], memberCount: '0', contact: '0101' },
      initial,
    );
    expect(Object.keys(errors).sort()).toEqual(['contact', 'gungu_codes', 'memberCount', 'name']);
  });

  it('연락처를 안 바꾸면 예전 형식이어도 통과한다', () => {
    const initial = { ...buildClubEditForm(club), contact: '0212345678' };
    expect(validateClubEditForm(initial, initial)).toEqual({});
  });
});
