// L'isola come plastico di maiolica in 3D. Due strati sovrapposti:
//   - il disegno, in three.js, che non sa nulla di mouse e tastiera;
//   - un SVG trasparente con le caselle proiettate sullo schermo, che riceve clic, fuoco e lettori di schermo.
// Così l'accessibilità resta quella del DOM e non serve cercare con i raggi quale oggetto è stato toccato.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  AL_MARE, CASELLE, casellaDi, direzioneDi, fiumi, MARE, MONTE, mosseLegali, VICINI, VUOTA, type Stato,
} from '../gioco/regole.ts';
import { creaCaso } from '../ia/caso.ts';
import { CENTRI, descrivi, LATI, nomeMossa, portate, SBOCCHI, VERTICI, type Punto, type Vista } from './isola.ts';

// Le tinte vere della maiolica: cobalto, giallo ferraccia, verde ramina e bruno di manganese per i contorni.
const TINTE = { cobalto: 0x1530a8, miele: 0xf2a20c, ramina: 0x2f9c7c, manganese: 0x2e1a2e, bianco: 0xf6f8f5 };
const TERRE = { libera: 0x6fbf9f, cobalto: 0xb4c8f7, miele: 0xffe08a, conteso: 0xe9e6e4, lago: 0x9fb4c4, monte: 0xe9e6e4, scelta: 0xfff6d8 };
const PIATTO = -0.5;

/** Dalle unità del disegno piatto (raggio 50) a quelle del plastico (raggio 1). */
const v3 = ([x, y]: Punto, alto = 0) => new THREE.Vector3(x / 50, alto, y / 50);

function tinta(g: THREE.BufferGeometry, colore: number): THREE.BufferGeometry {
  const c = new THREE.Color(colore);
  const n = g.getAttribute('position').count;
  g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]), 3));
  return g.index ? g.toNonIndexed() : g;
}

/** Raccoglie pezzi colorati e li fonde in un solo oggetto, spostati e ingranditi insieme. */
function modella(costruisci: (metti: (g: THREE.BufferGeometry, colore: number, x?: number, y?: number, z?: number) => void) => void): THREE.BufferGeometry {
  const pezzi: THREE.BufferGeometry[] = [];
  costruisci((g, colore, x = 0, y = 0, z = 0) => pezzi.push(tinta(g.translate(x, y, z), colore)));
  return mergeGeometries(pezzi);
}
const palo = (r: number, h: number) => new THREE.CylinderGeometry(r, r * 1.15, h, 8).translate(0, h / 2, 0);
const palla = (r: number) => new THREE.SphereGeometry(r, 14, 10);
const scatola = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z).translate(0, y / 2, 0);
const tetto = (r: number, h: number) => new THREE.ConeGeometry(r, h, 4).rotateY(Math.PI / 4).translate(0, h / 2, 0);

const TETTO = 0xd9622b;
const MODELLI: Record<string, (caso: () => number) => THREE.BufferGeometry> = {
  cipresso: () => modella((m) => {
    const profilo = [[0, 0], [0.1, 0.03], [0.14, 0.16], [0.12, 0.36], [0.06, 0.56], [0, 0.68]].map(([a, b]) => new THREE.Vector2(a, b));
    m(palo(0.03, 0.12), TINTE.manganese);
    m(new THREE.LatheGeometry(new THREE.SplineCurve(profilo).getPoints(14), 14), 0x17705a, 0, 0.1);
  }),
  casa: () => modella((m) => {
    m(scatola(0.26, 0.2, 0.2), TINTE.bianco);
    m(tetto(0.22, 0.15).scale(1.05, 1, 0.85), TETTO, 0, 0.2);
    m(scatola(0.05, 0.1, 0.01), TINTE.cobalto, 0.05, 0, 0.1);
    m(scatola(0.045, 0.045, 0.01), TINTE.cobalto, -0.06, 0.08, 0.1);
    m(scatola(0.04, 0.12, 0.04), TINTE.bianco, 0.07, 0.23, -0.02);
  }),
  campanile: () => modella((m) => {
    m(scatola(0.15, 0.5, 0.15), TINTE.bianco);
    m(scatola(0.17, 0.03, 0.17), TINTE.miele, 0, 0.34);
    m(scatola(0.06, 0.1, 0.16), TINTE.cobalto, 0, 0.39);
    m(tetto(0.14, 0.2), TETTO, 0, 0.5);
    m(palla(0.022), TINTE.miele, 0, 0.72);
    m(scatola(0.24, 0.16, 0.17), TINTE.bianco, 0.17);
    m(tetto(0.19, 0.1).scale(1.05, 1, 0.8), TETTO, 0.17, 0.16);
  }),
  limone: (caso) => modella((m) => {
    m(palo(0.028, 0.2), TINTE.manganese);
    m(palla(0.17), 0x2a8a63, 0, 0.32);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + caso();
      m(palla(0.036), 0xffd21f, Math.cos(a) * 0.155, 0.3 + 0.08 * Math.sin(i * 2), Math.sin(a) * 0.155);
    }
  }),
  colle: () => modella((m) => {
    m(new THREE.SphereGeometry(0.24, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.7, 1), 0x3fa884);
    for (const [x, y, z] of [[0.05, 0.16, 0.1], [-0.1, 0.13, 0.08], [0.12, 0.12, -0.02]]) m(palla(0.022), TINTE.bianco, x, y, z);
  }),
  pecore: (caso) => modella((m) => {
    for (const [x, z] of [[-0.12, 0.02], [0.1, -0.08], [0.06, 0.13]]) {
      const g = caso() * 6;
      const [cx, cz] = [Math.cos(g), Math.sin(g)];
      m(palla(0.065).scale(1.15, 0.95, 1), TINTE.bianco, x, 0.085, z);
      m(palla(0.032), TINTE.manganese, x + cx * 0.075, 0.105, z + cz * 0.075);
      for (const s of [-0.03, 0.03]) m(palo(0.01, 0.05), TINTE.manganese, x + s, 0, z);
    }
  }),
  vigna: () => modella((m) => {
    for (const z of [-0.13, 0, 0.13])
      for (const x of [-0.18, -0.06, 0.06, 0.18]) {
        m(palla(0.05).scale(1.2, 0.9, 0.8), 0x2f9c5c, x, 0.08, z);
        m(palla(0.02), 0x7a3f9a, x + 0.02, 0.055, z + 0.045);
      }
  }),
  fiori: (caso) => modella((m) => {
    for (let i = 0; i < 9; i++) {
      const [x, z] = [caso() * 0.44 - 0.22, caso() * 0.44 - 0.22];
      m(palo(0.007, 0.07), 0x17705a, x, 0, z);
      m(palla(0.026), [TINTE.miele, TINTE.bianco, 0xe4572e][i % 3], x, 0.08, z);
    }
  }),
};

