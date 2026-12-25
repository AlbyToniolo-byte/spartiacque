import { mosseLegali, type Mossa, type Stato } from '../gioco/regole.ts';
import { scegli, type Caso } from './caso.ts';
import { mcts } from './mcts.ts';
import { cerca, valutaPunti, type Valutazione } from './ricerca.ts';

/** Un avversario riceve lo stato e può modificarlo mentre pensa, ma deve restituirlo com'era. */
export type Avversario = (s: Stato, caso: Caso) => Mossa;

export const casuale: Avversario = (s, caso) => scegli(mosseLegali(s), caso);

/** Un budget di una posizione ferma la ricerca al primo livello: è la scelta avida. */
export const conRicerca = (valuta: Valutazione, budget: number): Avversario =>
  (s, caso) => cerca(s, valuta, budget, caso).mossa;

export const greedy = conRicerca(valutaPunti, 1);
export const alfaBeta = (budget: number) => conRicerca(valutaPunti, budget);
export const conMcts = (simulazioni: number): Avversario => (s, caso) => mcts(s, simulazioni, caso);
