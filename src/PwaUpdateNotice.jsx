import { useEffect, useState } from 'react';
import { activateUpdate, getWorkerRegistration } from './pwa';
import './pwa.css';

export default function PwaUpdateNotice() {
  const [available, setAvailable] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !navigator.serviceWorker) return;
    let alive = true;
    let registration;
    let installing;
    let checking = false;
    let controller = navigator.serviceWorker.controller;

    function showWaitingUpdate() {
      if (registration?.waiting) setAvailable(true);
    }

    function watchInstall() {
      installing?.removeEventListener('statechange', showWaitingUpdate);
      installing = registration.installing;
      installing?.addEventListener('statechange', showWaitingUpdate);
      showWaitingUpdate();
    }

    function onControllerChange() {
      const previous = controller;
      controller = navigator.serviceWorker.controller;
      if (previous && previous !== controller) setAvailable(true);
    }

    async function check() {
      if (checking || document.hidden || !navigator.onLine) return;
      checking = true;
      try {
        if (!registration) {
          const next = await getWorkerRegistration();
          if (!alive || !next) return;
          registration = next;
          registration.addEventListener('updatefound', watchInstall);
          watchInstall();
        }
        if (!registration.waiting && !registration.installing) await registration.update();
      } catch {
        // Keep the active release when the next release cannot be downloaded.
      } finally {
        if (alive) showWaitingUpdate();
        checking = false;
      }
    }

    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    window.addEventListener('focus', check);
    window.addEventListener('online', check);
    document.addEventListener('visibilitychange', check);
    const timer = window.setInterval(check, 60_000);
    check();
    return () => {
      alive = false;
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      window.removeEventListener('focus', check);
      window.removeEventListener('online', check);
      document.removeEventListener('visibilitychange', check);
      registration?.removeEventListener('updatefound', watchInstall);
      installing?.removeEventListener('statechange', showWaitingUpdate);
      window.clearInterval(timer);
    };
  }, []);

  async function apply() {
    setUpdating(true);
    setFailed(false);
    try {
      await activateUpdate();
    } catch {
      setUpdating(false);
      setFailed(true);
    }
  }

  if (!available) return null;
  return <aside className="pwa-update" aria-label="Actualización de Revendi">
    <p role="status">{failed ? 'No se pudo aplicar la actualización. Inténtalo de nuevo.' : 'Hay una nueva versión de Revendi.'}</p>
    <button type="button" className="primary" onClick={apply} disabled={updating}>
      {updating ? 'Actualizando…' : 'Actualizar'}
    </button>
  </aside>;
}