/** La campagna di una casella: sempre uguale per la stessa casella. I nomi ripetuti escono più spesso. */
function ornamento(c: number): THREE.BufferGeometry {
  const caso = creaCaso(c * 31 + 5);
  const scelte = ['cipresso', 'cipresso', 'cipresso', 'casa', 'casa', 'limone', 'limone', 'colle', 'pecore', 'vigna', 'fiori', 'fiori', 'campanile'];
  const posti = [[-0.36, -0.24], [0.36, -0.2], [0.02, 0.4], [0.02, -0.48], [-0.42, 0.2], [0.42, 0.22]];
  return mergeGeometries(posti.slice(0, 3 + Math.floor(caso() * 3)).map(([x, z]) => {
    const k = 0.85 + caso() * 0.3;
    return MODELLI[scelte[Math.floor(caso() * scelte.length)]](caso).scale(k, k, k).translate(x, 0, z);
  }));
}

/** Nel mare delle carte antiche non mancavano mai barche, un faro e un serpente. */
function barca(vela: number): THREE.BufferGeometry {
  const lama = (punti: [number, number][], spessore: number) =>
    new THREE.ExtrudeGeometry(new THREE.Shape(punti.map(([x, y]) => new THREE.Vector2(x, y))), { depth: spessore, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 });
  const scafo = (k: number, alto: number) => {
    const f = new THREE.Shape().moveTo(-0.5 * k, 0).quadraticCurveTo(0, 0.36 * k, 0.5 * k, 0).quadraticCurveTo(0, -0.36 * k, -0.5 * k, 0);
    return new THREE.ExtrudeGeometry(f, { depth: alto, bevelSize: 0.03, bevelThickness: 0.03, curveSegments: 18 }).rotateX(-Math.PI / 2);
  };
  return modella((m) => {
    m(scafo(0.9, 0.12), TINTE.cobalto, 0, 0.02);
    m(scafo(1, 0.05), TETTO, 0, 0.16);
    m(scafo(0.72, 0.02), 0xffe08a, 0, 0.215);
    m(palo(0.022, 1), TINTE.manganese, 0, 0.15);
    // Un bordo della vela è curvo, così sembra gonfia.
    const curva = Array.from({ length: 11 }, (_, i): [number, number] => [0.05 + 0.5 * Math.sin((i / 10) * Math.PI * 0.62) * (1 - i / 14), 0.32 + 0.078 * i]);
    m(lama([[0.05, 0.32], ...curva], 0.02), vela, 0, 0, -0.01);
    m(lama([[-0.05, 0.34], [-0.05, 0.98], [-0.42, 0.34]], 0.02), TINTE.bianco, 0, 0, -0.01);
    m(lama([[0, 1.12], [0.2, 1.17], [0, 1.22]], 0.01), TETTO);
  });
}
function serpente(): THREE.BufferGeometry {
  return modella((m) => {
    const arco = (x: number, r: number, s: number) => {
      m(new THREE.TorusGeometry(r, s, 14, 26, Math.PI), TINTE.ramina, x);
      m(new THREE.TorusGeometry(r - s * 0.75, s * 0.55, 10, 22, Math.PI), 0xffe08a, x);
      for (let i = 1; i < 7; i++) {
        const a = (i / 7) * Math.PI;
        m(new THREE.ConeGeometry(s * 0.42, s * 1.1, 4).rotateZ(a - Math.PI / 2), TINTE.miele, x + Math.cos(a) * (r + s * 1.2), Math.sin(a) * (r + s * 1.2));
      }
    };
    arco(0, 0.4, 0.13);
    arco(0.92, 0.32, 0.1);
    arco(1.62, 0.22, 0.07);
    const collo = new THREE.CatmullRomCurve3([[-0.75, -0.1, 0], [-0.78, 0.4, 0], [-0.7, 0.8, 0], [-0.95, 1, 0]].map((v) => new THREE.Vector3(...v)));
    m(new THREE.TubeGeometry(collo, 24, 0.13, 12), TINTE.ramina);
    m(palla(0.2).scale(1.35, 0.85, 0.9), TINTE.ramina, -1.02, 1.02);
    m(palla(0.1).scale(1.3, 0.7, 1), 0xffe08a, -1.24, 0.95);
    for (const z of [-0.12, 0.12]) {
      m(palla(0.055), TINTE.bianco, -1.08, 1.15, z);
      m(palla(0.028), TINTE.manganese, -1.12, 1.17, z * 1.25);
      m(new THREE.ConeGeometry(0.04, 0.2, 6).rotateZ(-0.7), TINTE.miele, -0.9, 1.24, z);
    }
  });
}
function faro(): THREE.BufferGeometry {
  return modella((m) => {
    for (const [x, z, r] of [[0, 0, 0.42], [0.36, 0.12, 0.25], [-0.3, 0.2, 0.24]]) m(new THREE.DodecahedronGeometry(r).scale(1, 0.6, 1), 0x6a4668, x, 0.02, z);
    for (let i = 0; i < 4; i++) m(new THREE.CylinderGeometry(0.17 - i * 0.02, 0.19 - i * 0.02, 0.2, 18), i % 2 ? TETTO : TINTE.bianco, 0, 0.3 + i * 0.2);
    m(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 18), TINTE.manganese, 0, 1.01);
    m(new THREE.CylinderGeometry(0.08, 0.08, 0.15, 12), 0xffd21f, 0, 1.1);
    m(new THREE.ConeGeometry(0.14, 0.14, 18), TINTE.cobalto, 0, 1.24);
  });
}
function pesce(): THREE.BufferGeometry {
  return modella((m) => {
    m(palla(0.2).scale(1.4, 0.8, 0.45), TINTE.miele);
    m(new THREE.ConeGeometry(0.15, 0.2, 3).rotateZ(-Math.PI / 2).scale(1, 1, 0.25), TINTE.cobalto, 0.34);
    m(new THREE.ConeGeometry(0.09, 0.14, 3).scale(1, 1, 0.3), TINTE.cobalto, 0.02, 0.19);
    for (const z of [-0.075, 0.075]) m(palla(0.03), TINTE.manganese, -0.17, 0.04, z);
  });
}

