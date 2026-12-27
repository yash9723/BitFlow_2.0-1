/**
 * lib/fab/scene.ts — draws blocks (lib/fab/solid.ts) as a cut-open piece of a chip in a small photo studio, with plain WebGL 2. Every picture is the mean of many: each has its own
 * place in the pixel and the lens, its own spot on the big lamp and its own direction of sky, with real shadows for both. So a still picture settles in under a second into soft shadows,
 * light that finds its way between the wires, and a shallow focus; a moving one uses a few of them.
 * Coordinates: u along the cut, d behind it, z up, all in µm. The glass can be clear: then it's a tint that deepens with how much of it you look through.
 */
import { MATTER } from "./draw";
import { FLOOR, SURFACE, type Matter } from "./grow";
import { KINDS, STRIDE } from "./solid";

type V3 = [number, number, number];
/** Seen from `az` degrees beside straight-on and `el` above, `far` µm wide at `at`. */
export interface Pose { az: number; el: number; at: V3; wide: number }
export interface Cut { axis: "h" | "v"; at: number }
/** Extra looks for the broken chips of the wafer: a wire, the two wires hurt, and what the speck left. */
const EXTRA = ["wire", "ghost", "rail", "hot", "warm", "blob"] as const, NAMES = [...KINDS, ...EXTRA, "floor"] as const;
export const kindOf = (name: (typeof NAMES)[number]) => (NAMES as readonly string[]).indexOf(name);

/** How much of the light each lets by, where it isn't none. */
const THIN: Record<string, number> = { seal: 0.8, ghost: 0.93, hole: 0.86 };
/** How each looks beyond its colour: metal, roughness, grain, glow. */
const FINISH: Record<string, [metal: number, rough: number, grain: number, glow: number]> = {
  si: [0.55, 0.32, 0.05, 0], pwell: [0.45, 0.34, 0.05, 0], nwell: [0.45, 0.34, 0.05, 0], ntip: [0.1, 0.4, 0, 0.12], ptip: [0.1, 0.4, 0, 0.12], "n+": [0.1, 0.35, 0.03, 0.16], "p+": [0.1, 0.35, 0.03, 0.16], pad: [0, 0.15, 0, 0.05], stop: [0, 0.25, 0, 0], field: [0, 0.16, 0.02, 0], gate: [0, 0.2, 0, 0.35],
  poly: [0.45, 0.3, 0.4, 0.04], spacer: [0, 0.3, 0, 0], glass: [0, 0.1, 0, 0], tin: [1, 0.3, 0.14, 0], tungsten: [1, 0.36, 0.3, 0], metal: [1, 0.19, 0.2, 0], seal: [0.05, 0.12, 0, 0], resist: [0, 0.14, 0, 0.06], hole: [0, 0.1, 0, 1.5], wire: [1, 0.26, 0.14, 0], ghost: [0.6, 0.3, 0, 0.1], rail: [1, 0.36, 0.14, 0], hot: [0.35, 0.3, 0.06, 0.75], warm: [0.35, 0.3, 0.06, 0.6], blob: [0.5, 0.5, 0.45, 0.1], floor: [0, 0.55, 0, 0],
};
const COLOUR: Record<string, string> = { gate: "#a9c3cd", wire: "#c6d2e0", ghost: "#9fc4e0", rail: "#6f7c8c", hot: "#ff4a43", warm: "#ffb224", blob: "#c78d52", hole: "#8fe9ff", floor: "#10171d" };
const linear = (hex: string): V3 => [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }) as V3;

