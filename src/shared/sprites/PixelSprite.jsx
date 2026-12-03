import { FlaskConical } from 'lucide-react';

export function SidebarSprite({ name }) {
  if (name === 'laboratorio') return <FlaskConical size={22} className="sidebar-lab-icon" aria-hidden="true" />;
  return <span className={'sidebar-sprite sidebar-sprite-' + name} aria-hidden="true" />;
}

export function PixelSprite({ name }) {
  return <span className={'pixel-sprite pixel-' + name} aria-hidden="true" />;
}

export function Brand() {
  return <div className="brand"><PixelSprite name="coins" /><div>revendi<small>CONTROL DE REVENTA</small></div></div>;
}
