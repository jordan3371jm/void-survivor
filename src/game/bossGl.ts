// Disegna un boss animato: la rete di bossRig.ts viene stesa dalla scheda grafica su un canvas nascosto, che poi si copia nel
// gioco come una normale immagine. Se la grafica accelerata manca (o si perde), si torna all'immagine fissa di sempre.
import type { EnemyType } from './types';
import { GRID, VERTS, rigMesh, type RigClock } from './bossRig';

/** Il canvas e' piu' grande dell'immagine: tentacoli e braccia possono uscire dal suo bordo. */
export const RIG_PAD = 64, RIG_GROW = (512 + RIG_PAD * 2) / 512;
const SIDE = 640;
const VS = 'attribute vec3 p;attribute vec2 uv;varying vec2 v;varying float g;void main(){v=uv;g=p.z;vec2 q=(p.xy+64.)/640.;gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);}';
// si accendono solo i colori vivi (rune, fiamme, occhi, ventose), non l'armatura o la pelle
const FS = 'precision mediump float;varying vec2 v;varying float g;uniform sampler2D t;void main(){vec4 c=texture2D(t,v);float a=max(c.a,.004);vec3 r=c.rgb/a;float hi=max(r.r,max(r.g,r.b)),lo=min(r.r,min(r.g,r.b));float m=smoothstep(.45,.9,hi)*smoothstep(.25,.6,(hi-lo)/max(hi,.01));gl_FragColor=vec4(min(c.rgb*(1.+m*g)+c.a*m*max(g,0.)*.1,vec3(c.a)),c.a);}';

/** Un boss gia' pronto: immagine, sole caselle della rete dove c'e' qualcosa di disegnato e i loro punti. */
interface Skin { tex: WebGLTexture; idx: WebGLBuffer; count: number; keep: Uint8Array }
interface Scene { c: HTMLCanvasElement; gl: WebGLRenderingContext; pos: WebGLBuffer; skins: Map<EnemyType, Skin> }
let scene: Scene | null | undefined;
const mesh = new Float32Array(VERTS * 3), last = { type: '' as EnemyType | '', t: 0 };

function build(): Scene | null {
  if (off || typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = SIDE;
  // niente grafica finta al processore: sarebbe piu' lenta dell'immagine fissa
  const gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true }) as WebGLRenderingContext | null;
  if (!gl) return null;
  const shader = (kind: number, src: string) => { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram()!; gl.attachShader(pr, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
  gl.useProgram(pr);
  const uv = new Float32Array(VERTS * 2), n = GRID + 1;
  for (let i = 0; i < VERTS; i++) { uv[i * 2] = i % n / GRID; uv[i * 2 + 1] = Math.floor(i / n) / GRID; }
  const buffer = (name: string, size: number, data: Float32Array, mode: number) => { const b = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, mode); const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 0, 0); return b; };
  buffer('uv', 2, uv, gl.STATIC_DRAW); const pos = buffer('p', 3, mesh, gl.DYNAMIC_DRAW);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0, 0, 0, 0); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  // scheda grafica persa (telefono con poca memoria): si torna all'immagine fissa e si riprova quando il browser la restituisce
  c.addEventListener('webglcontextlost', e => { e.preventDefault(); if (scene?.c === c) scene = null; });
  c.addEventListener('webglcontextrestored', () => { if (!scene) scene = undefined; });
  return { c, gl, pos, skins: new Map() };
}

/** Caselle non vuote dell'immagine (tutte, se non si riesce a leggerla). */
function cells(img: HTMLImageElement): { idx: Uint16Array; keep: Uint8Array } {
  const side = GRID * 4, n = GRID + 1, idx: number[] = [], keep = new Uint8Array(VERTS); let px: Uint8ClampedArray | null = null;
  try { const c = document.createElement('canvas'); c.width = c.height = side; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, side, side); px = x.getImageData(0, 0, side, side).data; } catch { px = null; }
  const full = (gx: number, gy: number) => { if (!px) return true; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (px[((gy * 4 + j) * side + gx * 4 + i) * 4 + 3] > 2) return true; return false; };
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (full(x, y)) { const a = y * n + x; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); keep[a] = keep[a + 1] = keep[a + n] = keep[a + n + 1] = 1; }
  return { idx: new Uint16Array(idx), keep };
}

