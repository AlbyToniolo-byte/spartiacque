import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AL_MARE, annulla, CASELLE, COORDINATE, destinazione, DIREZIONI, esegui, fiumi, finita, foce, gioca, GIOCABILI, legale,
  COMPENSO, MONTE, mosseLegali, PORTATA_MASSIMA, punteggio, statoIniziale, SULLA_COSTA, VICINI, vincitore, VUOTA, type Stato,
} from '../src/gioco/regole.ts';
import { creaCaso, scegli } from '../src/ia/caso.ts';

const casella = (q: number, r: number) => COORDINATE.findIndex((c) => c.q === q && c.r === r);
const mossa = (q: number, r: number, d: number) => casella(q, r) * 7 + d;

test('isola: 37 caselle, monte al centro, 18 sulla costa, vicinanza simmetrica', () => {
  assert.equal(CASELLE, 37);
  assert.deepEqual(COORDINATE[MONTE], { q: 0, r: 0 });
  assert.equal(SULLA_COSTA.filter(Boolean).length, 18);
  for (let c = 0; c < CASELLE; c++)
    for (let d = 0; d < 6; d++) {
      const n = VICINI[c * 6 + d];
      if (n >= 0) assert.equal(VICINI[n * 6 + ((d + 3) % 6)], c);
    }
});

test('mosse iniziali: 186, contate a mano', () => {
  // 18 interne con 6 direzioni, meno le 6 che toccano il monte: 102.
  // Costa: 6 angoli con 3 vicini e 12 lati con 4, più uno sbocco in mare ciascuna: 24 + 60 = 84.
  assert.equal(mosseLegali(statoIniziale()).length, 102 + 84);
});

test('mosse vietate: monte, casella occupata, mare dall\'interno, anelli', () => {
  let s = statoIniziale();
  assert.equal(legale(s, MONTE * 7), false);
  assert.equal(legale(s, mossa(1, 0, AL_MARE)), false);
  assert.equal(legale(s, mossa(1, 0, 3)), false, 'verso il monte');
  assert.equal(legale(s, -1), false);
  assert.equal(legale(s, 37 * 7), false);
  s = gioca(s, mossa(1, 0, 0));
  assert.equal(legale(s, mossa(1, 0, 1)), false, 'occupata');
  assert.equal(legale(s, mossa(2, 0, 3)), false, 'anello di due');
  s = gioca(s, mossa(2, 0, 4));
  assert.equal(legale(s, mossa(2, -1, 2)), false, 'anello di tre');
  assert.throws(() => gioca(s, mossa(2, -1, 2)));
});

test('la maggioranza prende tutto il fiume, in parità decide la foce', () => {
  let s = gioca(statoIniziale(), mossa(3, 0, AL_MARE)); // 0 apre una foce
  assert.deepEqual(punteggio(s), [1, COMPENSO]);
  s = gioca(s, mossa(2, 0, 0)); // 1 ci entra: uno pari, ma la foce è di 0
  assert.deepEqual(punteggio(s), [2, COMPENSO]);
  s = gioca(s, mossa(1, 0, 0)); // 0 ha due canali su tre
  assert.deepEqual(punteggio(s), [3, COMPENSO]);
  assert.equal(fiumi(s).length, 1);
  assert.equal(foce(s, casella(1, 0)), casella(3, 0));
});

test('una casella in cui scorre tutto intorno diventa un lago e non si può più giocare', () => {
  let s: Stato = statoIniziale();
  DIREZIONI.forEach(([dq, dr], d) => (s = gioca(s, mossa(2 + dq, -1 + dr, (d + 3) % 6))));
  assert.equal(mosseLegali(s).some((m) => Math.floor(m / 7) === casella(2, -1)), false);
  assert.equal(fiumi(s).length, 1);
  assert.deepEqual(fiumi(s)[0].canali, [3, 3]);
  assert.deepEqual(punteggio(s), [0, COMPENSO], 'lago in parità: di nessuno');
});

test('un fiume non supera mai la portata massima', () => {
  // Anello esterno: dodici canali in fila lungo la costa, poi il tredicesimo è vietato.
  let s = statoIniziale();
  let c = casella(3, 0);
  s = gioca(s, c * 7 + AL_MARE);
  while (s.mosseFatte < PORTATA_MASSIMA) {
    const [n, d] = [0, 1, 2, 3, 4, 5]
      .map((d) => [VICINI[c * 6 + d], d])
      .find(([n]) => n >= 0 && SULLA_COSTA[n] && s.padrone[n] === VUOTA)!;
    s = gioca(s, n * 7 + ((d + 3) % 6));
    c = n;
  }
  assert.equal(fiumi(s)[0].caselle.length, PORTATA_MASSIMA);
  const entrano = mosseLegali(s).filter((m) => destinazione(m) >= 0 && s.padrone[destinazione(m)] !== VUOTA);
  assert.deepEqual(entrano, []);
});

test('5000 partite casuali: finiscono entro 36 mosse, le mosse vietate restano vietate, i conti tornano', () => {
  const caso = creaCaso(1);
  for (let i = 0; i < 5000; i++) {
    const s = statoIniziale();
    let prima = new Set(mosseLegali(s));
    while (!finita(s)) {
      esegui(s, scegli([...prima], caso));
      const dopo = mosseLegali(s);
      assert.ok(dopo.every((m) => prima.has(m)));
      assert.ok(dopo.length < prima.size, 'le mosse calano sempre: nessuno stallo infinito');
      prima = new Set(dopo);
    }
    assert.equal(prima.size, 0);
    const [a, b] = punteggio(s);
    const lista = fiumi(s);
    const somma = (g: number) => lista.filter((f) => f.signore === g).reduce((n, f) => n + f.caselle.length, 0);
    assert.deepEqual([a, b], [somma(0), somma(1) + COMPENSO]);
    assert.ok(s.mosseFatte <= GIOCABILI && lista.every((f) => f.caselle.length <= PORTATA_MASSIMA));
    assert.equal(vincitore(s), a >= b ? 0 : 1);
  }
});

test('esegui e annulla sono inversi; gioca non modifica lo stato di partenza', () => {
  const s = statoIniziale();
  const caso = creaCaso(2);
  for (let i = 0; i < 20; i++) {
    const prima = structuredClone(s);
    for (const m of mosseLegali(s)) {
      gioca(s, m);
      esegui(s, m);
      annulla(s, m);
      assert.deepEqual(s, prima);
    }
    esegui(s, scegli(mosseLegali(s), caso));
  }
});
