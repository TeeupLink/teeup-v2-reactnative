
import * as NavigationBar from 'expo-navigation-bar';
import {
  Slot,
  useGlobalSearchParams,
  usePathname,
  useRouter
} from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { BackHandler, Platform, StyleSheet, ToastAndroid, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import StoreLanding from '@/components/landing/StoreLanding';
import BottomNavigationBar from '@/components/layout/BottomNavigationBar';
import ForceUpdateGate from '@/components/layout/ForceUpdateGate';
import FullMenu from '@/components/layout/FullMenu';
import GuideBanner, { guideBannerOffset } from '@/components/layout/GuideBanner';
import { AppLayoutProvider } from '@/context/AppLayoutContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { BlockProvider } from '@/context/BlockContext';
import { authApi } from '@/lib/api/api';
import { ResponsiveMetricsProvider, useHydrationSafeInsets, useResponsiveMetrics } from '@/lib/layout/responsiveMetrics';
import { backOrHome, getHistorySnapshot, markHistoryTraversal, navigateWithCap, syncRouteHistory } from '@/lib/navigation/cappedHistory';
import { isWebPublicPath } from '@/lib/navigation/webPublicRoutes';
import { colors } from '@/styles/colors';

/** Google Tag Manager 컨테이너 ID (웹 전용) */
const GTM_CONTAINER_ID = 'GTM-NG89M36G';

function getNotificationRoute(data = {}) {
  const category = data?.category || data?.type || data?.notification_type;
  const targetId = data?.target_id || data?.targetId || data?.id;
  const meetingType = data?.meeting_type || data?.meetingType;
  const clubId = data?.club_id || data?.clubId;

  if (category === 'meeting' && targetId) {
    const slug = meetingType === 'social' ? 'social' : 'rounding';
    return `/meetings/${slug}/${targetId}`;
  }

  // 선택한 알림 카테고리에 따라 라우팅 경로 반환
  if (category === 'meeting_rounding' && targetId) return `/meetings/rounding/${targetId}`;
  if (category === 'meeting_social' && targetId) return `/meetings/social/${targetId}`;
  if (category === 'club' && targetId) return `/clubs/${targetId}`;
  if (category === 'club_notice' && clubId) return `/clubs/${clubId}/notices`;
  if (category === 'notice' && targetId) return `/notices/${targetId}`;

  return null;
}

function routeByNotification(router, notification) {
  const data = notification?.request?.content?.data;
  if (!data || typeof data !== 'object') return;
  const route = getNotificationRoute(data);
  if (!route) return;
  navigateWithCap(router, route);
}

async function setupNotificationChannel(Notifications) {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: '기본',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
}

async function ensureNotificationPermission(Notifications) {
  const permission = await Notifications.getPermissionsAsync();
  if (permission.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return Boolean(requested.granted);
}

function buildRouteWithSearch(pathname, params) {
  const entries = Object.entries(params || {}).filter(([, value]) => value !== undefined);
  if (!entries.length) return pathname;

  const searchParams = new URLSearchParams();
  entries
    .sort(([left], [right]) => left.localeCompare(right))
    .forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((item) => {
          searchParams.append(key, String(item));
        });
        return;
      }

      searchParams.append(key, String(value));
    });

  const query = searchParams.toString();
  return query ? `${pathname}?${query}` : pathname;
}

/** 웹에서 닫힌 주소: 랜딩을 그리고 주소창만 `/` 로 바꾼다. */
function ClosedWebPath() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/');
  }, [router]);
  return <StoreLanding />;
}

