import React, { useEffect, useState } from 'react';
import { Download, Grid2X2, List, Maximize2, Monitor, Smartphone, Tablet } from 'lucide-react';
import { storyWallpapers } from '../progression/storyWallpapers';
import { downloadResaleWallpaper } from '../progression/resalePathApi';

const formats = [
  { id: 'pc', label: 'PC', width: 1920, height: 1080, Icon: Monitor },
  { id: 'tablet', label: 'Tablet', width: 1200, height: 1600, Icon: Tablet },
  { id: 'movil', label: 'Móvil', width: 1080, height: 1920, Icon: Smartphone },
];

async function downloadWallpaper(wallpaper, format) {
  const source = new Image();
  source.src = wallpaper.url;
  await source.decode();
  const canvas = document.createElement('canvas');
  canvas.width = format.width;
  canvas.height = format.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Tu navegador no pudo preparar el fondo.');

  const ratio = format.width / format.height;
  const width = Math.min(source.naturalWidth, source.naturalHeight * ratio);
  const height = Math.min(source.naturalHeight, source.naturalWidth / ratio);
  const x = (source.naturalWidth - width) * wallpaper.focus;
  const y = (source.naturalHeight - height) / 2;
  context.imageSmoothingEnabled = false;
  context.drawImage(source, x, y, width, height, 0, 0, format.width, format.height);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('No pudimos crear el archivo PNG.');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `revendi-${wallpaper.id}-${format.id}-${format.width}x${format.height}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
}

function WallpaperCard({ entry, format, unlocked, signedIn, showTitle = true, large = false }) {
  const variant = entry.variants?.[format.id];
  const wallpaper = variant ? { ...entry, ...variant } : entry;
  if (variant?.width) format = { ...format, width: variant.width, height: variant.height };
  const { Icon } = format;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const previewStyle = {
    '--wallpaper-ratio': format.width / format.height,
    '--wallpaper-focus': wallpaper.focus * 100 + '%',
  };

  const Preview = unlocked && wallpaper.file ? 'a' : 'div';
  const previewLink = Preview === 'a' ? {
    href: wallpaper.url, target: '_blank', rel: 'noopener',
    'aria-label': 'Abrir ' + wallpaper.title + ' a tamaño completo',
  } : {};

  return <article className={'panel story-wallpaper' + (unlocked ? '' : ' story-wallpaper-locked') + (large ? ' story-wallpaper-large' : '')}>
    <Preview className="story-wallpaper-window" style={previewStyle} {...previewLink}>
      <div className="story-wallpaper-frame">
        <img src={wallpaper.url} alt={unlocked ? 'Paisaje en pixel art de ' + wallpaper.title : ''} loading="lazy" decoding="async" />
      </div>
      {!unlocked && <span className="story-wallpaper-lock" role="img" aria-label="Fondo bloqueado" />}
      {Preview === 'a' && <span className="wallpaper-expand" aria-hidden="true"><Maximize2 size={17} /></span>}
    </Preview>
    <div className="story-wallpaper-info">
      <div className="story-wallpaper-caption">
        {(showTitle || wallpaper.free) && <h3>{wallpaper.title}</h3>}
        {showTitle && wallpaper.free && <span className="badge">Gratis</span>}
        <small><Icon size={15} aria-hidden="true" /> {format.label} · {format.width} × {format.height}</small>
        {showTitle && !unlocked && <small>Encuéntralo en el cofre del nivel {wallpaper.level}.</small>}
      </div>
      {unlocked && (wallpaper.file
        ? <a className="primary wallpaper-download" href={wallpaper.url} download={wallpaper.file}>
            <Download size={16} aria-hidden="true" /> Descargar PNG
          </a>
        : <button type="button" className="primary" disabled={busy} onClick={async () => {
          setBusy(true); setError('');
          try {
            if (signedIn && !wallpaper.free) {
              const filename = 'revendi-' + wallpaper.id + '-' + format.id + '-' + format.width + 'x' + format.height + '.png';
              await downloadResaleWallpaper(wallpaper.id, format.id, filename);
            } else await downloadWallpaper(wallpaper, format);
          }
          catch (cause) { setError(cause.message || 'No se pudo descargar el fondo.'); }
          finally { setBusy(false); }
        }}><Download size={16} aria-hidden="true" /> {busy ? 'Preparando…' : 'Descargar PNG'}</button>)}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </article>;
}

export default function StoryWallpaperGallery({ claimedWallpapers, freeSample, signedIn }) {
  const compactQuery = '(max-width: 1100px), (pointer: coarse) and (max-width: 1366px)';
  const [compact, setCompact] = useState(() => matchMedia(compactQuery).matches);
  const [desktopView, setView] = useState('list');
  const view = compact ? 'grid' : desktopView;

  useEffect(() => {
    const media = matchMedia(compactQuery);
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    update();
    return () => media.removeEventListener('change', update);
  }, [compactQuery]);
  const [formatId, setFormatId] = useState('pc');
  const format = formats.find(item => item.id === formatId);
  const entries = [freeSample, ...storyWallpapers];
  return <section className="story-wallpaper-gallery" aria-labelledby="story-gallery-title">
    <div className="panel story-wallpaper-heading">
      <div><h2 id="story-gallery-title">Fondos de pantalla</h2>
        <p>{claimedWallpapers.length} de {storyWallpapers.length} encontrados en cofres.</p></div>
      {!compact && <div className="story-wallpaper-formats" role="group" aria-label="Vista de los fondos">
        <button type="button" className={view === 'list' ? 'primary' : 'secondary'} aria-pressed={view === 'list'}
          onClick={() => setView('list')}><List size={17} aria-hidden="true" /> Lista</button>
        <button type="button" className={view === 'grid' ? 'primary' : 'secondary'} aria-pressed={view === 'grid'}
          onClick={() => setView('grid')}><Grid2X2 size={17} aria-hidden="true" /> Galería</button>
      </div>}
      {view === 'grid' && <div className="story-wallpaper-formats" role="group" aria-label="Formato de los fondos">
        {formats.map(({ id, label, Icon }) => <button key={id} type="button"
          className={id === formatId ? 'primary' : 'secondary'} aria-pressed={id === formatId}
          onClick={() => setFormatId(id)}><Icon size={16} aria-hidden="true" /> {label}</button>)}
      </div>}
    </div>
    {view === 'list' ? <div className="story-wallpaper-list">
      {entries.map(wallpaper => {
        const unlocked = wallpaper.free || claimedWallpapers.includes(wallpaper.id);
        return <section key={wallpaper.id} aria-labelledby={`wallpaper-${wallpaper.id}`}>
          <div className="story-wallpaper-list-heading">
            <h3 id={`wallpaper-${wallpaper.id}`}>{wallpaper.title}</h3>
            {wallpaper.free && <span className="badge">Gratis</span>}
            {!unlocked && <small>Encuéntralo en el cofre del nivel {wallpaper.level}.</small>}
          </div>
          <div className="wallpaper-trio">
            {formats.map(device => <WallpaperCard signedIn={signedIn} key={device.id} entry={wallpaper}
              format={device} unlocked={unlocked} showTitle={false} large />)}
          </div>
        </section>;
      })}
    </div> : <div className="story-wallpaper-grid">
      {entries.map(wallpaper => <WallpaperCard signedIn={signedIn} key={wallpaper.id} entry={wallpaper}
        format={format} unlocked={wallpaper.free || claimedWallpapers.includes(wallpaper.id)} />)}
    </div>}
  </section>;
}
