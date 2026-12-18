import * as THREE from 'three';
import { clamp, lerp, damp, smooth, easeIO, easeO, rng, onStep, pointer, loop, NOISE } from './common.js';
import { buildKoi, buildGirl } from './models.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.autoClear = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(34, 1, .5, 900);
const NSP = 44, NR = 26, KL = 9.6, TRAIL = 1.5;

// ---- 四个时辰的配色：深水 中水 亮水 日光 阴影 + 光向 + 灯笼强度
const TIMES = [
  { n: '晨', c: ['2a5c8c', '7aa3bd', 'ffc3ae', 'fff0cf', '8aa6d8'], sun: [-.75, .5, .35], lamp: .35, t: '天刚亮的时候，水是软的。\n她踮起脚，听见很深的地方有人翻身。' },
  { n: '昼', c: ['123f7c', '2f6cb4', '8fbdf0', 'fff6dc', '7d9be0'], sun: [.5, .85, .25], lamp: 0, t: '它们比船还大，比云还慢。\n绕着她游了一圈，又一圈。' },
  { n: '暮', c: ['3a2358', '99425f', 'ffb06a', 'ffc98a', '8a62a8'], sun: [.85, .3, -.2], lamp: .8, t: '晚霞落进水里，鱼把它衔走了。\n红的那一尾，鳞片是烫的。' },
  { n: '夜', c: ['070d26', '13264f', '4f7fc4', 'b9d2ff', '3c4f94'], sun: [-.3, .8, -.5], lamp: 1.5, t: '她提着灯站在星星中间。\n没有风，是它们在呼吸。' },
];
const v3 = h => new THREE.Vector3(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
TIMES.forEach(t => { t.v = t.c.map(v3); t.s = new THREE.Vector3(...t.sun).normalize(); });

const U = {
  uT: { value: 0 }, uPA: { value: TIMES[1].v }, uPB: { value: TIMES[1].v }, uSA: { value: TIMES[1].s }, uSB: { value: TIMES[1].s },
  uLamp: { value: new THREE.Vector2() }, uNight: { value: new THREE.Vector2() }, uWave: { value: 99 }, uCam: { value: new THREE.Vector3() },
  uSp0: { value: Array.from({ length: NSP }, () => new THREE.Vector3()) }, uSp1: { value: Array.from({ length: NSP }, () => new THREE.Vector3()) },
  uRip: { value: Array.from({ length: NR }, () => new THREE.Vector4(0, 0, -99, 0)) },
};
const COMMON = /* glsl */`
uniform float uT,uWave; uniform vec3 uPA[5],uPB[5],uSA,uSB,uCam; uniform vec2 uLamp,uNight;
${NOISE}
float wv(vec2 p){ return 1.-smoothstep(uWave-.9,uWave+.9,length(p)+ (vn(p*1.6)-.5)*1.6); }
vec3 pal(int i,vec2 p){ return mix(uPA[i],uPB[i],wv(p)); }
float caustic(vec2 p){ float t=uT*.55; mat2 m=mat2(.8,.6,-.6,.8); float c=0.; vec2 q=p; for(int i=0;i<3;i++){ q=m*q*1.35+vec2(t*.5,-t*.3); c+=abs(sin(q.x+sin(q.y*1.3+t))*cos(q.y-t*.6)); } c/=3.; return pow(1.-c,5.)*2.2; }
vec3 shade(vec3 base,vec3 n,vec3 wp,float seed,float above){
  vec3 sd=normalize(mix(uSA,uSB,wv(wp.xz)));
  float l=smoothstep(-.12,.5,dot(n,sd)+(seed-.5)*.42);
  vec3 c=base*mix(pal(4,wp.xz)*.78,pal(3,wp.xz)*1.02,l);
  vec3 lp=vec3(-.62,.8,.06)-wp; float ld=length(lp); float lm=mix(uLamp.x,uLamp.y,wv(wp.xz));
  c+=base*vec3(1.,.62,.24)*lm*2.4/(1.+ld*ld*.42)*(.5+.5*max(dot(n,lp/ld),0.));
  if(above<.5){ float d=max(-wp.y,0.); c+=base*pal(3,wp.xz)*caustic(wp.xz*.9)*l*.55*exp(-d*.5); c=mix(c,mix(pal(0,wp.xz),pal(1,wp.xz),.45),1.-exp(-d*.34)); }
  return c; }
`;

// ---- 颜料笔触材质
const FRAG = /* glsl */`
precision highp float; varying vec2 vQ; varying vec3 vC; varying float vA; varying float vSd;
void main(){ float r=dot(vQ,vQ); float e=1.-.28*fract(vSd*17.); if(r>e) discard;
  if(fract(vSd*91.7)>vA) discard;
  gl_FragColor=vec4(vC*(.96+.08*vQ.y),1.); }`;
function splatMesh(S, vert, uniforms, order) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [k, n] of [['aA', 4], ['aNor', 3], ['aCol', 3], ['aSize', 2], ['aDir', 3]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(S.d[k]), n));
  g.setAttribute('aSd', new THREE.InstancedBufferAttribute(Float32Array.from({ length: S.n }, Math.random), 1));
  g.instanceCount = S.n;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...uniforms }, vertexShader: vert, fragmentShader: FRAG, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.renderOrder = order; return m;
}
const EMIT = /* glsl */`
attribute vec4 aA; attribute vec3 aNor,aCol,aDir; attribute vec2 aSize; attribute float aSd;
varying vec2 vQ; varying vec3 vC; varying float vA; varying float vSd; uniform float uMir;
void emit(vec3 wp,vec3 n,vec3 dir,vec2 size,vec3 col,float alpha){
  vQ=position.xy; vSd=aSd; vA=alpha;
  vec3 c0=wp; if(uMir>.5){ wp.y=-wp.y; n.y=-n.y; dir.y=-dir.y; }
  vec3 V=normalize(uCam-wp); vec3 f=normalize(mix(n,V,.45)); vec3 a=normalize(dir-f*dot(dir,f)+1e-4); vec3 b=cross(f,a);
  vec3 p=wp+a*position.x*size.x+b*position.y*size.y;
  if(uMir>.5){ // 倒影：画在水面上，带水波扭动
    float depth=-p.y; p.x+=sin(p.y*5.+uT*2.2)*.05*min(depth,2.); vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);
    vec3 d=p-uCam; vec3 s=uCam+d*(uCam.y/max(uCam.y-p.y,.01))*.998; vec4 sc=projectionMatrix*viewMatrix*vec4(s,1.); clip.z=sc.z/sc.w*clip.w;
    col=mix(shade(col,vec3(n.x,-n.y,n.z),c0,aSd,1.),pal(1,c0.xz),.45); vC=col; vA=.5*smoothstep(0.02,.1,c0.y)*exp(-c0.y*.1); if(c0.y<0.02||p.y>0.) clip=vec4(2.,2.,2.,1.); gl_Position=clip; return; }
  vC=shade(col,n,wp,aSd,step(0.,wp.y)); vC=mix(vC,pal(1,wp.xz),(1.-alpha)*.55); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }
`;
const KOI_V = COMMON + EMIT + /* glsl */`
uniform vec3 uSpine[${NSP}]; uniform float uPh,uFlap;
vec3 sp(float s){ float f=clamp(s/${TRAIL.toFixed(2)},0.,.9999)*${(NSP - 1).toFixed(1)}; int i=int(f); return mix(uSpine[i],uSpine[min(i+1,${NSP - 1})],fract(f)); }
void main(){
  float s=aA.x, k=aA.w; float tail=smoothstep(.35,1.35,s);
  vec3 c=sp(s), t=normalize(sp(max(s-.035,0.))-sp(s+.035)+1e-5);
  vec3 up=vec3(0.,1.,0.); vec3 r=normalize(cross(t,up)+vec3(1e-4,0.,0.)); vec3 u=normalize(cross(r,t));
  float lat=aA.y, ver=aA.z; float L=${KL.toFixed(1)};
  float sway=sin(uPh-s*6.2)*(.012+tail*.15);
  if(k>.5&&k<1.5){ float q=s-.9; ver+=sin(uPh*.9-s*9.+lat*9.)*.05*smoothstep(0.,.4,q); lat+=sin(uPh*.7-s*7.)*.03*q; lat*=1.+.16*sin(uPh*.5); }
  if(k>1.5&&k<2.5){ float o=abs(lat)-.1; float fl=sin(uPh*.55+s*3.)*.5+.5; ver+=o*(-.25+fl*.75)*uFlap+sin(s*24.-uT*3.+o*20.)*.012*smoothstep(.05,.2,o); s+=o*(.25-fl*.3); c=sp(s); }
  if(k>2.5){ lat+=sin(s*16.-uT*2.6)*.018*smoothstep(0.,.1,ver-.1); }
  vec3 wp=c+(r*(lat+sway)+u*ver)*L;
  vec3 n=normalize(t*-aNor.x+r*aNor.y+u*aNor.z); vec3 d=normalize(-t*aDir.x+r*aDir.y+u*aDir.z);
  float a=k<.5?1.:(k<1.5?mix(1.,.5,smoothstep(1.,1.45,aA.x)):.8);
  emit(wp,n,d,aSize,aCol,a); }`;
