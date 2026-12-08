import { useEffect, useState } from 'react';
import { clearFarmData, hydrateFarmState } from '@/lib/farmState';
import { getCloudUser, loadCloudFarmState, signOutCloud } from '@/lib/cloudSync';
import { isCloudConfigured, supabase } from '@/lib/supabase';
import type { AccountType, RouteKey, CropAnalysisResult } from '@/types';
import { AppShell } from '@/components/AppShell';
import { LandingPage } from '@/agrismart/pages/LandingPage';
import { LoginPage } from '@/agrismart/pages/LoginPage';
import { DashboardPage } from '@/agrismart/pages/DashboardPage';
import { CropRecommendationPage } from '@/agrismart/pages/CropRecommendationPage';
import { CropImageAnalysisPage } from '@/agrismart/pages/CropImageAnalysisPage';
import { PestDetectionPage } from '@/agrismart/pages/PestDetectionPage';
import { ResourceOptimizationPage } from '@/agrismart/pages/ResourceOptimizationPage';
import { FarmMapPage } from '@/agrismart/pages/FarmMapPage';
import { AIAdvisorPage } from '@/agrismart/pages/AIAdvisorPage';
import { FarmProfilePage } from '@/agrismart/pages/FarmProfilePage';
import { AlertsPage } from '@/agrismart/pages/AlertsPage';
import { AnalyticsPage } from '@/agrismart/pages/AnalyticsPage';
import { SmartPlanPage } from '@/agrismart/pages/SmartPlanPage';
import { GardenPage } from '@/agrismart/pages/GardenPage';

const ROUTE_PATHS: Record<RouteKey, string> = {
  landing: '/', login: '/login', register: '/signup', 'gardener-login': '/gardener-login',
  'gardener-register': '/gardener-signup', garden: '/garden', dashboard: '/dashboard', 'farm-profile': '/farm-profile',
  'crop-recommendation': '/crop-recommendation', 'crop-image-analysis': '/crop-image-analysis',
  'pest-detection': '/pest-detection', 'resource-optimization': '/resource-optimization',
  'farm-map': '/farm-map', 'ai-advisor': '/ai-advisor', alerts: '/alerts', analytics: '/analytics',
  'smart-plan': '/smart-plan',
};

function routeForPath(path: string): RouteKey {
  return (Object.entries(ROUTE_PATHS).find(([, routePath]) => routePath === path)?.[0] as RouteKey | undefined) ?? 'landing';
}

type AuthStatus = 'checking' | 'authenticated' | 'signed-out';

function isPublicRoute(route: RouteKey) {
  return route === 'landing' || route === 'login' || route === 'register' || route === 'gardener-login' || route === 'gardener-register';
}

function getAccountType(user: { user_metadata: Record<string, unknown> }): AccountType {
  return user.user_metadata.account_type === 'gardener' ? 'gardener' : 'farmer';
}

