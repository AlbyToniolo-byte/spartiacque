import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AL_MARE, esegui, finita, mosseLegali, statoIniziale } from '../src/gioco/regole.ts';
import { creaCaso, scegli } from '../src/ia/caso.ts';
import { classifica } from '../scripts/abitudini.ts';

test('i tipi di mossa sono coerenti e classificare non tocca la posizione', () => {
  const caso = creaCaso(9);
  for (let k = 0; k < 40; k++) {
    const s = statoIniziale();
    while (!finita(s)) {
      const copia = structuredClone(s);
      const tutte = classifica(s);
      assert.deepEqual(s, copia);
      assert.deepEqual(tutte.map((x) => x.m), mosseLegali(s));
      for (const { m, tipi } of tutte) {
        assert.equal(tipi.has('foce'), m % 7 === AL_MARE);
        assert.ok(!(tipi.has('nuovo') && (tipi.has('raccogli') || tipi.has('sorpassa') || tipi.has('contesta'))));
        assert.ok(!(tipi.has('sorpassa') && tipi.has('contesta')));
        if (tipi.has('unisci')) assert.ok(tipi.has('raccogli'));
      }
      esegui(s, scegli(mosseLegali(s), caso));
    }
  }
});
