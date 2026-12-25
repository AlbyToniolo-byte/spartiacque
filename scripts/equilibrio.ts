// Misura se le regole sono eque, quanto durano le partite e se un piano fisso domina.
import { giocaIncontro, riassumi } from './partite.ts';

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

const PROVE: [string, string, number, number][] = [
  // a, b, coppie, mosse casuali di apertura
  ['casuale', 'casuale', 2000, 0],
  ['greedy', 'greedy', 1000, 0],
  ['ab:2000', 'ab:2000', 150, 2],
  ['ab:10000', 'ab:10000', 60, 2],
  ['mcts:1000', 'mcts:1000', 60, 0],
  ['greedy', 'casuale', 300, 0],
  ['ab:2000', 'greedy', 100, 0],
  ['mcts:1000', 'greedy', 60, 0],
  ['mcts:1000', 'ab:2000', 60, 0],
  ['ab:10000', 'ab:2000', 60, 0],
];

for (const [a, b, coppie, apertura] of PROVE) {
  const t = Date.now();
  const p = await giocaIncontro({ a, b, coppie, seme: 1, apertura });
  const r = riassumi(p);
  // Vantaggio di chi comincia: vittorie del primo giocatore, chiunque sia.
  const primo = media(p.map((x) => (Math.sign(x.aPrimo ? x.scarto : -x.scarto) + 1) / 2));
  const errore = 1.96 * Math.sqrt((primo * (1 - primo)) / p.length);
  console.log(
    `${a} - ${b}`.padEnd(24),
    `n=${p.length}`.padEnd(7),
    `vince ${a} ${pct(r.quota)} [${pct(r.da)}-${pct(r.a)}]`.padEnd(44),
    `chi comincia ${pct(primo)} ±${pct(errore)}`,
    `patte ${pct(r.patte / r.partite)}`,
    `mosse ${media(p.map((x) => x.mosse)).toFixed(1)}`,
    `scarto ${media(p.map((x) => Math.abs(x.scarto))).toFixed(1)}`,
    `fiumi ${media(p.map((x) => x.fiumi)).toFixed(1)}`,
    `sorpassi ${media(p.map((x) => x.sorpassi)).toFixed(1)}`,
    `${((Date.now() - t) / 1000).toFixed(0)}s`,
  );
}
