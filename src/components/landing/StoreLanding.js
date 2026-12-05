// 티업링크 - 앱 소개 랜딩 (웹 전용)
//
// 웹앱은 닫았다. 브라우저로 teeup.kr 에 들어온 사람은 로그인 여부와 상관없이 이
// 화면을 본다. 서비스는 앱(iOS·Android)에서만 쓴다. salog 랜딩과 같은 구성이다.
// `/`(app/index.web.js)와, 닫힌 주소로 들어왔을 때(app/_layout.js) 모두 이 화면을 그린다.
// 웹에 남기는 주소 목록은 src/lib/navigation/webPublicRoutes.js 에 있다.
// 네이티브 앱의 첫 화면은 app/index.native.js 다.
//
// 하이드레이션: 웹은 정적 추출(SSR) 결과 위에 붙는다. 서버에는 창 크기가 없어 0 이고
// 아이콘 폰트도 없다. 그래서 너비는 useResponsiveMetrics(하이드레이션 전엔 0),
// 아이콘은 hydrated 가드 안에서만 그린다(__tests__/hydration-safe.test.js 참고).

import { FontAwesome5 } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Link } from 'expo-router';
import Head from 'expo-router/head';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useIsHydrated, useResponsiveMetrics } from '@/lib/layout/responsiveMetrics';
import { colors } from '@/styles/colors';

const logoImage = require('../../../public/icons/icon-512-transparent.png');

// 백엔드 config.py 의 APP_STORE_WEB_URL_* 와 같은 주소다.
export const STORE_LINKS = {
  ios: 'https://apps.apple.com/kr/app/id6801782217',
  android: 'https://play.google.com/store/apps/details?id=com.pixencrew.teeup',
};

const FEATURES = [
  {
    icon: 'users',
    title: '클럽 운영',
    desc: '회원, 공지, 규정, 회비를 한곳에서 관리합니다. 가입 신청도 앱에서 받고 승인합니다.',
  },
  {
    icon: 'golf-ball',
    title: '라운딩·소셜 모임',
    desc: '모임을 만들고 참가 신청을 받습니다. 일정과 장소, 참가자를 한눈에 봅니다.',
  },
  {
    icon: 'random',
    title: '자동 조편성',
    desc: '참가자를 팀으로 나누고 바로 공유합니다. 손으로 짜던 조 편성을 줄입니다.',
  },
  {
    icon: 'calculator',
    title: '스코어·정산',
    desc: '스코어를 기록해 통계로 보고, 모임 비용 정산까지 앱에서 마무리합니다.',
  },
];

const FOOTER_LINKS = [
  { href: '/terms', label: '이용약관' },
  { href: '/terms#privacy', label: '개인정보처리방침' },
  { href: '/notices', label: '공지사항' },
  { href: '/faq', label: '자주 묻는 질문' },
  { href: '/delete-account', label: '계정 삭제 안내' },
];

const DESKTOP_MIN_WIDTH = 768;

function StoreButton({ href, icon, sub, main, hydrated }) {
  return (
    <Pressable
      href={href}
      hrefAttrs={{ target: '_blank', rel: 'noopener noreferrer' }}
      accessibilityRole="link"
      style={({ hovered, pressed }) => [
        styles.storeButton,
        hovered && styles.storeButtonHovered,
        pressed && styles.storeButtonPressed,
      ]}
    >
      <View style={styles.storeIcon}>
        {hydrated ? <FontAwesome5 name={icon} brand size={20} color={colors.white} /> : null}
      </View>
      <View>
        <Text style={styles.storeSub}>{sub}</Text>
        <Text style={styles.storeMain}>{main}</Text>
      </View>
    </Pressable>
  );
}

