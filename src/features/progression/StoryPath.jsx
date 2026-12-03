import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, ChevronLeft, ChevronRight, MapPin, Trophy, X } from 'lucide-react';
import { storyBackgrounds, wallpaperAtLevel } from './storyWallpapers';
import { chapters, stations } from './storyLevels';
import StoryAvatar from './StoryAvatar';
import TrophySprite from './TrophySprite';
import { chestLevels, countTrophies, trophies, trophyAtLevel } from './storyTrophies';
import './story-path.css';

const stationGoal = station => station.profitGoal == null
  ? station.goal : '$' + station.profitGoal.toLocaleString('es-MX') + ' de ganancia neta';
const abbreviateGoal = amount => amount >= 1000 ? (amount / 1000) + 'k' : String(amount);

const stageState = (index, activeIndex) => index < activeIndex ? 'complete' : index === activeIndex ? 'current' : 'locked';
const stateLabel = { complete: 'Completada', current: 'Nivel actual', locked: 'Por desbloquear' };
const pathPoints = [26, 75, 25, 75];

function Trail({ position, lit }) {
  const from = pathPoints[position] * 10;
  const to = pathPoints[position + 1] * 10;
  const direction = from < to ? 80 : -80;
  const line = `M ${from},0 C ${from + direction},83 ${to - direction},37 ${to},120`;
  return <svg aria-hidden="true" className={'story-trail ' + (lit ? 'story-trail-lit' : '')} viewBox="0 0 1000 120" preserveAspectRatio="none">
    <path className="story-trail-shadow" d={line} vectorEffect="non-scaling-stroke" />
    <path className="story-trail-line" d={line} vectorEffect="non-scaling-stroke" />
  </svg>;
}

function StationDetails({ index, activeIndex, highestLevel, claimedWallpapers, onClaimWallpaper, onClose }) {
  const dialog = useRef(null);
  const station = stations[index];
  const trophy = index < highestLevel ? trophyAtLevel.get(index + 1) : undefined;
  const wallpaper = wallpaperAtLevel.get(index + 1);
  const canClaim = wallpaper && wallpaper.level <= highestLevel;
  const claimed = wallpaper && claimedWallpapers.includes(wallpaper.id);
  const state = stageState(index, activeIndex);
  useEffect(() => { dialog.current.showModal(); }, []);

  return <dialog ref={dialog} className="movement inventory-details story-dialog" aria-labelledby="station-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="panel-head">
      <div><span className="story-level">Nivel {index + 1} · {stateLabel[state]}</span><h2 id="station-title">{station.title}</h2></div>
      <button type="button" className="icon-button" aria-label="Cerrar estación" onClick={onClose}><X size={20} /></button>
    </div>
    <StoryAvatar level={index + 1} locked={index + 1 > highestLevel} className="story-character-preview" />
    <p>{station.description}</p>
    <dl className="story-details">
      <div><dt>Para desbloquear</dt><dd>{stationGoal(station)}</dd></div>
      <div><dt>Recompensa</dt><dd>{station.reward}</dd></div>
      {trophy && <div><dt>Trofeo descubierto</dt><dd>{trophy.name}</dd></div>}
      {wallpaper && <div><dt>Fondo en el cofre</dt><dd>{wallpaper.title}</dd></div>}
    </dl>
    {wallpaper && <div className="form-actions">
      {claimed ? <span className="badge">Guardado en Galería</span>
        : canClaim ? <button type="button" className="primary" onClick={() => onClaimWallpaper(wallpaper.id)}>Recoger fondo</button>
        : <small>El cofre se abre al alcanzar este nivel.</small>}
    </div>}
  </dialog>;
}

function scrollToStation(station) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  station?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth', block: 'center' });
}

