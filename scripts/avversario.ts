import { readFileSync } from 'node:fs';
import { AL_MARE, direzioneDi, mosseLegali } from '../src/gioco/regole.ts';
import { alfaBeta, casuale, conMcts, conRicerca, greedy, type Avversario } from '../src/ia/avversari.ts';
import { scegli } from '../src/ia/caso.ts';
import { valutaCon } from '../src/ia/rete.ts';
import { senza, senzaACaso, type Abitudine } from './abitudini.ts';

/** Piani fissi, per controllare che una ricetta semplice non basti a vincere. */
const preferisce = (alMare: boolean): Avversario => (s, caso) => {
  const mosse = mosseLegali(s);
  const preferite = mosse.filter((m) => (direzioneDi(m) === AL_MARE) === alMare);
  return scegli(preferite.length ? preferite : mosse, caso);
};

export const fileModello = (g: string | number) => new URL(`../modelli/gen-${String(g).padStart(3, '0')}.json`, import.meta.url);

/** Da un nome come "ab:2000" o "gen:32:3000" (generazione, posizioni per mossa) all'avversario: i nomi passano fra processi e finiscono nei risultati. */
export function creaAvversario(nome: string): Avversario {
  const [tipo, x, y] = nome.split(':');
  switch (tipo) {
    case 'casuale': return casuale;
    case 'greedy': return greedy;
    case 'ab': return alfaBeta(Number(x));
    case 'gen': return conRicerca(valutaCon(JSON.parse(readFileSync(fileModello(x), 'utf8')).pesi), Number(y));
    case 'senza': return senza(valutaCon(JSON.parse(readFileSync(fileModello(y), 'utf8')).pesi), x as Abitudine);
    case 'acaso': return senzaACaso(valutaCon(JSON.parse(readFileSync(fileModello(y), 'utf8')).pesi), x as Abitudine);
    case 'prima-le-foci': return preferisce(true);
    case 'prima-l-interno': return preferisce(false);
    case 'mcts': return conMcts(Number(x));
  }
  throw new Error(`Avversario sconosciuto: ${nome}`);
}
