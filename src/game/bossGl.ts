// Disegna un boss animato: la rete di bossRig.ts viene stesa dalla scheda grafica su un canvas nascosto, che poi si copia nel
// gioco come una normale immagine. Se la grafica accelerata manca (o si perde), si torna all'immagine fissa di sempre.
import type { EnemyType } from './types';
import { bindRig, GRID, SPINS, VERTS, rigMesh, type RigClock } from './bossRig';

/** Il canvas e' piu' grande dell'immagine: tentacoli e braccia possono uscire dal suo bordo. */
export const RIG_PAD = 64, RIG_GROW = (512 + RIG_PAD * 2) / 512;
const SIDE = 640;
const VS = 'attribute vec3 p;attribute vec2 uv;varying vec2 v;varying float g;void main(){v=uv;g=p.z;vec2 q=(p.xy+64.)/640.;gl_Position=vec4(q.x*2.-1.,1.-q.y*2.,0.,1.);}';
// d: eliche (centro, raggio, verso del braccio): si ripete la pala pulita, quella opposta al braccio, ruotata e un po' mossa.
// Poi si accendono solo i colori vivi (rune, fiamme, occhi, ventose), non l'armatura o la pelle
const FS = `#extension GL_EXT_shader_texture_lod : enable
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 v;varying float g;uniform sampler2D t;uniform vec4 d[4];uniform float n,a;
#ifdef GL_EXT_shader_texture_lod
vec4 pick(vec2 q){return texture2DLodEXT(t,q,n-1.);}
#else
vec4 pick(vec2 q){return texture2D(t,q);}
#endif
void main(){vec4 c=texture2D(t,v,-.25);
if(n>.5)for(int i=0;i<4;i++){vec4 k=d[i];vec2 q=v-k.xy;float R=length(q);vec2 m=vec2(cos(k.w),sin(k.w));float al=dot(q,m),ac=abs(q.x*m.y-q.y*m.x);
if(R<k.z&&R>.032&&!(al>.02&&ac<.062)){float th=atan(q.y,q.x)-k.w-3.14159265+a*(mod(float(i),2.)*2.-1.);vec4 w=vec4(0.);
for(int j=0;j<4;j++){float o=mod(th+float(j)*.11+.7853982,1.5707963)-.7853982+k.w+3.14159265;w+=pick(k.xy+R*vec2(cos(o),sin(o)));}c=w*.25;}}
float x=max(c.a,.004);vec3 r=c.rgb/x;float hi=max(r.r,max(r.g,r.b)),lo=min(r.r,min(r.g,r.b));float m=smoothstep(.45,.9,hi)*smoothstep(.25,.6,(hi-lo)/max(hi,.01));gl_FragColor=vec4(min(c.rgb*(1.+m*max(g,-.22))+c.a*m*max(g,0.)*.1,vec3(c.a)),c.a);}`;
/** Immagine del boss, eventualmente gia' col contorno luminoso (in quel caso piu' larga del disegno: vedi `grow`). */
export type RigImage = HTMLImageElement | HTMLCanvasElement;

/** Un boss gia' pronto: immagine, sole caselle della rete dove c'e' qualcosa di disegnato e i loro punti. */
interface Skin { tex: WebGLTexture; idx: WebGLBuffer; count: number; keep: Uint8Array; side: number }
interface Scene { c: HTMLCanvasElement; gl: WebGLRenderingContext; pos: WebGLBuffer; u: Record<'n' | 'd' | 'a', WebGLUniformLocation | null>; lod: boolean; skins: Map<EnemyType, Skin> }
let scene: Scene | null | undefined;
const mesh = new Float32Array(VERTS * 3), last = { type: '' as EnemyType | '', t: 0, tick: -1, up: 0, hit: 0, px: 0 };
let tick = 0;
/** Da chiamare all'inizio di ogni fotogramma del gioco. */
export const rigNewFrame = (): void => { tick++; };

function build(): Scene | null {
  if (off || typeof document === 'undefined') return null;
  last.type = ''; // scheda nuova o tornata dopo una perdita: il fotogramma ricordato non esiste piu'
  const c = document.createElement('canvas'); c.width = c.height = SIDE;
  // niente grafica finta al processore: sarebbe piu' lenta dell'immagine fissa
  const gl = c.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true }) as WebGLRenderingContext | null;
  if (!gl) return null;
  const lod = !!gl.getExtension('EXT_shader_texture_lod'); // per le eliche: senza, restano ferme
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
  const at = (k: string) => gl.getUniformLocation(pr, k); return { c, gl, pos, lod, u: { n: at('n'), d: at('d'), a: at('a') }, skins: new Map() };
}

/** Le copie ridotte servono immagini con il lato potenza di due: le altre si riportano a 512. */
function square(img: RigImage): RigImage {
  const w = 'naturalWidth' in img ? img.naturalWidth : img.width, h = 'naturalHeight' in img ? img.naturalHeight : img.height;
  if (w === h && !(w & (w - 1))) return img;
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, 512, 512); return c;
}

