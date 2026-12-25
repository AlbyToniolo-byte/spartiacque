import '@fontsource/berkshire-swash/latin-400.css';
import '@fontsource/overlock/latin-400.css';
import '@fontsource/overlock/latin-700.css';
import '@fontsource/overlock/latin-900.css';
import './stile.css';
import {
  finita, gioca, punteggio, statoIniziale, vantaggio, vincitore, type Giocatore, type Mossa,
} from '../gioco/regole.ts';
import type { Esito } from '../ia/ricerca.ts';
import registrato from '../../modelli/diretta.json';
import { entra, nuovaStanza, type Legame, type Stanza } from './amico.ts';
import { mostraCrescita } from './crescita.ts';
import { apriDiretta, chiudiDiretta } from './diretta.ts';
import { accetta, coloreDi } from './intesa.ts';
import { ascolta, disegna, nomeMossa, posizione, tabella } from './isola.ts';
import { ANALISI, LIVELLI } from './livelli.ts';
import { mostraStrategie } from './strategie.ts';
import { creaTavola } from './tavola.ts';
import type { Domanda, Risposta } from './worker.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// Il menu può andare su più righe. Lasciamo al piatto lo spazio effettivo sotto la testata.
new ResizeObserver(([voce]) => {
  document.documentElement.style.setProperty('--testata', `${voce.target.getBoundingClientRect().height}px`);
}).observe(document.querySelector('header')!);

// La partita è solo la lista delle mosse: annullare e rivedere vogliono dire rigiocarne una parte.
let storia: Mossa[] = [];
let umano: Giocatore = 0;
let livello = LIVELLI[1];
let scelta: number | undefined;
let pensa = false;
let richiesta = 0;
let esiti: Esito[] | null = null;
let passo = 0;
/** La partita con un amico, se è aperta quella pagina; `null` vuol dire contro l'IA. */
let amico: { id: string; ospita: boolean; partita: number; legame: Legame; stanza: Stanza | null } | null = null;
let inCasa = false;
const nomeAltro = () => (amico ? 'avversario' : livello.nome);
/** In una stanza si muove solo quando l'altra persona c'è: altrimenti non si capirebbe chi sta aspettando chi. */
const bloccata = () => pensa || (amico !== null && (amico.legame !== 'collegati' || statoDopo(storia.length).turno !== umano));

const statoDopo = (n: number) => storia.slice(0, n).reduce(gioca, statoIniziale());

const tavola = creaTavola($('isola'));

let worker: Worker;
function avviaWorker(): void {
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Risposta>) => {
    if (data.id !== richiesta) return;
    if (esiti) riceviAnalisi(data);
    else rispondi(data.esito.mossa);
  };
  worker.onerror = () => {
    pensa = false;
    $('messaggio').textContent = 'L\'IA si è fermata per un errore. Annulla la mossa o inizia una nuova partita.';
  };
}
avviaWorker();

function chiedi(d: Omit<Domanda, 'id' | 'storia' | 'seme'>): void {
  worker.postMessage({ ...d, id: ++richiesta, storia, seme: Math.floor(Math.random() * 2 ** 31) } satisfies Domanda);
}

/** Una ricerca già partita non si può fermare con un messaggio: si butta il worker. */
function interrompi(): void {
  richiesta++;
  if (!pensa) return;
  worker.terminate();
  avviaWorker();
  pensa = false;
}

let chiestoAlle = 0;
function rispondi(m: Mossa): void {
  const id = richiesta;
  // Una risposta istantanea non si riesce a seguire con gli occhi.
  setTimeout(() => {
    if (id !== richiesta) return;
    pensa = false;
    storia = [...storia, m];
    aggiorna(`L'IA ha scavato ${nomeMossa(m)}. `);
  }, Math.max(0, 600 - (performance.now() - chiestoAlle)));
}

