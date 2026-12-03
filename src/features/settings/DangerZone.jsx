import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Trash2, TriangleAlert, X } from 'lucide-react';
import { useAuth } from '../auth/authStore';
import { useWorkspace } from '../../app/appStore';
import { supabase } from '../../shared/api/supabase';
import './danger-zone.css';

const actions = {
  reset: {
    title: 'Resetear datos', word: 'RESETEAR', rpc: 'revendi_reset_business_data',
    description: 'Borra tus movimientos, inventario, canales, progreso del Camino y premios. Conserva tu cuenta, perfil, amistades y preferencias.',
  },
  delete: {
    title: 'Eliminar cuenta', word: 'ELIMINAR', rpc: 'revendi_delete_own_account',
    description: 'Elimina tu cuenta y sus datos, incluidos el perfil, las amistades, los movimientos y el progreso.',
  },
};

function DangerConfirmation({ mode, account, onClose }) {
  const action = actions[mode];
  const dialog = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const resetState = useWorkspace(state => state.resetBusinessState);
  const setAccount = useAuth(state => state.setAccount);

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function confirm(event) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    if (form.get('confirmation').trim().toUpperCase() !== action.word) {
      setError('Escribe ' + action.word + ' para confirmar.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: account.email,
        password: form.get('password'),
      });
      if (authError || data.session?.user.id !== account.id) {
        setError('No pudimos confirmar tu contraseña. Intenta de nuevo.');
        return;
      }

      const { error: requestError } = await supabase.rpc(action.rpc);
      if (requestError) throw requestError;
      if (mode === 'reset') {
        resetState();
        onClose();
      } else {
        try { await supabase.auth.signOut({ scope: 'local' }); }
        finally { setAccount(null); }
      }
    } catch {
      setError('No pudimos completar la operación. Intenta de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="movement inventory-details danger-dialog" aria-labelledby="danger-confirm-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="panel-head">
      <div><h2 id="danger-confirm-title">{action.title}</h2><p>Esta acción es irreversible.</p></div>
      <button type="button" className="icon-button" aria-label="Cerrar" disabled={busy} onClick={onClose}><X size={21} /></button>
    </div>
    <p>{action.description}</p>
    <form onSubmit={confirm} aria-busy={busy}>
      <label>Escribe <strong>{action.word}</strong> para confirmar<input name="confirmation" required autoComplete="off" autoFocus /></label>
      <label>Tu contraseña<input name="password" type="password" required autoComplete="current-password" /></label>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="secondary" disabled={busy} onClick={onClose}>Cancelar</button>
        <button type="submit" className="primary danger-button" disabled={busy}>{busy ? 'Procesando…' : action.title}</button>
      </div>
    </form>
  </dialog>;
}

export default function DangerZone({ account }) {
  const [mode, setMode] = useState(null);
  return <section className="panel notification-settings danger-zone" aria-labelledby="danger-zone-title">
    <div className="danger-zone-heading">
      <TriangleAlert size={22} aria-hidden="true" /><h2 id="danger-zone-title">Zona de peligro</h2>
    </div>
    {(!account || !account.email) && <p>Inicia sesión con correo y contraseña para usar estas opciones.</p>}
    {Object.entries(actions).map(([id, action]) => {
      const Icon = id === 'reset' ? RotateCcw : Trash2;
      return <div className="danger-zone-row" key={id}>
        <div><h3>{action.title}</h3><p>{action.description}</p></div>
        <button type="button" className={'secondary danger-zone-trigger' + (id === 'delete' ? ' danger-button' : '')}
          disabled={!account?.email} onClick={() => setMode(id)}><Icon size={16} aria-hidden="true" /> {action.title}</button>
      </div>;
    })}
    {mode && <DangerConfirmation key={mode} mode={mode} account={account} onClose={() => setMode(null)} />}
  </section>;
}
