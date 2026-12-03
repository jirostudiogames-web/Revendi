import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, RefreshCw, Search, Trophy, UserPlus, UsersRound, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import StoryAvatar from '../progression/StoryAvatar';
import TrophySprite from '../progression/TrophySprite';
import SectionLoading from '../../shared/ui/SectionLoading';
import { supabase } from '../../shared/api/supabase';
import './friends.css';

const actionMessages = {
  send: 'Solicitud enviada.',
  accept: 'Solicitud aceptada.',
  decline: 'Solicitud rechazada.',
  cancel: 'Solicitud cancelada.',
  remove: 'Amistad eliminada.',
};

function TrophyCollection({ trophies }) {
  if (!trophies.length) return <p className="friends-muted">Aún no hay trofeos desbloqueados.</p>;
  return <ul className="friends-trophy-list">
    {trophies.map(trophy => <li key={trophy.id}>
      <TrophySprite icon={trophy.icon} /><div><strong>{trophy.title}</strong><small>{trophy.description}</small></div>
    </li>)}
  </ul>;
}

function FriendRequest({ request, busy, onAction }) {
  return <li className="friends-person">
    <div><strong>{request.wizard_name}</strong>
      <small>{request.outgoing ? 'Solicitud enviada' : 'Quiere agregarte'}</small>
    </div>
    <div className="friends-person-actions">
      {request.outgoing ? <button type="button" className="secondary" disabled={busy}
        onClick={() => onAction(request.wizard_id, 'cancel')}>Cancelar</button> : <>
        <button type="button" className="primary" aria-label={'Aceptar solicitud de ' + request.wizard_name} disabled={busy}
          onClick={() => onAction(request.wizard_id, 'accept')}><Check size={17} /> Aceptar</button>
        <button type="button" className="secondary" aria-label={'Rechazar solicitud de ' + request.wizard_name} disabled={busy}
          onClick={() => onAction(request.wizard_id, 'decline')}><X size={17} /></button>
      </>}
    </div>
  </li>;
}

