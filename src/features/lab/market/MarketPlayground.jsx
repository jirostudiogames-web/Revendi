import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Gamepad2, Hand, RotateCcw, X,
} from 'lucide-react';
import './market-playground.css';

const directions = [
  { action: 'up', Icon: ArrowUp, label: 'Arriba' },
  { action: 'left', Icon: ArrowLeft, label: 'Izquierda' },
  { action: 'down', Icon: ArrowDown, label: 'Abajo' },
  { action: 'right', Icon: ArrowRight, label: 'Derecha' },
];
const keys = {
  ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down',
  ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right',
};
const objectives = {
  meet: 'Habla con el mercader del puesto morado.',
  gather: 'Recoge las tres manzanas de la plaza.',
  deliver: 'Lleva las manzanas de vuelta al mercader.',
  unlock: 'El mercader abrió el candado. Ve al cofre.',
  done: '¡Encargo cumplido! Encontraste 20 monedas de juego.',
};
const failureMessage = 'No pudimos cargar el mercado. Intenta reiniciar la escena.';

function MarketSession() {
  const stage = useRef(null);
  const held = useRef(new Map());
  const pendingAction = useRef(false);
  const [gameState, setGameState] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const parent = stage.current;
    parent.focus({ preventScroll: true });
    let current = true;
    let game;
    function clearControls() {
      held.current.clear();
      pendingAction.current = false;
    }
    function fail() {
      if (current) setFailed(true);
    }

    window.addEventListener('blur', clearControls);
    document.addEventListener('visibilitychange', clearControls);
    import('./marketScene').then(({ startMarket }) => {
      if (!current) return;
      game = startMarket(parent, {
        direction() {
          const active = new Set(held.current.values());
          return {
            x: Number(active.has('right')) - Number(active.has('left')),
            y: Number(active.has('down')) - Number(active.has('up')),
          };
        },
        takeAction() {
          const requested = pendingAction.current;
          pendingAction.current = false;
          return requested;
        },
      }, state => { if (current) setGameState(state); }, fail);
    }).catch(fail);

    return () => {
      current = false;
      clearControls();
      window.removeEventListener('blur', clearControls);
      document.removeEventListener('visibilitychange', clearControls);
      game?.destroy(true);
    };
  }, []);

  function pressKey(event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    const direction = keys[key];
    if (direction) {
      event.preventDefault();
      held.current.set(event.code, direction);
    } else if (['e', 'Enter', ' '].includes(key)) {
      event.preventDefault();
      if (!event.repeat) pendingAction.current = true;
    }
  }

  function releasePointer(event) {
    held.current.delete(event.pointerId);
  }

  return <>
    <div className="market-game-hud">
      <p role="status">{failed ? failureMessage : (gameState ? objectives[gameState.phase] : 'Cargando el mercado…')}</p>
      {gameState && <span className="market-game-counter">
        {gameState.phase === 'done' ? '20 monedas' : gameState.collected + ' / 3 manzanas'}
      </span>}
    </div>
    <div ref={stage} className="market-game-stage" tabIndex={0} role="group" aria-label="Escena jugable del mercado"
      aria-describedby="market-controls-help" onKeyDown={pressKey} onKeyUp={event => held.current.delete(event.code)}
      onBlur={() => {
        for (const key of held.current.keys()) if (typeof key === 'string') held.current.delete(key);
      }} />
    <p id="market-controls-help" className="market-keyboard">
      Usa <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> o las flechas para moverte y <kbd>E</kbd> para actuar.
      {gameState?.prompt && <strong className="market-keyboard-action"> <kbd>E</kbd> {gameState.prompt}</strong>}
    </p>
    <div className="market-touch-controls" aria-label="Controles táctiles">
      <div className="market-direction-pad">
        {directions.map(({ action, Icon, label }) => <button key={action} type="button"
          className={'secondary market-direction-' + action} aria-label={'Mover ' + label.toLowerCase()} disabled={failed}
          onPointerDown={event => {
            if (event.button !== 0) return;
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            held.current.set(event.pointerId, action);
          }}
          onPointerUp={releasePointer} onPointerCancel={releasePointer} onLostPointerCapture={releasePointer}>
          <Icon size={23} aria-hidden="true" />
        </button>)}
      </div>
      <button type="button" className="primary market-touch-action" disabled={failed || !gameState?.prompt}
        onClick={() => { pendingAction.current = true; }}><Hand size={19} aria-hidden="true" /> {gameState?.prompt || 'Interactuar'}</button>
    </div>
  </>;
}

export default function MarketPlayground() {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  return <section className="panel market-playground" aria-labelledby="market-title">
    <div className="market-playground-header">
      <div><h2 id="market-title"><Gamepad2 size={22} aria-hidden="true" /> Encargo en el mercado</h2>
        <p>Explora el pueblo, recoge manzanas y abre el cofre del mercader.</p></div>
      {open ? <div className="market-playground-actions">
        <button type="button" className="secondary" onClick={() => setSession(value => value + 1)}>
          <RotateCcw size={16} aria-hidden="true" /> Reiniciar
        </button>
        <button type="button" className="secondary" onClick={() => setOpen(false)}>
          <X size={16} aria-hidden="true" /> Cerrar juego
        </button>
      </div> : <button type="button" className="primary" onClick={() => setOpen(true)}>Jugar</button>}
    </div>
    {open && <MarketSession key={session} />}
  </section>;
}