const BLOCK = `
layout(location=0) in vec3 aLo; layout(location=1) in vec3 aHi; layout(location=2) in float aKind;
uniform vec2 uCut; uniform vec4 uSpan; uniform mat4 uVP;      // uCut: axis, where; uSpan: u from, u to, depth, how much the blocks have risen
const int F[36]=int[36](0,1,3,0,3,2, 5,4,6,5,6,7, 4,5,1,4,1,0, 2,3,7,2,7,6, 4,0,2,4,2,6, 1,5,7,1,7,3);
const vec3 N[6]=vec3[6](vec3(0,-1,0),vec3(0,1,0),vec3(0,0,-1),vec3(0,0,1),vec3(-1,0,0),vec3(1,0,0));
bool block(out vec3 p, out vec3 n){
  vec3 lo=aLo,hi=aHi; if(uSpan.w>.5){ int g=F[gl_VertexID]; n=N[gl_VertexID/6]; p=mix(lo,hi,vec3(float(g&1),float((g>>2)&1),float((g>>1)&1))); return true; } if(uCut.x>.5){ lo=vec3(aLo.y,uCut.y-aHi.x,aLo.z); hi=vec3(aHi.y,uCut.y-aLo.x,aHi.z); } else { lo.y-=uCut.y; hi.y-=uCut.y; }
  lo.x=max(lo.x,uSpan.x); hi.x=min(hi.x,uSpan.y); lo.y=max(lo.y,0.); hi.y=min(hi.y,uSpan.z); n=N[gl_VertexID/6]; if(hi.x<=lo.x||hi.y<=lo.y){ p=vec3(0); return false; }
  int c=F[gl_VertexID]; p=mix(lo,hi,vec3(float(c&1),float((c>>2)&1),float((c>>1)&1))); return true; }`;
const STUDIO = `
float box(vec3 d, vec3 c, float w, float h){ vec3 r=normalize(cross(vec3(0,0,1),c)), t=cross(c,r); float z=dot(d,c); if(z<=0.) return 0.; vec2 q=abs(vec2(dot(d,r),dot(d,t))/z); vec2 e=smoothstep(vec2(w,h)+.12,vec2(w,h)-.12,q); return e.x*e.y; }
vec3 studio(vec3 d){ float up=d.z*.5+.5; vec3 c=mix(vec3(.035,.05,.07),vec3(.2,.27,.36),smoothstep(.25,1.,up));
  c+=vec3(3.4,3.3,3.15)*box(d,normalize(vec3(-.35,-.35,1.)),.75,.5); c+=vec3(1.1,1.7,2.5)*box(d,normalize(vec3(-1.,-.35,.28)),.22,.8); c+=vec3(2.3,1.5,.85)*box(d,normalize(vec3(1.,-.1,.34)),.16,.7); c+=vec3(2.3,2.45,2.7)*box(d,normalize(vec3(-.35,1.,.5)),.62,.2); c+=vec3(.5,.55,.62)*box(d,normalize(vec3(.9,1.,.35)),.35,.3); c+=vec3(.9,1.05,1.25)*box(d,normalize(vec3(.15,-1.,.42)),1.1,.12); return c; }
vec3 back(vec2 p){ float r=length((p-vec2(.46,.6))*vec2(1.,1.25)); return mix(vec3(.0165,.026,.034),vec3(.0021,.0034,.0046),smoothstep(0.,.85,r)); }`;
/** What's thin is there in some of the pictures and not in others: their mean is see-through, whatever lies behind what. */
const SIEVE = `float sieve(vec2 p){ if(uN<0.) return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715)))-uN*.61803399+float(vK)*.37);      // an even mesh while things move, and grain that averages out once they're still
 uvec2 q=uvec2(p); uint h=(q.x*1973u+q.y*9277u+uint(vK)*2699u)|1u; h^=h>>15; h*=2246822519u; h^=h>>13; h*=3266489917u; h^=h>>16; return fract(float(h&65535u)/65536.+uN*.61803399); }`;
