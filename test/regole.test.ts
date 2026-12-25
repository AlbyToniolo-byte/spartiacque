import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AL_MARE, annulla, CASELLE, COORDINATE, DIREZIONI, esegui, fiumi, finita, foce, gioca, GIOCABILI, legale,
  MONTE, mosseLegali, punteggio, statoIniziale, SULLA_COSTA, VICINI, vincitore, type Stato,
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

test('la maggioranza prende tutto il fiume, la parità nessuno', () => {
  let s = gioca(statoIniziale(), mossa(3, 0, AL_MARE)); // 0 apre una foce
  assert.deepEqual(punteggio(s), [1, 0]);
  s = gioca(s, mossa(2, 0, 0)); // 1 ci entra: uno pari
  assert.deepEqual(punteggio(s), [0, 0]);
  s = gioca(s, mossa(1, 0, 0)); // 0 ha due canali su tre
  assert.deepEqual(punteggio(s), [3, 0]);
  assert.equal(fiumi(s).length, 1);
  assert.equal(foce(s, casella(1, 0)), casella(3, 0));
});

test('una casella in cui scorre tutto intorno diventa un lago e non si può più giocare', () => {
  let s: Stato = statoIniziale();
  DIREZIONI.forEach(([dq, dr], d) => (s = gioca(s, mossa(2 + dq, -1 + dr, (d + 3) % 6))));
  assert.equal(mosseLegali(s).some((m) => Math.floor(m / 7) === casella(2, -1)), false);
  assert.equal(fiumi(s).length, 1);
});

test('5000 partite casuali: finiscono entro 36 mosse, restano libere solo caselle-lago', () => {
  const caso = creaCaso(1);
  for (let i = 0; i < 5000; i++) {
    const s = statoIniziale();
    for (let m = mosseLegali(s); m.length; m = mosseLegali(s)) esegui(s, scegli(m, caso));
    assert.ok(finita(s) && s.mosseFatte <= GIOCABILI);
    const [a, b] = punteggio(s);
    const contesi = fiumi(s).filter((f) => f.signore === null).reduce((n, f) => n + f.caselle.length, 0);
    assert.equal(a + b + contesi, s.mosseFatte);
    assert.equal(vincitore(s), a > b ? 0 : b > a ? 1 : null);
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