export default function StoryPath({ path, demo, activeIndex, highestLevel, claimedWallpapers, isTesting, onLevelChange, onUseRealLevel, onOpenTrophies, onClaimWallpaper }) {
  const [selected, setSelected] = useState(null);
  const current = useRef(null);
  const jumpPending = useRef(false);
  const goToLevel = index => {
    if (index === activeIndex || index < 0 || index >= stations.length) return;
    jumpPending.current = true;
    onLevelChange(index);
  };
  useEffect(() => {
    if (!jumpPending.current) return;
    jumpPending.current = false;
    scrollToStation(current.current);
  }, [activeIndex, isTesting]);
  const jump = () => {
    scrollToStation(current.current);
    current.current?.querySelector('button')?.focus({ preventScroll: true });
  };

  return <section className="story" aria-labelledby="story-title">
    <header className="story-hero">
      <div className="story-hero-copy">
        <span className="story-demo">{isTesting ? 'Simulación · nivel de prueba' : 'Tu nivel en Revendi'}</span>
        <h1 id="story-title">{path?.title ?? 'Camino del Mago Revendedor'}</h1>
        <p>Empieza en una granja, lleva tus ventas a la ciudad y llega a la torre a tu ritmo.</p>
        <div className="story-hero-actions">
          <button type="button" className="primary" onClick={jump}>Ver mi estación <ArrowDown size={18} aria-hidden="true" /></button>
          <button type="button" className="secondary" onClick={onOpenTrophies}>
            <Trophy size={17} aria-hidden="true" /> Mis trofeos · {countTrophies(highestLevel)}/{trophies.length}
          </button>
        </div>
      </div>
      <StoryAvatar level={activeIndex + 1} className="story-hero-avatar" />
    </header>

    <div className="story-overview panel">
      <div className="story-progress-icon" aria-hidden="true"><Trophy size={23} /></div>
      <div className="story-progress">
        <h2>Tu recorrido</h2>
        <label htmlFor="story-progress">{activeIndex + 1} de {stations.length} niveles alcanzados</label>
        <progress id="story-progress" value={activeIndex + 1} max={stations.length} />
      </div>
      <span className="story-target"><small>Meta de ganancia neta</small><strong>{'$' + (path ? path.end_profit / 100 : stations.at(-1).profitGoal).toLocaleString('es-MX')}</strong></span>
    </div>

    <div className="story-map-frame">
      {chapters.map((chapter, chapterIndex) => {
        const offset = chapters.slice(0, chapterIndex).reduce((count, entry) => count + entry.stops.length, 0);
        const locked = highestLevel <= offset;
        const avatarLevel = offset + (chapter.showcaseAtEnd ? chapter.stops.length : 1);
        return <div key={chapter.id} className={locked ? 'story-scene story-scene-locked' : 'story-scene'}>
          <ol className="story-map" start={offset + 1}
            style={{ '--chapter-art': `url("${storyBackgrounds[chapter.id]}")` }} aria-label={chapter.title + ' · ' + chapter.range}>
          {chapter.stops.map((station, position) => {
            const index = offset + position;
            const state = stageState(index, activeIndex);
            const hasChest = chestLevels.has(index + 1) || wallpaperAtLevel.has(index + 1);
            const chestOpen = index < highestLevel;
            const trophy = chestOpen ? trophyAtLevel.get(index + 1) : undefined;
            return <li key={station.title} ref={index === activeIndex ? current : null}
              className={`story-stop story-stop-${state} ${position % 2 ? 'story-stop-right' : 'story-stop-left'}${index === stations.length - 1 ? ' story-stop-finale' : ''}`}
              style={{ '--station-x': pathPoints[position] + '%' }}>
              {position < chapter.stops.length - 1 && <Trail position={position} lit={index < activeIndex} />}
              <button type="button" className="story-pin" onClick={() => setSelected(index)}
                aria-haspopup="dialog" aria-current={state === 'current' ? 'step' : undefined}
                aria-label={`Nivel ${index + 1}: ${station.title}. ${stateLabel[state]}. ${stationGoal(station)}${hasChest ? (trophy ? '. Trofeo descubierto: ' + trophy.name + '.' : chestOpen ? '. Cofre abierto.' : '. Cofre cerrado.') : ''}`}>
                {state === 'complete' ? <Check size={20} aria-hidden="true" /> : index + 1}
                {station.profitGoal != null && <span className="story-pin-goal" aria-hidden="true">{abbreviateGoal(station.profitGoal)}</span>}
                {hasChest && <span className={chestOpen ? 'story-chest story-chest-open' : 'story-chest'} aria-hidden="true">
                  {trophy && <TrophySprite icon={trophy.icon} className="story-chest-trophy" />}
                </span>}
              </button>
              {state === 'current' && <div className="story-stop-card">
                <span className="story-level">{chapter.title} · Nivel {index + 1}</span>
                <strong>{station.title}</strong>
                <span className="story-goal"><MapPin size={14} aria-hidden="true" />{stationGoal(station)}</span>
              </div>}
            </li>;
          })}
          </ol>
          <div className="story-scene-avatars">
            <StoryAvatar level={avatarLevel} locked={avatarLevel > highestLevel} className="story-character-map" />
          </div>
        </div>;
      })}
    </div>

    {demo && <div className="story-demo-controls" role="group" aria-label="Controles del progreso de prueba">
      <span className="story-demo-controls-label">Probar progreso</span>
      <div className="story-demo-controls-row">
        <button type="button" onClick={() => goToLevel(activeIndex - 1)} disabled={activeIndex === 0}
          aria-label="Nivel anterior" title="Nivel anterior"><ChevronLeft size={20} aria-hidden="true" /></button>
        <select aria-label="Saltar a un nivel" value={activeIndex} onChange={event => goToLevel(Number(event.target.value))}>
          {stations.map((station, index) => <option key={station.title} value={index}>Nivel {index + 1}</option>)}
        </select>
        <button type="button" onClick={() => goToLevel(activeIndex + 1)} disabled={activeIndex === stations.length - 1}
          aria-label="Siguiente nivel" title="Siguiente nivel"><ChevronRight size={20} aria-hidden="true" /></button>
      </div>
      {isTesting && <button type="button" className="story-demo-reset" onClick={() => {
        jumpPending.current = true;
        onUseRealLevel();
      }}>Volver a mi nivel real</button>}
    </div>}
    {selected !== null && <StationDetails key={selected} index={selected} activeIndex={activeIndex} highestLevel={highestLevel} claimedWallpapers={claimedWallpapers} onClaimWallpaper={onClaimWallpaper}
      onClose={() => setSelected(null)} />}
  </section>;
}