const HEAD = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DShadow;\n";
const SRC = {
  main: [`${HEAD}${BLOCK} out vec3 vP; out vec3 vN; flat out int vK; void main(){ vec3 p,n; vK=int(aKind+.5); if(!block(p,n)){ gl_Position=vec4(2,2,2,1); return; } vP=p; vN=n; gl_Position=uVP*vec4(p,1); }`,
    `${HEAD}in vec3 vP; in vec3 vN; flat in int vK; layout(location=0) out vec4 o;
uniform vec4 uA[${NAMES.length}]; uniform vec4 uB[${NAMES.length}]; uniform vec3 uEye,uMid; uniform mat4 uS0,uS1; uniform vec3 uL0,uL1; uniform highp sampler2DShadow uM0,uM1; uniform vec2 uPx; uniform vec2 uSweep; uniform float uFog; uniform float uN; ${SIEVE} ${STUDIO}
float h1(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float cell(vec3 p){ p-=.5; vec3 i=floor(p),f=fract(p); float d=9.,v=0.; for(int k=0;k<8;k++){ vec3 g=vec3(k&1,(k>>1)&1,k>>2); vec3 r=vec3(h1(i+g),h1(i+g+7.1),h1(i+g+13.7))*.8+.1; float q=dot(g+r-f,g+r-f); if(q<d){ d=q; v=h1(i+g+3.3); } } return v; }
float lit(highp sampler2DShadow m, mat4 s, vec3 p){ vec4 q=s*vec4(p,1); vec3 c=q.xyz*.5+.5; if(any(lessThan(c,vec3(0)))||any(greaterThan(c,vec3(1)))) return 1.; return texture(m,vec3(c.xy,c.z-.0006)); }
void main(){ vec4 a=uA[vK], b=uB[vK]; if(a.w>0.&&sieve(gl_FragCoord.xy)<a.w) discard; vec3 n=normalize(vN), v=normalize(uEye-vP), alb=a.rgb; float metal=b.x, rough=b.y;
  bool cutFace=n.y<-.5&&vP.y<.0005;
  if(b.z>0.){ float g=cell(vP*vec3(9.,9.,14.)+float(vK)); alb*=1.+(g-.5)*b.z*(metal>.8?.16:.5); rough=clamp(rough+(g-.5)*b.z*.35,.08,1.); }
  if(cutFace){ rough=mix(rough,.5,.55); metal*=.6; alb*=.72; }
  if(b.z>0.&&!cutFace){ vec3 w=vP*vec3(9.,9.,14.)+float(vK); n=normalize(n+(vec3(cell(w+.31),cell(w+5.7),cell(w+9.1))-.5)*b.z*.42); }
  vec3 q=vP+normalize(vN)*.012; float s0=lit(uM0,uS0,q), s1=lit(uM1,uS1,q), nv=max(dot(n,v),.02);
  vec3 f0=mix(vec3(.045),alb,metal), dif=alb*(1.-metal*.88); vec3 c=vec3(0);
  { vec3 l=uL0, h=normalize(l+v); float nl=max(dot(n,l),0.), nh=max(dot(n,h),0.), r2=rough*rough, a2=r2*r2, dd=nh*nh*(a2-1.)+1., D=a2/(3.1416*dd*dd), k=r2*.5, G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)); vec3 fr=f0+(1.-f0)*pow(1.-max(dot(h,v),0.),5.); c+=(dif/3.1416+fr*min(D*G*.25,6.))*nl*s0*vec3(5.2,5.,4.7); }
  { vec3 l=uL1; float nl=max(dot(n,l),0.); c+=dif*2.*nl*s1*(studio(l)*.8+.05); vec3 h=normalize(l+v); float r2=max(rough*rough,.12), a2=r2*r2, nh=max(dot(n,h),0.), dd=nh*nh*(a2-1.)+1.; c+=f0*min(a2/(3.1416*dd*dd),4.)*nl*s1*studio(l)*1.6; }
  vec3 r=reflect(-v,n); r=normalize((vP-uMid)/11.+r); vec3 e=studio(r);      // the lamps stand close by, so their reflections slide along a flat wire e=mix(e,vec3(.16,.2,.25)*(r.z*.5+.7),smoothstep(.2,.95,rough)); vec3 fe=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.); c+=e*fe*(.22+.78*s1);
  c+=dif*vec3(.012,.018,.024); c+=alb*b.w*(cutFace?.9:.3);
  if(uSweep.y>0.){ float w=abs(vP.x-uSweep.x); c+=(vec3(.05,1.,.5)*exp(-w*w*900.)*.75+vec3(.02,.35,.2)*exp(-w*7.)*.32)*uSweep.y; }
  if(vK==${NAMES.length - 1}){ float d=length(vP.xy-vec2(uFog*.5,uFog*.3))/uFog; c=mix(c,back(gl_FragCoord.xy*uPx),smoothstep(.55,1.55,d)); }
  o=vec4(c,length(uEye-vP)); }`],
  shadow: [`${HEAD}${BLOCK} flat out int vK; void main(){ vec3 p,n; vK=int(aKind+.5); if(!block(p,n)){ gl_Position=vec4(2,2,2,1); return; } gl_Position=uVP*vec4(p,1); }`, `${HEAD}flat in int vK; uniform float uA[${NAMES.length}]; uniform float uN; ${SIEVE} void main(){ if(uA[vK]>0.&&sieve(gl_FragCoord.xy)<uA[vK]) discard; }`],
  /** The clear glass, over one picture. */
  glass: [`${HEAD}void main(){ gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0,1); }`,
    `${HEAD}uniform sampler2D uT; uniform vec2 uPx; uniform vec3 uEye,uR,uU,uF; uniform vec2 uTan; uniform vec4 uG; uniform vec2 uD; uniform vec2 uJ; uniform float uMix; layout(location=0) out vec4 o; ${STUDIO}
vec2 span(vec3 ro, vec3 rd, vec3 lo, vec3 hi){ vec3 a=(lo-ro)/rd,b=(hi-ro)/rd,m=min(a,b),x=max(a,b); return vec2(max(max(m.x,m.y),m.z),min(min(x.x,x.y),x.z)); }
void main(){ vec2 uv=gl_FragCoord.xy*uPx; vec4 t=texture(uT,uv); float far=t.a>0.?t.a:1e4; vec3 c=t.a>0.?t.rgb:back(uv); if(t.a>0.){ float e=0.; for(int k=0;k<2;k++){ vec2 g=k==0?vec2(uPx.x,0):vec2(0,uPx.y); float a=texture(uT,uv+g).a, b=texture(uT,uv-g).a, q=(a+b-2.*t.a)/(t.a*uTan.y*2.*uPx.y); if(a>0.&&b>0.&&abs(q)<9.) e+=clamp(q,-1.2,1.6); } c*=1.+e*(e>0.?.55:.28); } vec2 s=(uv*2.-1.+uJ)*uTan; vec3 rd=normalize(uF+uR*s.x+uU*s.y);
  // uG: u from, u to, where the sweep is, depth; uD: how high the glass is on either side of it
  float len=0.; vec3 add=vec3(0); if(uMix>0.) for(int k=0;k<2;k++){ float top=k==0?uD.x:uD.y; vec3 lo=vec3(k==0?uG.x:uG.z,0.,${SURFACE}), hi=vec3(k==0?uG.z:uG.y,uG.w,top); if(top<=lo.z+.01||hi.x<=lo.x) continue; vec2 h=span(uEye,rd,lo,hi); float a=max(h.x,0.), b=min(h.y,far); if(b<=a) continue; len+=b-a;
    vec3 p=uEye+rd*a, q=min(p-lo,hi-p); vec3 n=q.z<min(q.x,q.y)?vec3(0,0,p.z>(lo.z+hi.z)*.5?1:-1):q.y<q.x?vec3(0,-1,0):vec3(p.x>(lo.x+hi.x)*.5?1:-1,0,0); float f=.035+.965*pow(1.-max(dot(n,-rd),0.),5.); vec3 r=reflect(rd,n); add+=min(studio(r),vec3(3.))*f*(n.y<-.5?.55:.9);
    float m1=min(min(q.x,q.y),q.z), m3=max(max(q.x,q.y),q.z), m2=q.x+q.y+q.z-m1-m3; add+=vec3(.35,.75,.85)*exp(-m2*42.)*.28; }
  vec3 T=exp(-len*vec3(.125,.058,.042)*uMix); c=c*T+vec3(.012,.034,.044)*(1.-T)*1.5+add*uMix; o=vec4(min(c,vec3(24.)),1.); }`],
  show: [`${HEAD}void main(){ gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0,1); }`,
    `${HEAD}uniform sampler2D uT; uniform vec2 uPx; out vec4 o; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec2 uv=gl_FragCoord.xy*uPx; vec3 c=texture(uT,uv).rgb; vec3 b=vec3(0); float w=0.; for(int k=0;k<32;k++){ float a=float(k)*2.39996, r=sqrt(float(k)+.5)*uPx.y*3.4, g=exp(-float(k)*.09); vec3 s=min(texture(uT,uv+vec2(cos(a)*uPx.x/uPx.y,sin(a))*r).rgb,vec3(5.)); b+=max(s-1.25,0.)*g; w+=g; } c+=b/w*.34;
  c=aces(c*.86); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.94); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); o=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1.); }`],
} as const;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, plus = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
/** Projection times view, for a camera with these axes. `flat`: half the width of a lamp's parallel light. */
function lens(eye: V3, r: V3, u: V3, f: V3, tan: [number, number], near: number, far: number, flat?: number): Float32Array {
  const view = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1], k = 1 / (near - far);
  const p = flat ? [1 / flat, 0, 0, 0, 0, 1 / flat, 0, 0, 0, 0, 2 * k, 0, 0, 0, (far + near) * k, 1] : [1 / tan[0], 0, 0, 0, 0, 1 / tan[1], 0, 0, 0, 0, (far + near) * k, -1, 0, 0, 2 * far * near * k, 0], o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let i = 0; i < 4; i++) { let s = 0; for (let j = 0; j < 4; j++) s += p[j * 4 + i] * view[c * 4 + j]; o[c * 4 + i] = s; } return o;
}
const bits = (i: number, b: number) => { let f = 1, r = 0; for (; i; i = Math.floor(i / b)) { f /= b; r += f * (i % b); } return r; };
const FOV = Math.tan((13 * Math.PI) / 180);
export const mixPose = (a: Pose, b: Pose, k: number): Pose => ({ az: a.az + (b.az - a.az) * k, el: a.el + (b.el - a.el) * k, wide: a.wide * (b.wide / a.wide) ** k, at: [0, 1, 2].map((i) => a.at[i] + (b.at[i] - a.at[i]) * k) as V3 });