function aggiorna(prima = ''): void {
  const s = statoDopo(storia.length);
  const fine = finita(s);
  scelta = undefined;
  if (!amico && !fine && s.turno !== umano && !pensa) {
    pensa = true;
    chiestoAlle = performance.now();
    chiedi({ gen: livello.gen, budget: livello.budget });
  }
  $('messaggio').textContent = fine ? testoFine()
    : amico && amico.legame !== 'collegati' ? 'La partita comincia quando siete collegati tutti e due.'
    : amico && s.turno !== umano ? `${prima}Tocca all'avversario.`
    : pensa ? `${livello.nome} sta pensando.` : `${prima}Tocca a te: scegli una casella libera.`;
  $<HTMLButtonElement>('annulla').disabled = !storia.some((_, i) => i % 2 === umano);
  $('annulla').hidden = amico !== null;
  $('analizza').hidden = !fine;
  mostraAmico();
  ridisegna();
}

function testoFine(): string {
  const s = statoDopo(storia.length);
  const [a, b] = punteggio(s);
  const vince = vincitore(s);
  const come = a === b ? `Pari a ${a}, e a pari punti vince chi ha cominciato.` : `${Math.max(a, b)} a ${Math.min(a, b)}.`;
  return `${vince === umano ? 'Hai vinto.' : amico ? 'Ha vinto l\'avversario.' : `Ha vinto ${livello.nome}.`} ${come}`;
}

function ridisegna(): void {
  // Nella pagina iniziale l'isola è prestata alla partita dimostrativa.
  if (inCasa) return;
  const rivede = esiti !== null;
  const s = statoDopo(rivede ? passo : storia.length);
  const isola = $('isola');
  // Ridisegnare toglie il fuoco: ci si ricorda dov'era per non perdere chi gioca da tastiera.
  const aFuoco = isola.contains(document.activeElement);
  const casellaPrima = (document.activeElement as SVGElement | null)?.dataset?.casella;
  const consiglio = rivede && esiti![passo - 1] && esiti![passo - 1].mossa !== storia[passo - 1] ? esiti![passo - 1].mossa : undefined;
  tavola.mostra({
    stato: s,
    ultima: storia[(rivede ? passo : storia.length) - 1],
    consiglio,
    scelta,
    attiva: !rivede && !bloccata() && !finita(s),
  });
  isola.classList.toggle('attesa', pensa);
  const primo = isola.querySelector<SVGElement>('.petalo')
    ?? isola.querySelector<SVGElement>(`[data-casella="${casellaPrima ?? ultimaScelta}"]`)
    ?? isola.querySelector<SVGElement>('[data-casella]:not([aria-disabled])');
  primo?.setAttribute('tabindex', '0');
  if (aFuoco || recuperaFuoco) {
    recuperaFuoco = !primo;
    primo?.focus();
  }
  $('punti').innerHTML = tabella(s, umano === 0 ? ['tu', nomeAltro()] : [nomeAltro(), 'tu']);
}
let ultimaScelta = 0;
// Mentre l'IA pensa non c'è niente da mettere a fuoco: il fuoco torna sull'isola al turno dopo.
let recuperaFuoco = false;

ascolta($('isola'), {
  scegli(c) {
    if (esiti || bloccata() || scelta === c) return;
    if (c !== undefined) ultimaScelta = c;
    scelta = c;
    $('messaggio').textContent = c === undefined ? 'Tocca a te: scegli una casella libera.' : 'Ora scegli dove scorre l\'acqua.';
    $('anteprima').textContent = '';
    ridisegna();
  },
  scava(m) {
    if (esiti || bloccata()) return;
    storia = [...storia, m];
    if (amico) salvaEInvia();
    $('anteprima').textContent = '';
    aggiorna();
  },
  anteprima(m) {
    if (esiti || bloccata()) return;
    if (m === undefined) {
      $('anteprima').textContent = '';
      return;
    }
    const [a, b] = punteggio(gioca(statoDopo(storia.length), m));
    $('anteprima').textContent = `${nomeMossa(m)}: cobalto ${a}, miele ${b}`;
  },
});

$('annulla').onclick = () => {
  interrompi();
  chiudiAnalisi();
  const ultima = storia.findLastIndex((_, i) => i % 2 === umano);
  storia = storia.slice(0, ultima);
  aggiorna('Mossa annullata. ');
};

// --- Nuova partita -------------------------------------------------------------------------------

