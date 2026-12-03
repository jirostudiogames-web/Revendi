import buttonSound from '../../assets/sound_effects/opciones.wav';

const controls = 'button, a[href], summary, [role="button"], input:is([type="button"], [type="submit"], [type="reset"], [type="image"])';

export function enableButtonSounds() {
  const sound = new Audio(buttonSound);
  sound.preload = 'auto';
  sound.volume = .35;

  function playClick(event) {
    if (!event.isTrusted || !(event.target instanceof Element)) return;
    const control = event.target.closest(controls);
    if (!control || control.closest(':disabled, [aria-disabled="true"]')) return;

    sound.currentTime = 0;
    // A browser may temporarily block audio even after a control is activated.
    void sound.play().catch(() => {});
  }

  document.addEventListener('click', playClick, true);
  return () => {
    document.removeEventListener('click', playClick, true);
    sound.pause();
  };
}
