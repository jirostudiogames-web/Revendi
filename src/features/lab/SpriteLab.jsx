import React, { useMemo, useRef, useState } from 'react';
import { FlaskConical, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import SpritePlayer from '../../shared/sprites/SpritePlayer';
import { spriteCatalog } from './spriteCatalog';
import { spriteCrop } from '../../shared/sprites/spriteTimeline';
import ChestCelebration from '../progression/ChestCelebration';
import MarketPlayground from './market/MarketPlayground';
import './sprite-lab.css';

const chestDemo = { level: 2, levels: [2] };
export const initialSectionImage = spriteCatalog[0].sheet.image;
const modes = [
  ['once', 'Una vez'],
  ['loop', 'Bucle'],
  ['ping-pong', 'Ida y vuelta'],
];

function AtlasInspector({ asset }) {
  const sprite = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [requestedPlayback, setRequestedPlayback] = useState(false);
  const [finished, setFinished] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [mode, setMode] = useState(asset.clip.mode ?? 'once');
  const [fps, setFps] = useState(null);
  const [showCrop, setShowCrop] = useState(true);
  const [showCelebration, setShowCelebration] = useState(false);
  const [demoClaims, setDemoClaims] = useState([]);
  const clip = useMemo(() => fps === null ? { ...asset.clip, mode } : {
    ...asset.clip,
    mode,
    fps,
    frames: asset.clip.frames.map(frame => ({ ...frame, duration: 1000 / fps })),
  }, [asset, mode, fps]);
  const timingLabel = fps !== null ? fps + ' FPS' : clip.frames.some(entry => entry.duration !== undefined)
    ? 'Ritmo original por fotograma' : (clip.fps ?? 8) + ' FPS';
  const frame = clip.frames[frameIndex] ?? clip.frames[0];
  const crop = spriteCrop(asset.sheet, frame);

  function seek(index) {
    setPlaying(false);
    setFinished(false);
    sprite.current?.seekFrame(Math.min(clip.frames.length - 1, Math.max(0, index)));
  }

  function applyFps(event) {
    event.preventDefault();
    const input = event.currentTarget.elements.fps;
    const value = input.value === '' ? null : input.valueAsNumber;
    if (value !== null && (value <= 0 || !Number.isFinite(2000 * clip.frames.length / value))) {
      input.setCustomValidity('Escribe un número de FPS mayor que cero.');
      input.reportValidity();
      return;
    }
    if (value === fps) return;
    seek(0);
    setFps(value);
  }

  function toggle() {
    if (playing) { setPlaying(false); return; }
    if (finished) sprite.current?.seekFrame(0);
    setFinished(false);
    setRequestedPlayback(true);
    setPlaying(true);
  }

  return <div className="sprite-lab-grid">
    <section className="panel sprite-lab-panel" aria-labelledby="lab-atlas-title">
      <h2 id="lab-atlas-title">Hoja completa</h2>
      <p>{asset.width} × {asset.height} px · {clip.frames.length} fotogramas del clip</p>
      <div className="sprite-lab-atlas sprite-lab-checkers">
        <img src={asset.sheet.image} width={asset.width} height={asset.height} alt={'Hoja de sprites: ' + asset.name} />
        {showCrop && <span className="sprite-lab-crop" aria-hidden="true" style={{
          left: crop.left + '%', top: crop.top + '%', width: crop.width + '%', height: crop.height + '%',
        }} />}
      </div>
      <label className="sprite-lab-check">
        <input type="checkbox" checked={showCrop} onChange={event => setShowCrop(event.target.checked)} />
        Mostrar el recorte actual
      </label>
    </section>

    <section className="panel sprite-lab-panel" aria-labelledby="lab-player-title">
      <h2 id="lab-player-title">Reproductor</h2>
      <p>{asset.clipName} · {timingLabel}</p>
      <div className="sprite-lab-stage sprite-lab-checkers">
        <SpritePlayer ref={sprite} sheet={asset.sheet} clip={clip} className="sprite-lab-preview"
          paused={!playing} allowMotion={requestedPlayback || !playing}
          onFrame={setFrameIndex} onFinish={() => { setPlaying(false); setFinished(true); }} />
      </div>
      <div className="sprite-lab-transport" aria-label="Controles de reproducción">
        <button type="button" className="secondary" onClick={() => seek(0)} aria-label="Volver al inicio" title="Volver al inicio"><RotateCcw size={17} /></button>
        <button type="button" className="secondary" onClick={() => seek(frameIndex - 1)} disabled={frameIndex === 0} aria-label="Fotograma anterior"><SkipBack size={17} /></button>
        <button type="button" className="primary" onClick={toggle}>
          {playing ? <Pause size={17} /> : <Play size={17} />} {playing ? 'Pausar' : finished ? 'Repetir' : 'Reproducir'}
        </button>
        <button type="button" className="secondary" onClick={() => seek(frameIndex + 1)} disabled={frameIndex === clip.frames.length - 1} aria-label="Fotograma siguiente"><SkipForward size={17} /></button>
      </div>
      <div className="sprite-lab-options">
        <label>Modo<select value={mode} onChange={event => {
          seek(0);
          setMode(event.target.value);
        }}>{modes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <form className="sprite-lab-fps" onSubmit={applyFps}>
          <label>FPS<input name="fps" type="number" step="any" inputMode="decimal" placeholder="Original"
            aria-describedby="lab-fps-help" onInput={event => event.target.setCustomValidity('')} /></label>
          <button type="submit" className="secondary">Aplicar</button>
          <small id="lab-fps-help">Déjalo vacío para usar el ritmo original.</small>
        </form>
      </div>
      {asset.id === 'chests' && <button type="button" className="text-button sprite-lab-celebration" onClick={() => {
        setPlaying(false);
        setDemoClaims([]);
        setShowCelebration(true);
      }}>Ver apertura completa del juego</button>}
    </section>

    <section className="panel sprite-lab-panel sprite-lab-sequence" aria-labelledby="lab-frames-title">
      <h2 id="lab-frames-title">Fotogramas</h2>
      <p>{frameIndex + 1} / {clip.frames.length} · {frame.name} · {Math.round(frame.duration ?? 1000 / (clip.fps ?? 8))} ms</p>
      <ol className="sprite-lab-frames">
        {clip.frames.map((entry, index) => <li key={entry.name}>
          <button type="button" aria-pressed={index === frameIndex} onClick={() => seek(index)}>
            <span className="sprite-lab-thumb sprite-lab-checkers">
              <SpritePlayer sheet={asset.sheet} clip={{ frames: [entry] }} />
            </span>
            <span>{entry.name}</span>
          </button>
        </li>)}
      </ol>
    </section>

    {showCelebration &&
      <ChestCelebration celebration={chestDemo} claimedWallpapers={demoClaims}
        onClaimWallpaper={id => setDemoClaims(previous => [...new Set([...previous, id])])}
        onClose={() => setShowCelebration(false)} />}

  </div>;
}

export default function SpriteLab() {
  const [assetId, setAssetId] = useState(spriteCatalog[0].id);
  const [clipId, setClipId] = useState(null);
  const asset = spriteCatalog.find(item => item.id === assetId);
  const selectedClip = asset.clips?.find(item => item.id === clipId) ?? asset.clips?.[0];
  const playable = selectedClip ? { ...asset, clip: selectedClip.clip, clipName: selectedClip.name } : asset;
  return <section className="sprite-lab">
    <header className="panel sprite-lab-header">
      <div className="sprite-lab-heading"><FlaskConical size={28} aria-hidden="true" /><div>
        <h1>Laboratorio</h1><p>Elige una hoja y revisa cómo se reproduce cada fotograma.</p>
      </div></div>
      <div className="sprite-lab-selectors">
        <label>Hoja de sprites<select value={assetId} onChange={event => {
          setAssetId(event.target.value);
          setClipId(null);
        }}>{spriteCatalog.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        {selectedClip && <label>Animación<select value={selectedClip.id} onChange={event => setClipId(event.target.value)}>
          {asset.clips.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select></label>}
      </div>
    </header>
    <MarketPlayground />
    <AtlasInspector key={assetId + ':' + (selectedClip?.id ?? '')} asset={playable} />
  </section>;
}
