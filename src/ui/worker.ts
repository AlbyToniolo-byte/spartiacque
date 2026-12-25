// L'IA pensa qui, fuori dal thread della pagina: durante la ricerca l'interfaccia non si blocca.
import { esegui, finita, statoIniziale, type Mossa } from '../gioco/regole.ts';
import { creaCaso } from '../ia/caso.ts';
import { valutaCon } from '../ia/rete.ts';
import { cerca, type Esito } from '../ia/ricerca.ts';

export interface Domanda { id: number; storia: Mossa[]; gen: number; budget: number; seme: number; tutte?: boolean }
export interface Risposta { id: number; indice: number; esito: Esito }

const file = import.meta.glob<{ pesi: number[] }>('../../modelli/gen-*.json', { import: 'default' });

// Un errore dentro una funzione asincrona non arriverebbe a worker.onerror e la pagina aspetterebbe per sempre.
self.onmessage = ({ data }: MessageEvent<Domanda>) => rispondi(data).catch((e) => setTimeout(() => { throw e; }));

async function rispondi(data: Domanda): Promise<void> {
  const { id, storia, gen, budget, seme, tutte } = data;
  const valuta = valutaCon((await file[`../../modelli/gen-${String(gen).padStart(3, '0')}.json`]()).pesi);
  const caso = creaCaso(seme);
  const s = statoIniziale();
  // Per una mossa basta la posizione attuale, per la revisione servono tutte.
  for (let i = 0; i <= storia.length; i++) {
    if ((tutte || i === storia.length) && !finita(s))
      self.postMessage({ id, indice: i, esito: cerca(s, valuta, budget, caso) } satisfies Risposta);
    if (i < storia.length) esegui(s, storia[i]);
  }
}
