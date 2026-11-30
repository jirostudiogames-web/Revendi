import React from 'react';
import { Lock, Map } from 'lucide-react';
import TrophySprite from './TrophySprite';
import { countTrophies, trophies } from './storyTrophies';
import './trophy-room.css';

export default function TrophyRoom({ highestLevel, onOpenStory }) {
  const discovered = countTrophies(highestLevel);
  return <section className="trophy-room" aria-labelledby="trophy-room-title">
    <header className="trophy-room-header">
      <div>
        <h1 id="trophy-room-title">Sala de trofeos</h1>
        <p>Aquí se exhiben los trofeos que encuentras en los cofres de Camino.</p>
      </div>
      <button type="button" className="primary" onClick={onOpenStory}><Map size={17} /> Volver a Camino</button>
      <div className="trophy-room-progress">
        <label htmlFor="trophy-count"><strong>{discovered} de {trophies.length}</strong> trofeos desbloqueados</label>
        <progress id="trophy-count" value={discovered} max={trophies.length} />
        <small>Progreso de prueba</small>
      </div>
    </header>
    <ul className="trophy-shelves" aria-label="Colección de trofeos">
      {trophies.map(trophy => {
        const unlocked = trophy.level <= highestLevel;
        return <li key={trophy.level} className={'trophy-shelf-item' + (unlocked ? ' trophy-discovered' : '')}>
          <div className="trophy-display">
            <TrophySprite icon={trophy.icon} />
            {!unlocked && <span className="trophy-room-lock" aria-hidden="true"><Lock size={16} /></span>}
          </div>
          <div className="trophy-caption">
            <small>Nivel {trophy.level}</small>
            <h2>{unlocked ? trophy.name : 'Por descubrir'}</h2>
            {unlocked && <p>{trophy.description}</p>}
          </div>
        </li>;
      })}
    </ul>
  </section>;
}