export default function StoreLanding() {
  const { width } = useResponsiveMetrics();
  const hydrated = useIsHydrated();
  const isDesktop = width >= DESKTOP_MIN_WIDTH;

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
      <Head>
        <title>티업링크 - 골프 모임 관리 앱</title>
        <meta
          name="description"
          content="클럽 운영, 라운딩·소셜 모임, 자동 조편성, 스코어와 정산까지. 티업링크 앱을 App Store와 Google Play에서 받으세요."
        />
      </Head>

      <LinearGradient
        colors={[colors.emerald[600], colors.teal[700]]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, isDesktop && styles.heroDesktop]}
      >
        <View style={styles.inner}>
          <View style={styles.brandRow}>
            <View style={styles.logoWrap}>
              <Image source={logoImage} style={styles.logo} resizeMode="cover" />
            </View>
            <Text style={styles.brand}>티업링크</Text>
          </View>

          <Text style={[styles.headline, isDesktop && styles.headlineDesktop]}>
            골프 모임 관리의{'\n'}새로운 경험
          </Text>
          <Text style={[styles.subcopy, isDesktop && styles.subcopyDesktop]}>
            자동 조편성, 정산, 공지까지 한 번에 관리하세요.{'\n'}티업링크는 앱에서 이용할 수 있습니다.
          </Text>

          <View style={styles.storeRow}>
            <StoreButton href={STORE_LINKS.ios} icon="apple" sub="App Store" main="iPhone" hydrated={hydrated} />
            <StoreButton
              href={STORE_LINKS.android}
              icon="google-play"
              sub="Google Play"
              main="Android"
              hydrated={hydrated}
            />
          </View>
          <Text style={styles.freeNote}>무료로 시작할 수 있습니다</Text>
        </View>
      </LinearGradient>

      <View style={styles.featureBand}>
        <View style={styles.inner}>
          <Text style={[styles.sectionTitle, isDesktop && styles.sectionTitleDesktop]}>앱에서 할 수 있는 것</Text>
          <View style={[styles.featureGrid, isDesktop && styles.featureGridDesktop]}>
            {FEATURES.map((f) => (
              <View key={f.title} style={[styles.featureCard, isDesktop && styles.featureCardDesktop]}>
                <View style={styles.featureIcon}>
                  {hydrated ? <FontAwesome5 name={f.icon} size={18} color={colors.emerald[700]} /> : null}
                </View>
                <View style={styles.featureText}>
                  <Text style={styles.featureTitle}>{f.title}</Text>
                  <Text style={styles.featureDesc}>{f.desc}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.footer}>
        <View style={styles.inner}>
          <Text style={styles.footerBrand}>티업링크</Text>
          <View style={styles.footerLinks}>
            {FOOTER_LINKS.map((link) => (
              <Link key={link.href} href={link.href} style={styles.footerLink}>
                {link.label}
              </Link>
            ))}
          </View>
          <Text style={styles.copyright}>© 티업링크. All rights reserved.</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.white,
  },
  pageContent: {
    flexGrow: 1,
  },
  inner: {
    width: '100%',
    maxWidth: 1040,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  hero: {
    paddingTop: 48,
    paddingBottom: 44,
  },
  heroDesktop: {
    paddingTop: 80,
    paddingBottom: 72,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 24,
  },
  logoWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  brand: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '800',
  },
  headline: {
    color: colors.white,
    fontSize: 30,
    lineHeight: 40,
    fontWeight: '900',
    textAlign: 'center',
  },
  headlineDesktop: {
    fontSize: 44,
    lineHeight: 56,
  },
  subcopy: {
    color: colors.emerald[100],
    fontSize: 15,
    lineHeight: 24,
    textAlign: 'center',
    marginTop: 16,
  },
  subcopyDesktop: {
    fontSize: 18,
    lineHeight: 30,
  },
  storeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 28,
  },
  storeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 168,
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderRadius: 12,
    backgroundColor: colors.neutral[900],
    textDecorationLine: 'none',
    transitionProperty: 'transform, box-shadow, opacity',
    transitionDuration: '100ms',
  },
  storeButtonHovered: {
    transform: [{ translateY: -1 }],
    boxShadow: '0px 10px 20px rgba(0, 0, 0, 0.22)',
  },
  storeButtonPressed: {
    opacity: 0.88,
  },
  storeIcon: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeSub: {
    color: colors.white,
    opacity: 0.75,
    fontSize: 11,
    fontWeight: '600',
  },
  storeMain: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '800',
  },
  freeNote: {
    color: colors.emerald[100],
    fontSize: 13,
    textAlign: 'center',
    marginTop: 14,
  },
  featureBand: {
    backgroundColor: colors.neutral[50],
    borderBottomWidth: 1,
    borderBottomColor: colors.neutral[200],
    paddingVertical: 44,
  },
  sectionTitle: {
    color: colors.neutral[900],
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  sectionTitleDesktop: {
    fontSize: 26,
  },
  featureGrid: {
    marginTop: 20,
    gap: 12,
  },
  featureGridDesktop: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.neutral[200],
    backgroundColor: colors.white,
  },
  featureCardDesktop: {
    flexBasis: '48%',
    flexGrow: 1,
    padding: 24,
  },
  featureIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.emerald[100],
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureText: {
    flex: 1,
    minWidth: 0,
  },
  featureTitle: {
    color: colors.neutral[900],
    fontSize: 16,
    fontWeight: '800',
  },
  featureDesc: {
    color: colors.neutral[600],
    fontSize: 14,
    lineHeight: 22,
    marginTop: 6,
  },
  footer: {
    paddingTop: 28,
    paddingBottom: 40,
  },
  footerBrand: {
    color: colors.neutral[900],
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 12,
  },
  footerLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 18,
    rowGap: 10,
    marginBottom: 16,
  },
  footerLink: {
    color: colors.neutral[600],
    fontSize: 13,
  },
  copyright: {
    color: colors.neutral[400],
    fontSize: 12,
  },
});