/** Un albarello, il vaso da farmacia in maiolica: più è pieno, più l'avversario è forte. */
function vaso(i: number): string {
  const livello = 71 - i * 11.5;
  return `<svg viewBox="0 0 60 88" aria-hidden="true"><defs><clipPath id="vaso-${i}"><path d="M14 14 Q19 20 13 27 Q17 48 12 72 Q13 80 20 82 H40 Q47 80 48 72 Q43 48 47 27 Q41 20 46 14 Z"/></clipPath></defs>
    <g clip-path="url(#vaso-${i})"><rect width="60" height="88" fill="#f6f8f5"/><path class="smalto" d="M0 ${livello} q7.5 -5 15 0 t15 0 t15 0 t15 0 V88 H0 Z"/>
    <path d="M8 31 H52 M8 34.5 H52 M8 70 H52" stroke="#2f9c7c" stroke-width="1.6"/>
    <ellipse cx="30" cy="51" rx="13" ry="10" fill="#f6f8f5" stroke="#2e1a2e" stroke-width="1.6"/><path d="M30 44 q7 6 0 13 q-7 -7 0 -13" class="smalto"/><path d="M20 51 h3 M37 51 h3" stroke="#f2a20c" stroke-width="2.4" stroke-linecap="round"/></g>
    <path class="contorno" d="M14 14 Q19 20 13 27 Q17 48 12 72 Q13 80 20 82 H40 Q47 80 48 72 Q43 48 47 27 Q41 20 46 14 Z"/><path class="tappo" d="M12 14 Q30 19 48 14 Q46 5 30 4 Q14 5 12 14 Z"/></svg>`;
}

$('livelli').innerHTML = LIVELLI.map((l, i) =>
  `<label><input type="radio" name="livello" value="${i}" ${l === livello ? 'checked' : ''} />${vaso(i)}<span>${l.nome}</span></label>`).join('');
const raccontaLivello = () => {
  const l = LIVELLI[Number(new FormData($<HTMLFormElement>('nuova')).get('livello'))];
  $('livello-testo').textContent = `Generazione ${l.gen}, ${l.budget === 1 ? 'guarda una sola mossa avanti' : `esamina fino a ${l.budget.toLocaleString('it-IT')} posizioni`}.`;
};
$('livelli').onchange = raccontaLivello;
raccontaLivello();

$<HTMLFormElement>('nuova').onsubmit = (e) => {
  e.preventDefault();
  const dati = new FormData(e.target as HTMLFormElement);
  interrompi();
  chiudiAnalisi();
  livello = LIVELLI[Number(dati.get('livello'))];
  umano = Number(dati.get('colore')) as Giocatore;
  storia = [];
  aggiorna();
  $('isola').scrollIntoView({ block: 'nearest' });
};

// --- Con un amico --------------------------------------------------------------------------------

// Vive quanto la scheda: ricaricare la pagina non fa perdere la partita e due schede restano due persone.
const ricordo = (id: string) => ({
  leggi: (k: string) => sessionStorage.getItem(`stanza-${id}-${k}`),
  scrivi: (k: string, v: string) => sessionStorage.setItem(`stanza-${id}-${k}`, v),
});

function salvaEInvia(): void {
  const incontro = { partita: amico!.partita, storia };
  ricordo(amico!.id).scrivi('incontro', JSON.stringify(incontro));
  amico!.stanza?.invia(incontro);
}

function mostraAmico(): void {
  $('amico').hidden = !amico;
  $('nuova').hidden = amico !== null;
  if (!amico) return;
  const { id, ospita, legame } = amico;
  $('amico-testo').textContent = !id ? 'Crea un link e mandalo a chi vuoi sfidare: appena lo apre si comincia. Inizi tu, con il cobalto.'
    : legame === 'collegati' ? 'Siete collegati.'
    : legame === 'pieno' ? 'In questa partita ci sono già due persone. Crea un nuovo link per cominciarne un\'altra.'
    : legame === 'persi' ? 'L\'altra persona si è scollegata. La aspetto: la partita riprenderà da qui.'
    : ospita ? 'Aspetto che il tuo amico apra il link. Lascia aperta questa pagina.' : 'Mi collego alla partita. Chi ti ha invitato deve avere la pagina aperta.';
  $('amico-link').hidden = !(id && ospita && legame === 'attesa');
  $<HTMLInputElement>('link').value = location.href;
  $('crea').hidden = Boolean(id) && legame !== 'pieno';
  $('rivincita').hidden = !(legame === 'collegati' && finita(statoDopo(storia.length)));
}