function FriendsDashboard({ profile }) {
  const [overview, setOverview] = useState(null);
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [searchError, setSearchError] = useState('');
  const [loadError, setLoadError] = useState(false);
  const requestNumber = useRef(0);
  const refresh = useCallback(async signal => {
    const request = ++requestNumber.current;
    let query = supabase.rpc('revendi_friends_overview');
    if (signal) query = query.abortSignal(signal);
    try {
      const { data, error } = await query;
      if (signal?.aborted || request !== requestNumber.current) return;
      if (error) throw error;
      setOverview(data);
      setLoadError(false);
    } catch {
      if (!signal?.aborted && request === requestNumber.current) setLoadError(true);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const update = () => { if (document.visibilityState === 'visible') void refresh(controller.signal); };
    void refresh(controller.signal);
    window.addEventListener('focus', update);
    const timer = window.setInterval(update, 30_000);
    return () => {
      controller.abort();
      window.removeEventListener('focus', update);
      window.clearInterval(timer);
    };
  }, [refresh]);

  async function findWizards(event) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('wizard')).trim();
    if (name.length < 2) {
      setSearchError('Escribe al menos dos caracteres.');
      return;
    }
    setSearching(true);
    setSearchError('');
    setResults(null);
    try {
      const { data, error } = await supabase.rpc('revendi_find_wizards', { search_name: name });
      if (error) throw error;
      setResults(data);
    } catch (error) {
      setSearchError(error.code === 'PT429' ? error.message : 'No pudimos buscar magos. Intenta de nuevo.');
    } finally {
      setSearching(false);
    }
  }

  async function act(wizardId, action) {
    setBusy(true);
    setNotice('');
    try {
      const { error } = await supabase.rpc('revendi_manage_friend', { target_id: wizardId, action });
      if (error) throw error;
      await refresh();
      setNotice(actionMessages[action]);
    } catch (error) {
      setNotice(error.code === 'PT429' ? error.message : 'No pudimos completar la solicitud. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  const board = overview?.board ?? [];
  const requests = overview?.requests ?? [];
  const self = board.find(wizard => wizard.is_me);
  const relations = new Map([
    ...board.filter(wizard => !wizard.is_me).map(wizard => [wizard.wizard_id, 'friends']),
    ...requests.map(request => [request.wizard_id, request.outgoing ? 'sent' : 'received']),
  ]);

  if (!overview && !loadError) return <SectionLoading name="Amigos" workspace />;

  return <div className="friends-dashboard">
    <section className="panel friends-profile" aria-labelledby="friends-profile-title">
      {self && <StoryAvatar level={self.level} className="friends-avatar" />}
      <div>
        <h2 id="friends-profile-title">{profile.wizard_name}</h2>
        <p>{profile.display_name}</p>
        {self && <div className="friends-profile-stats">
          <span>Nivel <b>{self.level}</b></span>
          <span><Trophy size={16} aria-hidden="true" /> <b>{self.trophy_count}</b> trofeos</span>
          <span><UsersRound size={16} aria-hidden="true" /> <b>{board.length - 1}</b> amigos</span>
        </div>}
        <Link className="secondary friends-link" to="/configuracion">Editar perfil</Link>
      </div>
      {self && <details className="friends-own-trophies">
        <summary>Mis trofeos <ChevronDown size={17} aria-hidden="true" /></summary>
        <TrophyCollection trophies={self.trophies} />
      </details>}
    </section>

    <div className="friends-tools">
      <section className="panel friends-panel" aria-labelledby="friends-search-title">
        <h2 id="friends-search-title">Buscar magos</h2>
        <form className="friends-search" onSubmit={findWizards}>
          <input type="search" name="wizard" aria-label="Nombre de mago" placeholder="Nombre de mago"
            minLength={2} maxLength={24} required />
          <button className="primary" type="submit" disabled={searching}><Search size={17} /> Buscar</button>
        </form>
        {searching && <p role="status">Buscando…</p>}
        {searchError && <p className="error" role="alert">{searchError}</p>}
        {results?.length === 0 && <p className="friends-muted">No encontramos magos con ese nombre.</p>}
        {!!results?.length && <ul className="friends-list">
          {results.map(wizard => {
            const relationship = overview ? relations.get(wizard.wizard_id) ?? 'none' : wizard.relationship;
            return <li className="friends-person" key={wizard.wizard_id}>
              <strong>{wizard.wizard_name}</strong>
              {relationship === 'none' ? <button type="button" className="secondary" disabled={busy}
                onClick={() => act(wizard.wizard_id, 'send')}><UserPlus size={17} /> Agregar</button>
                : <span className="badge">{relationship === 'friends' ? 'Amigos' : relationship === 'sent' ? 'Enviada' : 'Recibida'}</span>}
            </li>;
          })}
        </ul>}
      </section>

      <section className="panel friends-panel" aria-labelledby="friends-requests-title">
        <h2 id="friends-requests-title">Solicitudes {requests.some(request => !request.outgoing) && <span className="badge">
          {requests.filter(request => !request.outgoing).length} nuevas
        </span>}</h2>
        {overview && !requests.length && <p className="friends-muted">No hay solicitudes pendientes.</p>}
        {!!requests.length && <ul className="friends-list">
          {requests.map(request => <FriendRequest key={request.wizard_id} request={request} busy={busy} onAction={act} />)}
        </ul>}
      </section>
    </div>

    {notice && <p className="feedback" role="status">{notice}</p>}
    <section className="panel friends-panel" aria-labelledby="friends-board-title">
      <div className="friends-board-heading">
        <div><h2 id="friends-board-title">Tablero de amigos</h2><p>Ordenado por nivel y, en caso de empate, por trofeos.</p></div>
        <button className="secondary" type="button" onClick={() => refresh()}><RefreshCw size={16} /> Actualizar</button>
      </div>
      {loadError && <p className="error" role="alert">No pudimos actualizar Amigos.</p>}
      {self && board.length === 1 && <p className="friends-muted">Agrega a un mago para comparar sus recorridos.</p>}
      {!!board.length && <ol className="friends-board">
        {board.map(wizard => <li key={wizard.wizard_id} className={wizard.is_me ? 'friends-board-self' : undefined}>
          <details>
            <summary className="friends-board-row">
              <span className="friends-rank" aria-label={'Puesto ' + wizard.rank}>{wizard.rank}</span>
              <strong>{wizard.wizard_name} {wizard.is_me && <small>· Tú</small>}</strong>
              <span className="friends-board-level">Nivel <b>{wizard.level}</b></span>
              <span className="friends-board-count"><Trophy size={16} aria-hidden="true" /> <b>{wizard.trophy_count}</b><span className="friends-sr"> trofeos</span></span>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="friends-board-detail">
              <StoryAvatar level={wizard.level} className="friends-board-avatar" />
              <div>
                <TrophyCollection trophies={wizard.trophies} />
                {!wizard.is_me && <button type="button" className="text-button" disabled={busy}
                  onClick={() => act(wizard.wizard_id, 'remove')}>Quitar de amigos</button>}
              </div>
            </div>
          </details>
        </li>)}
      </ol>}
    </section>
  </div>;
}

export default function Friends({ account, profile, profileStatus, onRetry }) {
  if (!account) return <section className="panel friends-panel"><p>Inicia sesión con tu cuenta para agregar amigos.</p></section>;
  if (profileStatus === 'loading') return <p role="status">Cargando tu perfil…</p>;
  if (profileStatus === 'error') return <section className="panel friends-panel">
    <p role="alert">No pudimos cargar tu perfil.</p>
    <button type="button" className="secondary" onClick={onRetry}>Reintentar</button>
  </section>;
  if (!profile) return <section className="panel friends-panel">
    <h2>Elige tu nombre de mago</h2><p>Lo usarán tus amigos para encontrarte y ver tus trofeos.</p>
    <Link to="/configuracion" className="primary friends-link">Crear perfil</Link>
  </section>;
  return <FriendsDashboard profile={profile} />;
}
