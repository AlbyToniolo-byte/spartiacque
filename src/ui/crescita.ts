// Pagina con i risultati del torneo. Mostra solo numeri misurati, letti da modelli/torneo.json.
import datiTorneo from '../../modelli/torneo.json';
import { LIVELLI } from './livelli.ts';

const RIVALI = [
  { id: 'greedy', nome: 'Avido', cosa: 'prende subito i punti più vicini' },
  { id: 'ab:3000', nome: 'Alpha-beta', cosa: 'guarda 3000 posizioni e conta i punti' },
  { id: 'mcts:1000', nome: 'MCTS', cosa: 'prova 1000 partite a caso per mossa' },
];
interface Riga { gruppo: string; avversari: string[]; quota: number; da: number; a: number }
const torneo: { coppie: number; risultati: Riga[] } = datiTorneo;
const pct = (x: number) => `${Math.round(100 * x)}%`;
const intervallo = (r: Riga) => `da ${pct(r.da)} a ${pct(r.a)}`;
const generazione = (r: Riga) => Number(r.avversari[0].split(':')[1]);
const cerca = (gruppo: string, a?: string, b?: string) =>
  torneo.risultati.filter((r) => r.gruppo === gruppo && (!a || r.avversari[0] === a) && (!b || r.avversari[1] === b));

function pannello(rivale: (typeof RIVALI)[number]): string {
  const righe = cerca('crescita', undefined, rivale.id);
  const x = (i: number) => 44 + (i * 246) / (righe.length - 1);
  const y = (v: number) => 14 + (1 - v) * 150;
  const ultima = righe.at(-1)!;
  return `<figure><figcaption><strong>${rivale.nome}</strong> ${rivale.cosa}</figcaption>
    <svg viewBox="0 0 330 206" role="img" aria-label="Vittorie contro ${rivale.nome} per generazione, dati nella tabella sotto">
      ${[0, 0.5, 1].map((v) => `<line class="griglia" x1="44" x2="296" y1="${y(v)}" y2="${y(v)}"/><text x="36" y="${y(v) + 4}" text-anchor="end">${pct(v)}</text>`).join('')}
      <polygon class="banda" points="${[...righe.map((r, i) => `${x(i)},${y(r.a)}`), ...righe.map((r, i) => `${x(i)},${y(r.da)}`).reverse()].join(' ')}"/>
      <polyline class="curva" points="${righe.map((r, i) => `${x(i)},${y(r.quota)}`).join(' ')}"/>
      ${righe.map((r, i) => `<text x="${x(i)}" y="184" text-anchor="middle">${generazione(r)}</text>
        <g class="dato"><rect x="${x(i) - 17}" y="8" width="34" height="164"/><circle class="punto" cx="${x(i)}" cy="${y(r.quota)}" r="4.5"/>
        <title>Generazione ${generazione(r)}: ${pct(r.quota)} di vittorie, ${intervallo(r)}</title></g>`).join('')}
      <text class="finale" x="${x(righe.length - 1) + 8}" y="${y(ultima.quota) + 4}">${pct(ultima.quota)}</text>
      <text x="170" y="203" text-anchor="middle">generazione</text>
    </svg></figure>`;
}

export function mostraCrescita(dove: HTMLElement): void {
  if (dove.childElementCount) return;
  if (!torneo.risultati.length) {
    dove.innerHTML = '<h2>Il torneo non è ancora stato giocato</h2><p class="intro">I risultati compaiono qui dopo «npm run torneo». Intanto puoi seguire l\'allenamento dal vivo.</p>';
    return;
  }
  const generazioni = cerca('crescita', undefined, 'greedy');
  dove.innerHTML = `
    <h2>Da mosse a caso a una strategia</h2>
    <p class="intro">Nessuno ha spiegato all'IA come si gioca bene. Conosce le regole, gioca contro se stessa e corregge le sue stime in base a come vanno a finire le partite. Qui ogni generazione sceglie guardando una sola mossa avanti, così si vede quanto ha imparato e non quanto calcola.</p>
    <div class="pannelli">${RIVALI.map(pannello).join('')}</div>
    <p class="nota">Percentuale di vittorie su ${torneo.coppie * 2} partite per punto, a colori scambiati. La fascia è l'intervallo di confidenza al 95%.</p>
    <h2>Quanto sono forti i livelli</h2>
    <div class="scorri"><table>
      <thead><tr><th scope="col">Livello</th><th scope="col">Rete</th><th scope="col">Contro</th><th scope="col">Vittorie</th><th scope="col">Intervallo 95%</th></tr></thead>
      <tbody>${cerca('livelli').map((r, i) => `<tr><th scope="row">${LIVELLI[i].nome}</th><td>generazione ${LIVELLI[i].gen}</td><td>${i ? LIVELLI[i - 1].nome : 'mosse a caso'}</td><td>${pct(r.quota)}</td><td>${intervallo(r)}</td></tr>`).join('')}</tbody>
    </table></div>
    <h2>Tutti i numeri della crescita</h2>
    <div class="scorri"><table>
      <thead><tr><th scope="col">Generazione</th>${RIVALI.map((r) => `<th scope="col">${r.nome}</th>`).join('')}</tr></thead>
      <tbody>${generazioni.map((g) => `<tr><th scope="row">${generazione(g)}</th>${RIVALI.map((v) => {
        const r = cerca('crescita', g.avversari[0], v.id)[0];
        return `<td>${pct(r.quota)} <small>${intervallo(r)}</small></td>`;
      }).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
}
