// Partite automatiche in parallelo, comuni a equilibrio e torneo.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { esegui, finita, fiumi, mosseLegali, punteggio, statoIniziale, type Mossa } from '../src/gioco/regole.ts';
import { creaCaso, scegli } from '../src/ia/caso.ts';
import { creaAvversario } from './avversario.ts';

export interface Incontro {
  a: string;
  b: string;
  /** Coppie di partite: stessa apertura casuale, colori scambiati. */
  coppie: number;
  seme: number;
  /** Mosse casuali iniziali. Servono perché giocatori quasi deterministici rifarebbero la stessa partita. */
  apertura: number;
}

export interface Partita {
  aPrimo: boolean;
  /** Differenza di punti dal punto di vista di a. */
  scarto: number;
  mosse: number;
  fiumi: number;
  /** Numero di volte in cui è cambiato chi è in testa. */
  sorpassi: number;
}

export function giocaCoppia(i: Incontro, k: number): Partita[] {
  const a = creaAvversario(i.a);
  const b = creaAvversario(i.b);
  // Il seme dipende solo dalla coppia: il risultato non cambia con il numero di processi.
  const seme = i.seme * 100_003 + k;
  const caso = creaCaso(seme);
  const inizio: Mossa[] = [];
  const prova = statoIniziale();
  for (let n = 0; n < i.apertura; n++) {
    const m = scegli(mosseLegali(prova), caso);
    esegui(prova, m);
    inizio.push(m);
  }
  return [true, false].map((aPrimo) => {
    const s = statoIniziale();
    let testa = 0;
    let sorpassi = 0;
    for (const m of inizio) esegui(s, m);
    while (!finita(s)) {
      const tocca = (s.turno === 0) === aPrimo ? a : b;
      esegui(s, tocca(s, caso));
      const [p, q] = punteggio(s);
      const ora = Math.sign(p - q);
      if (ora && testa && ora !== testa) sorpassi++;
      if (ora) testa = ora;
    }
    const [p, q] = punteggio(s);
    return { aPrimo, scarto: aPrimo ? p - q : q - p, mosse: s.mosseFatte, fiumi: fiumi(s).length, sorpassi };
  });
}

// Tre processi su otto core: il Mac resta usabile mentre girano altri lavori.
const PROCESSI = Number(process.env.PROCESSI ?? 3);

/** Divide le coppie fra i processi e riunisce le partite nell'ordine originale. */
export async function giocaIncontro(i: Incontro): Promise<Partita[]> {
  const parti = await Promise.all(
    Array.from({ length: Math.min(PROCESSI, i.coppie) }, (_, p) =>
      new Promise<[number, Partita[]][]>((ok, errore) => {
        const figlio = fork(fileURLToPath(import.meta.url), [JSON.stringify(i), String(p), String(PROCESSI)]);
        let ricevute: [number, Partita[]][] | undefined;
        figlio.on('message', (m) => (ricevute = m as [number, Partita[]][]));
        figlio.on('exit', (codice) => (ricevute ? ok(ricevute) : errore(new Error(`Processo di gioco uscito con ${codice}`))));
      }),
    ),
  );
  return parti.flat().sort((x, y) => x[0] - y[0]).flatMap((x) => x[1]);
}

/**
 * Percentuale di vittorie di a (patta = mezzo punto) con intervallo al 95%.
 * L'unità statistica è la coppia: le due partite con la stessa apertura non sono indipendenti.
 */
export function riassumi(partite: Partita[]) {
  const punti = partite.map((p) => (Math.sign(p.scarto) + 1) / 2);
  const coppie = Array.from({ length: punti.length / 2 }, (_, k) => (punti[2 * k] + punti[2 * k + 1]) / 2);
  const n = coppie.length;
  const media = coppie.reduce((x, y) => x + y, 0) / n;
  const varianza = coppie.reduce((x, y) => x + (y - media) ** 2, 0) / Math.max(1, n - 1);
  // Con tutte vittorie la varianza è zero e l'intervallo sarebbe falso: si aggiunge la correzione 1/n.
  const errore = 1.96 * Math.sqrt(varianza / n) + 1 / (2 * n);
  return {
    partite: partite.length,
    vinte: punti.filter((x) => x === 1).length,
    patte: punti.filter((x) => x === 0.5).length,
    perse: punti.filter((x) => x === 0).length,
    quota: media,
    da: Math.max(0, media - errore),
    a: Math.min(1, media + errore),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.send) {
  const [json, p, n] = process.argv.slice(2);
  const i: Incontro = JSON.parse(json);
  const mie: [number, Partita[]][] = [];
  for (let k = Number(p); k < i.coppie; k += Number(n)) mie.push([k, giocaCoppia(i, k)]);
  process.send(mie, () => process.disconnect());
}
