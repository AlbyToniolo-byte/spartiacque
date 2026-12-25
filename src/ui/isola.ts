// Geometria, nomi e comandi dell'isola, più il disegno piatto in SVG: serve alle figure delle regole
// e al posto del plastico 3D nei browser senza WebGL.
import {
  AL_MARE, CASELLE, casellaDi, COMPENSO, COORDINATE, DIREZIONI, direzioneDi, fiumi, gioca, GIOCABILI, MARE, MONTE, mosseLegali, punteggio,
  VICINI, VUOTA, type Mossa, type Stato,
} from '../gioco/regole.ts';

const L = 50;
const APOTEMA = (L * Math.sqrt(3)) / 2;
export type Punto = [number, number];

const verso = (dq: number, dr: number): Punto => [L * Math.sqrt(3) * (dq + dr / 2), L * 1.5 * dr];
export const CENTRI = COORDINATE.map(({ q, r }) => verso(q, r));
/** Mezzo passo in ogni direzione: il punto in cui due caselle si toccano. */
export const LATI = DIREZIONI.map(([q, r]) => verso(q / 2, r / 2));
export const VERTICI: Punto[] = [0, 1, 2, 3, 4, 5].map((i) => [L * Math.sin((i * Math.PI) / 3), -L * Math.cos((i * Math.PI) / 3)]);
/** La foce esce dal centro dei lati bagnati: direzione media delle vicine che mancano. */
export const SBOCCHI = CENTRI.map((_, c): Punto => {
  const bagnati = LATI.filter((_, d) => VICINI[c * 6 + d] === MARE);
  if (!bagnati.length) return [0, 0];
  const x = bagnati.reduce((s, p) => s + p[0], 0);
  const y = bagnati.reduce((s, p) => s + p[1], 0);
  const n = Math.hypot(x, y);
  return [(x / n) * L * 1.12, (y / n) * L * 1.12];
});

const NOMI_DIREZIONI = ['est', 'sud-est', 'sud-ovest', 'ovest', 'nord-ovest', 'nord-est', 'il mare'];
export const nomeCasella = (c: number) => {
  const { q, r } = COORDINATE[c];
  return `${'ABCDEFG'[r + 3]}${q + 4 + Math.min(0, r)}`;
};
export const nomeMossa = (m: Mossa) => `${nomeCasella(casellaDi(m))} verso ${NOMI_DIREZIONI[direzioneDi(m)]}`;
const COLORI = ['cobalto', 'miele'];

const esagono = (scala: number) => VERTICI.map(([x, y]) => `${(x * scala).toFixed(1)},${(y * scala).toFixed(1)}`).join(' ');
const p = ([x, y]: Punto) => `${x.toFixed(1)} ${y.toFixed(1)}`;

function canale(s: Stato, c: number, acqua: number[]): string {
  const m = s.verso[c];
  const uscita = m === MARE ? SBOCCHI[c] : LATI[[0, 1, 2, 3, 4, 5].findIndex((d) => VICINI[c * 6 + d] === m)];
  const entrate = [0, 1, 2, 3, 4, 5].filter((d) => {
    const n = VICINI[c * 6 + d];
    return n >= 0 && s.padrone[n] !== VUOTA && s.verso[n] === c;
  });
  const colore = COLORI[s.padrone[c]];
  // Il fiume si allarga con l'acqua che raccoglie, come nelle carte vere.
  const largo = (n: number) => (4 + 2.6 * Math.sqrt(n)).toFixed(1);
  const rami = entrate.map((d) =>
    `<path class="canale ${colore}" pathLength="1" stroke-width="${largo(acqua[VICINI[c * 6 + d]])}" d="M${p(LATI[d])} Q0 0 ${p(uscita)}"/>`);
  if (!entrate.length)
    return `<circle class="sorgente ${colore}" r="7"/><path class="canale ${colore}" pathLength="1" stroke-width="${largo(1)}" d="M0 0 L${p(uscita)}"/>`;
  return rami.join('');
}