/** I motivi a pennello sulle mattonelle: erba su quelle libere, tralci e punti su quelle smaltate. */
function pitturaCasella(tipo: 'libera' | 'cobalto' | 'miele' | 'conteso'): THREE.CanvasTexture {
  const t = document.createElement('canvas');
  t.width = t.height = 256;
  const k = t.getContext('2d')!;
  k.translate(128, 128);
  k.lineCap = 'round';
  if (tipo === 'libera') {
    const caso = creaCaso(8);
    for (let i = 0; i < 46; i++) {
      const [x, y] = [caso() * 220 - 110, caso() * 220 - 110];
      if (Math.hypot(x, y) > 98) continue;
      k.strokeStyle = i % 3 ? 'rgba(23,112,90,0.5)' : 'rgba(255,255,255,0.6)';
      k.lineWidth = 2.6;
      for (const s of [-5, 0, 5]) {
        k.beginPath();
        k.moveTo(x, y);
        k.quadraticCurveTo(x + s * 0.4, y - 6, x + s, y - 9);
        k.stroke();
      }
    }
  } else {
    const colore = { cobalto: '#1530a8', miele: '#c46a00', conteso: '#8f8a92' }[tipo];
    k.strokeStyle = k.fillStyle = colore;
    for (let i = 0; i < 6; i++) {
      k.save();
      // Un ciuffo in ogni angolo, dove i canali non passano mai.
      k.rotate((i * Math.PI) / 3);
      k.globalAlpha = 0.75;
      k.lineWidth = 3;
      for (const s of [-1, 1]) {
        k.beginPath();
        k.moveTo(0, -100);
        k.quadraticCurveTo(s * 20, -96, s * 25, -78);
        k.quadraticCurveTo(s * 25, -68, s * 16, -71);
        k.stroke();
      }
      k.beginPath();
      k.ellipse(0, -80, 5.5, 11, 0, 0, 7);
      k.fill();
      k.beginPath();
      k.arc(0, -60, 3, 0, 7);
      k.fill();
      k.restore();
    }
  }
  const tex = new THREE.CanvasTexture(t);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Il monte: un cono irregolare con lo smalto bianco che cola dalla cima. */
function monte(): THREE.BufferGeometry {
  const g = new THREE.ConeGeometry(0.88, 1.75, 120, 70);
  const pos = g.getAttribute('position');
  const colori = new Float32Array(pos.count * 3);
  const [neve, roccia, prato] = [TINTE.bianco, 0x6a4668, 0x2f9c7c].map((x) => new THREE.Color(x));
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const a = Math.atan2(z, x);
    const h = (y + 0.875) / 1.75;
    const onda = 1 + (1 - h) * (0.14 * Math.sin(3 * a + 1) + 0.09 * Math.sin(7 * a + h * 5));
    pos.setXYZ(i, x * onda + h * 0.12, y + 0.875 + 0.05 * Math.sin(5 * a) * (1 - h) * h * 4, z * onda);
    const cola = 0.58 + 0.13 * Math.sin(5 * a + 2) + 0.08 * Math.sin(11 * a);
    (h > cola ? neve : h > 0.16 + 0.05 * Math.sin(4 * a) ? roccia : prato).toArray(colori, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colori, 3));
  g.computeVertexNormals();
  return g;
}