/** Entra nella stanza indicata dal link; senza nome mostra solo il pulsante per crearne una. */
function apriAmico(id: string): void {
  const r = ricordo(id);
  const salvato = id ? r.leggi('incontro') : null;
  const ospita = !id || r.leggi('ospita') === '1';
  const mia: NonNullable<typeof amico> = { id, ospita, partita: 0, legame: 'attesa', stanza: null };
  amico = mia;
  storia = [];
  if (salvato) ({ partita: mia.partita, storia } = JSON.parse(salvato));
  umano = coloreDi(ospita, mia.partita);
  if (!id) return;
  entra(id, ospita, r, {
    saluto: () => ({ partita: mia.partita, storia }),
    legame(x) {
      if (amico !== mia) return;
      mia.legame = x;
      aggiorna();
    },
    dato(x) {
      const nuovo = amico === mia && accetta({ partita: mia.partita, storia }, x, ospita);
      if (!nuovo) return;
      chiudiAnalisiInCorso();
      mia.partita = nuovo.partita;
      storia = nuovo.storia;
      umano = coloreDi(ospita, nuovo.partita);
      r.scrivi('incontro', JSON.stringify(nuovo));
      aggiorna(storia.length ? `L'avversario ha scavato ${nomeMossa(storia.at(-1)!)}. ` : 'Si ricomincia a colori scambiati. ');
    },
  }).then((stanza) => {
    // Nel frattempo si può aver già cambiato pagina.
    if (amico === mia) mia.stanza = stanza;
    else stanza.chiudi();
  }, () => { $('amico-testo').textContent = 'Non riesco a collegarmi. Controlla la rete e ricarica la pagina.'; });
}

$('crea').onclick = () => {
  const id = nuovaStanza();
  ricordo(id).scrivi('ospita', '1');
  location.hash = `#amico=${id}`;
};
$('rivincita').onclick = () => {
  chiudiAnalisiInCorso();
  amico!.partita++;
  storia = [];
  umano = coloreDi(amico!.ospita, amico!.partita);
  salvaEInvia();
  aggiorna('Si ricomincia a colori scambiati. ');
};
$('copia').onclick = async () => {
  const campo = $<HTMLInputElement>('link');
  campo.select();
  try {
    await navigator.clipboard.writeText(campo.value);
    $('copia').textContent = 'Copiato';
    setTimeout(() => { $('copia').textContent = 'Copia il link'; }, 2000);
  } catch { /* Senza permesso il link resta selezionato e si copia a mano. */ }
};
$('condividi').hidden = !navigator.share;
$('condividi').onclick = () => navigator.share({ title: 'Spartiacque', text: 'Ti sfido a Spartiacque.', url: location.href }).catch(() => {});

// --- Revisione -----------------------------------------------------------------------------------

const rangoPasso = $<HTMLInputElement>('passo');

function chiudiAnalisiInCorso(): void {
  interrompi();
  chiudiAnalisi();
}

function chiudiAnalisi(): void {
  esiti = null;
  $('analisi').hidden = true;
}

$('analizza').onclick = () => {
  esiti = [];
  passo = storia.length;
  rangoPasso.max = String(storia.length);
  rangoPasso.value = String(passo);
  $('analisi').hidden = false;
  $('analizza').hidden = true;
  $('occasioni').innerHTML = '';
  pensa = true;
  chiedi({ gen: ANALISI.gen, budget: ANALISI.budget, tutte: true });
  mostraPasso();
};

function riceviAnalisi({ indice, esito }: Risposta): void {
  esiti![indice] = esito;
  const pronta = esiti!.length === storia.length;
  $('analisi-stato').textContent = pronta
    ? 'La curva è la probabilità di vittoria che l\'IA più allenata ti dava prima di ogni mossa.'
    : `L'IA più allenata sta rivedendo le mosse: ${indice + 1} di ${storia.length}.`;
  if (!pronta) return;
  pensa = false;
  mostraOccasioni();
  mostraPasso();
}

/** Stima dopo k mosse dal punto di vista della persona, fra 0 e 1. */
function stima(k: number): number {
  const finale = statoDopo(storia.length);
  const v = k < storia.length ? esiti![k].valore : Math.sign(vantaggio(finale));
  const mio = k < storia.length ? k % 2 === umano : finale.turno === umano;
  return (Math.max(-1, Math.min(1, v)) * (mio ? 1 : -1) + 1) / 2;
}

