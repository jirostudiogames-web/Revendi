import React from 'react';
import market from '../../assets/gallery/mercado-nocturno.png';
import route from '../../assets/gallery/ruta-dorada.png';
import StoryWallpaperGallery from './StoryWallpaperGallery';
import './gallery.css';

const freeSample = {
  id: 'muestra-revendi',
  title: 'Mercado nocturno y Ruta dorada',
  url: market,
  focus: .57,
  free: true,
  variants: {
    pc: { title: 'Mercado nocturno', file: 'revendi-mercado-nocturno.png', width: 1536, height: 1024 },
    tablet: { title: 'Mercado nocturno' },
    movil: { title: 'Ruta dorada', url: route, file: 'revendi-ruta-dorada.png', width: 1024, height: 1536 },
  },
};

export default function Gallery({ claimedWallpapers, signedIn }) {
  return <StoryWallpaperGallery signedIn={signedIn} claimedWallpapers={claimedWallpapers} freeSample={freeSample} />;
}