/** Uno spicchio del piatto, dipinto a mano libera e ripetuto in cerchio. In basso il centro, in alto il bordo. */
function pitturaPiatto(): THREE.CanvasTexture {
  const t = document.createElement('canvas');
  t.width = 512;
  t.height = 2048;
  const k = t.getContext('2d')!;
  const y = (v: number) => 2048 * (1 - v);
  k.fillStyle = '#f4f7f6';
  k.fillRect(0, 0, 512, 2048);
  k.lineCap = 'round';
  // Mare: file di onde a scaglie, sempre più fitte di cobalto verso il largo.
  for (let i = 0; i < 9; i++) {
    const riga = 0.13 + i * 0.056;
    k.strokeStyle = `rgba(21,48,168,${0.12 + i * 0.07})`;
    for (const [r, spessore] of [[122, 13], [84, 7], [48, 7]]) {
      k.lineWidth = spessore;
      for (let j = -1; j < 3; j++) {
        k.beginPath();
        k.arc(j * 256 + (i % 2) * 128 + 128, y(riga), r, Math.PI, 0);
        k.stroke();
      }
    }
  }
  const fascia = (da: number, a: number, colore: string) => {
    k.fillStyle = colore;
    k.fillRect(0, y(a), 512, y(da) - y(a));
  };
  fascia(0.655, 0.875, '#1530a8');
  fascia(0.665, 0.678, '#f2a20c');
  fascia(0.852, 0.865, '#f2a20c');
  fascia(0.875, 1, '#f4f7f6');
  // Tralcio del bordo: una voluta bianca, due foglie verdi e un frutto.
  const my = y(0.765);
  k.strokeStyle = '#f4f7f6';
  k.lineWidth = 16;
  k.beginPath();
  k.moveTo(0, my);
  k.bezierCurveTo(100, my - 150, 156, my - 150, 256, my);
  k.bezierCurveTo(356, my + 150, 412, my + 150, 512, my);
  k.stroke();
  for (const [cx, cy, giro] of [[128, my + 40, 0.5], [384, my - 40, 0.5 + Math.PI]]) {
    k.fillStyle = '#f2a20c';
    k.beginPath();
    k.ellipse(cx, cy, 44, 60, 0, 0, 7);
    k.fill();
    k.fillStyle = '#5cc7a4';
    for (const s of [-1, 1]) {
      k.beginPath();
      k.ellipse(cx + s * 78, cy + Math.cos(giro) * 46, 50, 20, s * 0.7 * Math.sign(Math.cos(giro)), 0, 7);
      k.fill();
    }
  }
  const tex = new THREE.CanvasTexture(t);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = 22;
  tex.anisotropy = 8;
  return tex;
}

