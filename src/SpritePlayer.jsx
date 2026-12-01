import React, { useImperativeHandle, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { createSpriteTimeline, frameAtTime } from './spriteTimeline';
import './sprite-player.css';

const reducedQuery = '(prefers-reduced-motion: reduce)';
const prefersReduced = () => window.matchMedia(reducedQuery).matches;
function subscribeToMotion(notify) {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
}

export default function SpritePlayer({
  ref, sheet, clip, paused = false, speed = 1, allowMotion = false,
  className = '', onFrame, onFinish,
}) {
  const element = useRef(null);
  const animation = useRef(null);
  const callbacks = useRef({});
  const currentFrame = useRef(null);
  const timeline = useMemo(() => createSpriteTimeline(sheet, clip), [sheet, clip]);
  const reduced = useSyncExternalStore(subscribeToMotion, prefersReduced, () => true) && !allowMotion;
  const base = reduced && !timeline.loops ? timeline.frames.at(-1) : timeline.frames[0];

  function notify(frame) {
    if (currentFrame.current === frame.index) return;
    currentFrame.current = frame.index;
    callbacks.current.onFrame?.(frame.index);
  }

  useLayoutEffect(() => { callbacks.current = { onFrame, onFinish }; }, [onFrame, onFinish]);
  useLayoutEffect(() => {
    const node = element.current;
    currentFrame.current = null;
    notify(base);
    if (reduced || timeline.frames.length < 2 || typeof node.animate !== 'function') return;
    const track = node.animate(timeline.keyframes, {
      duration: timeline.duration,
      iterations: timeline.loops ? Infinity : 1,
      fill: 'both',
    });
    track.pause();
    track.currentTime = 0;
    track.onfinish = () => {
      notify(timeline.frames.at(-1));
      callbacks.current.onFinish?.();
    };
    animation.current = track;
    return () => {
      track.onfinish = null;
      track.cancel();
      animation.current = null;
    };
  }, [timeline, base, reduced]);

  useLayoutEffect(() => {
    const track = animation.current;
    if (!track) return;
    track.playbackRate = speed;
    if (paused) track.pause();
    else track.play();
  }, [timeline, reduced, paused, speed]);

  // Frame reporting is opt-in for inspectors such as Laboratorio.
  useLayoutEffect(() => {
    if (!onFrame || paused || !animation.current) return;
    let request;
    const tick = () => {
      const track = animation.current;
      if (!track || track.playState === 'finished') return;
      notify(frameAtTime(timeline, track.currentTime ?? 0));
      request = requestAnimationFrame(tick);
    };
    request = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(request);
  }, [onFrame, paused, timeline, reduced]);

  useImperativeHandle(ref, () => ({
    seekFrame(index) {
      const frame = timeline.frames.find(entry => entry.index === index);
      if (!frame) return;
      const track = animation.current;
      if (track) track.currentTime = frame.start;
      else {
        element.current.style.backgroundPosition = frame.backgroundPosition;
        element.current.style.backgroundSize = frame.backgroundSize;
      }
      notify(frame);
    },
  }), [timeline]);

  return <span className={`sprite-player ${className}`} aria-hidden="true">
    <span ref={element} className="sprite-player-frame" style={{
      backgroundImage: `url("${sheet.image}")`,
      backgroundPosition: base.backgroundPosition,
      backgroundSize: base.backgroundSize,
      aspectRatio: sheet.aspectRatio ?? '1',
    }} />
  </span>;
}