function AppShell() {
  const metrics = useResponsiveMetrics();
  const shellMaxWidth = Platform.OS === 'web' ? metrics.shellMaxWidth : undefined;
  const insets = useHydrationSafeInsets();
  const pathname = usePathname();
  const globalSearchParams = useGlobalSearchParams();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const handledNotificationIdsRef = useRef(new Set());
  const lastBackPressedAtRef = useRef(0);
  const isRootEntry = pathname === '/';
  const currentRoute = buildRouteWithSearch(pathname, globalSearchParams);

  useEffect(() => {
    if (isRootEntry) return;
    syncRouteHistory(currentRoute);
  }, [currentRoute, isRootEntry]);

  useEffect(() => {
    if (isRootEntry) return undefined;

    if (Platform.OS === 'android') {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        if (pathname === '/app' && getHistorySnapshot().length <= 1) {
          const now = Date.now();
          if (now - lastBackPressedAtRef.current < 2000) {
            BackHandler.exitApp();
            return true;
          }
          lastBackPressedAtRef.current = now;
          ToastAndroid.show('한 번 더 누르면 종료됩니다.', ToastAndroid.SHORT);
          return true;
        }
        backOrHome(router);
        return true;
      });

      return () => {
        subscription.remove();
      };
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const handlePopstate = () => {
        if (getHistorySnapshot().length <= 1) {
          backOrHome(router);
          return;
        }

        markHistoryTraversal();
      };

      window.addEventListener('popstate', handlePopstate);

      return () => {
        window.removeEventListener('popstate', handlePopstate);
      };
    }

    return undefined;
  }, [isRootEntry, pathname, router]);

  useEffect(() => {
    if (Platform.OS === 'web') return undefined;
    if (isLoading || !isAuthenticated) return undefined;

    let isUnmounted = false;
    let receivedSubscription = null;
    let responseSubscription = null;

    const handleRouteOnce = (notification) => {
      const identifier = notification?.request?.identifier;
      if (!identifier) {
        routeByNotification(router, notification);
        return;
      }

      if (handledNotificationIdsRef.current.has(identifier)) return;
      handledNotificationIdsRef.current.add(identifier);
      routeByNotification(router, notification);
    };

    const setup = async () => {
      try {
        const Notifications = await import('expo-notifications');
        if (isUnmounted) return;

        receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
          const data = notification?.request?.content?.data;
          console.log('[Push Received]', data);
        });

        responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
          handleRouteOnce(response?.notification);
        });

        await setupNotificationChannel(Notifications);
        const granted = await ensureNotificationPermission(Notifications);
        await authApi.syncPushToken({ enabled: true });
        if (!granted || isUnmounted) return;

        const initialResponse = await Notifications.getLastNotificationResponseAsync();
        if (initialResponse?.notification && !isUnmounted) {
          handleRouteOnce(initialResponse.notification);
        }
      } catch (error) {
        console.warn('알림 초기화 실패:', error?.message || error);
      }
    };

    setup();

    return () => {
      isUnmounted = true;
      receivedSubscription?.remove();
      responseSubscription?.remove();
    };
  }, [isAuthenticated, isLoading, router]);

  // 웹 전용: Google Tag Manager (/에서는 로드하지 않음)
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || isRootEntry) return;

    const script = document.createElement('script');
    script.innerHTML = `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_CONTAINER_ID}');`;
    document.head.appendChild(script);

    const noscript = document.createElement('noscript');
    const iframe = document.createElement('iframe');
    iframe.src = `https://www.googletagmanager.com/ns.html?id=${GTM_CONTAINER_ID}`;
    iframe.height = '0';
    iframe.width = '0';
    iframe.style.display = 'none';
    iframe.style.visibility = 'hidden';
    noscript.appendChild(iframe);
    document.body.insertBefore(noscript, document.body.firstChild);
  }, [isRootEntry]);

  // 웹앱은 닫았다. 웹에서는 공개 페이지(약관·공지·FAQ·계정 삭제 안내)와 `/` 랜딩만
  // 열고, 나머지 주소에서는 랜딩을 그리고 주소를 `/` 로 바꾼다. 앱 메뉴(하단 탭·전체
  // 메뉴·사용설명서 배너)도 닫힌 화면으로 이어지므로 웹에서는 그리지 않는다.
  // 네이티브 앱은 그대로다. (src/lib/navigation/webPublicRoutes.js)
  //
  // <Redirect> 로 빈 화면을 그리면 안 된다. /clubs/3 같은 동적 주소는 미리 만든 HTML 이
  // 없어 서버가 index.html(랜딩)을 주므로, 클라이언트도 랜딩을 그려야 하이드레이션이
  // 어긋나지 않는다(#418).
  if (Platform.OS === 'web' && !isWebPublicPath(pathname)) {
    return <ClosedWebPath />;
  }
  const showAppChrome = Platform.OS !== 'web' && !isRootEntry;

  return (
    <View
      style={[
        styles.root,
        { minHeight: metrics.vh(100) },
        Platform.OS === 'web' &&
          !isRootEntry &&
          shellMaxWidth != null && {
            maxWidth: shellMaxWidth,
            width: '100%',
            alignSelf: 'center',
          },
      ]}
    >
      <View style={[styles.shell, { paddingBottom: showAppChrome ? guideBannerOffset(insets) : 0 }]}>
        <View style={styles.main}>
          <Slot />
        </View>
      </View>
      {showAppChrome ? <GuideBanner /> : null}
      {showAppChrome ? <BottomNavigationBar /> : null}
      {showAppChrome ? <FullMenu /> : null}
      {/* 강제 업데이트 차단. 다른 요소와 달리 isRootEntry 와 무관하게 항상
          올린다 - 첫 화면에서도 막혀야 하고, 로그인 전에도 막혀야 한다. */}
      <ForceUpdateGate />
      {/* !!!!!!!!!!!!!!!!!!!!! 디버그 오버레이 TODO 출시시 삭제 !!!!!!!!!!!!!!!!!!!!!! */}
      {/*<DebugConsoleOverlay />*/}
      {/* !!!!!!!!!!!!!!!!!!!!! 디버그 오버레이 !!!!!!!!!!!!!!!!!!!!!! */}
    </View>
  );
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === 'web') return;

    (async () => {
      const Notifications = await import('expo-notifications');
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    })();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setPositionAsync('relative');
      NavigationBar.setBackgroundColorAsync(colors.white);
      NavigationBar.setButtonStyleAsync('dark');
    }
  }, []);

  return (
    <SafeAreaProvider>
      <ResponsiveMetricsProvider>
      {/* 2. 웹 PWA를 위한 Head 설정 추가 */}
      <Head>
        <title>티업링크</title>
        <link rel="manifest" href="/manifest.json" />

        {/* iOS PWA */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="TeeUp" />
        <link rel="apple-touch-icon" href="/icons/icon-600-full.png" />
      </Head>

      <StatusBar style="dark" backgroundColor={colors.white} />
      <AuthProvider>
        <BlockProvider>
          <AppLayoutProvider>
            <AppShell />
          </AppLayoutProvider>
        </BlockProvider>
      </AuthProvider>
      </ResponsiveMetricsProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    backgroundColor: colors.neutral[50],
  },
  shell: {
    flex: 1,
    backgroundColor: colors.neutral[50],
  },
  main: {
    flex: 1,
  },
});
