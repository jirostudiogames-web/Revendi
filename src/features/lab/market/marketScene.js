import Phaser from 'phaser';
import { createApple, drawMarket, isWalkable, preloadMarketArt, stageSize } from './marketArt';

const merchant = { x: 240, y: 140 };
const rewardChest = { x: 390, y: 215 };
const fruit = [[123, 175], [340, 174], [171, 240]];
const nearby = 28;
const stages = ['meet', 'gather', 'deliver', 'unlock', 'done'];

function coordinates(x, y) {
  return { x: Math.round(x), y: Math.round(y) };
}

export function startMarket(parent, controls, report, fail) {
  class MarketScene extends Phaser.Scene {
    preload() {
      this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, fail);
      preloadMarketArt(this.load);
    }

    create() {
      if (!['plaza', 'actors', 'chest'].every(key => this.textures.exists(key))) return;
      this.phase = 0;
      this.collected = 0;
      this.position = { x: 239, y: 274 };
      this.target = null;
      this.prompt = '';
      drawMarket(this);
      this.add.ellipse(merchant.x, merchant.y - 2, 22, 7, 0x503133, .34).setDepth(merchant.y - 1);
      this.merchant = this.add.image(merchant.x, merchant.y, 'actors', 8)
        .setOrigin(.5, .92).setDisplaySize(50, 50).setDepth(merchant.y);
      this.add.ellipse(rewardChest.x, rewardChest.y - 1, 29, 8, 0x503133, .34).setDepth(rewardChest.y - 1);
      this.chest = this.add.sprite(rewardChest.x, rewardChest.y, 'chest', 0)
        .setOrigin(.5, .9).setDisplaySize(50, 50).setDepth(rewardChest.y);
      this.apples = fruit.map(([x, y]) => createApple(this, x, y).setDepth(y).setVisible(false));
      this.shadow = this.add.ellipse(this.position.x, this.position.y, 22, 7, 0x503133, .43);
      this.hero = this.add.sprite(this.position.x, this.position.y, 'actors', 0)
        .setOrigin(.5, .97).setDisplaySize(48, 48);
      this.marker = this.add.text(merchant.x, merchant.y - 51, '!', {
        fontFamily: 'monospace', fontSize: '15px', fontStyle: 'bold', color: '#ffdf70',
        stroke: '#321c37', strokeThickness: 4,
      }).setOrigin(.5).setDepth(1000);
      this.anims.create({
        key: 'market-idle', frames: this.anims.generateFrameNumbers('actors', { start: 0, end: 3 }), frameRate: 3, repeat: -1,
      });
      this.anims.create({
        key: 'market-wave', frames: this.anims.generateFrameNumbers('actors', { frames: [0, 4, 5, 6, 5, 6, 7, 0] }), frameRate: 8,
      });
      this.anims.create({
        key: 'market-chest-open', frames: this.anims.generateFrameNumbers('chest', { start: 0, end: 7 }), frameRate: 9,
      });
      this.hero.play('market-idle');
      this.publish();
    }

    publish() {
      report({ phase: stages[this.phase], collected: this.collected, prompt: this.prompt });
    }

    update(time, delta) {
      if (!this.hero) return;
      const { x, y } = controls.direction();
      const elapsed = Math.min(delta, 50) / 1000;
      const distance = 118 * elapsed / (x && y ? Math.SQRT2 : 1);
      const oldX = this.position.x;
      const oldY = this.position.y;
      if (isWalkable(oldX + x * distance, oldY)) this.position.x += x * distance;
      if (isWalkable(this.position.x, oldY + y * distance)) this.position.y += y * distance;
      const walking = this.position.x !== oldX || this.position.y !== oldY;
      if (x) this.hero.setFlipX(x < 0);
      const exact = coordinates(this.position.x, this.position.y);
      const bob = walking ? Math.round(Math.sin(time / 54) * 1.7) : 0;
      this.shadow.setPosition(exact.x, exact.y + 1).setDepth(exact.y - 1);
      this.hero.setPosition(exact.x, exact.y + bob).setDepth(exact.y);
      if (walking && this.hero.anims.isPlaying && this.hero.anims.getName() === 'market-idle') {
        this.hero.stop().setFrame(0);
      } else if (!walking && !this.hero.anims.isPlaying) {
        this.hero.play('market-idle');
      }

      const closeTo = ({ x, y }) => Phaser.Math.Distance.Between(exact.x, exact.y, x, y) <= nearby;
      this.target = null;
      if ((this.phase === 0 || this.phase === 2) && closeTo(merchant)) {
        this.target = { action: 'merchant', label: 'Hablar' };
      } else if (this.phase === 1) {
        const apple = this.apples.find(item => item.visible && closeTo(item));
        if (apple) this.target = { action: 'apple', label: 'Recoger', apple };
      } else if (this.phase === 3 && closeTo(rewardChest)) {
        this.target = { action: 'chest', label: 'Abrir cofre' };
      }

      if (controls.takeAction() && this.target) this.interact(this.target);
      const prompt = this.target?.label ?? '';
      if (this.prompt !== prompt) {
        this.prompt = prompt;
        this.publish();
      }
    }

    interact({ action, apple }) {
      this.target = null;
      this.prompt = '';
      if (action === 'merchant' && this.phase === 0) {
        this.phase = 1;
        this.greet();
        this.marker.setVisible(false);
        this.apples.forEach(item => item.setVisible(true));
      } else if (action === 'apple') {
        apple.setVisible(false);
        this.collected += 1;
        if (this.collected === fruit.length) {
          this.phase = 2;
          this.marker.setVisible(true).setText('!');
        }
      } else if (action === 'merchant' && this.phase === 2) {
        this.phase = 3;
        this.greet();
        this.marker.setPosition(rewardChest.x, rewardChest.y - 38);
      } else if (action === 'chest') {
        this.phase = 4;
        this.marker.setVisible(false);
        this.chest.play('market-chest-open');
        this.rewardEffect();
      }
      this.publish();
    }

    greet() {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      this.hero.play('market-wave');
    }

    rewardEffect() {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      for (let i = 0; i < 9; i += 1) {
        const glint = this.add.rectangle(rewardChest.x, rewardChest.y - 12, 4, 4, i % 2 ? 0xffdf70 : 0xfff1c3)
          .setDepth(999).setAngle(45);
        if (reducedMotion) {
          glint.setPosition(rewardChest.x - 22 + i * 6, rewardChest.y - 27 - (i % 3) * 5);
          this.time.delayedCall(700, () => glint.destroy());
        } else {
          this.tweens.add({
            targets: glint, x: rewardChest.x - 34 + i * 9, y: rewardChest.y - 35 - (i % 3) * 12,
            alpha: 0, duration: 650, ease: 'Cubic.Out', onComplete: () => glint.destroy(),
          });
        }
      }
    }
  }

  return new Phaser.Game({
    type: Phaser.CANVAS, parent, pixelArt: true, roundPixels: true, backgroundColor: '#74513e',
    scale: { ...stageSize, mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    scene: MarketScene,
  });
}
