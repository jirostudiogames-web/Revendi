import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import { supabase } from '../../shared/api/supabase';
import './notifications.css';

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Mexico_City';
const inboxFields = 'id,kind,title,body,created_at,read_at,quote:revendi_quotes(author,source_url)';

export function DailySettings({ account, onQuote }) {
  const userId = account?.id;
  const [time, setTime] = useState('08:00');
  const [enabled, setEnabled] = useState(true);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const lastQuote = useRef(null);
  const timeZone = zone();

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    supabase.from('revendi_notification_preferences').select('enabled,daily_time')
      .eq('owner_id', userId).abortSignal(controller.signal).maybeSingle().then(({ data, error }) => {
        if (controller.signal.aborted) return;
        if (error) { setError('No pudimos cargar tu horario.'); return; }
        if (data) { setTime(data.daily_time.slice(0, 5)); setEnabled(data.enabled); }
        setReady(true);
      });
    return () => controller.abort();
  }, [userId]);

  async function run(action, task) {
    setBusy(action); setError(''); setFeedback('');
    try { await task(); }
    catch (cause) { setError(cause.message || 'No pudimos completar la operación.'); }
    finally { setBusy(''); }
  }

  return <section className="panel notification-settings toast-settings" aria-labelledby="daily-title">
    <div className="panel-head"><div><h2 id="daily-title">Frase del día</h2><p>Una idea para empezar el día y seguir avanzando con tu negocio.</p></div></div>
    {!userId && <p>Inicia sesión para guardar tu horario y recibir frases.</p>}
    {userId && <form onSubmit={event => {
      event.preventDefault();
      void run('save', async () => {
        const { error } = await supabase.rpc('revendi_save_reminder', {
          reminder_enabled: enabled, reminder_time: time, reminder_zone: timeZone,
        });
        if (error) throw error;
        setFeedback(enabled ? 'Horario guardado.' : 'Frase diaria pausada.');
      });
    }}>
      <label className="daily-toggle"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} disabled={!ready || !!busy} /> Recibir una frase cada día</label>
      <label className="daily-time">Hora local<input type="time" required value={time} onChange={event => setTime(event.target.value)} disabled={!ready || !enabled || !!busy} /><small>{timeZone.replaceAll('_', ' ')}</small></label>
      <div><button className="primary" disabled={!ready || !!busy}>{busy === 'save' ? 'Guardando…' : 'Guardar horario'}</button></div>
    </form>}
    <div className="push-actions">
      <button type="button" className="secondary" disabled={!userId || !!busy} onClick={() => run('quote', async () => {
        const { data, error } = await supabase.from('revendi_quotes').select('id,body,author,source_url');
        if (error) throw error;
        const alternatives = data.filter(item => item.id !== lastQuote.current);
        const pool = alternatives.length ? alternatives : data;
        if (!pool.length) throw new Error('Todavía no hay frases disponibles.');
        const quote = pool[Math.floor(Math.random() * pool.length)];
        lastQuote.current = quote.id;
        onQuote({ title: 'Una frase para ti', body: quote.body, quote });
      })}>{busy === 'quote' ? 'Buscando…' : 'Dame una frase aleatoria'}</button>
    </div>
    {feedback && <p role="status">{feedback}</p>}
    {error && <p className="error" role="alert">{error}</p>}
  </section>;
}