export interface Vista {
  /** Partite che scorrono da sole: senza moto ondoso, che a ogni mossa terrebbe sempre accesa la GPU. */
  quieta?: boolean;
  stato: Stato;
  /** Ultima mossa, da mettere in risalto. */
  ultima?: Mossa;
  /** Mossa solo suggerita, disegnata tratteggiata. */
  consiglio?: Mossa;
  scelta?: number;
  attiva?: boolean;
  /** Parte da inquadrare, se non serve tutta l'isola. */
  riquadro?: string;
}

/** Quanti canali passano in ogni casella, contando il suo. */
export function portate(s: Stato): number[] {
  const acqua: number[] = Array(CASELLE).fill(0);
  for (let c = 0; c < CASELLE; c++)
    for (let x = c; x !== MARE && s.padrone[x] !== VUOTA; x = s.verso[x]) acqua[x]++;
  return acqua;
}

/** Attributi che rendono una casella un comando, uguali nel disegno piatto e nel plastico. */
export function descrivi({ stato: s, scelta, attiva }: Vista, c: number, mosse: Mossa[], libere: Set<number>): string {
  if (!attiva || c === scelta) return '';
  if (scelta !== undefined) {
    // Con una casella scelta, la tastiera passa alle frecce, ma il mouse può ancora toccare la vicina
    // in cui scavare o un'altra casella libera.
    const versoQui = mosse.find((m) => casellaDi(m) === scelta && direzioneDi(m) !== AL_MARE && VICINI[scelta * 6 + direzioneDi(m)] === c);
    return versoQui !== undefined ? ` data-mossa="${versoQui}"` : libere.has(c) ? ` data-casella="${c}"` : '';
  }
  const f = fiumi(s).find((x) => x.caselle.includes(c));
  const cosa = c === MONTE ? 'monte'
    : f ? `canale ${s.padrone[c] ? 'miele' : 'cobalto'}, fiume da ${f.caselle.length}` : libere.has(c) ? 'libera' : 'lago';
  return ` tabindex="-1" role="button" data-casella="${c}" aria-label="${nomeCasella(c)}, ${cosa}"${libere.has(c) ? '' : ' aria-disabled="true"'}`;
}

