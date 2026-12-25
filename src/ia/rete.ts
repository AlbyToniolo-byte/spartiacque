// Valutazione appresa: una piccola rete che guarda ogni fiume e ogni casella libera con gli stessi
// pesi e poi somma. La somma non dipende dall'ordine né dall'orientamento, quindi la rete non deve
// imparare dodici volte la stessa posizione ruotata o specchiata.
//
//   fiumi   (19 numeri ciascuno) -> 24 neuroni, sommati  \
//   caselle  (9 numeri ciascuna) -> 16 neuroni, sommati   > 32 neuroni -> tanh -> valore fra -1 e 1
//   globali  (5 numeri) --------------------------------  /
import {
  CASELLE, foci, GIOCABILI, MONTE, PORTATA_MASSIMA, portata, possibile, rileva, vantaggio, VICINI, VUOTA, AL_MARE,
  type Stato,
} from '../gioco/regole.ts';
import type { Caso } from './caso.ts';
import type { Valutazione } from './ricerca.ts';

const IN_F = 19;
const IN_C = 9;
const IN_G = 5;
const H_F = 24;
const H_C = 16;
const H = 32;
const UNITI = H_F + H_C + IN_G;

// Tutti i pesi in un solo vettore: salvarli, mediarli e aggiornarli diventa un ciclo.
// Ogni ingresso occupa una riga con un peso per neurone; l'ultima riga è il termine costante.
// Così un ingresso a zero, e sono la maggioranza, fa saltare tutta la riga.
const F = 0;
const C = F + (IN_F + 1) * H_F;
const N = C + (IN_C + 1) * H_C;
const U = N + (UNITI + 1) * H;
export const NUMERO_PESI = U + H + 1;

const xF = new Float32Array(CASELLE * IN_F);
const xC = new Float32Array(CASELLE * IN_C);
const aF = new Float32Array(CASELLE * H_F);
const aC = new Float32Array(CASELLE * H_C);
const uniti = new Float32Array(UNITI);
const nascosti = new Float32Array(H);
const mie = new Int8Array(CASELLE);
const sue = new Int8Array(CASELLE);
const affacciate = new Int8Array(CASELLE);
let nF = 0;
let nC = 0;

/** Traduce la posizione in numeri, sempre dal punto di vista di chi deve muovere. */
function osserva(s: Stato): void {
  rileva(s);
  mie.fill(0);
  sue.fill(0);
  affacciate.fill(0);
  xF.fill(0);
  xC.fill(0);
  for (let c = 0; c < CASELLE; c++)
    if (s.padrone[c] !== VUOTA) (s.padrone[c] === s.turno ? mie : sue)[foci[c]]++;

  nC = 0;
  let giocabili = 0;
  for (let c = 0; c < CASELLE; c++) {
    if (s.padrone[c] !== VUOTA || c === MONTE) continue;
    const x = nC++ * IN_C;
    let uscite = 0;
    for (let d = 0; d < 6; d++) {
      if (possibile(c, d)) uscite++;
      const n = VICINI[c * 6 + d];
      if (n < 0 || n === MONTE) continue;
      const f = foci[n];
      if (s.padrone[n] === VUOTA) xC[x + 4] += 1 / 6;
      else if (f !== c) {
        affacciate[f]++;
        // Di chi sono i fiumi che si possono raggiungere da qui.
        xC[x + (mie[f] >= sue[f] ? 5 : 6)] += portata[f] / PORTATA_MASSIMA / 3;
      }
    }
    if (possibile(c, AL_MARE)) {
      uscite++;
      xC[x + 2] = 1;
    }
    xC[x] = mie[c] / 6;
    xC[x + 1] = sue[c] / 6;
    xC[x + 3] = uscite / 6;
    if (uscite) {
      giocabili++;
      xC[x + 7] = 1;
    } else xC[x + 8] = 1;
  }

  nF = 0;
  for (let f = 0; f < CASELLE; f++) {
    if (portata[f] === 0) continue;
    const x = nF++ * IN_F;
    const a = mie[f];
    const b = sue[f];
    const foceMia = s.padrone[f] === s.turno;
    const foceSua = s.padrone[f] === 1 - s.turno;
    const mio = a > b || (a === b && foceMia);
    const suo = b > a || (a === b && foceSua);
    // Lo scarto è diviso in classi: fra +1 e 0 cambia il padrone di tutto il fiume, fra +5 e +4 quasi nulla.
    xF[x + Math.max(-3, Math.min(3, a - b)) + 3] = 1;
    xF[x + 7] = a / 6;
    xF[x + 8] = b / 6;
    if (mio) xF[x + 9] = portata[f] / 6;
    if (suo) xF[x + 10] = portata[f] / 6;
    if (foceMia) xF[x + 11] = 1;
    if (foceSua) xF[x + 12] = 1;
    if (s.padrone[f] === VUOTA) xF[x + 13] = 1;
    xF[x + 14] = (PORTATA_MASSIMA - portata[f]) / PORTATA_MASSIMA;
    xF[x + 15] = affacciate[f] / 6;
    if (affacciate[f] === 0) xF[x + 16] = 1;
    if (mio) xF[x + 17] = affacciate[f] / 6;
    if (suo) xF[x + 18] = affacciate[f] / 6;
  }

  const g = H_F + H_C;
  uniti[g] = s.mosseFatte / GIOCABILI;
  uniti[g + 1] = vantaggio(s) / PORTATA_MASSIMA;
  uniti[g + 2] = giocabili / GIOCABILI;
  // Pari o dispari: suggerisce chi avrà l'ultima mossa.
  uniti[g + 3] = giocabili % 2 ? 1 : -1;
  uniti[g + 4] = s.turno ? 1 : -1;
}