export function NotificationCenter({ account, incoming, onIncoming, paused }) {
  const userId = account?.id;
  const [searchParams, setSearchParams] = useSearchParams();
  const dialog = useRef(null);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [view, setView] = useState(null);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState(false);
  const [latest, setLatest] = useState(null);
  const presented = useRef(new Set());
  const refresh = useCallback(async () => {
    if (!userId) return;
    const [list, count] = await Promise.all([
      supabase.from('revendi_inbox').select(inboxFields).eq('owner_id', userId).order('created_at', { ascending: false }).limit(50),
      supabase.from('revendi_inbox').select('id', { count: 'exact', head: true }).eq('owner_id', userId).is('read_at', null),
    ]);
    if (list.error || count.error) { setError('No pudimos cargar las notificaciones.'); return; }
    setItems(list.data); setUnread(count.count ?? 0); setError('');
    setLatest(list.data.find(item => !item.read_at) ?? null);
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    const wake = event => {
      if (event?.data?.type === 'revendi-notification-open') setView({ type: 'inbox' });
      if (document.visibilityState === 'visible') void refresh();
    };
    void refresh();
    const timer = window.setInterval(wake, 30000);
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    navigator.serviceWorker?.addEventListener('message', wake);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
      navigator.serviceWorker?.removeEventListener('message', wake);
    };
  }, [refresh, userId]);

  useEffect(() => {
    if (!userId || !searchParams.has('avisos')) return;
    const updated = new URLSearchParams(searchParams);
    updated.delete('avisos');
    setSearchParams(updated, { replace: true, preventScrollReset: true });
    setView({ type: 'inbox' });
  }, [searchParams, setSearchParams, userId]);

  useEffect(() => {
    if (paused) return;
    if (incoming) {
      if (incoming.id) { presented.current.add(incoming.id); void refresh(); }
      setView({ type: 'detail', item: incoming }); onIncoming(null);
      return;
    }
    if (!view && latest && !presented.current.has(latest.id)) {
      presented.current.add(latest.id);
      setView({ type: 'detail', item: latest });
    }
  }, [incoming, latest, onIncoming, paused, refresh, view]);

  const showing = view !== null;
  useEffect(() => {
    if (showing && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [showing]);

  const close = () => setView(null);
  const markRead = async item => {
    setMarking(true);
    const { error } = await supabase.from('revendi_inbox').update({ read_at: new Date().toISOString() })
      .eq('id', item.id).eq('owner_id', userId).is('read_at', null);
    setMarking(false);
    if (error) { setError('No pudimos marcar este aviso como leído.'); return; }
    setView({ type: 'inbox' });
    void refresh();
  };
  if (!userId) return null;
  const selected = view?.item;
  const quoteSource = /^https:\/\//i.test(selected?.quote?.source_url ?? '') ? selected.quote.source_url : null;
  return <>
    <button type="button" className="icon-button notification-bell" aria-haspopup="dialog"
      aria-label={unread ? `Notificaciones, ${unread} sin leer` : 'Notificaciones'}
      onClick={() => { setView({ type: 'inbox' }); void refresh(); }}>
      <span className="notification-bell-art" aria-hidden="true" />{unread > 0 && <span className="notification-dot" aria-hidden="true" />}
    </button>
    {view && <dialog ref={dialog} className="movement inventory-details notification-dialog" aria-labelledby="notification-title"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="panel-head"><h2 id="notification-title">{selected?.title || 'Notificaciones'}</h2>
        <button className="icon-button" aria-label="Cerrar notificación" onClick={close}><X size={20} /></button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {selected ? <>
        <div className="notification-scroll-art" aria-hidden="true" />
        <p className="notification-copy">{selected.body}</p>
        {selected.quote && <p className="notification-author">{quoteSource
          ? <>Adaptación de <a href={quoteSource} target="_blank" rel="noopener noreferrer">{selected.quote.author}</a></>
          : selected.quote.author}</p>}
        <div className="form-actions">
          {selected.id && !selected.read_at && <button className="primary" disabled={marking} onClick={() => markRead(selected)}>Marcar como leída</button>}
          {selected.id && <button className="secondary" onClick={() => setView({ type: 'inbox' })}>Ver bandeja</button>}
        </div>
      </> : items.length ? <ul className="notification-list">{items.map(item =>
        <li key={item.id}><button type="button" onClick={() => { presented.current.add(item.id); setView({ type: 'detail', item }); }}>
          <strong>{!item.read_at && <span className="notification-list-dot" aria-label="Sin leer" />}{item.title}</strong><small>{item.body}</small>
        </button></li>)}</ul> : <p>No tienes notificaciones.</p>}
    </dialog>}
  </>;
}
