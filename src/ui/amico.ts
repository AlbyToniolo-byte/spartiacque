// Collega due browser senza un server nostro. PeerJS li fa incontrare, poi le mosse passano direttamente (WebRTC).
import type { DataConnection, Peer } from 'peerjs';

export type Legame = 'attesa' | 'collegati' | 'persi' | 'pieno';
export interface Stanza { invia(dato: unknown): void; chiudi(): void }

const RIPROVA = 2500;
const PREFISSO = 'spartiacque-';
const casuale = () => [...crypto.getRandomValues(new Uint8Array(12))].map((x) => (x % 36).toString(36)).join('');
export const nuovaStanza = casuale;

/** `ricorda` conserva piccoli valori fra un ricaricamento e l'altro della stessa scheda. */
export async function entra(
  id: string,
  ospita: boolean,
  ricorda: { leggi(k: string): string | null; scrivi(k: string, v: string): void },
  eventi: { legame(x: Legame): void; dato(x: unknown): void; saluto(): unknown },
): Promise<Stanza> {
  // Si scarica solo qui: chi gioca contro l'IA non ne ha bisogno.
  const { Peer } = await import('peerjs');
  // Con questa chiave chi ospita riconosce la persona che torna e lascia fuori un terzo.
  const chiave = ricorda.leggi('chiave') ?? casuale();
  ricorda.scrivi('chiave', chiave);

  let peer: Peer;
  let filo: DataConnection | null = null;
  let finito = false;
  let giaVisto = false;
  let sveglia = 0;

  const tra = (fai: () => void) => {
    clearTimeout(sveglia);
    if (!finito) sveglia = window.setTimeout(fai, RIPROVA);
  };

  function segui(c: DataConnection): void {
    const vecchio = filo;
    filo = c;
    vecchio?.close();
    c.on('open', () => {
      if (c !== filo) return;
      clearTimeout(sveglia);
      giaVisto = true;
      eventi.legame('collegati');
      c.send(eventi.saluto());
    });
    c.on('data', (x) => {
      if (c !== filo) return;
      if ((x as { pieno?: boolean } | null)?.pieno) {
        chiudi();
        eventi.legame('pieno');
      } else eventi.dato(x);
    });
    const perso = () => {
      if (c !== filo || finito) return;
      filo = null;
      eventi.legame(giaVisto ? 'persi' : 'attesa');
      if (!ospita) tra(chiama);
    };
    c.on('close', perso);
    c.on('error', perso);
  }

  function chiama(): void {
    if (finito) return;
    if (peer.disconnected) return ricollega();
    segui(peer.connect(PREFISSO + id, { reliable: true, serialization: 'json', metadata: { chiave } }));
    // Se l'altra persona non risponde non arriva nessun evento: si richiama finché il filo non è aperto.
    clearTimeout(sveglia);
    sveglia = window.setTimeout(() => { if (!filo?.open) chiama(); }, 10_000);
  }

  function ricollega(): void {
    if (finito) return;
    if (peer.destroyed) avvia();
    else if (peer.disconnected) peer.reconnect();
  }

  function avvia(): void {
    if (finito) return;
    const p = ospita ? new Peer(PREFISSO + id) : new Peer();
    peer = p;
    p.on('open', () => { if (!ospita && !filo?.open) chiama(); });
    p.on('connection', (c) => {
      if (!ospita) return c.close();
      const chi = String((c.metadata as { chiave?: string } | undefined)?.chiave);
      const amico = ricorda.leggi('amico') ?? chi;
      if (chi !== amico) {
        c.on('open', () => {
          c.send({ pieno: true });
          setTimeout(() => c.close(), 1000);
        });
        return;
      }
      ricorda.scrivi('amico', chi);
      segui(c);
    });
    // Le mosse passano anche senza il punto d'incontro, che però serve per ritrovarsi dopo una caduta.
    p.on('disconnected', () => setTimeout(() => { if (p === peer) ricollega(); }, RIPROVA));
    p.on('error', (e) => {
      if (p !== peer || finito) return;
      if (e.type === 'peer-unavailable') {
        filo = null;
        eventi.legame(giaVisto ? 'persi' : 'attesa');
        tra(chiama);
      } else if (p.destroyed || e.type === 'unavailable-id') {
        // Dopo un ricaricamento il vecchio nome resta occupato per qualche secondo.
        p.destroy();
        filo = null;
        eventi.legame(giaVisto ? 'persi' : 'attesa');
        tra(avvia);
      }
    });
  }

  // I telefoni sospendono la pagina quando si passa a un'altra app, per esempio per mandare il link.
  const torna = () => {
    if (document.hidden || filo?.open) return;
    ricollega();
    if (!ospita && peer.open) chiama();
  };
  const esci = () => filo?.close();
  document.addEventListener('visibilitychange', torna);
  window.addEventListener('pagehide', esci);

  function chiudi(): void {
    finito = true;
    clearTimeout(sveglia);
    document.removeEventListener('visibilitychange', torna);
    window.removeEventListener('pagehide', esci);
    peer.destroy();
  }

  avvia();
  return { invia: (dato) => { if (filo?.open) filo.send(dato); }, chiudi };
}