export function disegna({ stato: s, ultima, consiglio, scelta, attiva, riquadro = '-335 -330 670 660' }: Vista): string {
  const vista = { stato: s, scelta, attiva };
  const elenco = fiumi(s);
  const fiumeDi = Array.from({ length: CASELLE }, (_, c) => elenco.find((f) => f.caselle.includes(c)));
  const acqua = portate(s);
  const mosse = mosseLegali(s);
  const libere = new Set(mosse.map(casellaDi));

  const terra: string[] = [];
  const confini: string[] = [];
  const acque: string[] = [];
  const segni: string[] = [];
  const g = (c: number, dentro: string) => `<g transform="translate(${p(CENTRI[c])})">${dentro}</g>`;

  for (let c = 0; c < CASELLE; c++) {
    const f = fiumeDi[c];
    const tipo = c === MONTE ? 'monte' : f ? `bacino ${COLORI[f.signore] ?? 'conteso'}` : libere.has(c) ? 'libera' : 'lago';
    terra.push(`<g class="casella ${tipo}${c === scelta ? ' scelta' : ''}" transform="translate(${p(CENTRI[c])})"${descrivi(vista, c, mosse, libere)}>` +
      `<polygon points="${esagono(1)}"/>${c === MONTE ? '<path class="cresta" d="M-26 17 L-7 -20 L3 -3 L11 -14 L27 17 Z"/><path class="neve" d="M-7 -20 L-14 -6 L-7 -10 L-2 -4 L0 -8 Z"/>' : ''}</g>`);
    if (!f) continue;
    acque.push(`<g class="${ultima !== undefined && casellaDi(ultima) === c ? 'ultima' : ''}" transform="translate(${p(CENTRI[c])})">${canale(s, c, acqua)}</g>`);
    // Lo spartiacque: una linea del colore del padrone dove finisce il suo bacino.
    for (let d = 0; d < 6; d++) {
      const n = VICINI[c * 6 + d];
      if (n >= 0 && fiumeDi[n] === f) continue;
      const [a, b] = [VERTICI[(d + 1) % 6], VERTICI[(d + 2) % 6]].map(([x, y]): Punto => [x * 0.94, y * 0.94]);
      confini.push(g(c, `<path class="confine ${COLORI[f.signore] ?? ''}" d="M${p(a)} L${p(b)}"/>`));
    }
  }

  for (const f of elenco) {
    if (f.foce === scelta) continue;
    const [x, y] = s.padrone[f.foce] === VUOTA ? [0, 0] : SBOCCHI[f.foce].map((v) => v * 1.18);
    segni.push(g(f.foce, `<g class="valore ${COLORI[f.signore] ?? 'conteso'}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="13"/><text dy=".34em">${f.caselle.length}</text></g>`));
  }
  if (consiglio !== undefined) {
    const c = casellaDi(consiglio);
    const d = direzioneDi(consiglio);
    segni.push(g(c, `<path class="consiglio" d="M0 0 L${p(d === AL_MARE ? SBOCCHI[c] : LATI[d])}"/><circle class="consiglio" r="8"/>`));
  }
  if (attiva && scelta !== undefined) {
    for (const m of mosse.filter((x) => casellaDi(x) === scelta)) {
      const d = direzioneDi(m);
      const [x, y] = d === AL_MARE ? SBOCCHI[scelta] : LATI[d];
      const giro = (Math.atan2(y, x) * 180) / Math.PI;
      segni.push(g(scelta, `<g class="petalo" tabindex="-1" role="button" data-mossa="${m}" aria-label="Scava ${nomeMossa(m)}" transform="translate(${p([x, y])})"><circle class="tocco" r="24"/><circle class="disco" r="16"/><path transform="rotate(${giro.toFixed(0)})" d="M-7 0 H6 M1 -5.5 L6.5 0 L1 5.500"/></g>`));
    }
  }

  const lati = [-3, -2, -1, 0, 1, 2, 3].map((r) => {
    const [x, y] = verso(Math.max(-3, -3 - r), r);
    return `<text class="riga" x="${x - APOTEMA - 62}" y="${y + 5}">${'ABCDEFG'[r + 3]}</text>`;
  });
  const fondali = [1.42, 1.28, 1.15].map((k, i) => `<polygon class="fondale f${i}" points="${costa(k)}"/>`);
  return `<svg viewBox="${riquadro}" role="group" aria-label="Isola, sette righe da A a G">
    ${fondali.join('')}<g aria-hidden="true">${lati.join('')}</g>
    ${terra.join('')}<g class="sopra">${confini.join('')}${acque.join('')}</g><g>${segni.join('')}</g></svg>`;
}

/** Punteggio e barra in cui le due acque si dividono l'isola. */
export function tabella(s: Stato, chi: [string, string]): string {
  const [a, b] = punteggio(s);
  const riga = (g: 0 | 1, nome: string, punti: number) =>
    `<p><span class="goccia ${COLORI[g]}"></span><span>${nome}, ${chi[g]}</span><strong>${punti}</strong></p>`;
  return `<div class="punti">${riga(0, 'Cobalto', a)}${riga(1, 'Miele', b)}
    <div class="confluenza" aria-hidden="true"><i class="cobalto" style="flex-grow:${a}"></i><i style="flex-grow:${GIOCABILI + COMPENSO - a - b}"></i><i class="miele" style="flex-grow:${b}"></i></div></div>`;
}

