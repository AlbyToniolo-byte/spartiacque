/** Generatore mulberry32: con lo stesso seme allenamento e torneo danno sempre gli stessi numeri. */
export type Caso = () => number;

export function creaCaso(seme: number): Caso {
  let a = seme >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const scegli = <T>(lista: T[], caso: Caso): T => lista[Math.floor(caso() * lista.length)];
