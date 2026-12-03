import React, { useEffect, useState } from 'react';
import { supabase } from '../../shared/api/supabase';

const desktopQuery = '(min-width: 731px) and (pointer: fine), (min-width: 1367px)';

export default function TopbarQuote({ userId, onOpen }) {
  const [quote, setQuote] = useState(null);
  useEffect(() => {
    if (!userId) return;
    const media = matchMedia(desktopQuery);
    let controller;
    async function refresh() {
      controller?.abort();
      if (!media.matches || document.visibilityState === 'hidden') return;
      const request = new AbortController();
      controller = request;
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      try {
        const { data, error } = await supabase.rpc('revendi_daily_quote', { client_zone: timeZone })
          .abortSignal(request.signal).maybeSingle();
        if (!error && !request.signal.aborted) setQuote(data);
      } catch { /* Keep the last available phrase if the connection drops. */ }
    }
    void refresh();
    const timer = window.setInterval(refresh, 300_000);
    media.addEventListener('change', refresh);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      controller?.abort();
      clearInterval(timer);
      media.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [userId]);

  if (!userId || !quote) return null;
  return <button type="button" className="topbar-quote" aria-haspopup="dialog"
    aria-label={'Leer frase del día: ' + quote.body}
    style={{ '--marquee-duration': Math.max(13, quote.body.length / 5) + 's' }}
    onClick={() => onOpen({ title: 'Frase del día', body: quote.body, quote })}>
    <span className="topbar-quote-track" aria-hidden="true">
      <span>{quote.body}</span><span>{quote.body}</span>
    </span>
  </button>;
}
