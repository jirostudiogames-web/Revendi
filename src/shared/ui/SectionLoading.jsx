import React from 'react';
import { createPortal } from 'react-dom';

export default function SectionLoading({ name, workspace = false }) {
  return createPortal(<div className={'section-loading' + (workspace ? ' section-loading-workspace' : '')} role="status" aria-live="polite">
    <div className="section-loading-card">
      <span className="section-loading-coins" aria-hidden="true" />
      <p className="section-loading-message">{name ? 'Abriendo ' + name + '…' : 'Cargando Revendi…'}</p>
      <span className="section-loading-track" aria-hidden="true" />
    </div>
  </div>, document.body);
}
