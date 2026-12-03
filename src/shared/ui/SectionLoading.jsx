import React from 'react';
import { createPortal } from 'react-dom';
import './section-loading.css';

export default function SectionLoading({ name, workspace = false }) {
  return createPortal(<div className={'section-loading' + (workspace ? ' section-loading-workspace' : '')} role="status" aria-live="polite">
    <div className="section-loading-card">
      <span className="pixel-sprite pixel-coins" aria-hidden="true" />
      <span>{name ? 'Abriendo ' + name + '…' : 'Cargando Revendi…'}</span>
      <span className="section-loading-track" aria-hidden="true" />
    </div>
  </div>, document.body);
}
