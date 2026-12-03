import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import gramophone from '../../assets/pixel/gramophone.png';
import './sidebar-music.css';

const files = import.meta.glob('../../assets/songs/*.{mp3,m4a,ogg,opus,wav,aac,flac}', {
  eager: true, query: '?url', import: 'default',
});
const tracks = Object.entries(files)
  .sort(([left], [right]) => left.localeCompare(right, 'es', { numeric: true }))
  .map(([path, url]) => ({
    url,
    title: path.split('/').at(-1).replace(/\.[^.]+$/, '').replace(/\s+\(\d+\)$/, ''),
  }));

const deviceVolumeLayout = '(max-width: 1100px), (max-width: 1366px) and (pointer: coarse)';

export default function SidebarMusicPlayer() {
  const audioRef = useRef(null);
  const [trackIndex, setTrackIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [volume, setVolume] = useState(0.55);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const deviceVolume = window.matchMedia(deviceVolumeLayout);
    const updateVolume = () => { audio.volume = deviceVolume.matches ? 1 : volume; };
    updateVolume();
    deviceVolume.addEventListener('change', updateVolume);
    return () => deviceVolume.removeEventListener('change', updateVolume);
  }, [volume]);

  if (!tracks.length) return null;

  const play = () => {
    setFailed(false);
    audioRef.current.play().catch(error => {
      if (error.name !== 'AbortError') setFailed(true);
    });
  };

  const selectTrack = (index, resume) => {
    const audio = audioRef.current;
    const { url } = tracks[index];
    setFailed(false);
    setTrackIndex(index);
    if (audio.getAttribute('src') === url) {
      if (audio.error) audio.load();
      else audio.currentTime = 0;
    } else audio.src = url;
    if (resume) play();
  };

  const nextTrack = resume => selectTrack((trackIndex + 1) % tracks.length, resume);
  const togglePlayback = () => {
    const audio = audioRef.current;
    if (!audio.paused) audio.pause();
    else if (!audio.hasAttribute('src') || failed) selectTrack(trackIndex, true);
    else play();
  };

  return <section className="sidebar-music" aria-label="Reproductor de música">
    <audio ref={audioRef} preload="none" onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)} onError={() => { setPlaying(false); setFailed(true); }}
      onEnded={() => { setPlaying(false); if (tracks.length > 1) nextTrack(true); }} />
    <div className="sidebar-music-track">
      <img src={gramophone} width="38" height="38" alt="" />
      <label>
        <span>Música</span>
        <select aria-label="Pista de música" value={trackIndex}
          onChange={event => selectTrack(Number(event.target.value), !audioRef.current.paused)}>
          {tracks.map(({ url, title }, index) => <option key={url} value={index}>{title}</option>)}
        </select>
      </label>
    </div>
    <div className="sidebar-music-controls">
      <button type="button" onClick={togglePlayback} className="sidebar-music-play"
        aria-label={playing ? 'Pausar música' : 'Reproducir música'} title={playing ? 'Pausar' : 'Reproducir'}>
        {playing ? <Pause size={17} aria-hidden="true" /> : <Play size={17} aria-hidden="true" />}
      </button>
      <button type="button" onClick={() => nextTrack(!audioRef.current.paused)}
        aria-label={tracks.length > 1 ? 'Pista siguiente' : 'Reiniciar pista'}
        title={tracks.length > 1 ? 'Pista siguiente' : 'Reiniciar pista'}>
        <SkipForward size={17} aria-hidden="true" />
      </button>
      <label className="sidebar-music-volume">
        {volume > 0 ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
        <input type="range" aria-label="Volumen" min="0" max="1" step="0.05" value={volume}
          onChange={event => setVolume(event.target.valueAsNumber)} />
      </label>
    </div>
    {failed && <small className="sidebar-music-error" role="status">No se pudo reproducir la pista.</small>}
  </section>;
}
