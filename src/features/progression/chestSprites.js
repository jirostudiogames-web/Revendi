import image from '../../assets/story/cofre-apertura.png';
import { gridPosition, gridSheet } from '../../shared/sprites/spriteTimeline';

export const chestSheet = gridSheet(image, 4, 2);
const poses = [
  ['Candado cerrado', 90],
  ['Candado liberado', 170],
  ['La tapa empieza a subir', 130],
  ['Primera luz', 120],
  ['La tapa se eleva', 110],
  ['Destello dorado', 110],
  ['Abierto de par en par', 150],
  ['La tapa se asienta', 430],
];
const frames = poses.map(([name, duration], index) => ({
  name, duration, position: gridPosition(index, 4, 2),
}));
export const chestOpening = { frames };
export const chestClips = {
  locked: { frames: [frames[0]] },
  open: chestOpening,
  rewards: { frames: [frames.at(-1)] },
};
