// Alpha-beta con approfondimento iterativo e ventaglio ristretto.
// La stessa ricerca serve sia alla valutazione a mano sia a quella appresa: così nel torneo
// la differenza tra le due misura solo ciò che è stato imparato.
import { annulla, esegui, finita, GIOCABILI, mosseLegali, vantaggio, type Mossa, type Stato } from '../gioco/regole.ts';
import type { Caso } from './caso.ts';

/** Stima fra -1 e 1 dal punto di vista di chi deve muovere. */
export type Valutazione = (s: Stato) => number;

export const valutaPunti: Valutazione = (s) => vantaggio(s) / GIOCABILI;

export interface Esito {
  mossa: Mossa;
  valore: number;
  profondita: number;
  posizioni: number;
}

class BudgetFinito extends Error {}

// Oltre la prima mossa si guardano solo le candidate migliori: con circa 100 mosse per turno
// la ricerca completa si fermerebbe a due livelli. Nel finale, quando sono poche, si guardano tutte.
const VENTAGLIO = 8;
const TUTTE_SOTTO = 20;

/** Partita finita: 1, 0 o -1, con un ritocco minimo per preferire le vittorie più larghe. */
function valoreFinale(s: Stato): number {
  const v = vantaggio(s);
  return Math.sign(v) + v / 1000;
}

/**
 * @param budget posizioni valutate al massimo. È un conteggio e non un tempo, così la forza non
 * dipende dal computer e i risultati si possono ripetere.
 */
export function cerca(s: Stato, valuta: Valutazione, budget: number, caso: Caso): Esito {
  let posizioni = 0;

  function ordina(): { m: Mossa; v: number }[] {
    const figlie = mosseLegali(s).map((m) => {
      if (++posizioni > budget && primoGiroFatto) throw new BudgetFinito();
      esegui(s, m);
      const v = -(finita(s) ? valoreFinale(s) : valuta(s));
      annulla(s, m);
      return { m, v };
    });
    return figlie.sort((a, b) => b.v - a.v);
  }

  function negamax(profondita: number, alfa: number, beta: number): number {
    const figlie = ordina();
    if (figlie.length === 0) return valoreFinale(s);
    if (profondita === 1) return figlie[0].v;
    const quante = figlie.length <= TUTTE_SOTTO ? figlie.length : VENTAGLIO;
    let migliore = -Infinity;
    for (let i = 0; i < quante; i++) {
      migliore = Math.max(migliore, prova(figlie[i].m, profondita - 1, Math.max(alfa, migliore), beta));
      if (migliore >= beta) break;
    }
    return migliore;
  }

  function prova(m: Mossa, profondita: number, alfa: number, beta: number): number {
    esegui(s, m);
    try {
      return -negamax(profondita, -beta, -alfa);
    } finally {
      // finally: anche se il budget finisce a metà, lo stato ricevuto torna com'era.
      annulla(s, m);
    }
  }

  let primoGiroFatto = false;
  // Mescolare prima di un ordinamento stabile rompe i pareggi a caso senza alterare la scelta.
  let radici = ordina();
  if (radici.length === 0) throw new Error('Partita già finita');
  for (const r of radici) r.v += caso() * 1e-6;
  radici.sort((a, b) => b.v - a.v);
  primoGiroFatto = true;

  let esito: Esito = { mossa: radici[0].m, valore: radici[0].v, profondita: 1, posizioni };
  const massima = GIOCABILI - s.mosseFatte;
  radici = radici.slice(0, radici.length <= TUTTE_SOTTO ? radici.length : VENTAGLIO * 2);
  try {
    for (let p = 2; p <= massima; p++) {
      let migliore = -Infinity;
      const giro: { m: Mossa; v: number }[] = [];
      for (const { m } of radici) {
        const v = prova(m, p - 1, migliore, Infinity);
        // Chi non supera il migliore ha solo un limite superiore: resta dietro, nell'ordine di prima.
        giro.push({ m, v: v > migliore ? v : -Infinity });
        migliore = Math.max(migliore, v);
      }
      radici = giro.sort((a, b) => (a.v === b.v ? 0 : b.v - a.v));
      esito = { mossa: radici[0].m, valore: radici[0].v, profondita: p, posizioni };
    }
  } catch (e) {
    if (!(e instanceof BudgetFinito)) throw e;
  }
  return { ...esito, posizioni };
}
