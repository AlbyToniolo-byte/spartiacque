// Misura se le regole sono eque, quanto durano le partite e se un piano fisso domina.
import { giocaIncontro, riassumi } from './partite.ts';

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

const PROVE: [string, string, number, number][] = [
  // a, b, coppie, mosse casuali di apertura
  ['casuale', 'casuale', 2000, 0],
  ['greedy', 'greedy', 1000, 0],
  ['ab:3000', 'ab:3000', 200, 1],
  ['mcts:1000', 'mcts:1000', 60, 0],
  ['gen:64:1000', 'gen:64:1000', 200, 2],
  ['greedy', 'casuale', 300, 0],
  ['prima-le-foci', 'casuale', 300, 0],
  ['prima-l-interno', 'casuale', 300, 0],
  ['greedy', 'prima-le-foci', 300, 0],
  ['ab:3000', 'greedy', 100, 0],
  ['mcts:1000', 'greedy', 40, 0],
  ['mcts:1000', 'ab:3000', 40, 0],
];

for (const [a, b, coppie, apertura] of PROVE) {
  const t = Date.now();
  const p = await giocaIncontro({ a, b, coppie, seme: 1, apertura });
  const r = riassumi(p);
  // Vantaggio di chi comincia: vittorie del primo giocatore, chiunque sia.
  const primo = media(p.map((x) => Number(x.vinta === x.aPrimo)));
  const errore = 1.96 * Math.sqrt((primo * (1 - primo)) / p.length);
  console.log(
    `${a} - ${b}`.padEnd(24),
    `n=${p.length}`.padEnd(7),
    `vince ${a} ${pct(r.quota)} [${pct(r.da)}-${pct(r.a)}]`.padEnd(44),
    `chi comincia ${pct(primo)} ±${pct(errore)}`,
    `mosse ${media(p.map((x) => x.mosse)).toFixed(1)}`,
    // Quanto vincerebbe chi comincia se al secondo spettassero k punti in più (oggi k = -0,5)?
    `con k=-1,5/-0,5/0,5/1,5 ${[-1.5, -0.5, 0.5, 1.5].map((k) => pct(media(p.map((x) => Number((x.aPrimo ? x.scarto : -x.scarto) > k))))).join('/')}`,
    `scarto ${media(p.map((x) => Math.abs(x.scarto))).toFixed(1)}`,
    `fiumi ${media(p.map((x) => x.fiumi)).toFixed(1)}`,
    `sorpassi ${media(p.map((x) => x.sorpassi)).toFixed(1)}`,
    `${((Date.now() - t) / 1000).toFixed(0)}s`,
  );
}
