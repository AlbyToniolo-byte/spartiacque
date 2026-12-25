import { alfaBeta, casuale, conMcts, greedy, type Avversario } from '../src/ia/avversari.ts';

/** Da un nome come "ab:2000" all'avversario: i nomi passano fra processi e finiscono nei risultati. */
export function creaAvversario(nome: string): Avversario {
  const [tipo, x] = nome.split(':');
  switch (tipo) {
    case 'casuale': return casuale;
    case 'greedy': return greedy;
    case 'ab': return alfaBeta(Number(x));
    case 'mcts': return conMcts(Number(x));
  }
  throw new Error(`Avversario sconosciuto: ${nome}`);
}
