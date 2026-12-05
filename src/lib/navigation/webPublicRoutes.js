/**
 * 웹(www.teeup.kr)에서 열어 두는 주소.
 *
 * 웹앱은 닫았다. 브라우저로 들어오면 여기 있는 공개 페이지만 보이고, 나머지 주소는
 * 전부 `/`(앱 소개 + 스토어 랜딩)로 보낸다. 서비스는 앱(iOS·Android)에서만 쓴다.
 * salog 와 같은 방식이다.
 *
 * 남겨 둔 이유:
 *  - /terms           스토어에 등록한 개인정보처리방침 주소(/terms#privacy)
 *  - /delete-account  Google Play 계정 삭제 정책상 웹 안내 페이지가 필요하다
 *  - /notices, /faq   로그인 없이 보는 안내
 *
 * 네이티브 앱에는 적용하지 않는다(호출하는 쪽에서 Platform.OS === 'web' 일 때만 쓴다).
 */
const EXACT = new Set(['/', '/terms', '/faq', '/delete-account', '/notices']);
const PREFIXES = ['/notices/'];

export function isWebPublicPath(pathname) {
  if (typeof pathname !== 'string' || pathname === '') return false;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (EXACT.has(path)) return true;
  return PREFIXES.some((prefix) => path.startsWith(prefix));
}
