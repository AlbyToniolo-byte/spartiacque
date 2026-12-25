// Cosa si dicono due browser che giocano insieme: sempre lo stato intero, cioè il numero della partita e le mosse.
// Così dopo una riconnessione basta rimandarlo e non può restare una mossa persa a metà.
import { esegui, finita, GIOCABILI, legale, statoIniziale, type Giocatore, type Mossa } from '../gioco/regole.ts';

export interface Incontro { partita: number; storia: Mossa[] }

/** A ogni rivincita ci si scambia il colore: chi ha creato il link comincia nelle partite pari. */
export const coloreDi = (ospita: boolean, partita: number): Giocatore => ((partita % 2 === 0) === ospita ? 0 : 1);

/**
 * Restituisce il nuovo stato se il messaggio è un seguito lecito del mio, altrimenti null.
 * L'altro browser non è fidato: potrebbe avere una versione diversa o essere stato manomesso.
 */
export function accetta(mio: Incontro, dato: unknown, ospita: boolean): Incontro | null {
  const { partita, storia } = (dato ?? {}) as Partial<Incontro>;
  if (!Number.isInteger(partita) || !Array.isArray(storia) || storia.length > GIOCABILI) return null;
  const s = statoIniziale();
  for (const m of storia) {
    if (!Number.isInteger(m) || m < 0 || !legale(s, m)) return null;
    esegui(s, m);
  }
  const nuovo = { partita: partita!, storia: storia as Mossa[] };
  // Chi non ha ancora mosse, per esempio perché ha riaperto il link, riprende da dove è l'altro.
  if (!mio.storia.length) return nuovo.partita > mio.partita || (nuovo.partita === mio.partita && storia.length) ? nuovo : null;
  if (nuovo.partita === mio.partita + 1) return finita(mio.storia.reduce((x, m) => (esegui(x, m), x), statoIniziale())) ? nuovo : null;
  if (nuovo.partita !== mio.partita || storia.length <= mio.storia.length) return null;
  const io = coloreDi(ospita, nuovo.partita);
  return storia.every((m, i) => (i < mio.storia.length ? m === mio.storia[i] : i % 2 !== io)) ? nuovo : null;
}
