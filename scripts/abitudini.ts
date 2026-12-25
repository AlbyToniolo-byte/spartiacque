// Dà un nome ai tipi di mossa, per chiedersi quali contano davvero. Una mossa può averne più di uno.
import {
  AL_MARE, annulla, casellaDi, CASELLE, destinazione, direzioneDi, esegui, fiumi, foce, MONTE, mosseLegali, PORTATA_MASSIMA, SULLA_COSTA, VICINI, VUOTA,
  type Mossa, type Stato,
} from '../src/gioco/regole.ts';
import type { Avversario } from '../src/ia/avversari.ts';
import type { Valutazione } from '../src/ia/ricerca.ts';

export const ABITUDINI = ['foce', 'raccogli', 'unisci', 'sorpassa', 'contesta', 'rinforza', 'chiudi', 'nuovo'] as const;
export type Abitudine = (typeof ABITUDINI)[number];

/** Tutti i tipi di ogni mossa legale. I fiumi si calcolano una volta sola per posizione. */
export function classifica(s: Stato): { m: Mossa; tipi: Set<Abitudine> }[] {
  const io = s.turno;
  const prima = new Map(fiumi(s).map((f) => [f.foce, f]));
  return mosseLegali(s).map((m) => {
    const c = casellaDi(m);
    const mare = direzioneDi(m) === AL_MARE;
    const sopra = prima.get(c); // acque che si raccolgono già nella casella scelta
    const sotto = mare ? undefined : prima.get(foce(s, destinazione(m)));
    const tipi = new Set<Abitudine>();
    if (mare) tipi.add('foce');
    if (sopra) tipi.add('raccogli');
    if (sopra && sotto) tipi.add('unisci');
    if (!sopra && !sotto) tipi.add('nuovo');
    esegui(s, m);
    const dopo = fiumi(s).find((f) => f.caselle.includes(c))!;
    annulla(s, m);
    const altrui = [sopra, sotto].some((f) => f && f.signore === 1 - io);
    if (altrui) tipi.add(dopo.signore === io ? 'sorpassa' : 'contesta');
    // Era già mio con almeno due canali di margine: il canale in più vale un punto, ma non serve a difenderlo.
    if (sotto && !sopra && sotto.signore === io && sotto.canali[io] - sotto.canali[1 - io] >= 2) tipi.add('rinforza');
    if (dopo.caselle.length === PORTATA_MASSIMA) tipi.add('chiudi');
    return { m, tipi };
  });
}

/** La stessa rete a cui si vieta un'abitudine, a meno che non resti altro da fare. Guarda una mossa avanti. */
export const senza = (valuta: Valutazione, vietata: Abitudine): Avversario => (s, caso) => {
  const tutte = classifica(s);
  const libere = tutte.filter((x) => !x.tipi.has(vietata));
  return migliore(s, valuta, (libere.length ? libere : tutte).map((x) => x.m), () => caso() * 1e-6);
};

/** Controllo: a ogni turno si vietano a caso tante mosse quante ne toglierebbe il divieto vero. Perdere possibilità pesa già di per sé. */
export const senzaACaso = (valuta: Valutazione, tipo: Abitudine): Avversario => (s, caso) => {
  const tutte = classifica(s);
  const tolte = tutte.filter((x) => x.tipi.has(tipo)).length;
  const mescolate = tutte.map((x) => ({ m: x.m, k: caso() })).sort((a, b) => a.k - b.k).map((x) => x.m);
  return migliore(s, valuta, tolte < tutte.length ? mescolate.slice(tolte) : mescolate, () => caso() * 1e-6);
};

export function migliore(s: Stato, valuta: Valutazione, mosse: Mossa[], disturbo: () => number): Mossa {
  let scelta = mosse[0];
  let top = -Infinity;
  for (const m of mosse) {
    esegui(s, m);
    const v = -valuta(s) + disturbo();
    annulla(s, m);
    if (v > top) [scelta, top] = [m, v];
  }
  return scelta;
}

export const ZONE = ['costa, verso il mare', 'costa, verso l\'interno', 'anello di mezzo', 'attorno al monte'] as const;
export function zona(m: Mossa): number {
  const c = casellaDi(m);
  if (SULLA_COSTA[c]) return direzioneDi(m) === AL_MARE ? 0 : 1;
  return VICINI.subarray(c * 6, c * 6 + 6).includes(MONTE) ? 3 : 2;
}

/** Com'è finita: quanti fiumi, quanto margine è servito per vincerli e chi aveva la foce. */
export function bilancio(s: Stato) {
  const veri = fiumi(s).filter((f) => f.signore !== VUOTA);
  const margine = (f: (typeof veri)[number]) => Math.abs(f.canali[0] - f.canali[1]);
  const grandi = veri.filter((f) => f.caselle.length >= 3);
  return {
    fiumi: veri.length,
    grandi: grandi.length,
    diMisura: grandi.filter((f) => margine(f) <= 2).length,
    inParita: grandi.filter((f) => margine(f) === 0).length,
    conFoce: grandi.filter((f) => s.padrone[f.foce] !== VUOTA && s.padrone[f.foce] === f.signore).length,
    alMare: grandi.filter((f) => s.padrone[f.foce] !== VUOTA).length,
    canali: Array.from({ length: CASELLE }, (_, c) => c).filter((c) => s.padrone[c] !== VUOTA).length,
  };
}
