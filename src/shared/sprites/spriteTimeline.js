export function gridSheet(image, columns, rows, aspectRatio = 1) {
  return { image, size: [columns * 100, rows * 100], aspectRatio };
}

export function gridPosition(index, columns, rows) {
  return [
    columns === 1 ? 0 : (index % columns) * 100 / (columns - 1),
    rows === 1 ? 0 : Math.floor(index / columns) * 100 / (rows - 1),
  ];
}

export const spritePosition = ([x, y]) => `${x}% ${y}%`;

export function spriteCrop(sheet, frame) {
  const [sx, sy] = frame.size ?? sheet.size ?? [100, 100];
  const [x, y] = frame.position;
  const width = 10000 / sx;
  const height = 10000 / sy;
  return { left: (100 - width) * x / 100, top: (100 - height) * y / 100, width, height };
}

export function createSpriteTimeline(sheet, clip) {
  const { frames, fps = 8, mode = 'once' } = clip;
  if (!frames?.length || !Number.isFinite(fps) || fps <= 0) {
    throw new TypeError('El clip necesita fotogramas y una velocidad válida.');
  }
  const sequence = frames.map((frame, index) => ({ ...frame, index }));
  if (mode === 'ping-pong') sequence.push(...sequence.slice(1, -1).reverse());

  let duration = 0;
  const timeline = sequence.map(frame => {
    const entry = {
      ...frame, start: duration, backgroundPosition: spritePosition(frame.position),
      backgroundSize: spritePosition(frame.size ?? sheet.size ?? [100, 100]),
    };
    const frameDuration = frame.duration ?? 1000 / fps;
    if (!Number.isFinite(frameDuration) || frameDuration <= 0) {
      throw new TypeError('La duración de un fotograma debe ser mayor a cero.');
    }
    duration += frameDuration;
    return entry;
  });
  const loops = mode !== 'once';
  const keyframes = timeline.map(frame => ({
    offset: frame.start / duration,
    backgroundPosition: frame.backgroundPosition,
    backgroundSize: frame.backgroundSize,
    easing: 'steps(1, end)',
  }));
  keyframes.push({ ...keyframes.at(-1), offset: 1 });
  return { frames: timeline, keyframes, duration, loops };
}

export function frameAtTime(timeline, time) {
  const { frames, duration, loops } = timeline;
  const elapsed = loops ? ((time % duration) + duration) % duration : Math.max(0, time);
  return frames.findLast(frame => frame.start <= elapsed) ?? frames[0];
}
