// Torneo riproducibile: stesse aperture, colori scambiati, seme fisso e budget in posizioni (non in secondi).
// Uso: npm run torneo                 rigioca tutto e riscrive modelli/torneo.json
//      npm run torneo -- --coppie 10  prova veloce, non scrive niente
import { readdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { LIVELLI } from '../src/ui/livelli.ts';
import { giocaIncontro, riassumi } from './partite.ts';

const PREDEFINITE = 100;
const { values: o } = parseArgs({ options: { coppie: { type: 'string', default: String(PREDEFINITE) } } });
const coppie = Number(o.coppie);
const SEME = 2026;

const generazioni = readdirSync(new URL('../modelli/', import.meta.url))
  .map((f) => /^gen-(\d+)\.json$/.exec(f)?.[1]).filter((x) => x !== undefined).map(Number).sort((a, b) => a - b);
const ultima = generazioni.at(-1)!;
const livello = (l: (typeof LIVELLI)[number]) => `gen:${l.gen}:${l.budget}`;

const GRUPPI: { titolo: string; incontri: [string, string][] }[] = [
  // Una sola mossa avanti: si misura quanto sa la rete, senza l'aiuto della ricerca.
  { titolo: 'crescita', incontri: generazioni.flatMap((g) => ['greedy', 'ab:3000', 'mcts:1000'].map((b): [string, string] => [`gen:${g}:1`, b])) },
  { titolo: 'generazioni', incontri: generazioni.slice(1).map((g, i): [string, string] => [`gen:${g}:1`, `gen:${generazioni[i]}:1`]) },
  // Stesso numero di posizioni esaminate: la differenza viene solo da ciò che è stato imparato.
  { titolo: 'ricerca', incontri: [[`gen:${ultima}:3000`, 'ab:3000'], [`gen:${ultima}:3000`, 'ab:30000'], [`gen:${ultima}:3000`, 'mcts:1000'], [`gen:${ultima}:3000`, `gen:${ultima}:1`]] },
  { titolo: 'livelli', incontri: LIVELLI.map((l, i): [string, string] => [livello(l), i ? livello(LIVELLI[i - 1]) : 'casuale']) },
];

const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const risultati = [];
for (const { titolo, incontri } of GRUPPI) {
  console.log(`\n${titolo}`);
  for (const [a, b] of incontri) {
    const partite = await giocaIncontro({ a, b, coppie, seme: SEME, apertura: 2 });
    const r = riassumi(partite);
    const primo = partite.filter((x) => x.vinta === x.aPrimo).length / partite.length;
    risultati.push({ gruppo: titolo, avversari: [a, b], ...r, primo });
    console.log(`${a.padEnd(14)} contro ${b.padEnd(14)} ${pct(r.quota).padStart(6)}  [${pct(r.da)} - ${pct(r.a)}]  ${r.vinte}/${r.partite}  chi comincia ${pct(primo)}`);
  }
}
if (coppie === PREDEFINITE)
  writeFileSync(new URL('../modelli/torneo.json', import.meta.url), JSON.stringify({ seme: SEME, coppie, risultati }, null, 1) + '\n');