/** Un livello di neuroni: scrive in y[dove...] la ReLU di pesi * ingressi. */
function livello(p: Float32Array, base: number, x: Float32Array, da: number, dentro: number, y: Float32Array, dove: number, fuori: number) {
  const costanti = base + dentro * fuori;
  for (let j = 0; j < fuori; j++) y[dove + j] = p[costanti + j];
  for (let k = 0; k < dentro; k++) {
    const v = x[da + k];
    if (v === 0) continue;
    const w = base + k * fuori;
    for (let j = 0; j < fuori; j++) y[dove + j] += v * p[w + j];
  }
  for (let j = 0; j < fuori; j++) if (y[dove + j] < 0) y[dove + j] = 0;
}

export function valore(p: Float32Array, s: Stato): number {
  osserva(s);
  uniti.fill(0, 0, H_F + H_C);
  // Le somme arrivano a 36 elementi: dividere per 4 le tiene nella scala degli altri ingressi.
  for (let i = 0; i < nF; i++) {
    livello(p, F, xF, i * IN_F, IN_F, aF, i * H_F, H_F);
    for (let j = 0; j < H_F; j++) uniti[j] += aF[i * H_F + j] / 4;
  }
  for (let i = 0; i < nC; i++) {
    livello(p, C, xC, i * IN_C, IN_C, aC, i * H_C, H_C);
    for (let j = 0; j < H_C; j++) uniti[H_F + j] += aC[i * H_C + j] / 4;
  }
  livello(p, N, uniti, 0, UNITI, nascosti, 0, H);
  let y = p[U + H];
  for (let j = 0; j < H; j++) y += p[U + j] * nascosti[j];
  return Math.tanh(y);
}

/** Il percorso inverso di livello(): dy è l'errore di ogni neurone, già azzerato dove la ReLU era spenta. */
function livelloIndietro(g: Float32Array, base: number, x: Float32Array, da: number, dentro: number, dy: Float32Array, fuori: number) {
  for (let j = 0; j < fuori; j++) g[base + dentro * fuori + j] += dy[j];
  for (let k = 0; k < dentro; k++) {
    const v = x[da + k];
    if (v === 0) continue;
    for (let j = 0; j < fuori; j++) g[base + k * fuori + j] += v * dy[j];
  }
}

const dN = new Float32Array(H);
const dElemento = new Float32Array(Math.max(H_F, H_C));
/** Somma in g il gradiente di (valore - bersaglio)^2 / 2 e restituisce l'errore al quadrato. */
export function gradiente(p: Float32Array, s: Stato, bersaglio: number, g: Float32Array): number {
  const v = valore(p, s);
  const errore = v - bersaglio;
  const dy = errore * (1 - v * v);
  g[U + H] += dy;
  for (let j = 0; j < H; j++) {
    g[U + j] += dy * nascosti[j];
    dN[j] = nascosti[j] > 0 ? dy * p[U + j] : 0;
  }
  livelloIndietro(g, N, uniti, 0, UNITI, dN, H);
  const dUniti = (k: number) => {
    let d = 0;
    for (let j = 0; j < H; j++) d += dN[j] * p[N + k * H + j];
    return d / 4;
  };
  const dF = Array.from({ length: H_F }, (_, j) => dUniti(j));
  const dC = Array.from({ length: H_C }, (_, j) => dUniti(H_F + j));
  for (let i = 0; i < nF; i++) {
    for (let j = 0; j < H_F; j++) dElemento[j] = aF[i * H_F + j] > 0 ? dF[j] : 0;
    livelloIndietro(g, F, xF, i * IN_F, IN_F, dElemento, H_F);
  }
  for (let i = 0; i < nC; i++) {
    for (let j = 0; j < H_C; j++) dElemento[j] = aC[i * H_C + j] > 0 ? dC[j] : 0;
    livelloIndietro(g, C, xC, i * IN_C, IN_C, dElemento, H_C);
  }
  return errore * errore;
}

/** Pesi casuali piccoli: la generazione 0 non sa ancora niente. */
export function pesiIniziali(caso: Caso): Float32Array {
  const p = new Float32Array(NUMERO_PESI);
  const riempi = (base: number, dentro: number, fuori: number) => {
    const ampiezza = Math.sqrt(3 / dentro);
    for (let i = 0; i < dentro * fuori; i++) p[base + i] = (caso() * 2 - 1) * ampiezza;
  };
  riempi(F, IN_F, H_F);
  riempi(C, IN_C, H_C);
  riempi(N, UNITI, H);
  for (let j = 0; j < H; j++) p[U + j] = (caso() * 2 - 1) * 0.1;
  return p;
}

export function valutaCon(pesi: ArrayLike<number>): Valutazione {
  if (pesi.length !== NUMERO_PESI) throw new Error(`Modello incompatibile: ${pesi.length} pesi invece di ${NUMERO_PESI}`);
  const p = Float32Array.from(pesi);
  return (s) => valore(p, s);
}