function App({ initialRoute = 'landing' }: { initialRoute?: RouteKey }) {
  const [route, setRoute] = useState<RouteKey>(initialRoute);
  const [authStatus, setAuthStatus] = useState<AuthStatus>(isCloudConfigured ? 'checking' : 'signed-out');
  const [authError, setAuthError] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('farmer');
  const [localDemo, setLocalDemo] = useState(false);
  const [advisorQuestion, setAdvisorQuestion] = useState('');
  useEffect(() => {
    const onPopState = () => setRoute(routeForPath(window.location.pathname));
    window.addEventListener('popstate', onPopState);
    let active = true;
    const hydrateSession = async () => {
      try {
        const user = await getCloudUser();
        if (!active) return;
        if (!user) {
          setAuthError('');
          setAccountType('farmer');
          setLocalDemo(false);
          setAuthStatus('signed-out');
          return;
        }
        setLocalDemo(false);
        const type = getAccountType(user);
        setAccountType(type);
        const cloud = await loadCloudFarmState();
        if (!active) return;
        if (cloud) hydrateFarmState(cloud);
        setAuthError('');
        setAuthStatus('authenticated');
      } catch (error) {
        if (!active) return;
        console.error('Supabase session could not be verified:', error);
        setAuthError(error instanceof Error ? error.message : 'Supabase session verification failed.');
        setAuthStatus('signed-out');
      }
    };
    void hydrateSession();
    const sub = supabase?.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session?.user) {
        setAuthError('');
        setAccountType('farmer');
        setLocalDemo(false);
        setAuthStatus('signed-out');
        return;
      }
      setLocalDemo(false);
      setAccountType(getAccountType(session.user));
      setAuthError('');
      setAuthStatus('checking');
      window.setTimeout(() => {
        void loadCloudFarmState().then((cloud) => {
          if (!active) return;
          if (cloud) hydrateFarmState(cloud);
          setAuthStatus('authenticated');
        }).catch((error) => {
          if (!active) return;
          console.error('Cloud farm-state load failed:', error);
          setAuthError(error instanceof Error ? error.message : 'Could not load farm data from Supabase.');
          setAuthStatus('signed-out');
        });
      }, 0);
    });
    return () => { active = false; window.removeEventListener('popstate', onPopState); sub?.data.subscription.unsubscribe(); };
  }, []);
  const [cropAnalysis, setCropAnalysis] = useState<CropAnalysisResult | null>(null);

  const handleNavigate = (r: RouteKey) => {
    setRoute(r);
    const nextPath = ROUTE_PATHS[r];
    if (window.location.pathname !== nextPath) window.history.pushState({ agrismartRoute: r }, '', nextPath);
  };
  const handleAdvisorQuestion = (question: string) => {
    setAdvisorQuestion(question);
    handleNavigate('ai-advisor');
  };
  const handleLogin = (_email: string | undefined, type: AccountType, demoMode = false) => {
    setAuthError('');
    setAccountType(type);
    setLocalDemo(demoMode);
    setAuthStatus(demoMode ? 'authenticated' : 'checking');
    handleNavigate(type === 'gardener' ? 'garden' : 'dashboard');
  };
  const handleLogout = async () => {
    await signOutCloud();
    setAuthStatus('signed-out');
    setAccountType('farmer');
    if (isCloudConfigured && !localDemo) clearFarmData();
    setLocalDemo(false);
    handleNavigate('landing');
  };

  const isPasswordRecoveryRoute = typeof window !== 'undefined' && window.location.pathname === '/reset-password';
  const portalRoute = authStatus === 'authenticated' && isPublicRoute(route) && !isPasswordRecoveryRoute
    ? (accountType === 'gardener' ? 'garden' : 'dashboard')
    : authStatus === 'authenticated' && accountType === 'gardener' && !isPasswordRecoveryRoute
      ? (['garden', 'pest-detection', 'alerts', 'ai-advisor'].includes(route) ? route : 'garden')
      : authStatus === 'authenticated' && route === 'garden' ? 'dashboard' : route;
  const visibleRoute = authStatus === 'signed-out' && !isPublicRoute(route) ? 'login' : portalRoute;
  useEffect(() => {
    if (authStatus === 'authenticated' && portalRoute !== route) {
      window.history.replaceState({ agrismartRoute: portalRoute }, '', ROUTE_PATHS[portalRoute]);
    }
  }, [authStatus, portalRoute, route]);
  useEffect(() => {
    if (authStatus !== 'signed-out' || isPublicRoute(route)) return;
    window.history.replaceState({ agrismartRoute: 'login' }, '', ROUTE_PATHS.login);
  }, [authStatus, route]);

  if (visibleRoute === 'landing') {
    return <LandingPage onNavigate={handleNavigate} />;
  }

  if (['login', 'register', 'gardener-login', 'gardener-register'].includes(visibleRoute) || authStatus !== 'authenticated') {
    if (authStatus === 'checking' && !isPublicRoute(visibleRoute)) {
      return <main className="flex min-h-screen items-center justify-center bg-neutral-50 text-sm text-neutral-500" aria-live="polite">Checking your secure farm session…</main>;
    }
    return (
      <>
        {authError && <p role="alert" className="p-3 text-center text-sm text-error-700">{authError}</p>}
        <LoginPage
          key={visibleRoute}
          initialRegister={visibleRoute === 'register' || visibleRoute === 'gardener-register'}
          initialAccountType={visibleRoute === 'gardener-login' || visibleRoute === 'gardener-register' ? 'gardener' : 'farmer'}
          onNavigate={handleNavigate}
          onLogin={handleLogin}
        />
      </>
    );
  }

  const renderPage = () => {
    switch (visibleRoute) {
      case 'garden': return <GardenPage onNavigate={handleNavigate} onAskQuestion={handleAdvisorQuestion} />;
      case 'dashboard': return <DashboardPage onNavigate={handleNavigate} />;
      case 'farm-profile': return <FarmProfilePage />;
      case 'crop-recommendation': return <CropRecommendationPage />;
      case 'crop-image-analysis': return <CropImageAnalysisPage onNavigate={handleNavigate} onAnalysisReady={setCropAnalysis} onAskQuestion={handleAdvisorQuestion} />;
      case 'pest-detection': return <PestDetectionPage cropAnalysis={cropAnalysis} onAskQuestion={handleAdvisorQuestion} />;
      case 'resource-optimization': return <ResourceOptimizationPage cropAnalysis={cropAnalysis} />;
      case 'farm-map': return <FarmMapPage />;
      case 'ai-advisor': return <AIAdvisorPage accountType={accountType} cropAnalysis={cropAnalysis} initialQuestion={advisorQuestion} onInitialQuestionUsed={() => setAdvisorQuestion('')} />;
      case 'alerts': return <AlertsPage />;
      case 'analytics': return <AnalyticsPage />;
      case 'smart-plan': return <SmartPlanPage />;
      default: return <DashboardPage onNavigate={handleNavigate} />;
    }
  };

  return (
    <AppShell current={visibleRoute} onNavigate={handleNavigate} onLogout={handleLogout} accountType={accountType}>
      {renderPage()}
    </AppShell>
  );
}

export default App;
