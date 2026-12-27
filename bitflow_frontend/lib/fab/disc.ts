/**
 * lib/fab/disc.ts — a wafer as it looks in the hand. Its fine lines split light like a CD: each spot sends each colour a little way to the side, by the grating's own formula
 * (line spacing times the sines of the two angles is a whole number of wavelengths), so the rainbow moves when the lamp does. Over it, what the test said about each chip.
 * One WebGL 2 canvas draws every wafer of a page; each is copied to a canvas of its own. Null where there's no WebGL 2: the page then draws them flat.
 */
export interface Die { x: number; y: number; /** 0 works, 1 broken, 2 broken but missed. */ state: 0 | 1 | 2 }
export interface Look { /** The lamp, in wafer radii from the middle. */ lamp: [number, number]; /** How far the tester has got, 0 to 1. */ tested: number; pick?: number | null; /** For small pictures: no marks, stronger colours. */ small?: boolean }
const N = 64;
const VERT = "#version 300 es\nvoid main(){ gl_Position=vec4(vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.,0,1); }";
const FRAG = `#version 300 es
precision highp float; uniform vec2 uSize; uniform float uSide; uniform sampler2D uDies; uniform vec2 uLamp; uniform float uTested; uniform vec2 uPick; uniform float uSmall; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 bump(vec3 x){ return max(vec3(0),1.-x*x); }
/** The colour of light with this wavelength, in µm. */
vec3 hue(float w){ float x=(w-.4)/.3; if(x<0.||x>1.) return vec3(0); return clamp(bump(vec3(3.55,2.93,2.42)*(x-vec3(.7,.5,.24)))+bump(vec3(4.2,4.4,4.1)*(x-vec3(.12,.86,.9)))*.12,0.,1.); }
vec3 grating(float a, float across, float gap, float wide){ vec3 c=vec3(0); a=abs(a)*gap; for(int m=1;m<=5;m++) c+=hue(a/float(m))/float(m); return c*exp(-across*across/(wide*wide)); }
/** What's printed on a chip, so that it isn't an empty square: blocks, a ring of pads, and rows. */
vec4 plan(vec2 t, float px){ vec2 g=t; float id=1.; for(int k=0;k<4;k++){ float c=.3+.4*h(vec2(id,float(k)+3.)); bool v=(k&1)==0; float x=v?g.x:g.y; bool s=x>c; x=s?(x-c)/(1.-c):x/c; if(v) g.x=x; else g.y=x; id=id*2.+(s?1.:0.); } vec2 e=min(g,1.-g); float line=smoothstep(0.,.06,min(e.x,e.y)); vec2 r=min(t,1.-t); float ring=step(min(r.x,r.y),.045)*step(.5,fract((r.x<r.y?t.y:t.x)*18.)); return vec4(h(vec2(id,1.7)),h(vec2(id,9.1)),line,ring*clamp(.02/px,0.,1.)); }
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uSize)/min(uSize.x,uSize.y)*103., q=p; float r=length(p), px=206./min(uSize.x,uSize.y), edge=1.-smoothstep(100.-px,100.+px*.5,r); float notch=length(p-vec2(0,-100.6))-1.9; edge*=smoothstep(-px,px,notch); if(edge<=0.){ o=vec4(0); return; }
  vec3 P=vec3(p/100.,0), L=normalize(vec3(uLamp,1.35)-P), V=normalize(vec3(.12,-.55,3.2)-P), Hv=normalize(L+V); vec2 s=(L+V).xy;
  // bare silicon: a dark mirror with the studio in it
  vec3 R=reflect(-V,vec3(0,0,1)); float sky=smoothstep(-.6,.9,R.y+R.x*.35), spot=exp(-dot(s,s)*7.); vec3 c=mix(vec3(.022,.028,.036),vec3(.1,.125,.155),sky)+vec3(1.,.97,.92)*spot*.42;
  vec2 g=floor(p/uSide), t=fract(p/uSide); vec4 d=texelFetch(uDies,ivec2(g)+${N / 2},0); float has=step(.5,d.a), gap=max(.028,px/uSide*.9); vec2 m=min(t,1.-t); float in1=has*smoothstep(gap*.5,gap*.5+px/uSide,min(m.x,m.y));
  if(in1>0.){ vec4 b=plan((t-gap*.5)/(1.-gap),px/uSide); float turn=step(.5,b.x); vec2 a=turn>.5?s:s.yx; float w=.17+.16*b.y;
    vec3 rain=grating(a.x,a.y,1.15+.9*b.y,w)+grating(a.y,a.x,1.9+.8*b.x,.13)*.6+grating(dot(s,vec2(.7071)),dot(s,vec2(.7071,-.7071)),2.4,.09)*.3; vec3 film=.5+.5*cos(6.2831*(vec3(1.,1.18,1.38)*(.55+.32*b.x+.7*dot(s,s))+vec3(0,.1,.22)));
    vec3 body=c*(.5+.4*b.y)+film*vec3(.075,.085,.1)*(.45+sky*.9)+rain*.95; body=mix(body*.35,body,b.z); body+=vec3(.75,.68,.5)*b.w*.35*(.3+sky);
    float st=d.r*255., turnAt=d.g+d.b/255., known=smoothstep(0.,.006,uTested*1.02-turnAt), now=exp(-pow((uTested*1.02-turnAt)*90.,2.))*step(uTested,.999);
    vec2 k=(t-.5)*2.; float big=1.-uSmall;
    if(st<.5){ vec3 ok=body*vec3(.72,1.12,.86)+vec3(.004,.06,.03)*(1.+sky); body=mix(body*.6,mix(ok,body*.4+vec3(.012,.15,.075),uSmall*.8),known); }
    else { bool miss=st>1.5; vec3 bad=miss?vec3(1.,.6,.08):vec3(.92,.075,.09); vec3 f=bad*(.42+.3*sky+.25*spot)+rain*.12; float a1=abs(k.x-k.y)*.7071,a2=abs(k.x+k.y)*.7071, aa=px/uSide*2.; float mark=miss?1.-smoothstep(.085,.085+aa,abs(length(k)-.42)):(1.-smoothstep(.09,.09+aa,min(a1,a2)))*step(max(abs(k.x),abs(k.y)),.5); f=mix(f,miss?vec3(.09,.04,0):vec3(.12,0,.005),mark*big*smoothstep(4.,9.,uSide/px)); body=mix(body*.6,f,known); }
    body+=vec3(.5,1.,.75)*now*.9; float ring=step(abs(g.x-uPick.x)+abs(g.y-uPick.y),.1); float br=1.-smoothstep(.09,.09+px/uSide*2.,1.-max(abs(k.x),abs(k.y))); body=mix(body,vec3(1.15),ring*br); c=mix(c,body,in1); }
  else if(r<97.5){ vec3 rain=grating(s.x,s.y,1.4,.12)+grating(s.y,s.x,2.1,.1)*.5; c+=rain*.22*step(r,97.)+vec3(.006,.012,.012); }
  // the rounded rim, and the light that runs along it
  float rim=smoothstep(97.4,99.6,r); vec2 dir=p/max(r,.001); c=mix(c,vec3(.05,.06,.075)+vec3(1.,1.05,1.12)*pow(max(dot(dir,normalize(uLamp+vec2(-.001,.35))),0.),3.)*.9+vec3(.1,.16,.2)*pow(max(-dot(dir,normalize(uLamp+vec2(-.001,.35))),0.),4.),rim);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2)); o=vec4(c*edge,edge); }`;

