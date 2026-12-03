export const initialStoryProgress = { activeIndex: null, highestLevel: 1, claimedWallpapers: [] };

export const trophies = [
  { level: 2, icon: 'coin', name: 'Mi primera moneda', description: 'La primera venta de tu aventura.' },
  { level: 3, icon: 'compass', name: 'Morral de viajero', description: 'Alcanzaste tus primeros $250 de ganancia neta y los viajeros ya conocen tu puesto.' },
  { level: 5, icon: 'shield', name: 'Feriante del pueblo', description: 'Conseguiste un rincón para vender en la feria.' },
  { level: 7, icon: 'coin', name: 'Un nombre en la plaza', description: 'Los vecinos ya saben dónde encontrarte.' },
  { level: 9, icon: 'compass', name: 'Viajero de la muralla', description: 'Tu puesto llegó hasta las puertas de la ciudad.' },
  { level: 11, icon: 'shield', name: 'Guardián del puente', description: 'Tu mercancía llegó intacta al puente levadizo.' },
  { level: 13, icon: 'coin', name: 'Un puesto en la ciudad', description: 'Abriste tu primer puesto dentro de la muralla.' },
  { level: 15, icon: 'gem', name: 'Ojo para los hallazgos', description: 'Encontraste tesoros entre los puestos de segunda mano.' },
  { level: 17, icon: 'gem', name: 'Bajo los faroles', description: 'El mercado premium te abrió sus puertas.' },
  { level: 19, icon: 'scroll', name: 'Mirada de los maestros', description: 'Viste el camino recorrido desde el observatorio.' },
  { level: 21, icon: 'shield', name: 'Sello del gremio', description: 'Tienes asiento en la mesa de los mercaderes.' },
  { level: 23, icon: 'scroll', name: 'Libro al día', description: 'Tus cuentas te ayudan a elegir qué tratos valen el viaje.' },
  { level: 25, icon: 'compass', name: 'Primer embarque', description: 'Tu mercancía tomó el río hacia otros mercados.' },
  { level: 26, icon: 'shield', name: 'Llave del muelle', description: 'Ahora tienes un almacén junto al puerto.' },
  { level: 27, icon: 'compass', name: 'Ruta del río', description: 'Tus mejores piezas cruzaron el puerto rumbo a la capital.' },
  { level: 29, icon: 'cup', name: 'Voz de la subasta', description: 'Presentaste un lote ante los compradores de la corte.' },
  { level: 31, icon: 'gem', name: 'Lote de honor', description: 'Tu selección consiguió el lugar principal de la galería.' },
  { level: 33, icon: 'scroll', name: 'Aprendiz de la torre', description: 'Llegaste a la biblioteca del observatorio.' },
  { level: 35, icon: 'coin', name: 'Anillo de latón', description: 'El observador te prestó sus instrumentos para planear el próximo trato.' },
  { level: 37, icon: 'shield', name: 'Huella en la ciudadela', description: 'Viste desde la terraza todos los mercados que quedaron atrás.' },
  { level: 40, icon: 'cup', name: 'Mago Revendedor', description: 'Alcanzaste los $100k y completaste el Camino.' },
];

export const trophyAtLevel = new Map(trophies.map(trophy => [trophy.level, trophy]));
export const chestLevels = new Set([38, ...trophyAtLevel.keys()]);
export const countTrophies = highestLevel => trophies.filter(trophy => trophy.level <= highestLevel).length;

export function chestMilestone(previousLevel, nextLevel) {
  if (nextLevel <= previousLevel) return null;
  const levels = [...chestLevels]
    .filter(level => level > previousLevel && level <= nextLevel)
    .sort((left, right) => left - right);
  return levels.length ? { id: crypto.randomUUID(), level: nextLevel, levels } : null;
}