const GIRL_V = COMMON + EMIT + /* glsl */`
uniform float uArm;
void main(){ vec3 p=aA.xyz; float k=aA.w; float br=sin(uT*1.7)*.012;
  if(k<1.5&&k>.5){ float q=smoothstep(1.2,.5,p.y); p.x+=sin(uT*1.6+p.z*4.+p.y*2.)*.07*q; p.z+=cos(uT*1.3+p.x*5.)*.05*q; }
  if(k>1.5&&k<2.5){ vec2 o=vec2(.17,1.55); float a=sin(uT*1.1)*.06+uArm; vec2 q=p.xy-o; p.xy=o+mat2(cos(a),-sin(a),sin(a),cos(a))*q; }
  if(k>2.5&&k<3.5){ float q=smoothstep(1.95,1.6,p.y); p.x+=sin(uT*1.6+p.y*3.)*.03*q; }
  if(k>3.5){ vec2 o=vec2(-.52,1.12); float a=sin(uT*1.4)*.12; vec2 q=p.xy-o; p.xy=o+mat2(cos(a),-sin(a),sin(a),cos(a))*q; }
  if(p.y>.7&&k<3.5) p.y+=br; vec3 col=aCol; if(k>3.5&&aCol.r>.75&&aCol.g>.5) col*=1.+1.2*mix(uLamp.x,uLamp.y,wv(vec2(0.)));
  emit(p,normalize(aNor),normalize(aDir),aSize*vec2(.55,.62),col,1.); }`;
