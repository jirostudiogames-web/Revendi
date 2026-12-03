import React, { useEffect, useRef, useState } from 'react';
import { Image, X } from 'lucide-react';
import TrophySprite from './TrophySprite';
import { trophyAtLevel } from './storyTrophies';
import { wallpaperAtLevel } from './storyWallpapers';
import SpritePlayer from '../../shared/sprites/SpritePlayer';
import { chestClips, chestSheet } from './chestSprites';
import './chest-celebration.css';

const unlockTime = 1900;
const revealTime = 4100;
const sparks = [
  [-81, -21, 0, 14], [76, -27, 90, 13], [-59, -65, 60, 10], [50, -80, 110, 15],
  [-32, -85, 135, 11], [16, -92, 0, 17], [90, -55, 165, 9], [-90, -49, 180, 8],
  [-47, -45, 240, 7], [61, -47, 265, 8], [31, -67, 245, 6], [-18, -70, 295, 8],
];

export default function ChestCelebration({ celebration, claimedWallpapers, onClaimWallpaper, onClose }) {
  const { level, levels } = celebration;
  const [phase, setPhase] = useState('locked');
  const dialog = useRef(null);
  const doneButton = useRef(null);
  const showingRewards = phase === 'rewards';
  const rewards = levels.flatMap(chestLevel => {
    const trophy = trophyAtLevel.get(chestLevel);
    const wallpaper = wallpaperAtLevel.get(chestLevel);
    return [
      ...(trophy ? [{ kind: 'trophy', level: chestLevel, ...trophy }] : []),
      ...(wallpaper ? [{ kind: 'wallpaper', ...wallpaper }] : []),
    ];
  });
  const unclaimed = rewards.filter(item => item.kind === 'wallpaper' && !claimedWallpapers.includes(item.id));

  useEffect(() => { dialog.current.showModal(); }, []);
  useEffect(() => {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const openTimer = window.setTimeout(() => setPhase(current => current === 'locked' ? 'open' : current), reducedMotion ? 650 : unlockTime);
    const rewardsTimer = window.setTimeout(() => setPhase('rewards'), reducedMotion ? 1550 : revealTime);
    return () => { clearTimeout(openTimer); clearTimeout(rewardsTimer); };
  }, []);
  useEffect(() => {
    if (showingRewards) doneButton.current?.focus({ preventScroll: true });
  }, [showingRewards]);

  return <dialog ref={dialog} className={'movement inventory-details chest-celebration chest-phase-' + phase}
    aria-labelledby="chest-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <button type="button" className="icon-button chest-close" aria-label="Cerrar celebración" onClick={onClose}><X size={20} /></button>
    <div className="chest-stage" aria-hidden="true" style={{ '--chest-unlock-time': unlockTime + 'ms' }}>
      <span className="chest-halo" />
      {phase === 'open' && <span className="chest-rays" />}
      <div className="chest-display">
        <SpritePlayer sheet={chestSheet} clip={chestClips[phase]} className="chest-art" />
        {phase === 'locked' && <><span className="chest-key" /><span className="chest-lock-flash" /></>}
      </div>
      {phase === 'open' && <span className="chest-sparks">
        {sparks.map(([x, y, delay, size], index) => <i key={x} style={{
          '--spark-x': x + 'px', '--spark-y': y + 'px', '--spark-delay': delay + 'ms',
          '--spark-size': size + 'px', '--spark-color': index % 3 === 0 ? '#fff4ba' : '#ffd65b',
        }} />)}
      </span>}
    </div>
    {showingRewards ? <div className="chest-results">
      <h2 id="chest-title">¡Llegaste al nivel {level}!</h2>
      <p>{levels.length === 1 ? 'Abriste un cofre de Camino.' : `Abriste ${levels.length} cofres de Camino.`}</p>
      {rewards.length > 0 ? <ul className="chest-rewards" aria-label="Premios encontrados">
        {rewards.map(item => <li key={item.kind + '-' + item.level}>
          {item.kind === 'trophy'
            ? <TrophySprite icon={item.icon} className="chest-reward-icon" />
            : <span className="chest-reward-icon chest-wallpaper-icon"><Image size={22} aria-hidden="true" /></span>}
          <div><strong>{item.name || item.title}</strong>
            <small>{item.kind === 'trophy' ? 'Trofeo descubierto'
              : claimedWallpapers.includes(item.id) ? 'Fondo guardado en Galería' : 'Fondo para tu Galería'} · Nivel {item.level}</small></div>
        </li>)}
      </ul> : <p>Encontraste un cofre de exploración.</p>}
      <div className="chest-actions">
        {unclaimed.length > 0 && <button type="button" className="secondary" onClick={() => unclaimed.forEach(item => onClaimWallpaper(item.id))}>
          {unclaimed.length === 1 ? 'Recoger fondo' : 'Recoger fondos'}
        </button>}
        <button ref={doneButton} type="button" className="primary" onClick={onClose}>Continuar</button>
      </div>
    </div> : <div className="chest-intro">
      <h2 id="chest-title">{phase === 'locked' ? 'Abriendo cofre…' : '¡Cofre abierto!'}</h2>
      <button type="button" className="text-button" onClick={() => setPhase('rewards')}>Ver premios</button>
    </div>}
  </dialog>;
}
