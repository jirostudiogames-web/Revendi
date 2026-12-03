import home from '../assets/rooms/puesto-principal.jpg';
import inventory from '../assets/rooms/almacen.jpg';
import activity from '../assets/rooms/oficina-de-cuentas.jpg';
import settings from '../assets/rooms/taller-de-engranes.jpg';
import gallery from '../assets/rooms/galeria-medieval.jpg';
import friends from '../assets/rooms/taberna-de-amigos.jpg';
import trophies from '../assets/trophies/sala.jpg';
import trophySprites from '../assets/trophies/coleccion.png';
import clouds from '../assets/story/nubes-del-camino.jpg';
import farm from '../assets/story/valle.png';
import farmer from '../assets/story/granjero.png';
import mapChests from '../assets/story/cofres.png';
import market from '../assets/gallery/mercado-nocturno.png';
import road from '../assets/gallery/ruta-dorada.png';
import lock from '../assets/gallery/candado.png';
import register from '../assets/pixel/cash-register.png';
import hand from '../assets/pixel/hand-with-bills.png';
import merchantSprites from '../assets/pixel/merchant-atlas.png';

const initialAssets = {
  resumen: [home, merchantSprites, register, hand, farmer],
  inventario: [inventory, merchantSprites],
  movimientos: [activity, merchantSprites],
  configuracion: [settings, merchantSprites],
  galeria: [gallery, market, road, farm, lock],
  amigos: [friends, farmer],
  trofeos: [trophies, trophySprites],
  camino: [clouds, farm, farmer, mapChests],
};
const images = new Map();

export function preloadImage(url) {
  if (images.has(url)) return images.get(url);
  const pending = new Promise(resolve => {
    const image = new Image();
    let finished = false;
    const complete = ready => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      if (!ready) images.delete(url);
      resolve(ready);
    };
    const timeout = window.setTimeout(() => complete(false), 12_000);
    if (!image.decode) {
      image.onload = () => complete(true);
      image.onerror = () => complete(false);
    }
    image.src = url;
    if (image.decode) image.decode().then(() => complete(true), () => complete(false));
  });
  images.set(url, pending);
  return pending;
}

export async function preloadSectionAssets(section) {
  await Promise.all((initialAssets[section] ?? []).map(preloadImage));
  return null;
}