export interface Shot { step: number; /** Everything left of this already is at `step`, the rest at the step before. Left out: all of it. */ sweep?: number; cut: Cut; pose: Pose; clear: boolean }
export interface Scene {
  /** The blocks to draw, and the size of the piece they fill. */
  load(blocks: Float32Array, w: number, h: number): void;
  /** Draws a shot. While `still`, call it again and it gets better; it returns how many pictures it's the mean of. */
  draw(s: Shot, still: boolean, tries: number): number;
  /** What's at a point of the canvas (0 to 1, from the top left): its kind and how thick it is. */
  pick(s: Shot, x: number, y: number): { kind: Kind0; thick: number } | null;
  size(w: number, h: number): void; readonly slow: boolean; free(): void;
}
type Kind0 = (typeof NAMES)[number];
const axes = (p: Pose, ratio: number) => { const a = (p.az * Math.PI) / 180, e = (p.el * Math.PI) / 180, dir: V3 = [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)], far = p.wide / 2 / FOV, f: V3 = [-dir[0], -dir[1], -dir[2]], r = unit(cross(f, [0, 0, 1])), u = cross(r, f); return { eye: plus(p.at, dir, far), far, r, u, f, tan: [FOV, FOV / ratio] as [number, number] }; };

/** Where a point of the piece is on a canvas of this shape: 0 to 1 from the top left, and how far away. */
export function project(p: Pose, ratio: number, at: V3): [x: number, y: number, far: number] { const c = axes(p, ratio), v = sub(at, c.eye), z = dot(v, c.f); return [0.5 + dot(v, c.r) / (2 * z * c.tan[0]), 0.5 - dot(v, c.u) / (2 * z * c.tan[1]), z]; }

