// Allenamento per self-play con TD(lambda). Ogni generazione:
//   1. la rete gioca contro se stessa, con qualche mossa a caso per esplorare;
//   2. ogni posizione riceve un bersaglio: una media fra il risultato finale e le stime successive;
//   3. la rete viene corretta verso quei bersagli (Adam) e salvata.
// Uso: npm run allena -- --generazioni 64 --minuti 40 --seme 1
// Interrompendo con Ctrl+C si perde al massimo la generazione in corso: il comando riprende da lì.
import { fork } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { esegui, finita, mosseLegali, statoIniziale, vantaggio, type Mossa } from '../src/gioco/regole.ts';
import { creaCaso, scegli } from '../src/ia/caso.ts';
import { cerca } from '../src/ia/ricerca.ts';
import { gradiente, NUMERO_PESI, pesiIniziali, valutaCon } from '../src/ia/rete.ts';
import { conRicerca } from '../src/ia/avversari.ts';
import { fileModello } from './avversario.ts';
import { giocaCoppia, riassumi } from './partite.ts';

const PROCESSI = Number(process.env.PROCESSI ?? 3);
const LAMBDA = 0.8;
const LOTTO = 128;

interface Lezione { mosse: Mossa[]; bersagli: number[]; deviazioni: boolean[] }
/** Contenuto di allenamento/diretta.json, letto dalla pagina. */
export interface Diretta {
  gen: number;
  ultima: number;
  giocate: number;
  seme: number;
  ora: number;
  partiteMisura: number;
  forza: { gen: number; quota: number; da: number; a: number }[];
  /** Una partita dell'IA contro se stessa; `gen` è la rete che l'ha giocata. */
  campione: { gen: number; mosse: Mossa[]; aCaso: boolean[] } | null;
}

/** Scrive accanto e poi rinomina: né un'interruzione né un lettore trovano mai un file a metà. */
function scrivi(file: URL, testo: string): void {
  const provvisorio = new URL(`${file.href}.tmp`);
  writeFileSync(provvisorio, testo);
  renameSync(provvisorio, file);
}

interface Compito { pesi: number[]; semi: number[]; esplora: number; budget: number }

function giocaDaSolo(valuta: (s: ReturnType<typeof statoIniziale>) => number, seme: number, esplora: number, budget: number): Lezione {
  const caso = creaCaso(seme);
  const s = statoIniziale();
  const mosse: Mossa[] = [];
  const stime: number[] = [];
  const deviazioni: boolean[] = [];
  const apertura = Math.floor(caso() * 5);
  while (!finita(s)) {
    const e = cerca(s, valuta, budget, caso);
    const devia = mosse.length < apertura || caso() < esplora;
    const m = devia ? scegli(mosseLegali(s), caso) : e.mossa;
    mosse.push(m);
    stime.push(e.valore);
    deviazioni.push(devia);
    esegui(s, m);
  }
  // Si risale dalla fine. Il segno cambia a ogni passo perché cambia chi muove.
  const bersagli: number[] = [];
  let g = Math.sign(vantaggio(s));
  for (let t = mosse.length - 1; t >= 0; t--) {
    // Dopo una mossa a caso il seguito non dice nulla sulla posizione: vale la stima della mossa migliore.
    g = deviazioni[t] ? stime[t] : (1 - LAMBDA) * stime[t] + LAMBDA * -g;
    bersagli[t] = Math.max(-1, Math.min(1, g));
  }
  return { mosse, bersagli, deviazioni };
}

