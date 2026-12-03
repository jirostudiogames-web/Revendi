import { useState } from 'react';
import { Brand, PixelSprite } from '../../shared/sprites/PixelSprite';
import { supabase } from '../../shared/api/supabase';

export default function Login({ onLogin }) {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  return <main className="login"><div className="login-card">
    <Brand />
    <PixelSprite name="stall" />
    <h1>{register ? 'Crea tu cuenta' : 'Inicia sesión'}</h1>
    <p>{supabase ? 'Usa tu correo y contraseña.' : 'Entra con la cuenta de demostración de Revendi.'}</p>
    <form onSubmit={async event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      const email = data.get('email').trim().toLowerCase();
      const password = data.get('password');
      setError(''); setMessage('');
      if (!supabase) {
        if (email === 'demo@revendi.mx' && password === 'Revendi123') onLogin();
        else setError('El correo o la contraseña no coinciden con la cuenta demo.');
        return;
      }
      setBusy(true);
      try {
        const result = register
          ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: new URL(import.meta.env.BASE_URL, window.location.origin).href } })
          : await supabase.auth.signInWithPassword({ email, password });
        if (result.error) throw result.error;
        if (register && !result.data.session) setMessage('Revisa tu bandeja y confirma el correo para entrar a Revendi.');
      } catch (error) {
        setError(error.code === 'email_not_confirmed' ? 'Confirma tu correo antes de entrar.' :
          error.code === 'invalid_credentials' ? 'Revisa tu correo y contraseña.' :
          'No se pudo ' + (register ? 'crear la cuenta' : 'iniciar sesión') + '. ' + error.message);
      } finally { setBusy(false); }
    }}>
      <label>Correo electrónico<input name="email" type="email" autoComplete="username" required /></label>
      <label>Contraseña<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required /></label>
      {error && <p role="alert" className="error">{error}</p>}
      {message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Un momento…' : register ? 'Registrarme' : 'Iniciar sesión'}</button>
    </form>
    {supabase
      ? <button type="button" className="text-button" disabled={busy} onClick={() => { setRegister(!register); setError(''); setMessage(''); }}>
          {register ? 'Ya tengo cuenta' : 'Crear una cuenta'}
        </button>
      : <div className="demo-help"><b>Cuenta demo</b><br />demo@revendi.mx · Revendi123</div>}
  </div></main>;
}