/** Which part of the canvas a piece may fill: from the left and the top, 0 to 1. */
export type Region = [x0: number, y0: number, x1: number, y1: number];
/** The camera that shows a whole piece, of this width, depth and height, in this part of the canvas. */
export function fit([w, h, high]: [number, number, number], az: number, el: number, ratio: number, r: Region, cut = 0, /** Only this stretch along the front, for a close look. */ part: [number, number] = [0, w]): Pose {
  const deep = Math.min(h - cut, part[0] || part[1] < w ? 3 : h), a = (az * Math.PI) / 180, e = (el * Math.PI) / 180, right: V3 = [Math.cos(a), Math.sin(a), 0], up: V3 = [-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), Math.cos(e)]; let at: V3 = [(part[0] + part[1]) / 2, deep / 2, 0.2], wide = 20;
  for (let k = 0; k < 6; k++) {
    let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const u of part) for (const d of [0, deep]) for (const z of [FLOOR, high]) { const [x, y] = project({ az, el, at, wide }, ratio, [u, d, z]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const mx = ((x0 + x1) / 2 - (r[0] + r[2]) / 2) * wide, my = (((y0 + y1) / 2 - (r[1] + r[3]) / 2) * wide) / ratio; at = [0, 1, 2].map((i) => at[i] + right[i] * mx - up[i] * my) as V3; wide *= Math.max((x1 - x0) / (r[2] - r[0]), (y1 - y0) / (r[3] - r[1]));
  }
  return { az, el, at, wide };
}