const koiU = [0, 1].map(i => ({ uSpine: i ? U.uSp1 : U.uSp0, uPh: { value: i * 2 }, uFlap: { value: 1 } }));
const koiS = [buildKoi(0, 3.7), buildKoi(1, 11.3)];
koiS.forEach((S, i) => { scene.add(splatMesh(S, KOI_V, { ...koiU[i], uMir: { value: 0 } }, 1)); scene.add(splatMesh(S, KOI_V, { ...koiU[i], uMir: { value: 1 } }, 2)); });
const girlS = buildGirl(), uArm = { value: 0 };
scene.add(splatMesh(girlS, GIRL_V, { uArm, uMir: { value: 0 } }, 4)); scene.add(splatMesh(girlS, GIRL_V, { uArm, uMir: { value: 1 } }, 3));

// ---- 水底（含鱼影）
const planeG = new THREE.PlaneGeometry(1600, 1600).rotateX(-Math.PI / 2);
const bed = new THREE.Mesh(planeG, new THREE.ShaderMaterial({
  uniforms: U, vertexShader: `varying vec3 vW; void main(){ vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }`,
  fragmentShader: /* glsl */`precision highp float; varying vec3 vW; ${COMMON} uniform vec3 uSp0[${NSP}],uSp1[${NSP}];
  float sh(vec3 s[${NSP}],vec2 p){ float m=1.; for(int i=0;i<34;i+=2){ float q=float(i)/${(NSP - 1).toFixed(1)}*${TRAIL.toFixed(2)}; float w=1.5*pow(min(q/.3+.12,1.),.5)*(1.-.7*smoothstep(.3,1.,q)); vec2 o=s[i].xz-vec2(1.,-.6)*(1.2+s[i].y*.5); m=min(m,smoothstep(.35,2.1,length(p-o)/w)); } return m; }
  void main(){ vec2 p=vW.xz; vec2 st=vec2(p.x*.9+p.y*.35,p.y*2.6-p.x*.5);
    float n=fbm(p*.13+uT*.015), b=vn(st*2.2+uT*.12)*.6+vn(st*6.)*.4;
    float g=smoothstep(.25,.8,n+(b-.5)*.28+p.y*-.012);
    vec3 c=mix(pal(0,p),pal(1,p),g);
    c+=pal(2,p)*caustic(p*.55)*.10*(.4+g);
    float s=min(sh(uSp0,p),sh(uSp1,p)); s=min(1.,s+(b-.5)*.25); c=mix(c*vec3(.45,.5,.66),c,clamp(s,0.,1.));
    c=mix(c,pal(0,p)*.8,smoothstep(16.,48.,length(p)));
    gl_FragColor=vec4(c,1.); }`,
})); bed.position.y = -3.4; scene.add(bed);