/** Caselle non vuote dell'immagine (tutte, se non si riesce a leggerla) piu' quelle dove passano le pale delle eliche. */
const shapes = new Map<EnemyType, { idx: Uint16Array; keep: Uint8Array }>();
function cells(type: EnemyType, img: RigImage, grow: number): { idx: Uint16Array; keep: Uint8Array } {
  const known = shapes.get(type); if (known) return known;
  const side = GRID * 4, n = GRID + 1, idx: number[] = [], keep = new Uint8Array(VERTS); let px: Uint8ClampedArray | null = null;
  try { const c = document.createElement('canvas'); c.width = c.height = side; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0, side, side); px = x.getImageData(0, 0, side, side).data; } catch { px = null; }
  const discs = SPINS[type] || [], at = (k: number) => (k + 0.5) * 512 / GRID * grow - (grow - 1) * 256;
  const full = (gx: number, gy: number) => { if (!px || discs.some(q => Math.hypot(at(gx) - q[0], at(gy) - q[1]) < q[2] + 8)) return true; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) if (px[((gy * 4 + j) * side + gx * 4 + i) * 4 + 3] > 2) return true; return false; };
  for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) if (full(x, y)) { const a = y * n + x; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); keep[a] = keep[a + 1] = keep[a + n] = keep[a + n + 1] = 1; }
  const made = { idx: new Uint16Array(idx), keep }; shapes.set(type, made); return made;
}

/** Quante immagini tenere pronte sulla scheda grafica. */
const SKINS = 6;
function skin(s: Scene, type: EnemyType, img: RigImage, grow: number): Skin | null {
  const { gl, skins } = s, old = skins.get(type);
  if (old) { gl.bindTexture(gl.TEXTURE_2D, old.tex); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, old.idx); return old; }
  for (const [k, q] of skins) if (skins.size >= SKINS) { gl.deleteTexture(q.tex); gl.deleteBuffer(q.idx); skins.delete(k); }
  const tex = gl.createTexture(), b = gl.createBuffer(); if (!tex || !b) return null;
  const src = square(img); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const { idx, keep } = cells(type, img, grow); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  const made = { tex, idx: b, count: idx.length, keep, side: 'naturalWidth' in src ? src.naturalWidth : src.width }; skins.set(type, made); return made;
}

/** Prepara la scheda grafica e l'immagine prima che il boss entri in scena. */
export function warmBoss(type: EnemyType, img: RigImage, grow = 1): void {
  if (scene === undefined) { try { scene = build(); } catch { scene = null; } if (scene) probe(type, img, grow); }
  // giunture e sagoma si calcolano una volta sola: farlo adesso evita uno scatto quando il boss compare
  if (scene) { try { bindRig(type, grow, cells(type, img, grow).keep); if (scene.skins.size < SKINS) skin(scene, type, img, grow); } catch { scene = null; } }
}
/** Prova la copia dalla scheda grafica mentre si e' ancora nel menu: dove e' lenta non si comincia nemmeno. */
function probe(type: EnemyType, img: RigImage, grow: number): void {
  const c = document.createElement('canvas'); c.width = c.height = 400; const x = c.getContext('2d'); if (!x) return; const ms: number[] = [];
  for (let i = 0; i < 5; i++) { const t0 = performance.now(), f = rigFrame(type, img, { t: i, up: 0, hit: 0, rage: 0 }, 400, false, grow); if (!f) return; x.drawImage(f.c, 0, f.sy, f.px, f.px, 0, 0, 400, 400); if (i) ms.push(performance.now() - t0); } // il primo giro prepara, non conta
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
export function rigFrame(type: EnemyType, img: RigImage, clock: RigClock, wanted: number, light = false, grow = 1): RigFrame | null {
  if (scene === undefined) { try { scene = build(); } catch { scene = null; } }
  const s = scene; if (!s || s.gl.isContextLost()) return null;
  // tanti pixel quanti se ne vedranno: ogni ridimensionamento in piu' toglierebbe nitidezza
  const px = Math.max(64, Math.min(SIDE, Math.round(wanted)));
  // scie degli scatti e lampo del colpo: lo stesso corpo nello stesso fotogramma e' gia' pronto
  if (last.tick === tick && last.type === type && last.t === clock.t && last.up === clock.up && last.hit === clock.hit && last.px === px) return { c: s.c, sy: SIDE - px, px };
  try {
    // modalita' leggera: la rete si ricalcola 30 volte al secondo invece di 60
    const same = light && last.type === type && Math.abs(clock.t - last.t) < 0.03;
    const k = skin(s, type, img, grow); if (!k || (!same && !rigMesh(type, clock, mesh, k.keep, grow))) return null;
    if (!same) { last.type = type; last.t = clock.t; }
    const { gl } = s;
    const spin = s.lod && SPINS[type]; gl.uniform1f(s.u.n, spin ? 1 + Math.max(0, Math.log2(k.side * 1.25 / px)) : 0); // n - 1 = quanto e' ridotta l'immagine
    if (spin) { gl.uniform4fv(s.u.d, spin.flatMap(([x, y, rad, arm]) => [((x - 256) / grow + 256) / 512, ((y - 256) / grow + 256) / 512, rad / grow / 512, arm])); gl.uniform1f(s.u.a, (clock.t * 17) % (Math.PI * 2)); }
    gl.viewport(0, 0, px, px); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindBuffer(gl.ARRAY_BUFFER, s.pos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh); gl.drawElements(gl.TRIANGLES, k.count, gl.UNSIGNED_SHORT, 0);
    last.tick = tick; last.up = clock.up; last.hit = clock.hit; last.px = px;
    return { c: s.c, sy: SIDE - px, px };
  } catch { scene = null; return null; }
}
