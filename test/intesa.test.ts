import assert from 'node:assert/strict';
import { test } from 'node:test';
import { esegui, finita, mosseLegali, statoIniziale, type Mossa } from '../src/gioco/regole.ts';
import { creaCaso, scegli } from '../src/ia/caso.ts';
import { accetta, coloreDi } from '../src/ui/intesa.ts';

const intera: Mossa[] = [];
const s = statoIniziale();
const caso = creaCaso(4);
while (!finita(s)) {
  const m = scegli(mosseLegali(s), caso);
  intera.push(m);
  esegui(s, m);
}
const a = (n: number, partita = 0) => ({ partita, storia: intera.slice(0, n) });

test('chi ospita comincia, poi ci si alterna', () => {
  assert.deepEqual([coloreDi(true, 0), coloreDi(false, 0), coloreDi(true, 1), coloreDi(false, 1)], [0, 1, 1, 0]);
});

test('si accetta solo la mossa dell\'altro', () => {
  assert.deepEqual(accetta(a(3), a(4), true), a(4), 'la quarta mossa è del miele, l\'ospite');
  assert.equal(accetta(a(3), a(4), false), null, 'nessuno può muovere al posto mio');
  assert.equal(accetta(a(3), a(5), true), null, 'nemmeno insieme alla propria mossa');
  assert.equal(accetta(a(4), a(3), true), null, 'uno stato vecchio non cancella mosse');
  assert.equal(accetta(a(4), a(4), true), null);
});

test('messaggi rovinati o mosse vietate non passano', () => {
  for (const x of [null, 'ciao', {}, { partita: 0, storia: 'x' }, { partita: 0.5, storia: [] }, { partita: 0, storia: [...a(3).storia, 1e9] },
    { partita: 0, storia: [...a(3).storia, -1] }, { partita: 0, storia: [...a(3).storia, a(1).storia[0]] }, { partita: 0, storia: Array(99).fill(0) }])
    assert.equal(accetta(a(3), x, true), null);
  assert.equal(accetta(a(3), { partita: 0, storia: [...a(2).storia, intera[4], intera[3]] }, true), null, 'il passato non si riscrive');
});

test('rivincita solo a partita finita, e chi riapre il link riprende', () => {
  const nuova = { partita: 1, storia: [] };
  assert.equal(accetta(a(3), nuova, true), null);
  assert.deepEqual(accetta(a(intera.length), nuova, true), nuova);
  assert.deepEqual(accetta(a(0), a(9, 2), false), a(9, 2));
});
