// Regole di Spartiacque: modulo puro, senza DOM, senza orologio e senza caso.
// Lo usano identico il browser, l'allenamento, il torneo e i test.

export type Giocatore = 0 | 1;

/** Una mossa è un solo intero: casella * 7 + direzione (0-5 verso un vicino, 6 verso il mare). */
export type Mossa = number;

export interface Stato {
  /** Chi ha scavato il canale di ogni casella, oppure VUOTA. */
  padrone: Int8Array;
  /** Casella in cui scorre il canale, oppure MARE. Vale solo se la casella non è vuota. */
  verso: Int8Array;
  turno: Giocatore;
  mosseFatte: number;
}

export const RAGGIO = 3;
export const VUOTA = -1;
export const MARE = -1;
export const MONTE = 18;
export const AL_MARE = 6;
/** Senza questo limite tutto confluiva in un solo fiume e l'ultima mossa decideva la partita. */
export const PORTATA_MASSIMA = 12;

/** Coordinate assiali delle 37 caselle, riga per riga. */
export const COORDINATE: { q: number; r: number }[] = [];
for (let r = -RAGGIO; r <= RAGGIO; r++)
  for (let q = -RAGGIO; q <= RAGGIO; q++) if (Math.abs(q + r) <= RAGGIO) COORDINATE.push({ q, r });

export const CASELLE = COORDINATE.length;
/** Il monte al centro non si scava: restano 36 caselle. */
export const GIOCABILI = CASELLE - 1;

// In senso orario partendo da est.
export const DIREZIONI = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]] as const;

/** VICINI[c * 6 + d]: casella vicina, oppure MARE fuori dall'isola. */
export const VICINI = new Int8Array(CASELLE * 6);
export const SULLA_COSTA: boolean[] = [];
COORDINATE.forEach(({ q, r }, c) => {
  DIREZIONI.forEach(([dq, dr], d) => {
    VICINI[c * 6 + d] = COORDINATE.findIndex((x) => x.q === q + dq && x.r === r + dr);
  });
  SULLA_COSTA[c] = VICINI.subarray(c * 6, c * 6 + 6).includes(MARE);
});

export const casellaDi = (m: Mossa) => Math.floor(m / 7);
export const direzioneDi = (m: Mossa) => m % 7;
export const destinazione = (m: Mossa) =>
  direzioneDi(m) === AL_MARE ? MARE : VICINI[casellaDi(m) * 6 + direzioneDi(m)];

export function statoIniziale(): Stato {
  return {
    padrone: new Int8Array(CASELLE).fill(VUOTA),
    verso: new Int8Array(CASELLE).fill(MARE),
    turno: 0,
    mosseFatte: 0,
  };
}

/**
 * Segue l'acqua a partire da c e dice dove finisce: la casella di costa da cui esce in mare,
 * oppure la casella ancora vuota che la raccoglie. Due canali con la stessa foce sono lo stesso fiume.
 * Termina sempre, perché le mosse legali non creano mai anelli.
 */
export function foce(s: Stato, c: number): number {
  while (s.padrone[c] !== VUOTA && s.verso[c] !== MARE) c = s.verso[c];
  return c;
}

/** Riempiti da rileva(): foce di ogni casella e numero di canali che scaricano in ogni foce. */
export const foci = new Int8Array(CASELLE);
export const portata = new Int8Array(CASELLE);
/** Calcola una volta sola foce di ogni casella e grandezza di ogni fiume, poi ogni mossa si controlla in un passo. */
export function rileva(s: Stato): void {
  portata.fill(0);
  for (let c = 0; c < CASELLE; c++) {
    foci[c] = foce(s, c);
    if (s.padrone[c] !== VUOTA) portata[foci[c]]++;
  }
}

/** Da chiamare dopo rileva(), con c vuota e diversa dal monte. */
export function possibile(c: number, d: number): boolean {
  const qui = portata[c] + 1; // il nuovo canale più tutti quelli che già scorrono in c
  if (d === AL_MARE) return SULLA_COSTA[c] && qui <= PORTATA_MASSIMA;
  const n = VICINI[c * 6 + d];
  // Se il vicino scarica già qui si chiuderebbe un anello.
  return n !== MARE && n !== MONTE && foci[n] !== c && qui + portata[foci[n]] <= PORTATA_MASSIMA;
}

export function legale(s: Stato, m: Mossa): boolean {
  const c = casellaDi(m);
  if (!Number.isInteger(m) || c < 0 || c >= CASELLE || c === MONTE || s.padrone[c] !== VUOTA) return false;
  rileva(s);
  return possibile(c, direzioneDi(m));
}

/**
 * Le mosse sono le stesse per entrambi. Se la lista è vuota la partita è finita.
 * Una mossa vietata non torna mai legale, perché i fiumi possono solo crescere.
 */