/** Un canale: tubo che si allarga dall'inizio alla fine, schiacciato come una vena di smalto in rilievo. */
function vena(curva: THREE.Curve<THREE.Vector3>, da: number, a: number, schiaccia: number): THREE.BufferGeometry {
  const passi = 26;
  const giri = 12;
  const g = new THREE.TubeGeometry(curva, passi, 1, giri);
  const pos = g.getAttribute('position');
  const centro = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i <= passi; i++) {
    curva.getPointAt(i / passi, centro);
    const r = da + ((a - da) * i) / passi;
    for (let j = 0; j <= giri; j++) {
      const n = i * (giri + 1) + j;
      p.fromBufferAttribute(pos, n).sub(centro).multiplyScalar(r);
      pos.setXYZ(n, centro.x + p.x, centro.y + p.y * schiaccia, centro.z + p.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

const largo = (n: number) => 0.075 + 0.05 * Math.sqrt(n);
const morbido = (t: number) => 1 - (1 - t) ** 3;

export interface Plastico {
  mostra(v: Vista): void;
  /** Per il fuoco e gli ascoltatori: l'SVG trasparente. */
  strato: HTMLElement;
}

/** Lancia un'eccezione se il browser non ha WebGL: chi chiama ripiega sul disegno piatto. */
export function creaPlastico(contenitore: HTMLElement): Plastico {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  const strato = document.createElement('div');
  strato.className = 'strato';
  contenitore.replaceChildren(renderer.domElement, strato);
  contenitore.classList.add('plastico');

  const scena = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scena.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scena.environmentIntensity = 0.55;
  pmrem.dispose();
  const sole = new THREE.DirectionalLight(0xfff0d8, 2.4);
  sole.position.set(-7, 12, 3);
  sole.castShadow = true;
  sole.shadow.mapSize.set(2048, 2048);
  Object.assign(sole.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 });
  sole.shadow.radius = 5;
  sole.shadow.normalBias = 0.03;
  scena.add(sole);

  const smalto = (color: number) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 });
  const acque = [smalto(TINTE.cobalto), smalto(TINTE.miele)];
  const contorno = new THREE.MeshStandardMaterial({ color: TINTE.manganese, roughness: 0.7 });
  const dipinto = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 });

  // Il piatto: il profilo ha punti a distanza di pittura costante, perché la v della texture segue l'indice.
  const profilo = [[0.01, PIATTO], [1.5, PIATTO], [4, PIATTO], [5.4, PIATTO], [6.6, PIATTO], [7.7, PIATTO + 0.03], [8.15, PIATTO + 0.2], [8.9, 0.02], [9.7, 0.16], [9.95, 0.12], [9.9, 0]];
  const piatto = new THREE.Mesh(new THREE.LatheGeometry(profilo.map(([x, y]) => new THREE.Vector2(x, y)), 160),
    new THREE.MeshPhysicalMaterial({ map: pitturaPiatto(), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide }));
  piatto.receiveShadow = true;
  scena.add(piatto);

  // Mattonelle
  const sagoma = new THREE.Shape(VERTICI.map(([x, y]) => new THREE.Vector2((x / 50) * 0.9, (y / 50) * 0.9)));
  const formaCasella = new THREE.ExtrudeGeometry(sagoma, { depth: 0.36, bevelSize: 0.055, bevelThickness: 0.055, bevelSegments: 4 })
    .rotateX(Math.PI / 2).translate(0, -0.055, 0);
  interface Casella {
    perno: THREE.Group;
    base: THREE.Mesh<THREE.BufferGeometry, THREE.MeshPhysicalMaterial>;
    ornamento: THREE.Mesh | null;
    decoro: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
    acqua: THREE.Group;
    firma: string;
    tinta: THREE.Color;
  }
  const piano = new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2).translate(0, 0.004, 0);
  const decoro = (tipo: Parameters<typeof pitturaCasella>[0]) =>
    new THREE.MeshStandardMaterial({ map: pitturaCasella(tipo), transparent: true, roughness: 0.4, depthWrite: false });
  const decori = { libera: decoro('libera'), smaltate: [decoro('cobalto'), decoro('miele')], conteso: decoro('conteso') };
  const caselle = CENTRI.map((centro, c): Casella => {
    const perno = new THREE.Group();
    perno.position.copy(v3(centro));
    const base = new THREE.Mesh(formaCasella, smalto(c === MONTE ? TERRE.monte : TERRE.libera));
    base.material.roughness = 0.42;
    base.material.clearcoat = 0.6;
    base.castShadow = base.receiveShadow = true;
    const cima = new THREE.Mesh(c === MONTE ? monte() : ornamento(c), dipinto);
    cima.castShadow = cima.receiveShadow = true;
    const acqua = new THREE.Group();
    const dipinta = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(piano, decori.libera);
    dipinta.receiveShadow = true;
    dipinta.visible = c !== MONTE;
    perno.add(base, dipinta, cima, acqua);
    scena.add(perno);
    return { perno, base, ornamento: c === MONTE ? null : cima, decoro: dipinta, acqua, firma: '', tinta: base.material.color.clone() };
  });

  // Il mare abitato. Le posizioni stanno fuori dalla portata delle foci e delle lettere delle righe.
  const galleggianti: { oggetto: THREE.Mesh; fase: number; alto: number; giro: number }[] = [];
  const nelMare = (g: THREE.BufferGeometry, x: number, z: number, giro: number, scala: number, galleggia: boolean, alto = PIATTO) => {
    const oggetto = new THREE.Mesh(g, dipinto);
    oggetto.position.set(x, alto, z);
    oggetto.rotation.y = giro;
    oggetto.scale.setScalar(scala);
    oggetto.castShadow = oggetto.receiveShadow = true;
    scena.add(oggetto);
    if (galleggia) galleggianti.push({ oggetto, fase: x * 2 + z, alto, giro });
  };
  nelMare(barca(TINTE.miele), 6.2, 3.5, 0.35, 1.25, true);
  nelMare(barca(0x5cc7a4), -3.9, -6.1, -0.35, 1.05, true);
  nelMare(serpente(), 0.1, 7, 0.06, 1.05, true, PIATTO - 0.04);
  nelMare(faro(), 5.6, -4.6, 0, 0.95, false);
  nelMare(pesce(), -5.3, 5.2, 0.5, 0.85, true, PIATTO + 0.16);
  nelMare(pesce(), -4.5, 5.8, 0.2, 0.65, true, PIATTO + 0.13);
  nelMare(pesce(), 1.6, -6.7, 2.8, 0.75, true, PIATTO + 0.15);
  /** Le onde si muovono solo per qualche secondo dopo ogni mossa: un moto continuo terrebbe sempre accesa la GPU. */
  function dondola(): void {
    anima(3200, (t) => {
      const forza = Math.sin(Math.PI * t);
      for (const { oggetto, fase, alto, giro } of galleggianti) {
        const a = t * 14 + fase;
        oggetto.position.y = alto + 0.07 * forza * Math.sin(a);
        oggetto.rotation.set(0.07 * forza * Math.sin(a + 1), giro, 0.1 * forza * Math.cos(a));
      }
    });
  }

  // Gli spartiacque: cordoli del colore di chi possiede il bacino.
  const cordolo = new THREE.CapsuleGeometry(0.05, 0.84, 4, 10).rotateZ(Math.PI / 2);
  const cordoli = [...acque, smalto(0x8f8a92)].map((m) => {
    const x = new THREE.InstancedMesh(cordolo, m, CASELLE * 6);
    x.castShadow = true;
    x.frustumCulled = false;
    scena.add(x);
    return x;
  });

  // Medaglioni con il valore dei fiumi
  const medaglie = new Map<string, THREE.SpriteMaterial>();
  function medaglia(chi: number, n: number): THREE.SpriteMaterial {
    const chiave = `${chi}:${n}`;
    let m = medaglie.get(chiave);
    if (m) return m;
    const t = document.createElement('canvas');
    t.width = t.height = 128;
    const k = t.getContext('2d')!;
    const disco = (r: number, colore: string) => {
      k.fillStyle = colore;
      k.beginPath();
      k.arc(64, 64, r, 0, 7);
      k.fill();
    };
    disco(62, '#2e1a2e');
    disco(56, '#f6f8f5');
    disco(49, chi === 0 ? '#1530a8' : chi === 1 ? '#f2a20c' : '#cfcad0');
    k.fillStyle = chi === 0 ? '#fff' : '#2e1a2e';
    k.font = '900 74px Overlock';
    k.textAlign = 'center';
    k.textBaseline = 'middle';
    k.fillText(String(n), 64, 67);
    const map = new THREE.CanvasTexture(t);
    map.colorSpace = THREE.SRGBColorSpace;
    m = new THREE.SpriteMaterial({ map, depthTest: false, toneMapped: false });
    medaglie.set(chiave, m);
    return m;
  }
  const segni = new THREE.Group();
  scena.add(segni);
  const pozza = new THREE.SphereGeometry(1, 28, 10).scale(1, 0.22, 1);

  // --- Camera e proiezione ---
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 80);
  camera.position.set(0, 0.78, 0.63).setLength(40);
  const controlli = new OrbitControls(camera, contenitore);
  controlli.enablePan = controlli.enableZoom = false;
  controlli.minPolarAngle = 0.25;
  controlli.maxPolarAngle = 1.05;
  controlli.minAzimuthAngle = -0.6;
  controlli.maxAzimuthAngle = 0.6;
  // Su un telefono il dito deve poter scorrere la pagina: lì il plastico resta fermo.
  controlli.enabled = matchMedia('(pointer: fine)').matches;
  if (!controlli.enabled) contenitore.style.touchAction = 'pan-y';
  const tela = new THREE.Vector2();
  // Il bordo vicino appare più grande per la prospettiva. Misuriamo il profilo proiettato
  // per centrare tutto il piatto anche quando cambia l'inclinazione.
  function inquadra(): void {
    const { x: w, y: h } = tela;
    if (!w || !h) return;
    camera.updateMatrixWorld();
    camera.zoom = 1;
    camera.aspect = w / h;
    camera.clearViewOffset();
    const limiti = new THREE.Box3();
    const punto = new THREE.Vector3();
    const vertici = piatto.geometry.getAttribute('position');
    for (let i = 0; i < vertici.count; i++)
      limiti.expandByPoint(punto.fromBufferAttribute(vertici, i).project(camera));
    const { min, max } = limiti;
    // Le coordinate proiettate vanno da -1 a 1. Lasciamo un margine dell’1% per lato.
    camera.zoom = (2 * 0.98) / Math.max(max.x - min.x, max.y - min.y);
    camera.setViewOffset(w, h, 0, -(min.y + max.y) * camera.zoom * h / 4, w, h);
    proietta();
    ridisegna();
  }
  controlli.addEventListener('change', inquadra);

  const proiettati: { el: SVGElement; punti: THREE.Vector3[]; angolo?: number }[] = [];
  const suSchermo = (p: THREE.Vector3): Punto => {
    const q = p.clone().project(camera);
    return [((q.x + 1) / 2) * tela.x, ((1 - q.y) / 2) * tela.y];
  };
  function proietta(): void {
    for (const { el, punti, angolo } of proiettati) {
      const q = punti.map(suSchermo);
      if (el.tagName === 'polygon') el.setAttribute('points', q.map((x) => x.map((n) => n.toFixed(1)).join()).join(' '));
      else {
        const giro = q[1] ? (Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) * 180) / Math.PI : 0;
        let [x, y] = q[0];
        // Un cerchio in pixel evita che la prospettiva sovrapponga i comandi sul telefono.
        // La freccia mantiene la direzione proiettata del canale.
        if (angolo !== undefined) {
          const a = angolo + controlli.getAzimuthalAngle();
          const r = Math.max(44, Math.hypot(q[1][0] - x, q[1][1] - y));
          // Sulle coste, anche il bersaglio da 22 px deve restare dentro la tela.
          const margine = r + 22;
          x = THREE.MathUtils.clamp(x, margine, tela.x - margine) + r * Math.cos(a);
          y = THREE.MathUtils.clamp(y, margine, tela.y - margine) + r * Math.sin(a);
        }
        el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${giro.toFixed(1)})`);
      }
    }
  }

  function misura(): void {
    const { clientWidth: w, clientHeight: h } = contenitore;
    if (!w || !h) return;
    tela.set(w, h);
    renderer.setSize(w, h);
    inquadra();
  }
  new ResizeObserver(misura).observe(contenitore);

  // --- Animazioni: si disegna solo quando qualcosa si muove, così a riposo la GPU non lavora ---
  const fermo = matchMedia('(prefers-reduced-motion: reduce)');
  let animazioni: { inizio: number; durata: number; passo(t: number): void }[] = [];
  let inCoda = false;
  function anima(durata: number, passo: (t: number) => void, ritardo = 0): void {
    if (fermo.matches) return passo(1);
    passo(0);
    animazioni.push({ inizio: performance.now() + ritardo, durata, passo });
    ridisegna();
  }
  function ridisegna(): void {
    if (inCoda) return;
    inCoda = true;
    requestAnimationFrame(() => {
      inCoda = false;
      const ora = performance.now();
      animazioni = animazioni.filter((a) => {
        const t = Math.max(0, Math.min(1, (ora - a.inizio) / a.durata));
        a.passo(t);
        return t < 1;
      });
      renderer.render(scena, camera);
      if (animazioni.length) ridisegna();
    });
  }

  // --- Acqua ---
  function scava(s: Stato, c: number, acqua: number[], gruppo: THREE.Group): void {
    const verso = s.verso[c];
    const alMare = verso === MARE;
    const uscita = alMare ? v3(SBOCCHI[c]) : v3(LATI[[0, 1, 2, 3, 4, 5].findIndex((d) => VICINI[c * 6 + d] === verso)]);
    const entrate = [0, 1, 2, 3, 4, 5].filter((d) => {
      const n = VICINI[c * 6 + d];
      return n >= 0 && s.padrone[n] !== VUOTA && s.verso[n] === c;
    });
    const smaltoMio = acque[s.padrone[c]];
    const zero = new THREE.Vector3();
    const aggiungi = (curva: THREE.Curve<THREE.Vector3>, da: number, a: number) => {
      // Tecnica a cuerda seca: ogni smalto è chiuso da una linea di manganese, quindi si legge su ogni fondo.
      const bordo = new THREE.Mesh(vena(curva, da + 0.045, a + 0.045, 0.22), contorno);
      const liquido = new THREE.Mesh(vena(curva, da, a, 0.6), smaltoMio);
      liquido.castShadow = true;
      gruppo.add(bordo, liquido);
    };
    if (alMare) {
      // La foce scavalca il bordo della mattonella e cade nel piatto.
      const u = uscita.clone().normalize();
      const giu = [u.clone().multiplyScalar(0.8), u.clone().multiplyScalar(1.06).setY(-0.1), u.clone().multiplyScalar(1.2).setY(PIATTO + 0.04)];
      const inizi = entrate.length ? entrate.map((d) => ({ p: v3(LATI[d]), w: largo(acqua[VICINI[c * 6 + d]]) })) : [{ p: zero, w: largo(1) }];
      for (const { p, w } of inizi) {
        const mezzo = entrate.length ? [p, p.clone().multiplyScalar(0.3).addScaledVector(u, 0.12)] : [p, u.clone().multiplyScalar(0.4)];
        aggiungi(new THREE.CatmullRomCurve3([...mezzo, ...giu]), w, largo(acqua[c]));
      }
      const r = 0.28 + largo(acqua[c]);
      const lago = new THREE.Mesh(pozza, smaltoMio);
      lago.position.copy(u).multiplyScalar(1.45).setY(PIATTO + 0.02);
      lago.scale.setScalar(r);
      const orlo = new THREE.Mesh(pozza, contorno);
      orlo.position.copy(lago.position).setY(PIATTO);
      orlo.scale.set(r + 0.06, r * 0.7, r + 0.06);
      lago.receiveShadow = true;
      for (const [k, spessore] of [[1.35, 0.022], [1.62, 0.013]]) {
        const onda = new THREE.Mesh(new THREE.TorusGeometry(r * k + 0.05, spessore, 6, 40).rotateX(Math.PI / 2), acque[0]);
        onda.position.copy(lago.position).setY(PIATTO + 0.01);
        gruppo.add(onda);
      }
      gruppo.add(orlo, lago);
    } else if (entrate.length)
      for (const d of entrate) aggiungi(new THREE.QuadraticBezierCurve3(v3(LATI[d]), zero, uscita), largo(acqua[VICINI[c * 6 + d]]), largo(acqua[c]));
    else aggiungi(new THREE.LineCurve3(zero, uscita), largo(1), largo(1));
    if (!entrate.length) {
      const orlo = new THREE.Mesh(pozza, contorno);
      orlo.scale.set(0.25, 0.2, 0.25);
      const fonte = new THREE.Mesh(pozza, smaltoMio);
      fonte.scale.set(0.2, 0.55, 0.2);
      fonte.castShadow = true;
      gruppo.add(orlo, fonte);
    }
  }

  function svuota(g: THREE.Group): void {
    for (const x of [...g.children]) {
      g.remove(x);
      if (x instanceof THREE.Mesh && x.geometry !== pozza) x.geometry.dispose();
    }
  }

  let ultimaVista: Vista | null = null;
  function medaglioni({ stato: s, scelta }: Vista): void {
    const libere = new Set(mosseLegali(s).map(casellaDi));
    segni.clear();
    for (const f of fiumi(s)) {
      if (f.foce === scelta) continue;
      const sprite = new THREE.Sprite(medaglia(f.signore, f.caselle.length));
      const aperta = s.padrone[f.foce] === VUOTA;
      sprite.position.copy(v3(CENTRI[f.foce])).add(aperta ? new THREE.Vector3(0, 0.45, 0) : v3(SBOCCHI[f.foce]).setLength(1.45));
      if (!aperta) sprite.position.y = PIATTO + 0.35;
      sprite.scale.setScalar(aperta && libere.has(f.foce) ? 0.6 : 0.82);
      segni.add(sprite);
    }
  }

  let prima: Stato | null = null;

  function mostra(v: Vista): void {
    // Una mossa nuova conclude subito le animazioni in corso: a velocità alta si accavallerebbero lasciando colori a metà.
    for (const a of animazioni) a.passo(1);
    animazioni = [];
    const { stato: s, ultima, consiglio, scelta, attiva } = v;
    const elenco = fiumi(s);
    const fiumeDi = Array.from({ length: CASELLE }, (_, c) => elenco.find((f) => f.caselle.includes(c)));
    const acqua = portate(s);
    const mosse = mosseLegali(s);
    const libere = new Set(mosse.map(casellaDi));
    // Si anima soltanto il passaggio alla mossa successiva: chi salta nella revisione vuole vedere subito il risultato.
    const passo = prima !== null && s.mosseFatte === prima.mosseFatte + 1;
    prima = s;

    caselle.forEach((k, c) => {
      if (c === MONTE) return;
      const f = fiumeDi[c];
      const lago = !f && !libere.has(c);
      const colore = new THREE.Color(c === scelta ? TERRE.scelta
        : f ? [TERRE.cobalto, TERRE.miele][f.signore] ?? TERRE.conteso : lago ? TERRE.lago : TERRE.libera);
      const entranti = [0, 1, 2, 3, 4, 5].map((d) => VICINI[c * 6 + d])
        .map((n) => (n >= 0 && s.padrone[n] !== VUOTA && s.verso[n] === c ? acqua[n] : 0));
      const firma = f ? `${s.padrone[c]} ${s.verso[c]} ${acqua[c]} ${entranti}` : lago ? `lago ${entranti}` : '';
      const nuova = passo && ultima !== undefined && casellaDi(ultima) === c;

      const vesti = () => {
        if (firma !== k.firma) {
          svuota(k.acqua);
          if (f) scava(s, c, acqua, k.acqua);
          else if (lago && s.padrone.some((_, n) => s.verso[n] === c && s.padrone[n] !== VUOTA)) {
            const chi = elenco.find((x) => x.foce === c)!.signore;
            const orlo = new THREE.Mesh(pozza, contorno);
            orlo.scale.set(0.76, 0.3, 0.76);
            const specchio = new THREE.Mesh(pozza, acque[chi] ?? cordoli[2].material);
            specchio.scale.set(0.7, 0.45, 0.7);
            k.acqua.add(orlo, specchio);
          }
          k.firma = firma;
        }
        k.ornamento!.visible = !f && !lago;
        k.decoro.material = f ? decori.smaltate[f.signore] ?? decori.conteso : decori.libera;
        k.decoro.visible = !lago;
      };
      if (nuova) {
        const vecchia = k.tinta.clone();
        // La mattonella si alza e si ribalta: sotto è già smaltata.
        let girata = false;
        anima(620, (t) => {
          const e = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;
          if (e >= 0.5 && !girata) {
            girata = true;
            vesti();
          }
          k.perno.rotation.x = e < 0.5 ? -Math.PI * e : Math.PI * (1 - e);
          k.perno.position.y = 1.1 * Math.sin(Math.PI * e);
          k.base.material.color.copy(e < 0.5 ? vecchia : colore);
        });
        if (!fermo.matches)
          anima(500, (t) => {
            for (const x of k.acqua.children)
              if (x instanceof THREE.Mesh && x.geometry instanceof THREE.TubeGeometry)
                x.geometry.setDrawRange(0, Math.floor((x.geometry.index!.count * morbido(t)) / 3) * 3);
          }, 420);
      } else {
        vesti();
        if (!colore.equals(k.tinta)) {
          const da = k.base.material.color.clone();
          anima(passo ? 450 : 180, (t) => k.base.material.color.lerpColors(da, colore, morbido(t)), passo ? 450 : 0);
        }
      }
      k.tinta = colore;
    });

    if (passo && !v.quieta) dondola();

    // Cordoli lungo i confini fra bacini
    const quanti = [0, 0, 0];
    const m = new THREE.Object3D();
    for (let c = 0; c < CASELLE; c++) {
      const f = fiumeDi[c];
      if (!f) continue;
      for (let d = 0; d < 6; d++) {
        const n = VICINI[c * 6 + d];
        if (n >= 0 && (fiumeDi[n] === f || n === f.foce)) continue;
        const chi = f.signore === VUOTA ? 2 : f.signore;
        m.position.copy(v3(CENTRI[c])).addScaledVector(v3(LATI[d]), 0.93).setY(0.03);
        m.rotation.y = Math.PI / 2 - (d * Math.PI) / 3;
        m.updateMatrix();
        cordoli[chi].setMatrixAt(quanti[chi]++, m.matrix);
      }
    }
    cordoli.forEach((x, i) => {
      x.count = quanti[i];
      x.instanceMatrix.needsUpdate = true;
    });

    medaglioni(v);

    strato.innerHTML = tasti(v, mosse, libere, consiglio, scelta, attiva);
    proiettati.length = 0;
    for (const el of strato.querySelectorAll<SVGElement>('[data-c]')) {
      const c = Number(el.dataset.c);
      const centro = v3(CENTRI[c]);
      if (el.tagName === 'polygon') proiettati.push({ el, punti: VERTICI.map((q) => v3(q, 0.02).multiplyScalar(0.97).add(centro)) });
      else if (el.dataset.d) {
        const d = Number(el.dataset.d);
        const via = d === AL_MARE ? v3(SBOCCHI[c]) : v3(LATI[d]);
        centro.y = 0.12;
        const lato = centro.clone().add(via);
        if (el.classList.contains('petalo'))
          proiettati.push({ el, punti: [centro, lato], angolo: Math.atan2(via.z, via.x) });
        else proiettati.push({ el, punti: [lato, lato.clone().add(via)] });
      } else proiettati.push({ el, punti: [centro.setX(centro.x - 2.75).setY(PIATTO)] });
    }
    proietta();
    ridisegna();
  }

  // I numeri dei medaglioni sono disegnati su canvas: servono i caratteri già caricati.
  void document.fonts.load('900 74px Overlock').then(() => {
    for (const m of medaglie.values()) m.map!.dispose();
    medaglie.clear();
    // Solo i medaglioni: rifare anche i comandi toglierebbe il fuoco a chi usa la tastiera.
    if (ultimaVista) medaglioni(ultimaVista);
    ridisegna();
  });
  return { strato, mostra: (v) => mostra((ultimaVista = v)) };
}

/** L'SVG trasparente: stesse etichette e stessi attributi del disegno piatto, posizioni calcolate da proietta(). */
function tasti(v: Vista, mosse: number[], libere: Set<number>, consiglio?: number, scelta?: number, attiva?: boolean): string {
  const caselle = CENTRI.map((_, c) => {
    const attributi = descrivi(v, c, mosse, libere);
    return c === MONTE ? '' : `<polygon data-c="${c}" class="tasto${c === scelta ? ' scelta' : ''}"${attributi}/>`;
  });
  const freccia = '<path d="M-8 0 H6 M1 -6 L7 0 L1 6"/>';
  const petali = !attiva || scelta === undefined ? [] : mosse.filter((m) => casellaDi(m) === scelta).map((m) =>
    `<g data-c="${scelta}" data-d="${direzioneDi(m)}" class="petalo" tabindex="-1" role="button" data-mossa="${m}" aria-label="Scava ${nomeMossa(m)}"><circle class="tocco" r="22"/><circle class="disco" r="17"/>${freccia}</g>`);
  const recente = v.ultima === undefined ? '' : `<polygon data-c="${casellaDi(v.ultima)}" class="recente"/>`;
  const suggerito = consiglio === undefined ? '' :
    `<polygon data-c="${casellaDi(consiglio)}" class="consiglio"/><g data-c="${casellaDi(consiglio)}" data-d="${direzioneDi(consiglio)}" class="consigliata"><circle class="disco" r="17"/>${freccia}</g>`;
  const righe = [0, 4, 9, 15, 22, 28, 33].map((c, i) => `<g data-c="${c}" class="riga" aria-hidden="true"><text dy=".35em">${'ABCDEFG'[i]}</text></g>`);
  return `<svg role="group" aria-label="Isola, sette righe da A a G">${righe.join('')}${recente}${caselle.join('')}${suggerito}${petali.join('')}</svg>`;
}