/** Null where WebGL 2 can't draw into textures of real numbers: the page then keeps its flat picture. */
export function sceneOn(canvas: HTMLCanvasElement | OffscreenCanvas, /** Other colours for some materials. */ colours: Partial<Record<Kind0, string>> = {}): Scene | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" }) as WebGL2RenderingContext | null; if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info"), slow = /swiftshader|llvmpipe|software|basic render/i.test(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ""), SHADE = slow ? 512 : 1536;
  const make = ([v, f]: readonly [string, string]) => { const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(o) ?? "shader"); gl.attachShader(p, o); } gl.linkProgram(p); const at = new Map<string, WebGLUniformLocation | null>(); return { p, u: (n: string) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(p, n)); return at.get(n)!; } }; };
  const P = { main: make(SRC.main), shadow: make(SRC.shadow), glass: make(SRC.glass), show: make(SRC.show) }, empty = gl.createVertexArray();
  const table = NAMES.map((n) => ({ a: linear(colours[n] ?? COLOUR[n] ?? MATTER[n as Matter].colour), b: FINISH[n], thin: THIN[n] ?? 0 })), A = new Float32Array(table.flatMap((t) => [...t.a, t.thin])), B = new Float32Array(table.flatMap((t) => t.b));
  const tex = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const maps = [0, 1].map(() => { const t = tex(), f = gl.createFramebuffer()!; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADE, SHADE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return { t, f }; });
  const one = { t: tex(), f: gl.createFramebuffer()!, d: gl.createRenderbuffer()! }, mean = { t: tex(), f: gl.createFramebuffer()! }; let W = 0, H = 0;
  const size = (w: number, h: number) => { if (w === W && h === H) return; W = w; H = h; canvas.width = w; canvas.height = h; count = 0; for (const x of [one, mean]) { gl.bindTexture(gl.TEXTURE_2D, x.t); if (x === one) { for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, null); } else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); gl.bindFramebuffer(gl.FRAMEBUFFER, x.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, x.t, 0); } gl.bindRenderbuffer(gl.RENDERBUFFER, one.d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, one.f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, one.d); };

  // three heaps of blocks: those that stay, those the step adds, and those it takes away; and the floor
  const heap = () => { const a = gl.createVertexArray()!, b = gl.createBuffer()!; gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const [i, n, o] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 28, o); gl.vertexAttribDivisor(i, 1); } return { a, b, n: 0 }; };
  const heaps = [heap(), heap(), heap(), heap()], put = (h: (typeof heaps)[0], l: number[]) => { gl.bindBuffer(gl.ARRAY_BUFFER, h.b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l), gl.DYNAMIC_DRAW); h.n = l.length / 7; };
  let turn = 0; const THINS = new Float32Array(table.map((t) => t.thin)); let blocks = new Float32Array(0), pw = 1, ph = 1, sorted = "", count = 0, before = "", seen = "", roll = 0, tops: [number, number] = [0, 0]; const GLASS = kindOf("glass"), HOLE = kindOf("hole");
  const topAt = (n: number) => { let z = SURFACE; for (let i = 0; i < blocks.length; i += STRIDE) if (blocks[i + 6] === GLASS && blocks[i + 7] <= n && blocks[i + 8] > n && blocks[i + 5] > z) z = blocks[i + 5]; return z; };
  const sort = (step: number, moving: boolean, clear: boolean) => { const key = `${step} ${moving} ${clear}`; if (key === sorted) return; sorted = key; const l: number[][] = [[], [], []]; for (let i = 0; i < blocks.length; i += STRIDE) { const k = blocks[i + 6]; if (clear ? k === GLASS : k === HOLE) continue; const now = blocks[i + 7] <= step && blocks[i + 8] > step, was = moving && blocks[i + 7] <= step - 1 && blocks[i + 8] > step - 1; if (!now && !was) continue; l[!moving || (now && was) ? 0 : now ? 1 : 2].push(blocks[i], blocks[i + 1], blocks[i + 2], blocks[i + 3], blocks[i + 4], blocks[i + 5], k); } l.forEach((x, i) => put(heaps[i], x)); tops = [topAt(step), topAt(Math.max(0, step - 1))]; };
  const wide = (c: Cut) => (c.axis === "h" ? pw : ph), deep = (c: Cut) => (c.axis === "h" ? ph - c.at : c.at);

  const pass = (p: ReturnType<typeof make>, s: Shot, vp: Float32Array, floor: boolean) => {
    const w = wide(s.cut), d = deep(s.cut), at = s.sweep ?? w; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u("uVP"), false, vp); gl.uniform2f(p.u("uCut"), s.cut.axis === "v" ? 1 : 0, s.cut.at); gl.uniform1f(p.u("uN"), turn);
    for (const [i, a, b] of [[0, 0, w], [1, 0, at], [2, at, w]] as const) if (heaps[i].n && b > a) { gl.uniform4f(p.u("uSpan"), a, b, d, 0); gl.bindVertexArray(heaps[i].a); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, heaps[i].n); }
    if (floor) { gl.uniform4f(p.u("uSpan"), 0, 0, 0, 1); gl.bindVertexArray(heaps[3].a); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, 1); }
  };
  const picture = (s: Shot, i: number, still: boolean, keep: number) => {
    turn = still ? i : -1 - (i % 8);
    const cam = axes(s.pose, W / H), w = wide(s.cut), d = deep(s.cut), j: [number, number] = [(bits(i + 1, 2) - 0.5) * 2, (bits(i + 1, 3) - 0.5) * 2];
    if (still) { const a = i * 2.39996, r = Math.sqrt(bits(i + 1, 5)) * cam.far * 0.0065; cam.eye = plus(plus(cam.eye, cam.r, Math.cos(a) * r), cam.u, Math.sin(a) * r); cam.f = unit(sub(s.pose.at, cam.eye)); cam.r = unit(cross(cam.f, [0, 0, 1])); cam.u = cross(cam.r, cam.f); }
    // the big lamp, up on the left, and one direction of the sky
    const la = bits(i + 1, 2) * 6.2832, lr = Math.sqrt(bits(i + 1, 3)) * 0.16, l0 = unit([-0.62 + Math.cos(la) * lr, -0.62 + Math.sin(la) * lr, 1.05]), z = 0.04 + 0.94 * bits(i + 1, 2), sa = bits(i + 1, 3) * 6.2832, sr = Math.sqrt(1 - z * z), l1: V3 = [Math.cos(sa) * sr, Math.sin(sa) * sr, z];
    const mid: V3 = [Math.min(w, Math.max(0, s.pose.at[0])), Math.min(d, Math.max(0, s.pose.at[1])), 2], reach = Math.min(Math.hypot(w, d) / 2 + 4.5, Math.max(4.5, s.pose.wide * 0.95)), away = reach + 12;
    const sh = [l0, l1].map((l, k) => { const f: V3 = [-l[0], -l[1], -l[2]], r = unit(cross(f, Math.abs(l[2]) > 0.98 ? [0, 1, 0] : [0, 0, 1])), u = cross(r, f), vp = lens(plus(mid, l, away), r, u, f, [1, 1], 1, away * 2 + 6, reach); gl.bindFramebuffer(gl.FRAMEBUFFER, maps[k].f); gl.viewport(0, 0, SHADE, SHADE); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); gl.useProgram(P.shadow.p); gl.uniform1fv(P.shadow.u("uA"), THINS); pass(P.shadow, s, vp, false); gl.disable(gl.POLYGON_OFFSET_FILL); return vp; });
    const vp = lens(cam.eye, cam.r, cam.u, cam.f, cam.tan, cam.far * 0.2, cam.far * 6); for (let c = 0; c < 4; c++) { vp[c * 4] += (j[0] / W) * vp[c * 4 + 3]; vp[c * 4 + 1] += (j[1] / H) * vp[c * 4 + 3]; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, one.f); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); const m = P.main; gl.useProgram(m.p);
    gl.uniform4fv(m.u("uA"), A); gl.uniform4fv(m.u("uB"), B); gl.uniform3fv(m.u("uEye"), cam.eye); gl.uniform3fv(m.u("uMid"), [s.pose.at[0], s.pose.at[1], s.pose.at[2]]); gl.uniform3fv(m.u("uL0"), l0); gl.uniform3fv(m.u("uL1"), l1); gl.uniformMatrix4fv(m.u("uS0"), false, sh[0]); gl.uniformMatrix4fv(m.u("uS1"), false, sh[1]); gl.uniform2f(m.u("uPx"), 1 / W, 1 / H); gl.uniform2f(m.u("uSweep"), s.sweep ?? 0, s.sweep !== undefined && s.sweep < w ? 1 : 0); gl.uniform1f(m.u("uFog"), Math.max(w, 6));
    for (const k of [0, 1]) { gl.activeTexture(gl.TEXTURE1 + k); gl.bindTexture(gl.TEXTURE_2D, maps[k].t); gl.uniform1i(m.u(`uM${k}`), 1 + k); } gl.activeTexture(gl.TEXTURE0); pass(m, s, vp, true);
    // into the mean, with the glass over it
    gl.bindFramebuffer(gl.FRAMEBUFFER, mean.f); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, keep); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); const g = P.glass; gl.useProgram(g.p); gl.bindVertexArray(empty); gl.bindTexture(gl.TEXTURE_2D, one.t);
    gl.uniform2f(g.u("uPx"), 1 / W, 1 / H); gl.uniform3fv(g.u("uEye"), cam.eye); gl.uniform3fv(g.u("uR"), cam.r); gl.uniform3fv(g.u("uU"), cam.u); gl.uniform3fv(g.u("uF"), cam.f); gl.uniform2fv(g.u("uTan"), cam.tan); gl.uniform2f(g.u("uJ"), -j[0] / W, -j[1] / H); gl.uniform4f(g.u("uG"), 0, w, s.sweep ?? w, d); gl.uniform2fv(g.u("uD"), tops); gl.uniform1f(g.u("uMix"), s.clear ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE);
  };
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); put(heaps[3], [-200, -200, FLOOR - 0.05, 200, 200, FLOOR - 0.004, kindOf("floor")]);

  return {
    slow, size,
    load(b, w, h) { blocks = new Float32Array(b); pw = w; ph = h; sorted = ""; count = 0; before = ""; },
    draw(s, still, tries) {
      const key = JSON.stringify([s, W, H, blocks.length]), view = JSON.stringify([s.pose, s.cut, s.clear, W, H]); if (!still || key !== before) count = 0; sort(s.step, s.sweep !== undefined, s.clear);
      // while only the chip changes, the last pictures still count for something; while the camera moves, they don't
      if (still) for (let k = 0; k < tries; k++) { picture(s, count, true, 1 / (count + 1)); count++; } else for (let k = 0; k < tries; k++) picture(s, 1 + (view === seen ? (roll = (roll + 1) % 32) : k), false, view === seen ? 0.22 : 1 / (k + 1));
      before = still ? key : ""; seen = view;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.useProgram(P.show.p); gl.bindVertexArray(empty); gl.bindTexture(gl.TEXTURE_2D, mean.t); gl.uniform2f(P.show.u("uPx"), 1 / W, 1 / H); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); return count;
    },
    pick(s, x, y) {
      const c = axes(s.pose, W / H), w = wide(s.cut), d = deep(s.cut), rd = unit(plus(plus(c.f, c.r, (x * 2 - 1) * c.tan[0]), c.u, (1 - y * 2) * c.tan[1])); let best = Infinity, hit = -1;
      for (let i = 0; i < blocks.length; i += STRIDE) { const k = blocks[i + 6]; if (blocks[i + 7] > s.step || blocks[i + 8] <= s.step || k === HOLE || (s.clear && k === GLASS)) continue; const v = s.cut.axis === "v", lo = v ? [blocks[i + 1], s.cut.at - blocks[i + 3], blocks[i + 2]] : [blocks[i], blocks[i + 1] - s.cut.at, blocks[i + 2]], hi = v ? [blocks[i + 4], s.cut.at - blocks[i], blocks[i + 5]] : [blocks[i + 3], blocks[i + 4] - s.cut.at, blocks[i + 5]]; lo[1] = Math.max(0, lo[1]); hi[1] = Math.min(d, hi[1]); hi[0] = Math.min(w, hi[0]); if (hi[0] <= lo[0] || hi[1] <= lo[1]) continue;
        let a = 0, b = best; for (let q = 0; q < 3 && a <= b; q++) { const p = (lo[q] - c.eye[q]) / rd[q], r = (hi[q] - c.eye[q]) / rd[q]; a = Math.max(a, Math.min(p, r)); b = Math.min(b, Math.max(p, r)); } if (a <= b && a < best) { best = a; hit = i; } }
      return hit < 0 ? null : { kind: NAMES[blocks[hit + 6]], thick: blocks[hit + 5] - blocks[hit + 2] };
    },
    free() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}