// ---- 水面：涟漪、天光、星星、灯影
const surf = new THREE.Mesh(planeG, new THREE.ShaderMaterial({
  uniforms: U, transparent: true, depthWrite: false, vertexShader: bed.material.vertexShader,
  fragmentShader: /* glsl */`precision highp float; varying vec3 vW; ${COMMON} uniform vec4 uRip[${NR}];
  void main(){ vec2 p=vW.xz; vec2 g=vec2(0.); float ring=0.;
    for(int i=0;i<${NR};i++){ vec4 r=uRip[i]; float a=uT-r.z; if(a<0.||a>6.) continue; vec2 d=p-r.xy; float l=length(d)+1e-3; float f=l-a*1.9; float w=.5+a*.12; float e=exp(-f*f/(w*w))*r.w*exp(-a*.75)*smoothstep(0.,.25,a+.1); float s=sin(f*6.5); g+=d/l*e*s; ring+=e*smoothstep(.55,.95,s); }
    float n1=vn(vec2(p.x*1.1+uT*.3,p.y*3.6-uT*.2)), n2=vn(vec2(p.x*2.6-uT*.25,p.y*7.+uT*.4));
    vec3 V=normalize(uCam-vW); vec3 N=normalize(vec3(g.x*1.4+(n1-.5)*.22,1.,g.y*1.4+(n2-.5)*.22));
    vec3 sd=normalize(mix(uSA,uSB,wv(p))); float sp=pow(max(dot(reflect(-sd,N),V),0.),60.);
    float fr=pow(1.-max(dot(N,V),0.),3.);
    vec3 sky=pal(2,p); float nt=mix(uNight.x,uNight.y,wv(p));
    vec3 c=sky; float a=fr*.75+smoothstep(.62,.9,n1*.55+n2*.5)*.10;
    a+=clamp(ring,0.,1.)*.62; c=mix(c,pal(3,p),clamp(ring+sp,0.,1.)*.7); a+=sp*.5;
    vec2 cell=floor(p*9.); float tw=h21(cell); float gl=step(.9945-.002*nt,tw)*(.5+.5*sin(uT*(1.5+tw*40.-39.)*3.+tw*900.)); a+=gl*.85; c=mix(c,vec3(1.,.98,.9),gl);
    if(nt>.01){ vec2 sc=floor((p+g*.8)*6.5); float s2=h21(sc+7.); float st=step(.986,s2)*(.45+.55*sin(uT*1.4+s2*700.)); float mw=smoothstep(.45,.75,fbm(p*.16+vec2(3.,1.)+p.yx*.05)); st+=step(.955,h21(sc+31.))*mw*.55; a+=(st*.9+mw*.10)*nt; c=mix(c,vec3(.86,.92,1.),clamp(st,0.,1.)*nt); }
    float lm=mix(uLamp.x,uLamp.y,wv(p)); vec2 q=p-vec2(-.62,.55)+g*.35; q.y*=.42; float ld=length(q*vec2(1.5,1.)); float lg=lm*(exp(-ld*ld*1.1)*.30*(.35+1.1*n2)+.10/(1.+ld*ld*.9)); c=mix(c,vec3(1.,.68,.3),clamp(lg*2.2,0.,1.)); a+=lg;
    float wr=1.-smoothstep(0.,.55,abs(length(p)+(vn(p*1.6)-.5)*1.6-uWave)); wr*=step(uWave,40.); a+=wr*.75; c=mix(c,vec3(1.),wr*.7);
    a*=1.-smoothstep(22.,50.,length(p))*.75; gl_FragColor=vec4(c,clamp(a,0.,.95)); }`,
})); surf.renderOrder = 2.5; scene.add(surf);

