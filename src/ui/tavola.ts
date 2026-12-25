import { disegna, type Vista } from './isola.ts';
import { creaPlastico } from './plastico.ts';

/** L'isola in 3D o, se il browser non ha WebGL, il disegno piatto: i comandi sono gli stessi. */
export function creaTavola(contenitore: HTMLElement): { mostra(v: Vista): void } {
  try {
    return creaPlastico(contenitore);
  } catch (e) {
    console.warn('WebGL non disponibile, uso il disegno piatto.', e);
    return { mostra: (v) => { contenitore.innerHTML = disegna(v); } };
  }
}
