// MCTS classico (UCT) con partite casuali: un avversario di base che non usa alcuna valutazione,
// quindi è un metro di paragone indipendente dall'alpha-beta.
import { annulla, esegui, mosseLegali, vantaggio, type Mossa, type Stato } from '../gioco/regole.ts';
import { scegli, type Caso } from './caso.ts';

interface Nodo {
  mossa: Mossa;
  visite: number;
  /** Somma dei risultati per chi ha giocato `mossa`. */
  somma: number;
  figli: Nodo[];
  daProvare: Mossa[] | null;
}

const nuovo = (mossa: Mossa): Nodo => ({ mossa, visite: 0, somma: 0, figli: [], daProvare: null });

export function mcts(s: Stato, simulazioni: number, caso: Caso): Mossa {
  const radice = nuovo(-1);
  for (let i = 0; i < simulazioni; i++) {
    const cammino = [radice];
    const fatte: Mossa[] = [];
    let nodo = radice;
    const avanza = (m: Mossa) => {
      esegui(s, m);
      fatte.push(m);
    };

    // Discesa: finché tutti i figli sono stati provati, segue il miglior compromesso UCT.
    while ((nodo.daProvare ??= mosseLegali(s)).length === 0 && nodo.figli.length > 0) {
      const log = Math.log(nodo.visite);
      let scelto = nodo.figli[0];
      let massimo = -Infinity;
      for (const f of nodo.figli) {
        const u = f.somma / f.visite + 0.7 * Math.sqrt(log / f.visite);
        if (u > massimo) [massimo, scelto] = [u, f];
      }
      nodo = scelto;
      avanza(nodo.mossa);
      cammino.push(nodo);
    }
    if (nodo.daProvare.length > 0) {
      const [m] = nodo.daProvare.splice(Math.floor(caso() * nodo.daProvare.length), 1);
      const figlio = nuovo(m);
      nodo.figli.push(figlio);
      avanza(m);
      cammino.push(figlio);
    }
    for (let mosse = mosseLegali(s); mosse.length > 0; mosse = mosseLegali(s)) avanza(scegli(mosse, caso));

    // Il risultato si alterna di segno risalendo: ciò che è buono per uno è cattivo per l'altro.
    let esito = Math.sign(vantaggio(s)) * ((fatte.length - (cammino.length - 1)) % 2 === 0 ? -1 : 1);
    for (let k = cammino.length - 1; k >= 0; k--, esito = -esito) {
      cammino[k].visite++;
      cammino[k].somma += esito;
    }
    while (fatte.length) annulla(s, fatte.pop()!);
  }
  return radice.figli.reduce((a, b) => (b.visite > a.visite ? b : a)).mossa;
}
