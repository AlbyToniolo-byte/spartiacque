// «Allenamento dal vivo»: legge il file che l'allenamento, un processo a parte, riscrive a ogni
// generazione. La pagina non gli chiede nulla, quindi non può rallentarlo. Mostra solo dati reali.
import type { Diretta } from '../../scripts/allena.ts';
import registrato from '../../modelli/diretta.json';
import { gioca, statoIniziale } from '../gioco/regole.ts';
import { nomeMossa, tabella } from './isola.ts';
import { creaTavola } from './tavola.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ATTESE = [3000, 1700, 1000, 450, 120];
const numero = (n: number) => n.toLocaleString('it-IT', { useGrouping: 'always' } as Intl.NumberFormatOptions);
const pct = (x: number) => `${Math.round(100 * x)}%`;

// Si crea alla prima apertura: un secondo contesto WebGL non serve a chi vuole solo giocare.
let tavola: ReturnType<typeof creaTavola> | null = null;
let dati: Diretta | null = null;
let partita: Diretta['campione'] = null;
let mossa = 0;
let pausa = matchMedia('(prefers-reduced-motion: reduce)').matches;
let orologio = 0;
let lettura = 0;

async function leggi(): Promise<void> {
  // Solo sul computer dell'allenamento il file si aggiorna: sul sito c'è quello dell'ultimo concluso.
  if (!import.meta.env.DEV) dati = registrato as Diretta;
  else try {
    const r = await fetch('/allenamento/diretta.json', { cache: 'no-store' });
    // Se il file manca, il server di sviluppo risponde con la pagina HTML.
    dati = r.ok && r.headers.get('content-type')?.includes('json') ? await r.json() : null;
  } catch {
    dati = null;
  }
  $('diretta-dati').hidden = !dati;
  if (!dati) {
    $('diretta-stato').textContent = 'L\'allenamento non è ancora partito su questo computer. Avvialo con «npm run allena» e tieni aperta questa pagina.';
    if (!partita) tavola!.mostra({ stato: statoIniziale() });
    return;
  }
  const minuti = Math.round((Date.now() - dati.ora) / 60_000);
  const fase = dati.gen >= dati.ultima ? 'Allenamento concluso.'
    : minuti >= 4 ? `Allenamento fermo da ${numero(minuti)} minuti.` : 'Allenamento in corso.';
  $('diretta-stato').textContent = `${fase} Completate ${dati.gen} generazioni su ${dati.ultima}, ${numero(dati.giocate)} partite giocate.`;
  mostraForza(dati);
  if (!partita && dati.campione) ricomincia();
  else if (!partita) tavola!.mostra({ stato: statoIniziale() });
}

function mostraForza({ forza, ultima, partiteMisura }: Diretta): void {
  const x = (g: number) => 38 + (g / ultima) * 300;
  const y = (v: number) => 10 + (1 - v) * 110;
  const fine = forza.at(-1)!;
  $('diretta-forza').innerHTML = `<svg viewBox="0 0 370 150" role="img" aria-label="Dalla generazione ${forza[0].gen} alla ${fine.gen} le vittorie passano da ${pct(forza[0].quota)} a ${pct(fine.quota)}">
    ${[0, 0.5, 1].map((v) => `<line class="griglia" x1="38" x2="338" y1="${y(v)}" y2="${y(v)}"/><text x="32" y="${y(v) + 4}" text-anchor="end">${pct(v)}</text>`).join('')}
    <polygon class="banda" points="${[...forza.map((f) => `${x(f.gen)},${y(f.a)}`), ...forza.map((f) => `${x(f.gen)},${y(f.da)}`).reverse()].join(' ')}"/>
    <polyline class="curva" points="${forza.map((f) => `${x(f.gen)},${y(f.quota)}`).join(' ')}"/>
    <circle class="punto" cx="${x(fine.gen)}" cy="${y(fine.quota)}" r="4.5"/><text x="${x(fine.gen) + 8}" y="${y(fine.quota) - 6}">${pct(fine.quota)}</text>
    ${forza.map((f) => `<g class="dato"><rect x="${x(f.gen) - 3}" y="10" width="6" height="110"/><title>Generazione ${f.gen}: ${pct(f.quota)}, da ${pct(f.da)} a ${pct(f.a)}</title></g>`).join('')}
    ${[0, ultima / 2, ultima].map((g) => `<text x="${x(g)}" y="142" text-anchor="middle">${g}</text>`).join('')}</svg>`;
  $('diretta-nota').textContent = `Vittorie contro l'alpha-beta senza allenamento, su ${partiteMisura} partite per punto. Sono poche: conta la tendenza, la fascia è l'incertezza.`;
}

function ricomincia(): void {
  partita = dati!.campione;
  mossa = 0;
  mostra();
}

function mostra(): void {
  if (!partita) return;
  const { mosse, aCaso, gen } = partita;
  const s = mosse.slice(0, mossa).reduce(gioca, statoIniziale());
  tavola!.mostra({ quieta: true, stato: s, ultima: mosse[mossa - 1] });
  $('diretta-punti').innerHTML = tabella(s, ['IA', 'IA']);
  $('diretta-mossa').textContent = `Partita vera della generazione ${gen}, mossa ${mossa} di ${mosse.length}.` +
    (mossa ? ` ${nomeMossa(mosse[mossa - 1])}${aCaso[mossa - 1] ? ', a caso per esplorare' : ''}.` : '');
}

function passo(): void {
  if (!partita) return;
  if (mossa < partita.mosse.length) {
    mossa++;
    mostra();
  } else ricomincia(); // la partita più recente, oppure la stessa se non ce n'è una nuova
}

function programma(): void {
  clearTimeout(orologio);
  $('pausa').textContent = pausa ? 'Riprendi' : 'Pausa';
  if (pausa) return;
  const fine = partita && mossa === partita.mosse.length;
  orologio = window.setTimeout(() => {
    passo();
    programma();
  }, fine ? 3500 : ATTESE[Number($<HTMLInputElement>('velocita').value)]);
}

export function apriDiretta(): void {
  chiudiDiretta();
  tavola ??= creaTavola($('isola-diretta'));
  void leggi();
  lettura = window.setInterval(leggi, 5000);
  programma();
}

export function chiudiDiretta(): void {
  clearInterval(lettura);
  clearTimeout(orologio);
}

$('pausa').onclick = () => {
  pausa = !pausa;
  programma();
};
$('avanti').onclick = () => {
  pausa = true;
  passo();
  programma();
};
$('velocita').oninput = programma;
