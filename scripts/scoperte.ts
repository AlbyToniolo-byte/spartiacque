// Cosa ha capito l'IA? Non lo si chiede alla rete, che sa dare solo un numero: si fanno esperimenti.
//   vietate   la stessa IA con un'abitudine vietata contro quella libera, confrontata con un divieto a caso
//             della stessa ampiezza: se perde di più, l'abitudine contava
//   scelte    quante volte sceglie ogni tipo di mossa quando è possibile, generazione per generazione
//   aperture  prima mossa forzata in una zona, poi partita normale
//   piani     ricette semplici contro il caso e contro l'IA
// Uso: npm run scoperte            riscrive modelli/scoperte.json
//      npm run scoperte -- 0.1     prova veloce con un decimo delle partite, non scrive niente
import { readFileSync, writeFileSync } from 'node:fs';
import { esegui, finita, mosseLegali, statoIniziale, vincitore, type Mossa } from '../src/gioco/regole.ts';
import { creaCaso, scegli } from '../src/ia/caso.ts';
import { valutaCon } from '../src/ia/rete.ts';
import { ABITUDINI, bilancio, classifica, migliore, zona, ZONE } from './abitudini.ts';
import { fileModello } from './avversario.ts';
import { giocaIncontro, riassumi } from './partite.ts';

const parte = Number(process.argv[2] ?? 1);
const quante = (n: number) => Math.max(4, Math.round(n * parte));
const SEME = 4242;
const ULTIMA = 64;
const rete = (g: number) => valutaCon(JSON.parse(readFileSync(fileModello(g), 'utf8')).pesi);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;

const confronta = async (a: string, b: string, coppie: number) => {
  const { partite, quota, da, a: al } = riassumi(await giocaIncontro({ a, b, coppie: quante(coppie), seme: SEME, apertura: 2 }));
  console.log(`${a.padEnd(22)} contro ${b.padEnd(12)} ${pct(quota)} [${pct(da)} - ${pct(al)}] ${partite}`);
  return { partite, quota, da, a: al };
};

const vietate = [];
for (const tipo of ABITUDINI) {
  const vera = await confronta(`senza:${tipo}:${ULTIMA}`, `gen:${ULTIMA}:1`, 300);
  const controllo = await confronta(`acaso:${tipo}:${ULTIMA}`, `gen:${ULTIMA}:1`, 300);
  vietate.push({ tipo, ...vera, controllo });
}
const piani = [];
for (const piano of ['prima-le-foci', 'prima-l-interno', 'greedy'])
  piani.push({ piano, caso: await confronta(piano, 'casuale', 200), ia: await confronta(piano, `gen:${ULTIMA}:1`, 100) });

// Una piccola variazione casuale nelle stime: senza, l'IA rifarebbe sempre le stesse poche partite.
const DISTURBO = 0.08;
const scelte = [];
let finale: Record<string, number> = {};
// Per ogni tipo una mossa vera, da partite diverse e non troppo avanti: con pochi canali la figura si capisce.
const esempi: Record<string, { mosse: Mossa[] }> = {};
for (const gen of [0, 2, 8, ULTIMA]) {
  const valuta = rete(gen);
  const caso = creaCaso(SEME + gen);
  const possibili = ABITUDINI.map(() => 0);
  const fatte = ABITUDINI.map(() => 0);
  const attese = ABITUDINI.map(() => 0);
  const somma: Record<string, number> = {};
  const partite = quante(300);
  for (let k = 0; k < partite; k++) {
    const s = statoIniziale();
    const storia: Mossa[] = [];
    let presa = false;
    for (let i = 0; i < 2; i++) {
      storia.push(scegli(mosseLegali(s), caso));
      esegui(s, storia[i]);
    }
    while (!finita(s)) {
      const tutte = classifica(s);
      const m = migliore(s, valuta, tutte.map((x) => x.m), () => caso() * DISTURBO);
      const tipi = tutte.find((x) => x.m === m)!.tipi;
      ABITUDINI.forEach((t, i) => {
        const n = tutte.filter((x) => x.tipi.has(t)).length;
        if (!n || n === tutte.length) return;
        possibili[i]++;
        attese[i] += n / tutte.length; // quanto spesso uscirebbe scegliendo a caso
        if (tipi.has(t)) fatte[i]++;
      });
      storia.push(m);
      const manca = [...tipi].find((t) => !esempi[t]);
      if (gen === ULTIMA && manca && !presa && storia.length >= 7 && storia.length <= (manca === 'chiudi' ? 26 : 14)) {
        esempi[manca] = { mosse: [...storia] };
        presa = true;
      }
      esegui(s, m);
    }
    for (const [k2, v] of Object.entries(bilancio(s))) somma[k2] = (somma[k2] ?? 0) + v;
  }
  const riga = { gen, partite, tipi: ABITUDINI.map((tipo, i) => ({ tipo, scelta: fatte[i] / possibili[i], caso: attese[i] / possibili[i] })) };
  scelte.push(riga);
  console.log(`gen ${gen}`, riga.tipi.map((x) => `${x.tipo} ${pct(x.scelta)} (caso ${pct(x.caso)})`).join('  '));
  if (gen === ULTIMA) finale = Object.fromEntries(Object.entries(somma).map(([k2, v]) => [k2, v / partite]));
}
console.log(finale);

const aperture = [];
{
  const valuta = rete(ULTIMA);
  for (let z = 0; z < ZONE.length; z++) {
    const caso = creaCaso(SEME * 3 + z);
    const partite = quante(400);
    let vinte = 0;
    for (let k = 0; k < partite; k++) {
      const s = statoIniziale();
      esegui(s, scegli(mosseLegali(s).filter((m) => zona(m) === z), caso));
      while (!finita(s)) esegui(s, migliore(s, valuta, mosseLegali(s), () => caso() * DISTURBO));
      if (vincitore(s) === 0) vinte++;
    }
    const quota = vinte / partite;
    aperture.push({ zona: ZONE[z], partite, quota, errore: 1.96 * Math.sqrt((quota * (1 - quota)) / partite) });
    console.log(`apre ${ZONE[z].padEnd(26)} ${pct(quota)} ±${pct(aperture[z].errore)}`);
  }
}

if (parte === 1)
  writeFileSync(new URL('../modelli/scoperte.json', import.meta.url), JSON.stringify({ gen: ULTIMA, seme: SEME, vietate, piani, scelte, finale, aperture, esempi }, null, 1) + '\n');