interface Press { draw(target: HTMLCanvasElement, dies: readonly Die[], side: number, look: Look): void }
let press: Press | null | undefined;
/** The order a tester goes in: row by row, there and back. From 0 to 1. */
export function testOrder(dies: readonly { x: number; y: number }[]): number[] {
  const rows = [...new Set(dies.map((d) => Math.round(d.y * 100)))].sort((a, b) => b - a), at = dies.map((d, i) => ({ i, r: rows.indexOf(Math.round(d.y * 100)), x: d.x })).sort((a, b) => a.r - b.r || (a.r % 2 ? b.x - a.x : a.x - b.x)), out: number[] = []; at.forEach((a, k) => { out[a.i] = k / Math.max(1, at.length); }); return out;
}
export function discPress(): Press | null {
  if (press !== undefined) return press; if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) return (press = null);
  const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(o)); return (press = null); } gl.attachShader(p, o); } gl.linkProgram(p); gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray());
  const u = (n: string) => gl.getUniformLocation(p, n), at = { size: u("uSize"), side: u("uSide"), lamp: u("uLamp"), tested: u("uTested"), pick: u("uPick"), small: u("uSmall") }, tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  canvas.addEventListener("webglcontextlost", () => { press = undefined; }); let last: unknown = null;
  return (press = { draw(target, dies, side, look) {
    const w = target.width, h = target.height; if (!w || !h) return; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (last !== dies) { last = dies; const data = new Uint8Array(N * N * 4), order = testOrder(dies); dies.forEach((d, i) => { const k = ((Math.floor(d.y / side) + N / 2) * N + Math.floor(d.x / side) + N / 2) * 4, v = order[i] * 255; data[k] = d.state; data[k + 1] = Math.floor(v); data[k + 2] = Math.floor((v % 1) * 255); data[k + 3] = 255; }); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(at.size, w, h); gl.uniform1f(at.side, side); gl.uniform2fv(at.lamp, look.lamp); gl.uniform1f(at.tested, look.tested); gl.uniform1f(at.small, look.small ? 1 : 0); const k = look.pick === null || look.pick === undefined ? null : dies[look.pick]; gl.uniform2f(at.pick, k ? Math.floor(k.x / side) : 999, k ? Math.floor(k.y / side) : 999); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const c = target.getContext("2d"); if (!c) return; c.clearRect(0, 0, w, h); c.drawImage(canvas, 0, 0);
  } });
}