const pct = (x: number) => `${Math.round(100 * x)}%`;

function mostraOccasioni(): void {
  const perse = storia
    .map((m, i) => ({ i, m, persi: i % 2 === umano && esiti![i].mossa !== m ? stima(i) - stima(i + 1) : 0 }))
    .filter((x) => x.persi >= 0.08)
    .sort((a, b) => b.persi - a.persi)
    .slice(0, 3);
  $('occasioni').innerHTML = perse.length
    ? `<h3>Le mosse che ti sono costate di più</h3><ul>${perse.map((x) =>
        `<li><button type="button" data-passo="${x.i + 1}">Mossa ${x.i + 1}, ${nomeMossa(x.m)}</button> da ${pct(stima(x.i))} a ${pct(stima(x.i + 1))}. Meglio ${nomeMossa(esiti![x.i].mossa)}.</li>`).join('')}</ul>`
    : '<p>Nessuna delle tue mosse ha cambiato molto la partita secondo l\'IA.</p>';
}

function mostraPasso(): void {
  const m = storia[passo - 1];
  const e = esiti![passo - 1];
  const chi = (passo - 1) % 2 === umano ? 'Tu' : amico ? 'Avversario' : livello.nome;
  $('passo-testo').textContent = `Mossa ${passo}. ${chi}: ${nomeMossa(m)}.` +
    (!e ? '' : e.mossa === m ? ' È la scelta dell\'IA più allenata.' : ` L'IA più allenata avrebbe scavato ${nomeMossa(e.mossa)}, tratteggiata sull'isola.`);
  if (esiti!.length === storia.length) disegnaCurva();
  ridisegna();
}

function disegnaCurva(): void {
  const n = storia.length;
  const x = (k: number) => 34 + (k / n) * 316;
  const y = (v: number) => 10 + (1 - v) * 100;
  const punti = Array.from({ length: n + 1 }, (_, k) => `${x(k).toFixed(1)},${y(stima(k)).toFixed(1)}`);
  $('grafico').innerHTML = `<svg viewBox="0 0 360 128" role="img" aria-label="Probabilità di vittoria mossa per mossa. Dopo la mossa ${passo}: ${pct(stima(passo))}">
    ${[0, 0.5, 1].map((v) => `<line class="griglia" x1="34" x2="350" y1="${y(v)}" y2="${y(v)}"/><text x="28" y="${y(v) + 4}" text-anchor="end">${pct(v)}</text>`).join('')}
    <polyline class="curva" points="${punti.join(' ')}"/>
    <line class="cursore" x1="${x(passo)}" x2="${x(passo)}" y1="10" y2="110"/><circle class="punto" cx="${x(passo)}" cy="${y(stima(passo))}" r="5"/>
    <text x="${Math.min(x(passo), 330)}" y="125" text-anchor="middle">${pct(stima(passo))}</text></svg>`;
}

function vaiA(k: number): void {
  passo = Math.max(1, Math.min(storia.length, k));
  rangoPasso.value = String(passo);
  mostraPasso();
}
rangoPasso.oninput = () => vaiA(Number(rangoPasso.value));
$('occasioni').onclick = (e) => {
  const k = (e.target as HTMLElement).dataset.passo;
  if (k) vaiA(Number(k));
};
$('grafico').onclick = (e) => {
  const svg = $('grafico').querySelector('svg');
  if (!svg) return;
  const r = svg.getBoundingClientRect();
  vaiA(Math.round((((e.clientX - r.left) / r.width) * 360 - 34) / 316 * storia.length));
};

// --- Regole e pagine -----------------------------------------------------------------------------

const REGOLE: [string, [string, number][]][] = [
  ['A turno scavate un canale in una casella libera. L\'acqua scorre verso una casella vicina oppure, dalla costa, in mare. Il monte al centro non si scava.',
    [['F5', 6], ['E4', 0]]],
  ['I canali che arrivano alla stessa foce sono un solo fiume. Chi ne ha scavati di più prende tutto il fiume. In parità lo prende chi ha scavato la foce.',
    [['F5', 6], ['E5', 1], ['D6', 2], ['E3', 0], ['E4', 0]]],
  ['Un fiume ha al massimo 12 canali e l\'acqua non gira mai in tondo. Una casella senza uscite resta un lago: se le acque che contiene sono pari, non vale per nessuno.',
    [['E6', 3], ['E4', 0], ['D6', 2], ['F5', 4], ['D5', 1], ['F4', 5]]],
  ['La partita finisce quando non si può più scavare. Ogni fiume vale i suoi canali. Il miele, che gioca per secondo, parte con 2 punti. A pari punti vince chi ha cominciato, cioè il cobalto.',
    []],
];

