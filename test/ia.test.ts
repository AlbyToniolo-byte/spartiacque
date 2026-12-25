import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annulla, esegui, finita, legale, mosseLegali, statoIniziale, vantaggio, type Stato } from '../src/gioco/regole.ts';
import { casuale, conMcts, greedy } from '../src/ia/avversari.ts';
import { creaCaso, scegli } from '../src/ia/caso.ts';
import { cerca, valutaPunti } from '../src/ia/ricerca.ts';

/** Posizione casuale con circa `libere` caselle ancora da giocare. */
function finale(seme: number, libere: number): Stato {
  const caso = creaCaso(seme);
  const s = statoIniziale();
  while (s.mosseFatte < 36 - libere && !finita(s)) esegui(s, scegli(mosseLegali(s), caso));
  return s;
}

function forzaBruta(s: Stato): number {
  const mosse = mosseLegali(s);
  if (mosse.length === 0) return vantaggio(s);
  return Math.max(...mosse.map((m) => {
    esegui(s, m);
    const v = -forzaBruta(s);
    annulla(s, m);
    return v;
  }));
}

test('nel finale la ricerca trova il valore esatto della forza bruta', () => {
  let provate = 0;
  for (let seme = 0; seme < 40; seme++) {
    const s = finale(seme, 4);
    if (finita(s)) continue;
    const v = forzaBruta(s);
    const { valore } = cerca(s, valutaPunti, 1e6, creaCaso(seme));
    assert.ok(Math.abs(valore - (Math.sign(v) + v / 1000)) < 1e-4, `seme ${seme}: ${valore} contro ${v}`);
    provate++;
  }
  assert.ok(provate > 20);
});

test('ogni avversario gioca mosse legali, lascia lo stato intatto e si ripete a parità di seme', () => {
  for (const gioca of [casuale, greedy, conMcts(100)])
    for (const libere of [36, 20, 5]) {
      const s = finale(7, libere);
      const prima = structuredClone(s);
      const m = gioca(s, creaCaso(3));
      assert.deepEqual(s, prima);
      assert.ok(legale(s, m));
      assert.equal(gioca(s, creaCaso(3)), m);
    }
});

test('il budget interrompe la ricerca senza rovinare lo stato', () => {
  const s = finale(5, 25);
  const prima = structuredClone(s);
  const e = cerca(s, valutaPunti, 3000, creaCaso(1));
  assert.deepEqual(s, prima);
  assert.ok(e.posizioni <= 3001 && e.profondita >= 2);
});
