// Clé personnelle et modèle : stockés uniquement sur cet appareil (localStorage), hors base et hors sauvegarde.
import { MODELE_DEFAUT, MODELES } from './ia-photo.js';
export const getCle = () => localStorage.getItem('cm:cle-ia') || '';
export const setCle = (c) => (c ? localStorage.setItem('cm:cle-ia', c.trim()) : localStorage.removeItem('cm:cle-ia'));
export const getModele = () => { const m = localStorage.getItem('cm:modele-ia'); return MODELES.some(([id]) => id === m) ? m : MODELE_DEFAUT; };
export const setModele = (m) => localStorage.setItem('cm:modele-ia', m);
export const cleMasquee = () => { const c = getCle(); return c ? '…' + c.slice(-4) : ''; };

export const MODELES_LOCAL = [
  ['minicpm-v-4.7-1b', 'MiniCPM-V 4.7 1B'],
  ['gemma-4-e4b', 'Gemma 4 E4B'],
];

export function pontIALocal() {
  return globalThis.Capacitor?.Plugins?.AILocal ?? null;
}

export async function dechargerModelesLocal() {
  const pont = pontIALocal();
  if (!pont) return;
  for (const [modelId] of MODELES_LOCAL) {
    await pont.unloadModel({ modelId });
  }
}