function preparaRegole(): void {
  $('passi').innerHTML = $('passi-casa').innerHTML = REGOLE.map(([testo, mosse]) =>
    `<li>${mosse.length ? disegna({ stato: posizione(statoIniziale(), mosse), riquadro: '-125 -115 420 330' }) : ''}<p>${testo}</p></li>`).join('');
}

const dialogo = $<HTMLDialogElement>('regole');
$('apri-regole').onclick = () => dialogo.showModal();
dialogo.onclose = () => localStorage.setItem('regole-lette', '1');

// --- Pagina iniziale: una partita vera dell'IA contro se stessa, una mossa ogni tanto --------------

const { campione, giocate } = registrato as unknown as { campione: { mosse: Mossa[] }; giocate: number };
$('casa-ia').textContent = `Nessuno gli ha insegnato una strategia. È partito da mosse senza senso e ha giocato ${giocate.toLocaleString('it-IT', { useGrouping: 'always' } as Intl.NumberFormatOptions)} partite contro se stesso. I cinque livelli sono tappe vere di quel percorso.`;
let mostrate = 0;
let orologio = 0;
function dimostra(): void {
  clearTimeout(orologio);
  // Chi preferisce meno movimento vede subito una partita avanzata, ferma.
  const ferma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (ferma) mostrate = 24;
  tavola.mostra({ quieta: true, stato: campione.mosse.slice(0, mostrate).reduce(gioca, statoIniziale()), ultima: campione.mosse[mostrate - 1] });
  if (ferma) return;
  const fine = mostrate === campione.mosse.length;
  orologio = window.setTimeout(() => {
    mostrate = fine ? 0 : mostrate + 1;
    dimostra();
  }, fine ? 5000 : 2200);
}

// --- Navigazione ---------------------------------------------------------------------------------

let dove = '';
let controIA: { storia: Mossa[]; umano: Giocatore } = { storia, umano };
function pagina(): void {
  const [nome, id = ''] = location.hash.split('=');
  const scelta = ['#gioca', '#amico', '#strategie', '#crescita', '#diretta'].includes(nome) ? nome : '#casa';
  const mostrata = scelta === '#amico' ? '#gioca' : scelta;
  for (const m of document.querySelectorAll('main')) m.hidden = `#${m.id}` !== mostrata;
  for (const a of document.querySelectorAll('nav a')) {
    if (a.getAttribute('href') === scelta) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }

  // Uscendo da una partita la si mette da parte: quella contro l'IA in memoria, quella con un amico nel suo ricordo.
  const eraAmico = amico !== null;
  if (eraAmico || scelta === '#amico') {
    chiudiAnalisiInCorso();
    if (eraAmico) amico!.stanza?.chiudi();
    else controIA = { storia, umano };
    amico = null;
    if (scelta === '#amico') apriAmico(id);
    else ({ storia, umano } = controIA);
  }

  inCasa = scelta === '#casa';
  clearTimeout(orologio);
  // Una sola isola per due pagine: un secondo contesto WebGL costerebbe memoria.
  document.querySelector(inCasa ? '#casa .mare' : '#gioca .mare')!.append($('isola'));
  $('isola').inert = inCasa;
  if (inCasa) dimostra();
  if (mostrata === '#gioca') {
    if (esiti) ridisegna();
    else aggiorna();
    if (!localStorage.getItem('regole-lette') && !dialogo.open) dialogo.showModal();
  }
  if (scelta === '#strategie') mostraStrategie($('strategie'));
  if (scelta === '#crescita') mostraCrescita($('crescita'));
  if (scelta === '#diretta') apriDiretta();
  else chiudiDiretta();
  if (dove && dove !== scelta) scrollTo(0, 0);
  dove = scelta;
}
window.onhashchange = pagina;

preparaRegole();
pagina();