export function mosseLegali(s: Stato): Mossa[] {
  rileva(s);
  const mosse: Mossa[] = [];
  for (let c = 0; c < CASELLE; c++) {
    if (s.padrone[c] !== VUOTA || c === MONTE) continue;
    for (let d = 0; d <= AL_MARE; d++) if (possibile(c, d)) mosse.push(c * 7 + d);
  }
  return mosse;
}

export function finita(s: Stato): boolean {
  rileva(s);
  // Si ferma alla prima mossa trovata: la ricerca lo chiede a ogni posizione.
  for (let c = 0; c < CASELLE; c++) {
    if (s.padrone[c] !== VUOTA || c === MONTE) continue;
    for (let d = 0; d <= AL_MARE; d++) if (possibile(c, d)) return false;
  }
  return true;
}

/** Modifica lo stato sul posto: la ricerca prova milioni di mosse e non può copiare ogni volta. */
export function esegui(s: Stato, m: Mossa): void {
  const c = casellaDi(m);
  s.padrone[c] = s.turno;
  s.verso[c] = destinazione(m);
  s.turno = (1 - s.turno) as Giocatore;
  s.mosseFatte++;
}

export function annulla(s: Stato, m: Mossa): void {
  const c = casellaDi(m);
  s.padrone[c] = VUOTA;
  s.verso[c] = MARE;
  s.turno = (1 - s.turno) as Giocatore;
  s.mosseFatte--;
}

/** Versione sicura per interfaccia e test: controlla la mossa e non tocca lo stato ricevuto. */
export function gioca(s: Stato, m: Mossa): Stato {
  if (!legale(s, m)) throw new Error(`Mossa non legale: ${m}`);
  const nuovo = { ...s, padrone: s.padrone.slice(), verso: s.verso.slice() };
  esegui(nuovo, m);
  return nuovo;
}

/**
 * Chi possiede un fiume con a canali del primo e b del secondo giocatore: la maggioranza e,
 * in parità, chi ha scavato la foce. Un lago in parità non ha foce e non è di nessuno.
 */
const signore = (s: Stato, foceFiume: number, a: number, b: number) =>
  (a > b ? 0 : b > a ? 1 : s.padrone[foceFiume]) as Giocatore | typeof VUOTA;

export interface Fiume {
  foce: number;
  caselle: number[];
  canali: [number, number];
  signore: Giocatore | typeof VUOTA;
}

export function fiumi(s: Stato): Fiume[] {
  const perFoce = new Map<number, Fiume>();
  for (let c = 0; c < CASELLE; c++) {
    if (s.padrone[c] === VUOTA) continue;
    const f = foce(s, c);
    let fiume = perFoce.get(f);
    if (!fiume) perFoce.set(f, (fiume = { foce: f, caselle: [], canali: [0, 0], signore: VUOTA }));
    fiume.caselle.push(c);
    fiume.canali[s.padrone[c]]++;
  }
  for (const f of perFoce.values()) f.signore = signore(s, f.foce, ...f.canali);
  return [...perFoce.values()];
}

/** Punti di partenza di chi gioca secondo: senza, tra IA allenate chi comincia vinceva il 79% delle partite. */
export const COMPENSO = 2;
const conta = new Int8Array(CASELLE * 2);
/** Punti [giocatore 0, giocatore 1]: ogni fiume vale il numero dei suoi canali, più il compenso al secondo. */
export function punteggio(s: Stato): [number, number] {
  // Vettore riusato al posto di fiumi(): questa funzione sta nel ciclo più interno della ricerca.
  conta.fill(0);
  for (let c = 0; c < CASELLE; c++) if (s.padrone[c] !== VUOTA) conta[foce(s, c) * 2 + s.padrone[c]]++;
  const punti: [number, number] = [0, COMPENSO];
  for (let f = 0; f < CASELLE; f++) {
    const a = conta[f * 2];
    const b = conta[f * 2 + 1];
    if (a + b === 0) continue;
    const chi = signore(s, f, a, b);
    if (chi !== VUOTA) punti[chi] += a + b;
  }
  return punti;
}

/**
 * Vantaggio di chi deve muovere. A pari punti vince chi ha cominciato: quel mezzo punto evita le patte.
 * Insieme al compenso è, tra le soluzioni misurate, quella che dà ai due le chance più vicine.
 */
export function vantaggio(s: Stato): number {
  const [a, b] = punteggio(s);
  const primo = a - b + 0.5;
  return s.turno === 0 ? primo : -primo;
}

export function vincitore(s: Stato): Giocatore {
  const [a, b] = punteggio(s);
  return a >= b ? 0 : 1;
}
