import { useNavigation } from 'react-router-dom';

const showSpriteLab = import.meta.env.VITE_SPRITE_LAB !== 'false';


export const entries = [
  ['resumen', 'Resumen'],
  ['inventario', 'Inventario'],
  ['movimientos', 'Movimientos'],
  ['camino', 'Camino'],
  ['trofeos', 'Trofeos'],
  ['amigos', 'Amigos'],
  ['galeria', 'Galería'],
  ['configuracion', 'Configuración'],
  ...(showSpriteLab ? [['laboratorio', 'Laboratorio']] : []),
];
export const sectionNames = new Map(entries);
export const financialSections = new Set(['resumen', 'inventario', 'movimientos']);
export const pageInfo = {
  resumen: ['Resumen del negocio', 'Consulta tus ventas, tu caja y lo que tienes en inventario.'],
  inventario: ['Inventario', 'Consulta tus lotes y administra tus canales de venta.'],
  movimientos: ['Movimientos', 'Revisa el historial de compras, ventas, gastos y retiros.'],
  amigos: ['Amigos', 'Encuentra a otros magos, compara niveles y comparte tus trofeos.'],
  galeria: ['Galería', 'Fondos en pixel art para tu escritorio o celular.'],
  configuracion: ['Configuración', 'Administra los avisos de Revendi en este dispositivo.'],
};
export function sectionName(pathname) {
  return sectionNames.get(pathname?.split('/').filter(Boolean).at(-1)?.toLowerCase());
}

export function usePendingSectionName() {
  const navigation = useNavigation();
  return navigation.state === 'loading' ? sectionName(navigation.location?.pathname) : null;
}
