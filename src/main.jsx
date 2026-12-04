import { useLayoutEffect } from 'react';
import { RouterProvider } from 'react-router-dom';
import { createRoot } from 'react-dom/client';
import './shared/styles/styles.css';
import './shared/styles/arcade.css';
import { router } from './app/router';
import PwaUpdateNotice from './shared/pwa/PwaUpdateNotice';

function hasInitialStyles() {
  return [...document.querySelectorAll('head link[rel="stylesheet"]')].every(link =>
    link.sheet?.cssRules.length > 0,
  );
}

function App() {
  useLayoutEffect(() => { window.revendiStartup.ready(); }, []);
  return <>
    <RouterProvider router={router} />
    <PwaUpdateNotice />
  </>;
}

function startApp() {
  if (!hasInitialStyles()) {
    window.revendiStartup.fail();
    return;
  }
  createRoot(document.getElementById('root')).render(<App />);
}

if (!hasInitialStyles() && document.readyState !== 'complete') {
  window.addEventListener('load', startApp, { once: true });
} else {
  startApp();
}