function skin(s: Scene, type: EnemyType, img: HTMLImageElement): Skin | null {
  const { gl, skins } = s, old = skins.get(type);
  if (old) { gl.bindTexture(gl.TEXTURE_2D, old.tex); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, old.idx); return old; }
  for (const [k, q] of skins) if (skins.size >= 4) { gl.deleteTexture(q.tex); gl.deleteBuffer(q.idx); skins.delete(k); }
  const tex = gl.createTexture(), b = gl.createBuffer(); if (!tex || !b) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  const pot = !(img.naturalWidth & (img.naturalWidth - 1)) && !(img.naturalHeight & (img.naturalHeight - 1));
  if (pot) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const { idx, keep } = cells(img); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const made = { tex, idx: b, count: idx.length, keep }; skins.set(type, made); return made;
}

/** Prepara la scheda grafica e l'immagine prima che il boss entri in scena. */
export function warmBoss(type: EnemyType, img: HTMLImageElement): void {
  if (scene === undefined) { try { scene = build(); } catch { scene = null; } if (scene) probe(type, img); }
  if (scene && scene.skins.size < 4) { try { skin(scene, type, img); } catch { scene = null; } }
}
/** Prova la copia dalla scheda grafica mentre si e' ancora nel menu: dove e' lenta non si comincia nemmeno. */
function probe(type: EnemyType, img: HTMLImageElement): void {
  const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d'); if (!x) return; const ms: number[] = [];
  for (let i = 0; i < 5; i++) { const t0 = performance.now(), f = rigFrame(type, img, { t: i, up: 0, hit: 0, rage: 0 }, 400); if (!f) return; x.drawImage(f.c, 0, f.sy, f.px, f.px, 0, 0, 400, 400); if (i) ms.push(performance.now() - t0); } // il primo giro prepara, non conta
  if (ms.sort((a, b) => a - b)[2] > rigLimit.ms) { scene = null; off = true; } // la terza di quattro: un intoppo isolato non decide
}

/** Quanto puo' costare un boss animato a ogni fotogramma: in media (ms), e da quanti ms in su una copia conta come lenta. */
export const rigLimit = { ms: 6, slow: 12 };
const cost = { n: 0, avg: 0, slow: 0 };
let off = false;
/** Da chiamare con il tempo speso a disegnare un boss animato. Dove copiare dalla scheda grafica e' lento si torna all'immagine fissa. true = spento. */
export function rigCost(ms: number): boolean {
  cost.n++; cost.avg += (Math.min(ms, 40) - cost.avg) / Math.min(cost.n, 30); cost.slow += ((ms > rigLimit.slow ? 1 : 0) - cost.slow) * 0.03; // uno scatto isolato non basta a spegnerlo
  if (cost.n < 45 || (cost.avg <= rigLimit.ms && cost.slow <= 0.12)) return false;
  scene = null; off = true; return true;
}

export interface RigFrame { c: HTMLCanvasElement; sy: number; px: number }
/** Fotogramma del boss largo `px` pixel (bordo compreso), da copiare con drawImage(c, 0, sy, px, px, ...). null = usare l'immagine fissa. */
export function rigFrame(type: EnemyType, img: HTMLImageElement, clock: RigClock, wanted: number, light = false): RigFrame | null {
  if (scene === undefined) { try { scene = build(); } catch { scene = null; } }
  const s = scene; if (!s || s.gl.isContextLost()) return null;
  try {
    // modalita' leggera: la rete si ricalcola 30 volte al secondo invece di 60
    const same = light && last.type === type && Math.abs(clock.t - last.t) < 0.03;
    const k = skin(s, type, img); if (!k || (!same && !rigMesh(type, clock, mesh, k.keep))) return null;
    if (!same) { last.type = type; last.t = clock.t; }
    const { gl } = s, px = Math.max(64, Math.min(SIDE, Math.ceil(wanted / 16) * 16));
    gl.viewport(0, 0, px, px); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindBuffer(gl.ARRAY_BUFFER, s.pos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh); gl.drawElements(gl.TRIANGLES, k.count, gl.UNSIGNED_SHORT, 0);
    return { c: s.c, sy: SIDE - px, px };
  } catch { scene = null; return null; }
}
