import { useEffect } from 'react';
import { Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';
import { useAuth } from './authStore';
import { WorkspaceProvider } from '../../app/appStore';
import Workspace from '../../app/Workspace';
import { sectionName, usePendingSectionName } from '../../app/navigation';
import { enableButtonSounds } from '../../shared/sprites/buttonSounds';
import { supabase } from '../../shared/api/supabase';
import SectionLoading from '../../shared/ui/SectionLoading';
import Login from './Login';

export function AuthLayout() {
  useEffect(enableButtonSounds, []);
  const setAccount = useAuth(state => state.setAccount);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setAccount(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, [setAccount]);
  const pendingName = usePendingSectionName();
  const currentSection = sectionName(useLocation().pathname);
  const loadingWithoutWorkspace = pendingName && !currentSection;
  return <>
    <div inert={loadingWithoutWorkspace ? true : undefined}><Outlet /></div>
    <ScrollRestoration />
    {loadingWithoutWorkspace && <SectionLoading name={pendingName} />}
  </>;
}

function Connecting() {
  return <SectionLoading />;
}

export function LoginRoute() {
  const { account, demoLoggedIn, loginDemo } = useAuth(useShallow(state => ({
    account: state.account, demoLoggedIn: state.demoLoggedIn, loginDemo: state.loginDemo,
  })));
  const location = useLocation();
  if (supabase && account === undefined) return <Connecting />;
  if (account || demoLoggedIn) {
    return <Navigate replace to={location.state?.returnTo || { pathname: '/resumen', search: location.search }} />;
  }
  return <Login onLogin={loginDemo} />;
}

export function RequireAccount() {
  const { account, demoLoggedIn } = useAuth(useShallow(state => ({
    account: state.account, demoLoggedIn: state.demoLoggedIn,
  })));
  const { pathname, search } = useLocation();
  if (supabase && account === undefined) return <Connecting />;
  if (!account && !demoLoggedIn) {
    return <Navigate replace to="/login" state={{ returnTo: { pathname, search } }} />;
  }
  return <WorkspaceProvider key={account?.id ?? 'demo'} userId={account?.id}>
    <Workspace account={account} />
  </WorkspaceProvider>;
}