if (process.send) {
  process.on('message', ({ pesi, semi, esplora, budget }: Compito) => {
    const valuta = valutaCon(pesi);
    const lezioni = semi.map((x) => giocaDaSolo(valuta, x, esplora, budget));
    // Se nel frattempo il principale è stato interrotto non c'è più nessuno a cui rispondere.
    if (process.connected) process.send!(lezioni, () => {});
  });
} else {
  const { values: o } = parseArgs({
    options: {
      generazioni: { type: 'string', default: '64' },
      minuti: { type: 'string', default: '40' },
      partite: { type: 'string', default: '1200' },
      seme: { type: 'string', default: '1' },
    },
  });
  const [ULTIMA, MINUTI, PARTITE, SEME] = [o.generazioni, o.minuti, o.partite, o.seme].map(Number);
  const cartella = new URL('../allenamento/', import.meta.url);
  const fileStato = new URL(`stato-${SEME}.json`, cartella);
  mkdirSync(cartella, { recursive: true });

  let gen = 0;
  let passi = 0;
  let giocate = 0;
  let pesi: Float32Array = pesiIniziali(creaCaso(SEME));
  let m1 = new Float32Array(NUMERO_PESI);
  let m2 = new Float32Array(NUMERO_PESI);
  if (existsSync(fileStato)) {
    const x = JSON.parse(readFileSync(fileStato, 'utf8'));
    if (x.partite !== PARTITE || x.ultima !== ULTIMA) throw new Error(`Lo stato salvato usa --partite ${x.partite} --generazioni ${x.ultima}`);
    ({ gen, passi, giocate } = x);
    [pesi, m1, m2] = [x.pesi, x.m1, x.m2].map((v) => Float32Array.from(v));
    console.log(`Riprendo dalla generazione ${gen}`);
  }

  const salvaModello = () => {
    // Si tengono le potenze di due e l'ultima: i progressi più grandi sono all'inizio.
    if (gen !== ULTIMA && gen & (gen - 1)) return;
    const dati = { generazione: gen, partite: giocate, seme: SEME, pesi: [...pesi].map((v) => Number(v.toPrecision(6))) };
    writeFileSync(fileModello(gen), JSON.stringify(dati));
  };
  salvaModello();

  // Ciò che mostra la pagina «Allenamento dal vivo». Non influisce sull'allenamento: la forza si misura
  // con semi propri, su poche partite, giusto per vedere la tendenza. I numeri seri li dà il torneo.
  const fileDiretta = new URL('diretta.json', cartella);
  const RIVALE = 'ab:3000';
  const COPPIE = 20;
  const misura = (p: ArrayLike<number>) => {
    const io = conRicerca(valutaCon(p), 1);
    const partite = Array.from({ length: COPPIE }, (_, k) => giocaCoppia({ a: 'rete', b: RIVALE, coppie: COPPIE, seme: 77, apertura: 2 }, k, io));
    const { quota, da, a } = riassumi(partite.flat());
    return { quota, da, a };
  };
  const vecchia: Diretta | null = existsSync(fileDiretta) ? JSON.parse(readFileSync(fileDiretta, 'utf8')) : null;
  const forza: Diretta['forza'] = vecchia?.seme === SEME ? vecchia.forza.filter((x) => x.gen <= gen) : [];
  // Se la diretta parte a metà, i punti mancanti si misurano sulle generazioni salvate.
  if (!forza.length)
    for (let k = 0; k <= gen; k = k ? k * 2 : 1) {
      const m = JSON.parse(readFileSync(fileModello(k), 'utf8'));
      if (m.seme === SEME) forza.push({ gen: k, ...misura(m.pesi) });
    }
  const trasmetti = (campione: Diretta['campione']) => {
    const dati: Diretta = { gen, ultima: ULTIMA, giocate, seme: SEME, ora: Date.now(), partiteMisura: COPPIE * 2, forza, campione };
    scrivi(fileDiretta, JSON.stringify(dati));
  };
  trasmetti(vecchia?.campione ?? null);

  const figli = Array.from({ length: PROCESSI }, () => fork(fileURLToPath(import.meta.url)));
  const inizio = Date.now();
  for (const f of figli) f.on('exit', (c) => { if (c) { console.error('Un processo si è fermato'); process.exit(1); } });

  while (gen < ULTIMA && Date.now() - inizio < MINUTI * 60_000) {
    const t = Date.now();
    // Nella seconda metà le partite usano una vera ricerca: i bersagli migliorano, ma costano di più.
    const avanzata = gen >= ULTIMA / 2;
    const quante = avanzata ? PARTITE / 2 : PARTITE;
    const semi = Array.from({ length: quante }, (_, k) => SEME * 1e8 + gen * 1e5 + k);
    const compito = { pesi: [...pesi], esplora: gen < 8 ? 0.15 : 0.07, budget: avanzata ? 600 : 1 };
    const parti = await Promise.all(figli.map((f, p) => new Promise<Lezione[]>((ok) => {
      f.once('message', (r) => ok(r as Lezione[]));
      f.send({ ...compito, semi: semi.filter((_, k) => k % PROCESSI === p) });
    })));
    // Rimette le partite nell'ordine dei semi: il risultato non dipende dal numero di processi.
    const lezioni = semi.map((_, k) => parti[k % PROCESSI][Math.floor(k / PROCESSI)]);
    const tGioco = Date.now() - t;

    const caso = creaCaso(SEME * 7919 + gen);
    const passo = (avanzata ? 0.0005 : 0.002) * (1 - 0.8 * ((gen % (ULTIMA / 2)) / (ULTIMA / 2)));
    const g = new Float32Array(NUMERO_PESI);
    let errore = 0;
    let viste = 0;
    const aggiorna = () => {
      passi++;
      for (let i = 0; i < NUMERO_PESI; i++) {
        const x = g[i] / LOTTO;
        m1[i] = 0.9 * m1[i] + 0.1 * x;
        m2[i] = 0.999 * m2[i] + 0.001 * x * x;
        pesi[i] -= (passo * (m1[i] / (1 - 0.9 ** passi))) / (Math.sqrt(m2[i] / (1 - 0.999 ** passi)) + 1e-8);
      }
      g.fill(0);
    };
    // Sedici partite alla volta, una posizione ciascuna a turno: posizioni vicine si somigliano troppo.
    for (let giro = 0; giro < 2; giro++) {
      const ordine = lezioni.map((l) => ({ l, k: caso() })).sort((a, b) => a.k - b.k).map((x) => x.l);
      for (let i = 0; i < ordine.length; i += 16) {
        const gruppo = ordine.slice(i, i + 16).map((l) => ({ ...l, s: statoIniziale() }));
        for (let t = 0; gruppo.some((x) => t < x.mosse.length); t++)
          for (const x of gruppo) {
            if (t >= x.mosse.length) continue;
            errore += gradiente(pesi, x.s, x.bersagli[t], g);
            esegui(x.s, x.mosse[t]);
            if (++viste % LOTTO === 0) aggiorna();
          }
      }
    }
    gen++;
    giocate += quante;
    scrivi(fileStato, JSON.stringify({ gen, passi, giocate, partite: PARTITE, ultima: ULTIMA, seme: SEME, pesi: [...pesi], m1: [...m1], m2: [...m2] }));
    salvaModello();
    forza.push({ gen, ...misura(pesi) });
    // Una sola partita per generazione, presa così com'è fra quelle appena giocate per imparare.
    trasmetti({ gen: gen - 1, mosse: lezioni[0].mosse, aCaso: lezioni[0].deviazioni });
    const chiComincia = lezioni.filter((l) => l.mosse.length).reduce((n, l) => n + l.bersagli[0], 0) / lezioni.length;
    console.log(`gen ${gen}  gioco ${(tGioco / 1000).toFixed(1)}s  studio ${((Date.now() - t - tGioco) / 1000).toFixed(1)}s  errore ${(errore / viste).toFixed(4)}  valore iniziale ${chiComincia.toFixed(3)}  memoria ${(process.memoryUsage().rss / 1e6).toFixed(0)}MB`);
  }
  for (const f of figli) f.disconnect();
}
