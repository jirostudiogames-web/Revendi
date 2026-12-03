import React, { useState } from 'react';
import { Archive, Pencil, Plus, RotateCcw } from 'lucide-react';
import { useWorkspace } from '../../app/appStore';
import './sales-channels.css';

function ChannelRow({ channel, onSave, onNotice }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(updates, message) {
    setBusy(true);
    setError('');
    try {
      await onSave(channel.id, updates);
      setEditing(false);
      onNotice(message);
    } catch (cause) {
      setError(cause.message || 'No se pudo actualizar el canal.');
    } finally {
      setBusy(false);
    }
  }

  return <li className="sales-channel-row">
    {editing ? <form className="sales-channel-form" onSubmit={event => {
      event.preventDefault();
      const name = new FormData(event.currentTarget).get('channelName');
      void save({ name }, 'Canal actualizado.');
    }}>
      <label>Nombre del canal<input name="channelName" defaultValue={channel.name} required maxLength={60} autoFocus /></label>
      <button type="submit" className="primary" disabled={busy}>Guardar</button>
      <button type="button" className="secondary" disabled={busy} onClick={() => { setEditing(false); setError(''); }}>Cancelar</button>
    </form> : <>
      <div className="sales-channel-name"><strong>{channel.name}</strong>{channel.archived && <span className="badge muted">Archivado</span>}</div>
      <div className="sales-channel-actions">
        <button type="button" className="secondary" aria-label={'Renombrar ' + channel.name} title="Renombrar"
          disabled={busy} onClick={() => { setEditing(true); setError(''); }}><Pencil size={16} /></button>
        <button type="button" className="secondary" disabled={busy}
          onClick={() => save({ archived: !channel.archived }, channel.archived ? 'Canal reactivado.' : 'Canal archivado.')}>
          {channel.archived ? <RotateCcw size={16} /> : <Archive size={16} />}
          {channel.archived ? 'Reactivar' : 'Archivar'}
        </button>
      </div>
    </>}
    {error && <p role="alert" className="error">{error}</p>}
  </li>;
}

export default function SalesChannelSettings() {
  const channels = useWorkspace(state => state.salesChannels);
  const status = useWorkspace(state => state.salesChannelsStatus);
  const reload = useWorkspace(state => state.loadChannels);
  const saveChannel = useWorkspace(state => state.saveChannel);
  const notify = useWorkspace(state => state.notify);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function addChannel(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = new FormData(form).get('channelName');
    setBusy(true);
    setError('');
    try {
      await saveChannel(null, { name });
      form.reset();
      notify('Canal agregado.');
    } catch (cause) {
      setError(cause.message || 'No se pudo agregar el canal.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel notification-settings sales-channel-settings" aria-labelledby="sales-channels-title">
    <div className="panel-head"><div><h2 id="sales-channels-title">Canales de venta</h2>
      <p>Crea los canales que usas para vender y elige uno al registrar una venta.</p></div></div>
    {status === 'loading' && <p role="status">Cargando tus canales…</p>}
    {status === 'error' && <p role="alert" className="error">No pudimos cargar los canales. <button type="button" className="text-button" onClick={() => reload()}>Reintentar</button></p>}
    {status === 'ready' && <>
      <form className="sales-channel-form" onSubmit={addChannel}>
        <label>Nombre del canal<input name="channelName" placeholder="Ej. Facebook Marketplace" required maxLength={60} /></label>
        <button type="submit" className="primary" disabled={busy}><Plus size={17} /> Agregar canal</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {channels.length ? <ul className="sales-channel-list">
        {channels.map(channel => <ChannelRow key={channel.id} channel={channel} onSave={saveChannel} onNotice={notify} />)}
      </ul> : <p className="sales-channel-empty">Todavía no tienes canales.</p>}
    </>}
  </section>;
}