// ---- 水珠与漂浮的花瓣/萤火
const ND = 1400, dP = new Float32Array(ND * 3), dC = new Float32Array(ND * 3), dS = new Float32Array(ND), dV = [], R = rng(99); let dI = 0;
for (let i = 0; i < ND; i++) dV.push({ life: 0, x: 0, y: 0, z: 0 });
const NF = 64, fl = Array.from({ length: NF }, () => ({ x: (R() - .5) * 34, z: (R() - .5) * 26, s: R(), r: R() * 6 }));
const pG = new THREE.BufferGeometry(); const tot = ND + NF;
const aP = new THREE.BufferAttribute(new Float32Array(tot * 3), 3), aC = new THREE.BufferAttribute(new Float32Array(tot * 4), 4), aS = new THREE.BufferAttribute(new Float32Array(tot), 1);
pG.setAttribute('position', aP); pG.setAttribute('aC', aC); pG.setAttribute('aS', aS);
const uPx = { value: 3 };
const pts = new THREE.Points(pG, new THREE.ShaderMaterial({ uniforms: { ...U, uPx }, transparent: true, depthWrite: false, vertexShader: `attribute vec4 aC; attribute float aS; varying vec4 v; uniform float uPx; void main(){ v=aC; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_PointSize=max(1.,aS*uPx/gl_Position.w); }`, fragmentShader: `varying vec4 v; void main(){ gl_FragColor=v; }` }));
pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
function drop(x, y, z, vx, vy, vz, life) { const d = dV[dI++ % ND]; d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = vy; d.vz = vz; d.life = life; d.s = .5 + Math.random(); }
let rI = 0; const ripple = (x, z, a) => { U.uRip.value[rI++ % NR].set(x, z, U.uT.value, a); };