/** Profilo dell'isola ingrandito, per i fondali. */
function costa(k: number): string {
  const r = L * Math.sqrt(3) * 3.5;
  return [0, 1, 2, 3, 4, 5].flatMap((i) => [-0.12, 0.12].map((o) => {
    const a = ((i + o * 2) * Math.PI) / 3;
    return `${(r * k * Math.cos(a) * 0.95).toFixed(0)},${(r * k * Math.sin(a) * 0.95).toFixed(0)}`;
  })).join(' ');
}

export interface Ascolto {
  scegli(c: number | undefined): void;
  scava(m: Mossa): void;
  anteprima(m: Mossa | undefined): void;
}

/** Mouse, tocco e tastiera. Un solo gruppo di ascoltatori sul contenitore, perché l'SVG viene ridisegnato. */
export function ascolta(contenitore: HTMLElement, a: Ascolto): void {
  const elemento = (e: Event) => {
    // Il plastico cattura il puntatore per poter ruotare, quindi il clic arriva al contenitore:
    // ciò che è stato davvero toccato si cerca sotto al cursore. Da tastiera non c'è posizione.
    const sotto = e instanceof MouseEvent && e.type === 'click' && e.detail > 0
      ? document.elementFromPoint(e.clientX, e.clientY) : e.target as Element;
    return sotto?.closest<SVGGElement>('[data-casella],[data-mossa]') ?? null;
  };
  const attiva = (x: SVGGElement | null) => {
    if (x?.dataset.mossa) a.scava(Number(x.dataset.mossa));
    else if (x?.dataset.casella && !x.hasAttribute('aria-disabled')) a.scegli(Number(x.dataset.casella));
    else if (!x) a.scegli(undefined);
  };
  let premuto: Punto = [0, 0];
  contenitore.addEventListener('pointerdown', (e) => (premuto = [e.clientX, e.clientY]), true);
  contenitore.addEventListener('click', (e) => {
    // Chi trascina sta girando il piatto, non scegliendo una casella.
    if (e.detail > 0 && Math.hypot(e.clientX - premuto[0], e.clientY - premuto[1]) > 6) return;
    attiva(elemento(e));
  });
  const mostra = (e: Event) => {
    const m = elemento(e)?.dataset.mossa;
    a.anteprima(m ? Number(m) : undefined);
  };
  contenitore.addEventListener('pointerover', mostra);
  contenitore.addEventListener('focusin', mostra);
  contenitore.addEventListener('keydown', (e) => {
    const x = elemento(e);
    if (!x) return;
    if (e.key === 'Enter' || e.key === ' ') attiva(x);
    else if (e.key === 'Escape') a.scegli(undefined);
    else if (x.dataset.mossa && /^Arrow/.test(e.key)) {
      // I petali sono in ordine orario: destra e giù girano in avanti.
      const petali = [...contenitore.querySelectorAll<SVGGElement>('.petalo')];
      const passo = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
      petali[(petali.indexOf(x) + passo + petali.length) % petali.length].focus();
    } else if (/^Arrow/.test(e.key)) {
      const [px, py] = CENTRI[Number(x.dataset.casella)];
      const [dx, dy] = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]!;
      // La casella più vicina nella direzione premuta; lo scarto laterale pesa di più.
      const prossima = CENTRI.map(([cx, cy], c) => ({ c, avanti: (cx - px) * dx + (cy - py) * dy, lato: Math.abs((cx - px) * dy) + Math.abs((cy - py) * dx) }))
        .filter((k) => k.avanti > 1)
        .sort((k, j) => k.avanti + 2 * k.lato - j.avanti - 2 * j.lato)[0];
      if (prossima) contenitore.querySelector<SVGGElement>(`[data-casella="${prossima.c}"]`)?.focus();
    } else return;
    e.preventDefault();
  });
}

/** Costruisce una posizione da mosse scritte come "D7 6": serve alle figure delle regole. */
export function posizione(inizio: Stato, mosse: [string, number][]): Stato {
  return mosse.reduce((s, [nome, d]) => {
    const c = COORDINATE.findIndex((_, i) => nomeCasella(i) === nome);
    return gioca(s, c * 7 + d);
  }, inizio);
}

