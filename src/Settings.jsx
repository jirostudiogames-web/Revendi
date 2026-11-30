import React, { useEffect, useState } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { supabase } from './supabase';
import './settings.css';

const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let worker;

export function registerWorker() {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return null;
  worker ??= navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js')
    .then(() => navigator.serviceWorker.ready)
    .catch(error => { worker = null; throw error; });
  return worker;
}

async function requestPush(action, fields = {}) {
  const { data, error } = await supabase.functions.invoke('revendi-push', { body: { action, ...fields } });
  if (error) {
    const details = await error.context?.json?.().catch(() => null);
    throw Object.assign(new Error(details?.message || 'No pudimos conectar con el servicio de notificaciones.'), {
      expired: details?.expired,
    });
  }
  return data;
}

function keyBytes(key) {
  return Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(key.length / 4) * 4, '=')), char => char.charCodeAt(0));
}

export default function Settings({ signedIn, onTestToast, onNotification }) {
  const [state, setState] = useState({ phase: 'loading' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const installRequired = ios && !standalone();
  const unsupported = !window.isSecureContext || !('serviceWorker' in navigator) ||
    !('PushManager' in window) || !('Notification' in window);
  const blocked = !signedIn || installRequired || unsupported;

  useEffect(() => {
    if (blocked) return;
    let active = true;
    (async () => {
      try {
        const registration = await registerWorker();
        const sub = await registration.pushManager.getSubscription();
        const config = await requestPush('status', { endpoint: sub?.endpoint });
        if (active) setState({ phase: 'ready', publicKey: config.publicKey, enabled: config.enabled, registration, sub });
      } catch (cause) {
        if (active) {
          setState({ phase: 'error' });
          setError(cause.message);
        }
      }
    })();
    return () => { active = false; };
  }, [blocked, retry]);

  const run = async task => {
    setBusy(true); setMessage(''); setError('');
    try { await task(); }
    catch (cause) { setError(cause.message || 'No se pudo completar la operación.'); }
    finally { setBusy(false); }
  };
  const enable = () => run(async () => {
    // Start this from the tap handler, before waiting on any network request.
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('Permite las notificaciones en los ajustes del navegador o del dispositivo.');
    let sub = await state.registration.pushManager.getSubscription();
    sub ??= await state.registration.pushManager.subscribe({
      userVisibleOnly: true, applicationServerKey: keyBytes(state.publicKey),
    });
    await requestPush('enable', { ...sub.toJSON(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    setState(current => ({ ...current, sub, enabled: true }));
    setMessage('Notificaciones activadas en este dispositivo.');
  });
  const test = () => run(async () => {
    try {
      const result = await requestPush('test', { endpoint: state.sub.endpoint });
      if (result.notification) onNotification(result.notification);
      setMessage('Prueba enviada a este dispositivo.');
    } catch (cause) {
      if (cause.expired) {
        await state.sub.unsubscribe().catch(() => {});
        setState(current => ({ ...current, sub: null, enabled: false }));
      }
      throw cause;
    }
  });
  const disable = () => run(async () => {
    await requestPush('disable', { endpoint: state.sub.endpoint });
    setState(current => ({ ...current, sub: null, enabled: false }));
    await state.sub.unsubscribe();
    setMessage('Notificaciones desactivadas en este dispositivo.');
  });

  return <><section className="panel notification-settings" aria-labelledby="push-title">
    <div className="panel-head">
      <div><h2 id="push-title">Notificaciones</h2><p>Activa los avisos de Revendi en este dispositivo.</p></div>
      {state.enabled && <span className="badge">Activadas</span>}
    </div>
    {installRequired && <p className="push-hint">En iPhone o iPad, abre Revendi en Safari, toca Compartir y elige <b>Agregar a pantalla de inicio</b>. Abre Revendi desde ese icono para activar los avisos.</p>}
    {!installRequired && unsupported && <p className="push-hint">Abre Revendi por HTTPS en un navegador compatible con notificaciones web.</p>}
    {!installRequired && !unsupported && !signedIn && <p className="push-hint">Inicia sesión con una cuenta de Revendi para activar las notificaciones.</p>}
    {!blocked && state.phase === 'loading' && <p role="status">Preparando las notificaciones…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    <div className="push-actions">
      <button className="primary" onClick={enable} disabled={blocked || busy || state.phase !== 'ready' || state.enabled}><Bell size={17} /> Activar notificaciones</button>
      <button className="secondary" onClick={test} disabled={busy || !state.enabled}><BellRing size={17} /> Enviar notificación de prueba</button>
    </div>
    {state.enabled && <button className="text-button" onClick={disable} disabled={busy}>Desactivar en este dispositivo</button>}
    {state.phase === 'error' && <button className="text-button" onClick={() => { setError(''); setState({ phase: 'loading' }); setRetry(i => i + 1); }}>Reintentar conexión</button>}
  </section>
  <section className="panel notification-settings toast-settings" aria-labelledby="toast-test-title">
    <div className="panel-head"><h2 id="toast-test-title">Avisos en pantalla</h2></div>
    <button type="button" className="secondary" onClick={onTestToast}>Probar toast</button>
  </section></>;
}
