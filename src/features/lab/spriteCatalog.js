import farmer from '../../assets/story/granjero-saludo-idle.png';
import wizardSpell from '../../assets/story/mago-hechizo-dorado.png';
import menu from '../../assets/pixel/menu-sprites.png';
import metrics from '../../assets/pixel/merchant-atlas.png';
import outfits from '../../assets/story/atuendos.png';
import masters from '../../assets/story/atuendos-maestros.png';
import trophies from '../../assets/trophies/coleccion.png';
import { chestOpening, chestSheet } from '../progression/chestSprites';
import { gridPosition, gridSheet } from '../../shared/sprites/spriteTimeline';

function atlas(id, name, image, width, height, columns, rows, names, positions) {
  const sheet = gridSheet(image, columns, rows, (width * rows) / (height * columns));
  const frames = names.map((name, index) => ({
    name, position: positions?.[index] ?? gridPosition(index, columns, rows),
  }));
  return {
    id, name, sheet, width, height, clipName: 'Recorrido del atlas',
    clip: { frames, fps: 2, mode: 'loop' },
  };
}

const outfitPositions = [[2.4, -3], [97, -3], [2.3, 97.5], [97.5, 97.5]];
const masterPositions = [[2.3, -3], [97, -3], [2.5, 97.5], [98, 97.5]];

const spellFrames = [
  ['En guardia', 360],
  ['Prepara el báculo', 140],
  ['Primera chispa', 150],
  ['Carga arcana', 260],
  ['Destello', 110],
  ['Proyectil', 170],
  ['Últimas chispas', 220],
  ['De vuelta en guardia', 390],
];

function farmerClip(mode, poses) {
  return { mode, frames: poses.map(([cell, name, duration]) => ({
    name, duration, position: gridPosition(cell, 4, 2),
  })) };
}

export const spriteCatalog = [
  {
    id: 'farmer', name: 'Granjero · Nivel 1',
    sheet: gridSheet(farmer, 4, 2), width: 1774, height: 887,
    clips: [
      {
        id: 'wave', name: 'Saludo',
        clip: farmerClip('once', [
          [0, 'Postura inicial', 240], [4, 'Sonríe y levanta la mano', 220],
          [5, 'Palma hacia fuera', 170], [6, 'Gira la mano hacia dentro', 170],
          [5, 'Segundo giro hacia fuera', 140], [6, 'Último saludo', 170],
          [7, 'Baja la mano', 240], [0, 'Vuelve al reposo', 260],
        ]),
      },
      {
        id: 'idle', name: 'Reposo (idle)',
        clip: farmerClip('loop', [
          [0, 'En reposo', 750], [1, 'Inhala', 560],
          [2, 'Parpadea', 115], [3, 'Exhala', 620],
        ]),
      },
    ],
  },
  {
    id: 'wizard-spell', name: 'Mago · Hechizo dorado',
    sheet: gridSheet(wizardSpell, 4, 2), width: 1774, height: 887,
    clipName: 'Hechizo dorado',
    clip: {
      frames: spellFrames.map(([name, duration], index) => ({
        name, duration, position: gridPosition(index, 4, 2),
      })),
    },
  },
  {
    id: 'chests', name: 'Cofres del Camino', sheet: chestSheet, width: 1774, height: 887,
    clipName: 'Apertura', clip: chestOpening,
  },
  atlas('menu', 'Iconos del menú', menu, 256, 128, 4, 2,
    ['Resumen', 'Inventario', 'Movimientos', 'Camino', 'Trofeos', 'Galería', 'Configuración', 'Salir']),
  atlas('metrics', 'Objetos del negocio', metrics, 1254, 1254, 2, 2,
    ['Monedas', 'Corazón', 'Caja de madera', 'Puesto']),
  atlas('outfits', 'Atuendos del Camino', outfits, 1263, 1246, 2, 2,
    ['Aprendiz', 'Feriante', 'Mercader', 'Mercader del mercado premium'], outfitPositions),
  atlas('masters', 'Atuendos avanzados', masters, 1263, 1246, 2, 2,
    ['Mercader del gremio', 'Comerciante fluvial', 'Subastador real', 'Aprendiz del observatorio'], masterPositions),
  atlas('trophies', 'Trofeos', trophies, 1536, 1024, 3, 2,
    ['Moneda', 'Escudo', 'Pergamino', 'Brújula', 'Gema', 'Copa']),
];
