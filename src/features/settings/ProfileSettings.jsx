import React, { useState } from 'react';
import { today } from '../ledger/ledger';
import { supabase } from '../../shared/api/supabase';

export default function ProfileSettings({ account, profile, status, onSaved, onRetry }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function save(event) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = data.get('display_name').trim();
    const wizard = data.get('wizard_name').normalize('NFKC').trim();
    const birthday = data.get('birth_date') || null;
    setError(''); setMessage('');
    if (!name) { setError('Escribe el nombre que quieres usar.'); return; }
    if (Array.from(wizard).length < 3 || Array.from(wizard).length > 24) {
      setError('Tu nombre de mago debe tener de 3 a 24 caracteres.');
      return;
    }
    if (birthday && birthday > today()) {
      setError('La fecha de nacimiento debe ser de hoy o anterior.');
      return;
    }
    setSaving(true);
    try {
      const { data: saved, error } = await supabase.rpc('revendi_save_profile', {
        profile_name: name, profile_wizard_name: wizard, profile_birth_date: birthday,
      });
      if (error) throw error;
      const updated = Array.isArray(saved) ? saved[0] : saved;
      if (!updated) throw new Error('El servidor no devolvió el perfil.');
      form.elements.display_name.value = updated.display_name;
      form.elements.wizard_name.value = updated.wizard_name;
      onSaved(updated);
      setMessage('Perfil guardado.');
    } catch (cause) {
      setError(cause.code === '23505'
        ? 'Ese nombre de mago ya está en uso. Prueba con otro.'
        : 'No pudimos guardar tu perfil. Revisa los datos e inténtalo de nuevo.');
    } finally {
      setSaving(false);
    }
  }

  return <section className="panel notification-settings profile-settings" aria-labelledby="profile-title">
    <div className="panel-head"><div><h2 id="profile-title">Perfil</h2><p>Elige cómo quieres que Revendi te salude.</p></div></div>
    {status === 'unavailable' && <p>Inicia sesión para crear tu perfil.</p>}
    {status === 'loading' && <p role="status">Cargando tu perfil…</p>}
    {status === 'error' && <div><p className="error" role="alert">No pudimos cargar tu perfil.</p><button type="button" className="text-button" onClick={onRetry}>Reintentar</button></div>}
    {status === 'ready' && <form onSubmit={save}>
      <div className="profile-fields">
        <label>Nombre<input name="display_name" autoComplete="name" maxLength={80} required defaultValue={profile?.display_name || ''} /></label>
        <label>Nombre de mago<input name="wizard_name" autoComplete="nickname" maxLength={24} minLength={3} required
          defaultValue={profile?.wizard_name || ''} aria-describedby="wizard-help" />
          <small id="wizard-help">De 3 a 24 caracteres. Cada nombre de mago es único.</small>
        </label>
        <label>Fecha de nacimiento (opcional)<input name="birth_date" type="date" autoComplete="bday" max={today()} defaultValue={profile?.birth_date || ''} /></label>
        <label>Correo de la cuenta<input type="email" readOnly value={account?.email || ''} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <div><button type="submit" className="primary" disabled={saving}>{saving ? 'Guardando…' : 'Guardar perfil'}</button></div>
    </form>}
  </section>;
}
