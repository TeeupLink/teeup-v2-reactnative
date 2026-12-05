import { isWebPublicPath } from '@/lib/navigation/webPublicRoutes';

describe('isWebPublicPath (웹앱 폐지 후 웹에 남기는 주소)', () => {
  it.each(['/', '/terms', '/faq', '/delete-account', '/notices', '/notices/12', '/terms/', '/notices/'])(
    '%s 는 공개',
    (path) => {
      expect(isWebPublicPath(path)).toBe(true);
    },
  );

  it.each([
    '/app',
    '/login',
    '/reviewer-login',
    '/terms-agree',
    '/auth/google/callback',
    '/clubs',
    '/clubs/3',
    '/meetings/rounding/5',
    '/mypage',
    '/inquiries',
    '/termsX',
    '/noticesX',
    '',
    undefined,
  ])('%s 는 랜딩으로 보낸다', (path) => {
    expect(isWebPublicPath(path)).toBe(false);
  });
});
