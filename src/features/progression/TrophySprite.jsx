import React from 'react';
import './trophy-sprite.css';

export default function TrophySprite({ icon, className = '' }) {
  return <span className={`trophy-sprite trophy-sprite-${icon} ${className}`} aria-hidden="true" />;
}
