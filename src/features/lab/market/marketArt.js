import plaza from '../../../assets/lab/market/market-plaza.jpg';
import actors from '../../../assets/lab/market/market-actors.png';
import chest from '../../../assets/story/cofre-apertura.png';

export const stageSize = { width: 480, height: 320 };

export function preloadMarketArt(loader) {
  loader.image('plaza', plaza);
  loader.spritesheet('actors', actors, { frameWidth: 96, frameHeight: 96 });
  loader.spritesheet('chest', chest, { frameWidth: 443, frameHeight: 443 });
}

export function drawMarket(scene) {
  scene.add.image(0, 0, 'plaza').setOrigin(0).setDisplaySize(stageSize.width, stageSize.height);
}

export function isWalkable(x, y) {
  if (x < 56 || x > 420 || y < 101 || y > 308) return false;
  if (x < 151 && y < 116) return false;
  if (x > 322 && y < 111) return false;
  return true;
}

export function createApple(scene, x, y) {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0x432832, .45).fillEllipse(1, 7, 18, 6);
  g.lineStyle(1, 0xffd478, .9).strokeEllipse(0, 5, 17, 7);
  g.fillStyle(0x5c2c35).fillRect(-5, -5, 10, 10).fillRect(-6, -3, 12, 6);
  g.fillStyle(0xb6443d).fillRect(-5, -3, 10, 6).fillRect(-3, 3, 7, 1);
  g.fillStyle(0xf38c60).fillRect(-3, -3, 3, 2);
  g.fillStyle(0x628344).fillRect(0, -7, 5, 2);
  return g;
}
