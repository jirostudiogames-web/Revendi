import React from 'react';
import farmer from '../../assets/story/granjero.png';
import wizard from '../../assets/story/mago-revendedor.png';
import './story-avatar.css';

const outfits = [
  { level: 1, id: 'farmer', name: 'Granjero', image: farmer },
  { level: 5, id: 'apprentice', name: 'Aprendiz' },
  { level: 9, id: 'vendor', name: 'Feriante' },
  { level: 13, id: 'merchant', name: 'Mercader' },
  { level: 17, id: 'premium', name: 'Mercader del mercado premium' },
  { level: 21, id: 'guild', name: 'Mercader del gremio' },
  { level: 25, id: 'port', name: 'Comerciante fluvial' },
  { level: 29, id: 'auction', name: 'Subastador real' },
  { level: 33, id: 'tower', name: 'Aprendiz del observatorio' },
  { level: 40, id: 'wizard', name: 'Mago Revendedor', image: wizard },
];


const outfitFor = level => outfits.findLast(outfit => outfit.level <= level) ?? outfits[0];

function StoryAvatarArt({ outfit }) {
  return outfit.image
    ? <img className={'story-character-art story-character-art-' + outfit.id} src={outfit.image} alt="" loading="lazy" />
    : <span className={'story-character-art story-outfit story-outfit-' + outfit.id} aria-hidden="true" />;
}

export default function StoryAvatar({ level, className, locked = false }) {
  const outfit = outfitFor(level);
  return <figure className={'story-character ' + className + (locked ? ' story-character-locked' : '')}>
    <StoryAvatarArt outfit={outfit} />
    <figcaption>Nivel {level} · {locked ? 'Atuendo bloqueado' : outfit.name}</figcaption>
  </figure>;
}

export function StoryAvatarBust({ level }) {
  const outfit = outfitFor(level);
  return <div className="story-avatar-bust" role="img" aria-label={outfit.name + ', nivel ' + level}>
    <StoryAvatarArt outfit={outfit} />
  </div>;
}
