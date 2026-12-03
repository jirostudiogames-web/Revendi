import { useState } from 'react';
import { createBrowserRouter, Navigate, useLocation } from 'react-router-dom';
import { AuthLayout, LoginRoute, RequireAccount } from '../features/auth/AuthRoutes';
import SectionLoading from '../shared/ui/SectionLoading';
import { activateUpdate } from '../shared/pwa/pwa';
import { preloadImage, preloadSectionAssets } from './sectionAssets';
import { entries } from './navigation';
import WorkspacePage from './WorkspacePage';

const sectionViews = {
  configuracion: () => import('../features/settings/SettingsPage'),
  galeria: () => import('../features/gallery/Gallery'),
  camino: () => import('../features/progression/StoryPath'),
  trofeos: () => import('../features/progression/TrophyRoom'),
  amigos: () => import('../features/friends/Friends'),
  laboratorio: () => import('../features/lab/SpriteLab'),
};
function ResumeRedirect() {
  const { search } = useLocation();
  return <Navigate replace to={{ pathname: '/resumen', search }} />;
}

const base = import.meta.env.BASE_URL;
const legacyPath = window.location.hash.match(/^#\/?([a-z]+)(\?.*)?$/);
if (legacyPath && (legacyPath[1] === 'login' || entries.some(([id]) => id === legacyPath[1]))) {
  const target = new URL(legacyPath[1], new URL(base, window.location.origin));
  target.search = legacyPath[2] ?? window.location.search;
  window.history.replaceState(window.history.state, '', target);
}

function SectionLoadError() {
  const [retrying, setRetrying] = useState(false);
  async function retry() {
    setRetrying(true);
    try {
      await activateUpdate();
    } catch {
      setRetrying(false);
    }
  }
  return <section className="panel" role="alert">
    <h2>No pudimos cargar esta sección</h2>
    <p>Revisa tu conexión y vuelve a intentarlo.</p>
    <button type="button" className="primary" onClick={retry} disabled={retrying}>
      {retrying ? 'Reintentando…' : 'Reintentar'}
    </button>
  </section>;
}

function sectionRoute([page]) {
  const route = { path: page, handle: { page }, errorElement: <SectionLoadError />, loader: () => preloadSectionAssets(page) };
  const loadView = sectionViews[page];
  if (!loadView) return { ...route, element: <WorkspacePage key={page} page={page} /> };
  return {
    ...route,
    lazy: async () => {
      const { default: View, initialSectionImage } = await loadView();
      if (initialSectionImage) await preloadImage(initialSectionImage);
      return { Component: () => <WorkspacePage page={page} View={View} /> };
    },
  };
}

export const router = createBrowserRouter([{
  element: <AuthLayout />,
  HydrateFallback: SectionLoading,
  errorElement: <SectionLoadError />,
  children: [
    { path: 'login', element: <LoginRoute /> },
    {
      element: <RequireAccount />,
      children: [
        { index: true, element: <ResumeRedirect /> },
        ...entries.map(sectionRoute),
        { path: '*', element: <ResumeRedirect /> },
      ],
    },
  ],
}], { basename: base });