// ---- 鲤鱼行为：沿身后轨迹拖出身体
class Koi {
  constructor(i) { this.i = i; this.a = i * Math.PI; this.p = new THREE.Vector3(Math.cos(this.a) * 5, -1, Math.sin(this.a) * 5); this.h = this.a + Math.PI / 2; this.trail = []; this.mode = 'swim'; this.spd = 2.3; this.cross = false; this.vy = 0;
    for (let k = 0; k < 260; k++) { const b = this.a - k * .0135; this.trail.push(new THREE.Vector3(Math.cos(b) * 5, -1, Math.sin(b) * 5)); } }
  leap() { if (this.mode === 'swim') { this.mode = 'aim'; this.t = 0; } }
  step(dt, T) {
    const p = this.p; let tx, tz, turn = .85, spd = 2.3 + Math.sin(T * .4 + this.i * 2) * .35, ty = -1.0 + Math.sin(T * .37 + this.i * 2.4) * .42;
    if (this.mode === 'leap') {
      this.t += dt; const u = this.t / this.D;
      if (u >= 1) { this.mode = 'swim'; this.h = Math.atan2(this.q1.z - this.q0.z, this.q1.x - this.q0.x); this.spd = 6.5; this.vy = -4.2; }
      else { p.lerpVectors(this.q0, this.q1, u); p.y = lerp(this.q0.y, -2, u) + 4 * u * (1 - u) * 7.2; }
    }
    if (this.mode !== 'leap') {
      const ang = Math.atan2(p.z, p.x), rad = Math.hypot(p.x, p.z);
      if (this.mode === 'aim') { this.t += dt; ty = -2.3; turn = 2.6; spd = 4.6; tx = tz = 0; if (this.t < .5) { tx = Math.cos(ang) * 8; tz = Math.sin(ang) * 8; }
        const al = Math.cos(Math.atan2(-p.z, -p.x) - this.h); if (this.t > .5 && al > .95 && rad > 3.6 || this.t > 2.6) { this.mode = 'leap'; this.t = 0; this.D = 2.05; this.q0 = p.clone(); const m = Math.max(rad, 4.2); this.q1 = new THREE.Vector3(-p.x / rad * m * 1.08, -2, -p.z / rad * m * 1.08); } }
      else { const R0 = 4.9 + Math.sin(T * .23 + this.i * 3) * .5, aa = ang + .55; tx = Math.cos(aa) * R0; tz = Math.sin(aa) * R0; if (rad > 8) turn = 1.6; }
      let dh = Math.atan2(tz - p.z, tx - p.x) - this.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); this.h += clamp(dh * 2.2, -turn, turn) * dt;
      this.spd = damp(this.spd, spd, 1.1, dt); this.vy = damp(this.vy, (ty - p.y) * 1.6, 2.5, dt);
      p.x += Math.cos(this.h) * this.spd * dt; p.z += Math.sin(this.h) * this.spd * dt; p.y = Math.max(p.y + this.vy * dt, -3.2);
    }
    const sp = this.trail[0].distanceTo(p); if (sp > .06) this.trail.unshift(p.clone()); if (this.trail.length > 420) this.trail.length = 420;
    // 按等弧长重采样成脊柱
    const S = (this.i ? U.uSp1 : U.uSp0).value, seg = KL * TRAIL / (NSP - 1); let k = 0, acc = 0, prev = p; S[0].copy(p); let idx = 1, want = seg;
    while (idx < NSP && k < this.trail.length) { const q = this.trail[k], d = prev.distanceTo(q); if (acc + d >= want && d > 1e-6) { S[idx++].lerpVectors(prev, q, (want - acc) / d); want += seg; } else { acc += d; prev = q; k++; } }
    for (; idx < NSP; idx++) S[idx].copy(S[idx - 1]);
    const v = this.mode === 'leap' ? 6 : this.spd; koiU[this.i].uPh.value += dt * (1.1 + v * .85); koiU[this.i].uFlap.value = damp(koiU[this.i].uFlap.value, this.mode === 'leap' ? 2 : 1, 3, dt);
    // 身体穿过水面处溅起水花
    for (let j = 1; j < 30; j++) if ((S[j].y > 0) !== (S[j - 1].y > 0)) { const c = S[j], first = j < 4; const n = first ? 16 : 5;
      for (let m = 0; m < n; m++) { const a = Math.random() * 6.28, v = first ? 2.4 : 1.2, o = .7; drop(c.x + Math.cos(a) * o, .05, c.z + Math.sin(a) * o, Math.cos(a) * v * Math.random(), (first ? 5.5 : 2.8) * (.35 + Math.random()), Math.sin(a) * v * Math.random(), 1.8); }
      if (Math.random() < (first ? .5 : .12)) ripple(c.x, c.z, first ? 1.5 : .8); if (first) shake = Math.max(shake, .35); }
    if (this.mode === 'leap') for (let m = 0; m < 3; m++) { const c = S[2 + Math.random() * 26 | 0]; if (c.y > .5) drop(c.x + (Math.random() - .5), c.y - .6, c.z + (Math.random() - .5), 0, -.5, 0, 1.6); }
    if (this.mode === 'swim' && p.y > -.95 && Math.random() < dt * .7) ripple(p.x, p.z, .35);
  }
}
const kois = [new Koi(0), new Koi(1)]; let shake = 0, nextKoi = 0, lastAct = 0;
function doLeap() { if (kois.some(k => k.mode !== 'swim')) return; kois[nextKoi].leap(); nextKoi ^= 1; lastAct = U.uT.value; }

// ---- 时辰切换：新的天色从女孩脚下像涟漪一样荡开
let cur = 1, waving = false, wT = 0; const nav = document.getElementById('times'), poem = document.getElementById('poem');
function setTime(i) {
  i = (i + 4) % 4; if (i === cur || waving) return; const A = TIMES[cur], B = TIMES[i];
  U.uPA.value = A.v; U.uPB.value = B.v; U.uSA.value = A.s; U.uSB.value = B.s; U.uLamp.value.set(A.lamp, B.lamp); U.uNight.value.set(+(cur === 3), +(i === 3));
  cur = i; waving = true; wT = 0; U.uWave.value = 0; ripple(0, 0, 1.6); say(); [...nav.children].forEach((b, k) => b.classList.toggle('on', k === i));
}
function say() { poem.classList.remove('on'); setTimeout(() => { poem.innerHTML = TIMES[cur].t.replace('\n', '<br>'); poem.classList.add('on'); }, 800); }
const ICON = ['0001000001000100000000000011100011111110000000001111111', '0001000010001000011100101111100011100010001000001000000', '0000000000000000011100011111011111111000000011111110000', '0011100011000011000001100000110000001100000011100000000'];
TIMES.forEach((t, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', t.n); b.title = t.n; const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d');
  x.font = '900 12px HanSerif'; x.fillStyle = '#fff'; b.append(c); b.onclick = e => { e.stopPropagation(); setTime(i); }; b.classList.toggle('on', i === cur); nav.append(b); });
