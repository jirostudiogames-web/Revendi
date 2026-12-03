import granja from '../../assets/story/valle.png';
import pueblo from '../../assets/story/pueblo.png';
import puertas from '../../assets/story/puertas.png';
import barrio from '../../assets/story/barrio.png';
import premium from '../../assets/story/ciudad.png';
import guild from '../../assets/story/guild.jpg';
import port from '../../assets/story/port.jpg';
import auction from '../../assets/story/auction.jpg';
import tower from '../../assets/story/tower.jpg';
import keep from '../../assets/story/keep.jpg';

export const storyBackgrounds = { granja, pueblo, puertas, barrio, premium, guild, port, auction, tower, keep };

export const storyWallpapers = [
  { id: 'granja', title: 'La granja', level: 2, focus: .46 },
  { id: 'pueblo', title: 'Mercado del pueblo', level: 7, focus: .57 },
  { id: 'puertas', title: 'A las puertas de la ciudad', level: 11, focus: .50 },
  { id: 'barrio', title: 'Mercado de barrio', level: 15, focus: .54 },
  { id: 'premium', title: 'Mercado premium', level: 19, focus: .64 },
  { id: 'guild', title: 'Salón del gremio', level: 23, focus: .5 },
  { id: 'port', title: 'Puerto de los faroles', level: 27, focus: .55 },
  { id: 'auction', title: 'Galería de la subasta real', level: 31, focus: .48 },
  { id: 'tower', title: 'Observatorio de los tratos', level: 35, focus: .51 },
  { id: 'keep', title: 'Ciudadela del Mago Revendedor', level: 38, focus: .44 },
].map(wallpaper => ({ ...wallpaper, url: storyBackgrounds[wallpaper.id] }));

export const wallpaperAtLevel = new Map(storyWallpapers.map(wallpaper => [wallpaper.level, wallpaper]));
export const wallpaperById = new Map(storyWallpapers.map(wallpaper => [wallpaper.id, wallpaper]));