onStep(d => setTime(cur + d), 1600);
document.fonts.load('900 64px HanSerif', '鲤梦晨昼暮夜').then(() => { // 把汉字压成像素字
  const px = (c, txt, size, w, h, yy) => { c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.font = `900 ${size}px HanSerif`; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = '#fff'; [...txt].forEach((ch, i) => x.fillText(ch, w / 2, yy + i * size)); const d = x.getImageData(0, 0, w, h); for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 105 ? 255 : 0; x.putImageData(d, 0, 0); };
  px(document.getElementById('title'), '鲤梦', 40, 42, 82, 21); [...nav.children].forEach((b, i) => px(b.firstChild, TIMES[i].n, 18, 18, 18, 9));
});

// ---- 输出：像素放大 + 抖动减色
let rt; const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: { t: { value: null }, uR: { value: new THREE.Vector2() }, uO: { value: new THREE.Vector2() }, uC: { value: 1 }, uF: { value: 0 } }, depthTest: false,
  vertexShader: `void main(){ gl_Position=vec4(position.xy,0.,1.); }`,
  fragmentShader: /* glsl */`precision highp float; uniform sampler2D t; uniform vec2 uR,uO; uniform float uC,uF;
  float B(vec2 p){ p=mod(p,4.); float v=0.; vec2 a=mod(p,2.), b=floor(p/2.); v=(a.x*2.+a.y*3.-a.x*a.y*4.)*4.+(b.x*2.+b.y*3.-b.x*b.y*4.); return (v+.5)/16.-.5; }
  void main(){ vec2 uv=gl_FragCoord.xy/uO; vec2 g=uR/uC; vec2 cell=floor(uv*g); vec2 q=(cell+.5)/g; vec3 c=texture2D(t,q).rgb;
    vec3 gl=vec3(0.); for(int i=0;i<12;i++){ float a=float(i)*2.4; vec2 o=vec2(cos(a),sin(a))*sqrt(float(i)+.5)*3.2/uR; vec3 s=texture2D(t,q+o).rgb; gl+=max(s-.72,0.); } c+=gl/12.*.9;
    vec2 v=uv-.5; c*=1.-dot(v,v)*.55; c=(c-.5)*1.07+.5; float L=dot(c,vec3(.3,.59,.11)); c=mix(vec3(L),c,1.12);
    c=floor(c*26.+B(cell)*.9+.5)/26.; gl_FragColor=vec4(c*uF,1.); }`,
})); const ps = new THREE.Scene(); ps.add(post); const pc = new THREE.Camera(); post.frustumCulled = false;
function resize() {
  const d = Math.min(devicePixelRatio, 2), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); renderer.setSize(w, h, false);
  const rows = clamp(Math.round(innerHeight / 2.4), 280, 460), cols = Math.round(rows * innerWidth / innerHeight); rt?.dispose(); rt = new THREE.WebGLRenderTarget(cols, rows, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  post.material.uniforms.t.value = rt.texture; post.material.uniforms.uR.value.set(cols, rows); post.material.uniforms.uO.value.set(w, h); cam.aspect = innerWidth / innerHeight; uPx.value = rows * 1.6;
}
addEventListener('resize', resize); resize();

// ---- 交互
let az = 0, el = 0, taz = 0, tel = 0, moved = 0, px0, py0; const ray = new THREE.Raycaster(), wpl = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(); let lastRip = 0;
const at = e => { ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), cam); return ray.ray.intersectPlane(wpl, hit); };
canvas.addEventListener('pointerdown', e => { moved = 0; px0 = e.clientX; py0 = e.clientY; });
addEventListener('pointermove', e => { if (pointer.down && px0 !== undefined) { const dx = e.clientX - px0, dy = e.clientY - py0; moved += Math.abs(dx) + Math.abs(dy); taz = clamp(taz - dx * .003, -1.1, 1.1); tel = clamp(tel + dy * .002, -.45, .3); px0 = e.clientX; py0 = e.clientY; }
  else if (performance.now() - lastRip > 140 && e.target === canvas && at(e)) { lastRip = performance.now(); ripple(hit.x, hit.z, .4); } });
canvas.addEventListener('pointerup', e => { if (moved < 8) { if (at(e)) { ripple(hit.x, hit.z, 1.5); for (let i = 0; i < 24; i++) { const a = Math.random() * 6.28; drop(hit.x, .05, hit.z, Math.cos(a) * 1.4 * Math.random(), 2 + Math.random() * 3, Math.sin(a) * 1.4 * Math.random(), 1.5); } } doLeap(); } px0 = undefined; });

const look = new THREE.Vector3(0, .6, -.2); let low = 0, started = false;
loop((T, dt) => {
  U.uT.value = T; if (!started) { started = true; document.body.classList.add('in'); say(); }
  if (waving) { wT += dt; U.uWave.value = Math.pow(wT, 1.7) * 5; if (U.uWave.value > 46) { waving = false; U.uWave.value = 99; } }
  kois.forEach(k => k.step(dt, T)); if (T - lastAct > (lastAct ? 15 : 6)) doLeap();
  if (Math.random() < dt * 1.1) ripple((Math.random() - .5) * .3, 0, .7);
  const lk = kois.some(k => k.mode === 'leap' || k.mode === 'aim'); low = damp(low, lk ? 1 : 0, lk ? 2.2 : .8, dt); uArm.value = damp(uArm.value, lk ? -.1 : .12, 2, dt);
  az = damp(az, taz + pointer.sx * .12 + Math.sin(T * .09) * .14, 3, dt); el = damp(el, tel, 3, dt);
  const port = clamp(1.18 / cam.aspect, 1, 1.8), e = clamp(.98 + el + pointer.sy * .04 - low * .46, .2, 1.4), d = (22 - low * 1.5) * port + (1 - easeO(clamp(T / 4))) * 16;
  shake = damp(shake, 0, 4, dt); const sx = Math.sin(T * 61) * shake * .3, sy = Math.cos(T * 53) * shake * .3;
  look.y = lerp(.4, 2.0, low); cam.position.set(Math.sin(az) * Math.cos(e) * d + sx, Math.sin(e) * d + sy, Math.cos(az) * Math.cos(e) * d); cam.lookAt(look); cam.updateProjectionMatrix(); U.uCam.value.copy(cam.position);
  const night = cur === 3, dusk = cur >= 2; let k = 0; const P = aP.array, C = aC.array, Z = aS.array, sc = TIMES[cur].v[2];
  for (const q of dV) { if (q.life > 0) { q.life -= dt; q.vy -= 9.5 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0 && q.vy < 0) { q.life = 0; if (Math.random() < .05) ripple(q.x, q.z, .3); } } P[k * 3] = q.x; P[k * 3 + 1] = q.life > 0 ? q.y : -50; P[k * 3 + 2] = q.z; C[k * 4] = lerp(sc.x, 1, .6); C[k * 4 + 1] = lerp(sc.y, 1, .6); C[k * 4 + 2] = lerp(sc.z, 1, .6); C[k * 4 + 3] = .9; Z[k] = .16 * (q.s || 1); k++; }
  for (const f of fl) { const gl = dusk && f.s > .35; const x = ((f.x + T * (.16 + f.s * .12) + 60) % 34) - 17, z = f.z + Math.sin(T * .2 + f.r) * .8; P[k * 3] = x; P[k * 3 + 1] = gl ? .7 + f.s * 2.4 + Math.sin(T * 1.1 + f.r * 3) * .5 : .03; P[k * 3 + 2] = z; if (gl) { const a = .5 + .5 * Math.sin(T * 2 + f.r * 5); C.set([1, .86, .45, a], k * 4); } else C.set([1, .72 + f.s * .2, .76 + f.s * .1, night ? .5 : .95], k * 4); Z[k] = gl ? .16 : .13; k++; }
  aP.needsUpdate = aC.needsUpdate = aS.needsUpdate = true;
  const bg = TIMES[cur].v[0]; renderer.setClearColor(new THREE.Color(bg.x * .8, bg.y * .8, bg.z * .8), 1); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
  const steps = [26, 18, 12, 8, 5, 3, 2, 1]; post.material.uniforms.uC.value = steps[Math.min(7, Math.floor(T / .34))]; post.material.uniforms.uF.value = smooth(0, .5, T);
  renderer.render(ps, pc);
});
window.__app = { setTime, doLeap, kois };
