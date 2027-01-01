// Le vieux port d'Adria : géométrie, matières, collisions, ciel et eau réfléchissante.
// x = est, z = sud. On avance vers le nord (-z). Tout le décor est au-dessus de y = 0.
import * as THREE from 'three';
import { TEX } from './textures.js';

export const SUN = new THREE.Vector3(0.5, 0.36, -0.79).normalize();
export const FOG = new THREE.Color(0.40, 0.365, 0.325);
export const boxes = [];           // collisions {x0,x1,y0,y1,z0,z1}
// chaque carte garde ses collisions, sa grille et ses limites ; useMap active l'une d'elles
export const map = { id: 'adria', lvl: () => 0 };
export function useMap(m) { boxes.length = 0; for (const b of m.boxes) boxes.push(b); roofs.length = 0; for (const r of m.roofs || []) roofs.push(r); Object.assign(map, m); [GX, GZ, GW, GH] = m.nav; const n = GW * GH; grid = new Uint8Array(n); G = new Float32Array(n); from = new Int32Array(n); mark = new Int32Array(n); run = 0; bakeNav(); }
export const P = {                 // points clés de la partie
  start: [0, 57], jammer: [-8.6, -62.5], checkpoint: [-15, -36], key: [-77.2, -45.4],
  car: [3.4, -9], shutter: [-48, -36],
};

let seed = 7;
export const rnd = (a = 1, b) => { seed = (seed * 16807) % 2147483647; const r = seed / 2147483647; return b === undefined ? r * a : a + r * (b - a); };

// ---------- petites fabriques ----------
export function rbox(w, h, d, r = 0.04, s = 3) { // boîte aux arêtes arrondies
  const g = new THREE.BoxGeometry(w, h, d, s, s, s), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3();
  r = Math.min(r, w / 2, h / 2, d / 2);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // resserre les sommets vers les arêtes
    for (const [k, L] of [['x', w], ['y', h], ['z', d]]) { const q = Math.abs(v[k]) / (L / 2); if (q < 0.99) v[k] = Math.sign(v[k]) * (L / 2 - r) * (q > 0.01 ? 1 : 0); }
    c.set(THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c); if (v.lengthSq() > 1e-9) { v.normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r); }
    v.add(c); p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
export function merge(list) { // [{g, m, c}] -> une seule géométrie colorée
  let n = 0; const parts = list.map(o => { const g = o.g.index ? o.g.toNonIndexed() : o.g.clone(); if (o.m) g.applyMatrix4(o.m); n += g.attributes.position.count; return [g, o.c]; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3); let k = 0; const c = new THREE.Color();
  for (const [g, color] of parts) {
    const m = g.attributes.position.count; pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, k * 2);
    c.set(color ?? 0xffffff); for (let i = 0; i < m; i++) { col[(k + i) * 3] = c.r; col[(k + i) * 3 + 1] = c.g; col[(k + i) * 3 + 2] = c.b; } k += m;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
export { M4 };
function uvBox(w, h, d, s) { // UV en mètres
  const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; u.setXY(k, u.getX(k) * dims[f][0] / s, u.getY(k) * dims[f][1] / s); }
  return g;
}
export function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
const load = u => new Promise(ok => new THREE.TextureLoader().load(u, t => { t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; ok(t); }));

const NOISE = `
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;

// ---------- ciel calculé une fois dans une texture panoramique ----------
export function makeSky(renderer, scene, clear = 0) {
  const rt = new THREE.WebGLRenderTarget(2048, 1024, { type: THREE.HalfFloatType });
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { sun: { value: SUN.clone() }, fog: { value: FOG }, clr: { value: clear } },
    vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform vec3 sun,fog;uniform float clr;${NOISE}
    void main(){float th=(1.-u.y)*3.14159265,ph=(u.x-.5)*6.2831853;vec3 d=vec3(cos(ph)*sin(th),cos(th),sin(ph)*sin(th));
    float h=max(d.y,0.),s=max(dot(d,sun),0.);
    vec3 c=mix(vec3(.70,.63,.53),vec3(.14,.24,.42),pow(h,.45)); /* voile chaud à l'horizon, bleu plus profond au zénith */
    c+=vec3(1.,.74,.42)*(pow(s,3.)*.12+pow(s,7.)*.42+pow(s,48.)*.9); /* halo large autour du soleil */
    vec2 q=d.xz/(h+.16);float n=fbm(q*.9+3.)+.35*fbm(q*3.1)-.17;float cl=smoothstep(.44,.70,n);
    float edge=smoothstep(.40,.52,n)*(1.-smoothstep(.52,.72,n));
    vec3 cc=mix(vec3(.56,.56,.58),vec3(.20,.22,.27),smoothstep(.5,.85,n)); /* sommets éclairés, bases froides */cc+=vec3(1.,.8,.55)*(edge*(.12+pow(s,5.)*1.5)+pow(s,12.)*.30);
    c=mix(c,cc,cl*.88*smoothstep(.0,.16,h));
    c+=vec3(1.,.86,.62)*pow(s,900.)*22.*(1.-cl*.8);
    { float ci=fbm(vec2(q.x*.32,q.y*1.7)*.6+7.3); c=mix(c,vec3(.95,.93,.9)+vec3(1.,.8,.55)*pow(s,6.)*.4,smoothstep(.56,.82,ci)*.22*smoothstep(.06,.45,h)*(1.-cl)); } /* cirrus hauts */
    if(clr>.5){ // ciel d'été toscan : bleu profond, voile chaud à l'horizon, quelques cumulus blancs
      c=mix(vec3(.80,.78,.72),vec3(.16,.36,.72),pow(h,.5));c+=vec3(1.,.82,.55)*(pow(s,6.)*.35+pow(s,64.)*1.2);
      float cw=smoothstep(.62,.80,n);vec3 wc=mix(vec3(1.,.97,.92),vec3(.62,.66,.74),smoothstep(.66,.9,n)*.7)+vec3(1.,.85,.6)*pow(s,8.)*.3;
      c=mix(c,wc,cw*.85*smoothstep(.02,.2,h));c+=vec3(1.,.9,.7)*pow(s,900.)*30.;
      { float ci=fbm(vec2(q.x*.3,q.y*1.8)*.6+11.1); c=mix(c,vec3(1.,.98,.95),smoothstep(.6,.85,ci)*.18*smoothstep(.1,.5,h)*(1.-cw)); } /* voiles de cirrus */
      c=mix(vec3(.78,.74,.66)*(1.+pow(s,4.)*.6),c,smoothstep(-.005,.10,d.y));}
    else c=mix(fog*(1.+pow(s,4.)*.75),c,smoothstep(-.005,.13,d.y));
    gl_FragColor=vec4(c,1.);}`,
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(); sc.add(q); q.frustumCulled = false;
  renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(null);
  rt.texture.mapping = THREE.EquirectangularReflectionMapping;
  if (!scene) { const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(rt.texture).texture; pm.dispose(); return { tex: rt.texture, env }; }
  const dome = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { t: { value: rt.texture } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;uniform sampler2D t;void main(){vec3 n=normalize(d);vec2 u=vec2(atan(n.z,n.x)/6.2831853+.5,1.-acos(clamp(n.y,-1.,1.))/3.14159265);gl_FragColor=vec4(textureLod(t,u,0.).rgb,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromEquirectangular(rt.texture).texture; pm.dispose();
  return { dome, env, tex: rt.texture };
}

// ---------- sol : pavés mouillés, flaques et bassin du port ----------
export function makeGround(renderer, scene, cob) {
  const rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const asph = new THREE.TextureLoader().load('img/asphalte.jpg'); asph.wrapS = asph.wrapT = THREE.RepeatWrapping; asph.colorSpace = THREE.SRGBColorSpace; asph.anisotropy = 8;
  const herb = new THREE.TextureLoader().load('img/herbe.jpg'); herb.wrapS = herb.wrapT = THREE.RepeatWrapping; herb.colorSpace = THREE.SRGBColorSpace; herb.anisotropy = 8;
  cob = new THREE.TextureLoader().load('img/paves.jpg'); cob.wrapS = cob.wrapT = THREE.RepeatWrapping; cob.colorSpace = THREE.SRGBColorSpace; cob.anisotropy = 8;
  const trot = new THREE.TextureLoader().load('img/trottoir.jpg'); trot.wrapS = trot.wrapT = THREE.RepeatWrapping; trot.colorSpace = THREE.SRGBColorSpace; trot.anisotropy = 8;
  const pvc = new THREE.TextureLoader().load('img/ph_pave_c.jpg'), pvn = new THREE.TextureLoader().load('img/ph_pave_n.jpg'); for (const t of [pvc, pvn]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } pvc.colorSpace = THREE.SRGBColorSpace;
  const U = { cine: { value: 0 }, gI: { value: 1.45 }, pvc: { value: pvc }, pvn: { value: pvn }, herb: { value: herb }, trot: { value: trot }, asph: { value: asph }, refl: { value: rt.texture }, texM: { value: new THREE.Matrix4() }, time: { value: 0 }, town: { value: 0 }, rs: { value: Array.from({ length: 8 }, () => new THREE.Vector4(1e4, 1e4, 1e4, 1e4)) }, rw: { value: new Array(8).fill(0) }, gzr: { value: Array.from({ length: 4 }, () => new THREE.Vector4(1e4, 1e4, 0, 0)) }, cwz: { value: new THREE.Vector4(1e4, 1e4, 1e4, 1e4) }, wt: { value: [new THREE.Vector4(207, 0, 192.55, 400), ...Array.from({ length: 7 }, () => new THREE.Vector4(1e4, 1e4, 0, 0))] }, dry: { value: 0 }, pv0: { value: new THREE.Vector3(.34, .27, .185) }, pv1: { value: new THREE.Vector3(.46, .385, .28) } };
  const mat = new THREE.MeshStandardMaterial({ map: cob, roughness: 0.92, metalness: 0, envMapIntensity: 0.1 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 texM;varying vec4 vM;varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;vM=texM*vec4(vW,1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D refl,asph,trot,herb,pvc,pvn;uniform float time,town,dry,gI,cine;uniform vec4 rs[8],gzr[4],wt[8],cwz;uniform float rw[8];uniform vec3 pv0,pv1;float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,r=b-a;return length(q-r*clamp(dot(q,r)/dot(r,r),0.,1.));}varying vec4 vM;varying vec3 vW;${NOISE}
      float pud,har;vec2 wn;`)
      .replace('#include <map_fragment>', `
      vec2 w=vW.xz;har=0.;for(int i=0;i<8;i++){vec2 qq=abs(w-wt[i].xy)-wt[i].zw;har=max(har,1.-smoothstep(-.05,.05,max(qq.x,qq.y)));}
      float big=fbm(w*.13+vec2(4.2,1.7)),fine=ns(w*2.3)*.09;
      pud=smoothstep(.475,.535,big+fine-.03)*(1.-dry);
      vec2 cu=w*.6;vec2 cu2=(mat2(.0,1.,-1.,.0)*w)*.6+.37;
      vec3 ca=texture2D(map,cu).rgb,cb=texture2D(map,cu2).rgb;float mx=0.;
      vec3 alb=ca;float e=.008;
      float h0=dot(ca,vec3(.333)),hx=dot(texture2D(map,cu+vec2(e,0.)).rgb,vec3(.333)),hz=dot(texture2D(map,cu+vec2(0.,e*2.)).rgb,vec3(.333));
      vec2 stone=clamp(vec2(h0-hx,h0-hz)*3.2,-.8,.8);
      float gr=.78+.44*fbm(w*.55);alb*=gr*vec3(.80,.78,.76);
      if(dry>.5){ // sol sec : vrais pavés photo avec leur normal map, teinte qui varie par zone, joints plus sombres
        vec2 pu=w*.42;vec3 pc=texture2D(pvc,pu).rgb,pc2=texture2D(pvc,pu*.37+.31).rgb;vec3 pn=texture2D(pvn,pu).rgb*2.-1.;
        float zn=fbm(w*.045+vec2(2.3,7.1));alb=mix(pc,pc2,.25)*mix(vec3(1.07,.99,.9),vec3(.9,.93,.98),zn)*(.82+.3*fbm(w*.3));
        stone=clamp(vec2(pn.x,-pn.y)*.9,-.9,.9);
      }
      vec2 rp=vec2(ns(w*3.+vec2(time*.7,0.))-.5,ns(w*3.+vec2(7.,time*.8))-.5);
      vec2 rh=vec2(ns(w*1.1+vec2(time*.5,time*.2))-.5,ns(w*1.1+vec2(9.-time*.4,time*.5))-.5)+rp*.6;
      alb=mix(alb,alb*.42,pud);alb=mix(alb,vec3(.018,.024,.026),har);
      wn=mix(mix(stone*.55,stone*.03+rp*.035,pud),rh*.30,har);
      if(town>.5){ // Pontarlier : chaussée, dalles claires, passages piétons et massifs
        float d=1e5;for(int i=0;i<8;i++)d=min(d,seg(w,rs[i].xy,rs[i].zw)-rw[i]);
        float gn=ns(w*38.)*.5+ns(w*90.)*.5,aa=fwidth(w.x)+fwidth(w.y);
        vec2 b=w*vec2(1.6,2.6);b.x+=step(.5,fract(b.y*.5))*.5;vec2 fb=fract(b);float jt=smoothstep(0.,.045+aa,min(min(fb.x,1.-fb.x)*.62,min(fb.y,1.-fb.y)*.38));
        vec3 pave=texture2D(trot,w*.28).rgb*mix(vec3(1.),mix(pv0,pv1,.5)/.42,.25)*.78;
        vec3 road=texture2D(asph,w*.16).rgb*.42*(.85+.3*gn);
        float z=min(min(abs(w.y-cwz.x),abs(w.y-cwz.y)),min(abs(w.y-cwz.z),abs(w.y-cwz.w)));road=mix(road,vec3(.52,.5,.46)*(.6+.5*gn),step(z,1.5)*step(.5,fract(w.x*.72+.15))*step(d,3.));
        float k=smoothstep(3.35,3.4,d);vec3 t=mix(road,pave,k);t=mix(t,vec3(.27,.265,.25)*(.8+.3*gn),smoothstep(3.32,3.37,d)*(1.-smoothstep(3.72,3.77,d)));
        float gz=0.;for(int i=0;i<4;i++)gz=max(gz,step(abs(w.x-gzr[i].x),gzr[i].z)*step(abs(w.y-gzr[i].y),gzr[i].w));t=mix(t,texture2D(herb,w*.22).rgb*mix(texture2D(herb,w*.031+.5).rgb*1.6,vec3(1.),.5)*.62,gz);pud*=(1.-gz)*mix(.8,1.,1.-k)*(1.-har);
        t*=.78+.34*fbm(w*.4);alb=mix(t*.72,t*.42,pud);wn=mix(vec2(gn-.5)*.22+(jt-.5)*.03*k,rp*.04,pud);
        alb=mix(alb,vec3(.018,.024,.026),har);wn=mix(wn,rh*.30,har);
      }
      diffuseColor.rgb=alb;`)
      .replace('#include <roughnessmap_fragment>', 'float rgx=cine*(.2+.18*smoothstep(.35,.75,ns(w*1.3+7.)))*(1.-pud);float roughnessFactor=mix(mix(.92-rgx,.09,pud),.12,har);') /* pavés usés : plus lisses par endroits, le soleil rasant y accroche */
      /* chaussée à l'ombre plus lisible : seule la lumière indirecte est remontée, là où le soleil direct manque (le plein soleil ne bouge pas) */
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nfloat dlx=dot(reflectedLight.directDiffuse,vec3(.333)),ilx=dot(reflectedLight.indirectDiffuse,vec3(.333));reflectedLight.indirectDiffuse*=mix(gI*vec3(1.06,1.,.84),vec3(1.),smoothstep(.6,2.5,dlx/max(ilx,1e-4)));')
      .replace('#include <normal_fragment_maps>', 'float cN=1.+.7*cine*(1.-pud);normal=normalize((viewMatrix*vec4(normalize(vec3(wn.x*cN,1.,wn.y*cN)),0.)).xyz);')
      .replace('#include <opaque_fragment>', `
      vec3 vd=normalize(cameraPosition-vW);float cs=clamp(vd.y,0.,1.);float wet=max(pud,har);
      float dist=length(cameraPosition-vW);
      vec2 ru=vM.xy/vM.w+wn*mix(.085,.16,har)/(1.+dist*.05);
      vec3 rf=textureLod(refl,ru,mix(3.2,mix(.0,.9,har),wet)).rgb;
      float fr=mix(.01+.04*pow(1.-cs,5.),.30+.70*pow(1.-cs,2.6),wet);fr=mix(fr,.12+.88*pow(1.-cs,3.),har);
      outgoingLight=mix(outgoingLight,rf*mix(.95,.93,wet),clamp(fr,0.,.96));
      #include <opaque_fragment>`);
  };
  const g = new THREE.PlaneGeometry(700, 700); g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true; scene.add(mesh);
  const cam = new THREE.PerspectiveCamera(), t = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3();
  const bias = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  return {
    mesh, U,
    size(w, h) { rt.setSize(Math.max(64, w | 0), Math.max(64, h | 0)); },
    k: 0, far: 150, every: 2,
    render(main, time) {
      U.time.value = time; // reflets : rien à refléter sur un sol sec ; sinon une image sur deux, et seulement le décor proche
      if (U.dry && U.dry.value > .5 && !this.eau) return; if (!this.every) return; if ((this.k = (this.k + 1) % this.every) && this.done) return; this.done = 1;
      main.updateMatrixWorld(); const e = main.matrixWorld.elements;
      d.set(-e[8], -e[9], -e[10]); up.set(e[4], -e[5], e[6]);
      cam.position.set(e[12], -e[13], e[14]); t.set(e[12] + d.x, -e[13] - d.y, e[14] + d.z); cam.up.copy(up); cam.lookAt(t);
      cam.fov = main.fov; cam.aspect = main.aspect; cam.near = main.near; cam.far = Math.min(main.far, this.far); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
      U.texM.value.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      mesh.visible = false; const au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null);
      renderer.shadowMap.autoUpdate = au; mesh.visible = true;
    },
  };
}

// ---------- la ville ----------
export async function buildWorld(scene) {
  const T = {}; await Promise.all(Object.keys(TEX).map(async k => { T[k] = await load(TEX[k]); }));
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMapIntensity: .5, ...o });
  const corr = canvasTex(128, 128, (c, w, h) => { for (let x = 0; x < w; x++) { const v = 150 + 60 * Math.sin(x / w * Math.PI * 16); c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, 0, 1, h); } for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${90 + Math.random() * 40},50,25,${Math.random() * .22})`; c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 4 + Math.random() * 30); } }, true);
  const brick = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#4c443d'; c.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = -1; x < 8; x++) { const v = 70 + Math.random() * 45; c.fillStyle = `rgb(${v + 32},${v + 2},${v - 14})`; c.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); } for (let i = 0; i < 30; i++) { c.fillStyle = `rgba(10,8,8,${Math.random() * .2})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 50, 0, 7); c.fill(); } }, true);
  const MAT = {
    stone: std({ map: (() => { const t = new THREE.TextureLoader().load('img/facade.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })() }), bay: std({ map: T.bay, roughness: .8 }), bus: std({ map: T.bus, roughness: .42, envMapIntensity: .8 }), con: std({ map: T.con, roughness: .9 }),
    metal: std({ roughness: .5, metalness: .45, envMapIntensity: .9 }), corr: std({ map: corr, roughness: .6, metalness: .35 }), brick: std({ map: brick }), plain: std({}),
    glass: std({ roughness: .12, metalness: .5, envMapIntensity: 1.3 }), slab: std({ map: T.con, roughness: .55, envMapIntensity: .7 }),
    // intérieurs : abat-jour et plafonniers lumineux, plafonds clairs légèrement émissifs (aucune lumière dynamique)
    lueur: std({ emissive: 0xffd08a, emissiveIntensity: 1.4 }), plafond: std({ emissive: 0x5a5040, emissiveIntensity: 1 }),
  };
  const bag = {}; for (const k in MAT) bag[k] = [];
  const AUTOS = [], etat = { mute: 0, autos: AUTOS }, put = (mat, g, m, c) => { if (!etat.mute) bag[mat].push({ g, m, c }); }; // mute : visuel remplacé par un modèle 3D, les collisions restent
  const col = (x, y, z, w, h, d) => boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2, z0: z - d / 2, z1: z + d / 2 });
  // boîte posée : centre x,z ; base y
  const B = (mat, w, h, d, x, y, z, o = {}) => { put(mat, uvBox(w, h, d, o.s ?? 3), M4(x, y + h / 2, z, o.rx, o.ry, o.rz), o.c); if (o.hit) { const a = Math.abs(Math.cos(o.ry || 0)), b = Math.abs(Math.sin(o.ry || 0)); col(x, y + h / 2, z, w * a + d * b, h, w * b + d * a); } };
  const cyl = (mat, r1, r2, h, x, y, z, c, seg = 10) => put(mat, new THREE.CylinderGeometry(r1, r2, h, seg), M4(x, y + h / 2, z), c);
  const beam = (mat, a, b, t, c) => { const v = new THREE.Vector3().subVectors(b, a), L = v.length(), m = new THREE.Matrix4().compose(a.clone().addScaledVector(v, .5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()), new THREE.Vector3(1, 1, 1)); put(mat, new THREE.BoxGeometry(t, L, t), m, c); };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // --- immeubles. face : direction de la façade (rotation y), largeur le long de la façade
  const GLBS = []; // Adria : façades en modules 3D (kitglb), posées après la construction
  function building(x0, x1, z0, z1, floors, tint, faces) {
    const w = x1 - x0, d = z1 - z0, G = 4.4, F = 3.7, H = G + floors * F, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    B('stone', w, H, d, cx, 0, cz, { c: tint, hit: 1, s: 4 });
    for (const f of faces) { /* modules 3D par travée et par étage : générateur isolé, l'habillage généré ci-dessous est conservé en calcul mais plus dessiné */
      let sd = (Math.abs(Math.round(x0 * 5.9 + z0 * 11.3 + f.charCodeAt(0) * 17)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
      const L = (f === 'e' || f === 'w') ? d : w, n = Math.max(1, Math.round((L - 1.2) / 2.65)), bw = (L - 1.2) / n;
      const VOL = [0x3f5a3c, 0x4e6b4a, 0x5b6770, 0x6f7a80][hr() * 4 | 0], bal = floors >= 3 && hr() < .6, AC = [0x7a2a22, 0x2f4a36, 0xb08a4a, 0x3a4a5a];
      const slot = (u0, u1, y, hh, k, o = {}) => { const a0 = (f === 'e' || f === 'w' ? z0 : x0) + L / 2 + u0, a1 = a0 + (u1 - u0);
        GLBS.push(Object.assign(f === 's' ? { x0: a0, x1: a1, z0: z1, z1: z1 + .6 } : f === 'n' ? { x0: a0, x1: a1, z0: z0 - .6, z1: z0 } : f === 'e' ? { x0: x1, x1: x1 + .6, z0: a0, z1: a1 } : { x0: x0 - .6, x1: x0, z0: a0, z1: a1 }, { k, y, h: hh, face: f, tint }, o)); };
      for (let i = 0; i < n; i++) { const u0 = -L / 2 + .6 + bw * i, u1 = u0 + bw, door = i % 4 === 1;
        slot(u0, u1, 0, G, door ? 'aD' : 'aP'); if (!door && hr() < .45) slot(u0, u1, 0, G, 'aS', { c2: AC[hr() * 4 | 0] });
        for (let k = 0; k < floors; k++) slot(u0, u1, G + k * F, F, bal && (k === 1 || k === floors - 1) ? 'aB' : 'aV', { c2: VOL });
        slot(u0, u1, H - 1, 1, 'aC'); }
      for (const u of [-L / 2, L / 2 - .6]) { for (let k = 0; k < floors; k++) slot(u, u + .6, G + k * F, F, 'aQ'); slot(u, u + .6, H - 1, 1, 'aC'); }
      etat.mute = 1; }
    for (const f of faces) {
      const L = (f === 'e' || f === 'w') ? d : w, ry = { e: Math.PI / 2, w: -Math.PI / 2, s: 0, n: Math.PI }[f];
      const fx = f === 'e' ? x1 : f === 'w' ? x0 : cx, fz = f === 's' ? z1 : f === 'n' ? z0 : cz;
      const at = (u, y, out) => { const c = Math.cos(ry), s = Math.sin(ry); return [fx + u * c + out * s, y, fz - u * s + out * c]; };
      const fb = (mat, w2, h2, d2, u, y, out, c, s) => { const p = at(u, y + h2 / 2, out); put(mat, uvBox(w2, h2, d2, s ?? 3), M4(p[0], p[1], p[2], 0, ry), c); };
      const n = Math.max(1, Math.round((L - 1.2) / 2.65)), bw = (L - 1.2) / n;
      for (let k = 0; k < floors; k++) {
        for (let i = 0; i < n; i++) { const g = new THREE.PlaneGeometry(bw, F); if ((i + k) % 2) { const u = g.attributes.uv; for (let q = 0; q < 4; q++) u.setX(q, 1 - u.getX(q)); } const p = at(-L / 2 + .6 + bw * (i + .5), G + k * F + F / 2, .03); const v = rnd(.82, 1.1); put('bay', g, M4(p[0], p[1], p[2], 0, ry), new THREE.Color(tint).multiplyScalar(v)); }
        fb('stone', L + .3, .22, .34, 0, G + k * F - .12, .15, new THREE.Color(tint).multiplyScalar(.8));
        for (let i = 0; i < n; i++) { const u = -L / 2 + .6 + bw * (i + .5); fb('stone', bw * .5, .1, .3, u, G + k * F + .36, .13, tint); if (k < floors - 1 || 1) fb('stone', bw * .56, .1, .34, u, G + k * F + F * .865, .15, tint); if (rnd() < .13) { fb('metal', .8, .55, .4, u + .2, G + k * F + .45, .28, 0x8f8d86); } }
      }
      { // habillage adriatique (visuel seulement, aucune collision, tirage isolé : ne décale pas la suite aléatoire de la ville) : volets, balcon filant en ferronnerie, stores de boutique
        let sd = (Math.abs(Math.round(x0 * 7.3 + z0 * 13.1 + (f.charCodeAt(0) * 31))) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
        const VOL = [0x3f5a3c, 0x4a5f52, 0x6a4a34, 0x57636b][hr() * 4 | 0], volets = hr() < .55;
        for (let k = 0; k < Math.min(3, floors); k++) for (let i = 0; i < n; i++) { if (!volets) break; const u = -L / 2 + .6 + bw * (i + .5); for (const sx of [-1, 1]) fb('plain', bw * .17, F * .56, .05, u + sx * bw * .36, G + k * F + .48, .07, VOL); }
        if (floors >= 3 && hr() < .6) for (const k of [1, floors - 1]) { fb('metal', L - .6, .1, .7, 0, G + k * F + .3, .38, 0x6b6a66); fb('metal', L - .6, .05, .04, 0, G + k * F + 1.3, .72, 0x1e1e1e); for (let u = -L / 2 + .5; u <= L / 2 - .5; u += .9) fb('metal', .035, .95, .035, u, G + k * F + .38, .72, 0x1e1e1e); }
        for (let i = 0; i < Math.max(1, Math.round(L / 4)); i++) if (i % 3 !== 1 && hr() < .4) { const mw2 = L / Math.max(1, Math.round(L / 4)), u = -L / 2 + mw2 * (i + .5), ac = [0x7a2a22, 0x2f4a36, 0xb08a4a, 0x3a4a5a][hr() * 4 | 0]; fb('plain', mw2 * .62, .07, 1.2, u, 3.05, .6, ac); fb('plain', mw2 * .62, .32, .04, u, 2.75, 1.2, ac); }
      }
      // pilastres, soubassement et portes
      for (const u of [-L / 2 + .3, L / 2 - .3]) for (let y = 0; y < H - .5; y += .62) fb('stone', .75, .54, .22, u, y, .1, new THREE.Color(tint).multiplyScalar(.92));
      const m = Math.max(1, Math.round(L / 4)), mw = L / m;
      for (let i = 0; i < m; i++) {
        const u = -L / 2 + mw * (i + .5), door = (i % 3 === 1);
        fb('plain', mw * .52, door ? 3.1 : 2.2, .06, u, door ? 0 : .95, .02, 0x15130f);
        if (door) { fb('plain', mw * .23, 2.6, .1, u - mw * .125, .05, .04, 0x2c2117); fb('plain', mw * .23, 2.6, .1, u + mw * .125, .05, .04, 0x2c2117); }
        else if (i % 2) fb('corr', mw * .5, 2.15, .1, u, .98, .04, 0x5d5a55, 1.2); else { fb('glass', mw * .23, 1.95, .06, u - mw * .125, 1.05, .05, 0x22262a); fb('glass', mw * .23, 1.95, .06, u + mw * .125, 1.05, .05, 0x22262a); }
        for (const s of [-1, 1]) fb('stone', .3, 3.3, .24, u + s * mw * .3, 0, .1, tint);
        fb('stone', mw * .72, .36, .34, u, 3.25, .14, new THREE.Color(tint).multiplyScalar(1.05)); fb('stone', .34, .55, .42, u, 3.2, .16, tint);
      }
      fb('stone', L + .9, .3, .8, 0, H - .1, .35, new THREE.Color(tint).multiplyScalar(.85)); fb('stone', L + .5, .3, .5, 0, H - .4, .22, tint);
    }
    etat.mute = 0;
    // toit mansardé
    const rf = new THREE.CylinderGeometry(.5 * .8, .5, 1, 4, 1); rf.rotateY(Math.PI / 4); rf.scale(w * 1.414, 2.6, d * 1.414); put('plain', rf, M4(cx, H + 1.5, cz), 0x35363a);
    for (let i = 0; i < 3; i++) B('brick', .9, 2, .7, x0 + w * rnd(.25, .75), H + 2.3, z0 + d * (i + .5) / 3, { c: 0xb09a8c });
    if (faces.includes('e')) for (let z = z0 + 2; z < z1 - 1.5; z += 3.6) { B('stone', 1.3, 1.6, 1.3, x1 - 1.2, H + .3, z, { c: tint }); B('glass', .05, 1.0, .8, x1 - .54, H + .6, z, { c: 0x2a2f34 }); }
    return H;
  }
  const tints = [0xaaa59c, 0xb8b0a4, 0x9d9a95, 0xb0a698];
  building(-26, -12, 44, 72, 3, tints[0], ['e']);
  building(-26, -12, 17, 43.4, 4, tints[1], ['e', 's']);
  building(-26, -12, -4, 16.4, 3, tints[2], ['e']);
  building(-26, -12, -26, -4.6, 3, tints[3], ['e', 'n']);
  building(-48, -26.2, -26, -12, 2, tints[2], ['n']);
  building(-48, -12, -54.5, -46, 3, tints[0], ['s', 'e']);
  building(-30, 13, -96, -80, 3, tints[1], ['s']);
  B('stone', 14, 9, 2, -5, 0, 73, { c: tints[2], hit: 1 });

  // --- trottoirs et quai
  for (const [a, b] of [[-26, 68], [-54.5, -46]]) { B('slab', 3.2, .15, b - a, -10.4, 0, (a + b) / 2, { c: 0x8c857b, hit: 1, s: 2.4 }); B('con', .24, .19, b - a, -8.7, 0, (a + b) / 2, { c: 0xa39b8e, s: 2 }); }
  B('slab', 5, .15, 146, 11.9, 0, -5, { c: 0x827b72, hit: 1, s: 2.6 }); B('con', .26, .19, 146, 9.4, 0, -5, { c: 0xa39b8e, s: 2 }); B('con', .5, .42, 146, 14.3, 0, -5, { c: 0x8f887c, hit: 1, s: 2 });
  col(14.9, 3, -5, .6, 6, 150);
  for (let z = -76; z < 68; z += 2.4) { cyl('metal', .035, .035, 1.05, 14.3, .4, z, 0x2b2623, 6); } for (const y of [.85, 1.4]) B('metal', .05, .05, 146, 14.3, y, -5, { c: 0x2b2623 });

  // --- réverbères
  for (let z = 58; z > -56; z -= 19) for (const s of [1, -1]) { if (s < 0 && (z < -20 && z > -48)) continue; const x = s > 0 ? 10.2 : -9.4, zz = z + (s < 0 ? 8 : 0); cyl('metal', .07, .13, 7.4, x, 0, zz, 0x1d1b1a, 8); cyl('metal', .2, .26, .9, x, 0, zz, 0x1d1b1a, 8); for (const a of (s > 0 ? [1, -1] : [1])) { beam('metal', V(x, 7.2, zz), V(x + a * 2, 7.6, zz), .07, 0x1d1b1a); B('metal', .8, .12, .3, x + a * 2.2, 7.52, zz, { c: 0x4a4743 }); } col(x, 2, zz, .35, 4, .35); }

  // --- blocs de béton (profil routier)
  const js = new THREE.Shape([[-.4, 0], [.4, 0], [.4, .12], [.2, .42], [.12, 1.02], [-.12, 1.02], [-.2, .42], [-.4, .12]].map(p => new THREE.Vector2(...p)));
  const jg = new THREE.ExtrudeGeometry(js, { depth: 2.9, bevelEnabled: true, bevelSize: .025, bevelThickness: .025, bevelSegments: 1 }); jg.translate(0, 0, -1.45); { const u = jg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .4, u.getY(i) * .8); }
  const jersey = (x, z, r = 0, c = 0xb0a99e) => { put('con', jg, M4(x, 0, z, 0, r + Math.PI / 2), c); const a = Math.abs(Math.cos(r)), b = Math.abs(Math.sin(r)); col(x, .51, z, 2.9 * a + .5 * b, 1.02, .5 * a + 2.9 * b); };
  [[-4.5, 38, .05], [-1.3, 38.2, -.06], [5.6, 34, .1], [-6.2, 22, 0], [2.2, 20, -.08], [5.4, 20.2, .04], [-3.5, 6, .06], [-.2, 5.7, -.05], [7, 3, .1], [-6, -8, 0], [-1, -20, .08], [2.2, -20.3, 0], [6.5, -26, -.1], [-5, -28, .05], [1.4, -38, 0], [4.7, -38.2, .1], [-3.8, -46, .05], [7, -47, 0]].forEach(a => jersey(...a));
  [[-20, -31.5], [-26, -41], [-29.2, -40.8], [-34, -30.5], [-41, -40.5], [-41, -31]].forEach(([x, z], i) => jersey(x, z, i % 2 ? Math.PI / 2 : .06));

  // --- bus rouges, flancs tirés de l'image
  function bus(x, z, ry, c = 0xffffff, y = 0) {
    if (!y) etat.autos?.push({ bus: 1, x, z, ry }); // ombre de contact au sol (autos.js)
    const m = M4(x, y, z, 0, ry), L = 11.6, H = 2.95, W = 2.5, add = (mat, g, lm, cc) => put(mat, g, m.clone().multiply(lm), cc);
    for (const s of [1, -1]) for (const h of [0, 1]) { const g = new THREE.PlaneGeometry(L / 2, H - .1); const u = g.attributes.uv; if (h) for (let i = 0; i < 4; i++) u.setX(i, 1 - u.getX(i)); add('bus', g, M4((h ? -1 : 1) * s * L / 4 * 1, H / 2 + .05, s * W / 2 + s * .005, 0, s > 0 ? 0 : Math.PI), c); }
    const red = new THREE.Color(0x6e1a18).multiply(new THREE.Color(c));
    add('metal', rbox(L - .06, H - .5, W - .06, .1), M4(0, H / 2 + .22, 0), red); add('metal', rbox(L - .3, .24, W - .25, .11), M4(0, H + .02, 0), red); add('metal', rbox(3.2, .26, 1.5, .1), M4(1.5, H + .2, 0), 0x8d8b85);
    for (const s of [1, -1]) { add('glass', rbox(.08, 1.25, W - .3, .03), M4(s * (L / 2 - .01), 1.95, 0), 0x191c1f); add('metal', rbox(.12, .3, W - .1, .05), M4(s * L / 2, .5, 0), 0x1d1a19); for (const q of [.85, -.85]) add('plain', rbox(.06, .16, .34, .03), M4(s * (L / 2 + .03), .85, q), s > 0 ? 0xd8d0bd : 0x7a1512); add('plain', rbox(.05, .28, 1.5, .02), M4(s * (L / 2 + .0), 2.72, 0), 0x0b0b0b); }
    for (const wx of [L * .322, -L * .322]) for (const s of [1, -1]) { const w = new THREE.CylinderGeometry(.47, .47, .3, 16); w.rotateX(Math.PI / 2); add('plain', w, M4(wx, .47, s * (W / 2 - .17)), 0x0e0d0d); }
    const a = Math.abs(Math.cos(ry)), b = Math.abs(Math.sin(ry)); col(x, 1.5, z, L * a + W * b, 3.1, L * b + W * a);
  }
  const R = Math.PI / 2;
  bus(-9.3, 47, R); bus(-9.0, 31, R + .03, 0xf2e2da); bus(-9.2, 8.5, R); bus(2.5, 65, .05, 0xe2d6d0); bus(-6.6, -15, R - .06, 0xd8c6bf); bus(-37, -28.4, 0, 0xe8d8d0);

  // --- voitures
  const ex = (pts, dep) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(p => new THREE.Vector2(...p))), { depth: dep, bevelEnabled: true, bevelSize: .06, bevelThickness: .09, bevelSegments: 3 }); g.translate(0, 0, -dep / 2); return g; };
  const arch = c => Array.from({ length: 9 }, (_, i) => { const a = Math.PI * i / 8; return [c + Math.cos(a) * .37, .34 + Math.sin(a) * .37]; });
  const body = ex([[-2.12, .36], [-2.18, .62], [-2.1, .86], [-1.3, .93], [1.0, .92], [1.75, .82], [2.1, .68], [2.16, .45], [2.08, .3], ...arch(1.36), ...arch(-1.32)], 1.48), cab = ex([[-1.45, .9], [-.92, 1.3], [-.6, 1.36], [.25, 1.36], [.5, 1.3], [1.1, .9]], 1.16);
  function car(x, z, ry, c, burnt) {
    if (etat.autos) { etat.autos.push({ x, z, ry, c, burnt: !!burnt }); const a = Math.abs(Math.cos(ry)), b = Math.abs(Math.sin(ry)); col(x, .7, z, 4.4 * a + 1.7 * b, 1.4, 4.4 * b + 1.7 * a); return; } // visuel : modèle Blender instancié (autos.js), même boîte de collision
    const m = M4(x, 0, z, 0, ry), at = (mat, g, lm, cc) => put(mat, g, m.clone().multiply(lm), cc), gl = burnt ? 0x0c0705 : 0x1a1f23, I = M4(0, 0, 0), dk = 0x100f0e;
    at('metal', body, I, c); at('metal', cab, I, c);
    for (const s of [1, -1]) {
      for (const [w, u] of [[.72, -.55], [.66, .26]]) at('glass', rbox(w, .3, .02, .01), M4(u, 1.13, s * .672), gl);
      for (const wx of [-1.32, 1.36]) { const w = new THREE.CylinderGeometry(.32, .32, .22, 18); w.rotateX(R); at('plain', w, M4(wx, .32, s * .73), 0x0b0a0a); const h = new THREE.CylinderGeometry(.18, .2, .03, 10); h.rotateX(s * R); at('metal', h, M4(wx, .32, s * .845), burnt ? 0x15100d : 0x77756f); }
      at('plain', rbox(.05, .12, .32, .02), M4(2.17, .64, s * .55), burnt ? 0x14100e : 0xd6cfbe); at('plain', rbox(.05, .13, .3, .02), M4(-2.21, .7, s * .57), burnt ? 0x14100e : 0x6e1512); at('metal', rbox(.16, .1, .12, .03), M4(.78, .98, s * .84), c); at('plain', new THREE.BoxGeometry(.012, .42, .01), M4(-.12, .68, s * .832), dk);
    }
    at('glass', rbox(.62, .02, 1.12, .008), M4(.84, 1.145, 0, 0, 0, -.62), gl); at('glass', rbox(.6, .02, 1.1, .008), M4(-1.23, 1.14, 0, 0, 0, .64), gl); at('plain', rbox(.06, .16, 1.5, .02), M4(2.2, .42, 0), dk); at('plain', rbox(.06, .16, 1.5, .02), M4(-2.22, .42, 0), dk); at('plain', rbox(3.6, .2, 1.3, .03), M4(0, .3, 0), 0x080808);
    const a = Math.abs(Math.cos(ry)), b = Math.abs(Math.sin(ry)); col(x, .7, z, 4.4 * a + 1.7 * b, 1.4, 4.4 * b + 1.7 * a);
  }
  car(P.car[0], P.car[1], .35, 0x17120f, true); car(7.2, 44, R + .1, 0x5d6266); car(-3.4, -33, 1.2, 0x39443f); car(-27, -34.5, .4, 0x6a5b4a);

  // --- quai : caisses et conteneurs
  const crate = (x, z, s, y = 0, r = 0) => { B('plain', s, s, s, x, y, z, { c: 0x5a4732, hit: 1, ry: r }); for (const h of [.08, .92]) B('plain', s * 1.04, s * .12, s * 1.04, x, y + s * h - s * .06, z, { c: 0x453523, ry: r }); };
  const cont = (x, z, ry, c, y = 0) => { B('corr', 6, 2.6, 2.4, x, y, z, { c, hit: 1, ry, s: 2 }); for (const h of [0, 2.48]) B('metal', 6.06, .14, 2.46, x, y + h, z, { c: new THREE.Color(c).multiplyScalar(.6), ry }); };
  cont(12.3, 29, R, 0x7a5a48); cont(12.3, -2, R, 0x4f6068); cont(12.2, -40, R, 0x7b3b30); cont(12.2, -40, R, 0x5d625e, 2.6); cont(11.6, 61, R, 0x4f6068);
  crate(11.4, 40, 1.2); crate(12.4, 41.4, 1); crate(11.2, 14, 1.3); crate(11.2, 14, .9, 1.3, .3); crate(12.6, 12.6, 1.1); crate(11.6, -14, 1.2); crate(12.7, -15.2, 1.2); crate(11.5, -27, 1.3); crate(-7.4, 57.5, 1.1);
  for (const z of [50, 23, 5, -21, -51]) { cyl('metal', .2, .26, .55, 13.4, .15, z, 0x1c1a19); cyl('metal', .3, .3, .14, 13.4, .66, z, 0x1c1a19); }

  // --- le pont effondré
  const cn = 0x9b948a;
  B('stone', 13, 7.2, 13, -18.4, 0, -61.2, { c: 0x9c9388, hit: 1 });
  { // culée du pont : au lieu d'un bloc gris nu, un appareil de pierre avec soubassement, bandeau, couronnement, pilastres, joints, échelle et coulures
    const X0 = -24.9, X1 = -11.9, Z0 = -67.7, Z1 = -54.7, H = 7.2, dk = 0x6e675d, st = 0xa39a8c;
    const faces = [[X1, 'e', Z0, Z1], [Z1, 's', X0, X1], [Z0, 'n', X0, X1], [X0, 'w', Z0, Z1]];
    let sd = 7331; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
    for (const [c, f, a0, a1] of faces) { const L = a1 - a0, m = (a0 + a1) / 2, ex = f === 'e' ? 1 : f === 'w' ? -1 : 0, ez = f === 's' ? 1 : f === 'n' ? -1 : 0, along = ez !== 0;
      const bx = (w, h, d, u, y, off, col) => along ? B('stone', w, h, d, u, y, c + ez * off, { c: col }) : B('stone', d, h, w, c + ex * off, y, u, { c: col });
      bx(L + .3, .9, .24, m, 0, .12, 0x7f786d); bx(L + .2, .22, .2, m, 3.45, .1, st); bx(L + .5, .3, .34, m, H - .3, .17, 0xb0a797);
      for (let u = a0 + 1.4; u < a1 - 1; u += 3.2) bx(.62, H - 1.2, .14, u, .9, .07, new THREE.Color(st).multiplyScalar(.95 + hr() * .1));
      for (let y = 1.45; y < H - .4; y += .55) bx(L, .035, .012, m, y, .006, dk);
      for (let y = .9, k = 0; y < H - .5; y += .55, k++) for (let u = a0 + (k % 2 ? .55 : 1.1); u < a1 - .2; u += 1.1) if (hr() < .85) bx(.035, .55, .012, u, y, .006, dk);
      for (let i = 0; i < 4; i++) { const u = a0 + 1 + hr() * (L - 2); bx(.35 + hr() * .4, 1.6 + hr() * 2, .008, u, H - 2.2 - hr() * 1.5, .004, 0x4f5640); }
      for (let u = a0 + 2; u < a1 - 1; u += 3.2) bx(.12, .12, .05, u + .8, 1.2, .02, 0x2a2724); }
    for (const z of [-58.3, -57.7]) B('metal', .05, 6.8, .05, X1 + .22, 0, z, { c: 0x2b2a28 }); for (let y = .4; y < 6.8; y += .32) B('metal', .05, .04, .6, X1 + .22, y, -58, { c: 0x2b2a28 });
  }
  B('con', 12.5, 1, 11, -6.2, 6.6, -61.2, { c: cn, hit: 1 }); for (const z of [-66.6, -55.8]) B('con', 12.5, .9, .3, -6.2, 7.6, z, { c: cn });
  for (const z of [-65, -57.4]) { cyl('con', .75, .8, 6.6, -2.4, 0, z, cn, 14); col(-2.4, 3.3, z, 1.5, 6.6, 1.5); } B('con', 1.7, .8, 10, -2.4, 5.8, -61.2, { c: cn });
  /* tablier effondré : visuel recalé sur les marches de collision (les pieds ne flottent plus, la caméra ne passe plus sous le béton) */ put('con', uvBox(12.5, 1, 10.6, 3), M4(5.6, 4.02, -61.2, .03, 0, -.429), cn); put('con', uvBox(6, .9, .3, 3), M4(4.6, 5.48, -55.9, .03, 0, -.429), cn);
  { // dessous du tablier : gravats tassés jusqu'au sol là où la collision est pleine, dalle arrachée pendue à ses fers au-dessus du passage
    const wedge = (pts, z0, z1, c) => { const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false }); g.translate(0, 0, z0); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 3, u.getY(i) / 3); put('con', g, M4(0, 0, 0), c); };
    wedge([[6.3, 0], [11.1, 0], [11.1, 1.05], [6.3, 3.25]], -66.3, -56.1, new THREE.Color(cn).multiplyScalar(.82));
    wedge([[3.3, 1.8], [6.3, 1.8], [6.3, 3.3], [3.3, 4.6]], -66.3, -56.1, new THREE.Color(cn).multiplyScalar(.9));
    let sd = 4711; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
    for (let i = 0; i < 26; i++) { const z = -66 + hr() * 9.6, x = 3.4 + hr() * 2.8, a = V(x, 1.8, z); beam('metal', a, a.clone().add(V((hr() - .5) * .3, -.25 - hr() * .5, (hr() - .5) * .3)), .025, 0x4a2c1c); }
    for (let i = 0; i < 18; i++) { const z = -66.2 + hr() * 10, x = 10.6 + hr() * 1.2, s = .25 + hr() * .45, g = new THREE.DodecahedronGeometry(s, 0); g.scale(1, .7, 1.1); put('con', g, M4(x, s * .3, z, hr() * 3, hr() * 3, hr() * 3), new THREE.Color(cn).multiplyScalar(.7 + hr() * .3)); }
  }
  col(1.6, 5.2, -61.2, 3.4, 2.4, 10.6); col(4.8, 3.2, -61.2, 3, 2.8, 10.6); col(8.6, 1.6, -61.2, 4.8, 3.2, 10.6);
  B('con', 17, 1, 11, 23, 6.6, -61.2, { c: cn }); for (const x of [16.8, 28]) cyl('con', .8, .8, 6.6, x, 0, -61.2, cn, 14);
  for (let i = 0; i < 46; i++) { const z = rnd(-66.5, -56), x = i % 2 ? .1 : -.2, a = V(x + rnd(-.1, .3), rnd(6.6, 7.5), z); beam('metal', a, a.clone().add(V(rnd(.4, 1.5), rnd(-.9, .1), rnd(-.3, .3))), .03, 0x4a2c1c); }
  const rub = (x, z, s) => { const g = new THREE.DodecahedronGeometry(s, 0); g.scale(1, .72, 1.1); put('con', g, M4(x, s * .4, z, rnd(3), rnd(3), rnd(3)), new THREE.Color(cn).multiplyScalar(rnd(.7, 1.1))); };
  for (let i = 0; i < 80; i++) rub(rnd(-1, 12.5), rnd(-69, -53.5), rnd(.12, .6)); for (let i = 0; i < 30; i++) rub(rnd(-11, -4.8), -55.6 + rnd(-.6, .6), rnd(.3, .85));
  B('con', 5.4, 1.5, .8, -8.4, 0, -55.6, { c: cn, hit: 1, ry: 0 }); B('con', 3, .8, 2.2, -5.6, 0, -69, { c: cn, hit: 1, ry: .3 });
  // fond nord fermé
  cont(-9, -76, 0, 0x5d625e); cont(-2.4, -76.6, .05, 0x7b3b30); cont(4.4, -76, 0, 0x4f6068); cont(10.8, -76.3, 0, 0x7a5a48); cont(1, -76.4, 0, 0x7a5a48, 2.6); for (let i = 0; i < 30; i++) rub(rnd(-11, 13), rnd(-74.4, -73), rnd(.2, .6));
  col(0, 3, -76.5, 40, 6, 3); col(0, 3, 70, 40, 6, 3);

  // --- le dépôt de bus, à l'ouest
  const dw = 0x9a8a7c, DH = 8;
  const wall = (x, z, w, d, y = 0, h = DH, mat = 'brick', c = dw) => B(mat, w, h, d, x, y, z, { c, hit: 1, s: 2.2 });
  wall(-48.2, -48.5, .6, 15); wall(-48.2, -23.5, .6, 15); wall(-48.2, -36, .6, 10, 5, 3); wall(-80.4, -36, .8, 40); wall(-64.4, -56.2, 32.8, .6); wall(-64.4, -16.2, 32.8, .6);
  B('corr', 33.4, .3, 41, -64.4, DH, -36.2, { c: 0x55524e, hit: 1, s: 2 }); B('slab', 32, .04, 40, -64.4, 0, -36.2, { c: 0x6f6a63, s: 3 });
  for (const z of [-41.2, -30.8]) B('stone', .9, 5.2, .6, -47.8, 0, z, { c: 0xb9aa95 }); B('stone', .9, .5, 11, -47.8, 5, -36, { c: 0xb9aa95 });
  for (const x of [-56, -64]) for (const z of [-46, -26]) { B('metal', .4, DH, .4, x, 0, z, { c: 0x3b3a38, hit: 1 }); } for (const x of [-52, -56, -60, -64, -68, -72, -76]) B('metal', .22, .5, 40, x, 7.4, -36.2, { c: 0x2f2e2d });
  bus(-60, -23, 0, 0xcbb7b0); bus(-61, -50.5, 0, 0xd9c8c0);
  crate(-54, -44, 1.2); crate(-55.4, -43.6, 1.2); crate(-54.6, -43.8, 1, 1.2, .3); crate(-58, -31.5, 1.3); crate(-59.4, -31.2, 1); crate(-66, -40, 1.3); crate(-66.2, -38.6, 1.1); crate(-72, -30, 1.3); crate(-73.4, -30.4, 1.2);
  B('metal', 5, 1, .9, -73, 0, -22, { c: 0x4a4e4c, hit: 1 }); B('metal', 3.4, 1.05, .9, -62, 0, -36.5, { c: 0x5a3a30, hit: 1 });
  // bureau
  const oc = 0xc4bba9; wall(-75.2, -39.8, 10, .2, 0, 3.2, 'stone', oc); wall(-75.2, -51.2, 10, .2, 0, 3.2, 'stone', oc); wall(-70.3, -49.2, .2, 4.2, 0, 3.2, 'stone', oc); wall(-70.3, -41.6, .2, 3.6, 0, 3.2, 'stone', oc); wall(-70.3, -45.25, .2, 3.7, 2.4, .8, 'stone', oc); B('stone', 10.2, .15, 11.6, -75.2, 3.2, -45.5, { c: oc, hit: 1 });
  B('glass', .24, 1, 2.2, -70.3, 1.2, -41.6, { c: 0x3a4a4e });
  B('plain', 1.1, .08, 2.6, -77.2, .78, -45.4, { c: 0x5b4028 }); B('plain', 1, .76, .5, -77.2, 0, -44.4, { c: 0x4a331f }); B('plain', 1, .76, .5, -77.2, 0, -46.4, { c: 0x4a331f }); col(-77.2, .43, -45.4, 1.1, .86, 2.6);
  put('plain', rbox(.5, .5, .1, .04), M4(-78.9, .75, -45.4, 0, R), 0x1c1c1c); put('plain', rbox(.55, .1, .55, .04), M4(-78.7, .45, -45.4), 0x1c1c1c); cyl('metal', .04, .04, .45, -78.7, 0, -45.4, 0x333333);
  put('plain', rbox(.05, .38, .55, .02), M4(-77.4, 1.1, -46.3, 0, .3), 0x111214); for (let i = 0; i < 6; i++) put('plain', new THREE.BoxGeometry(.21, .006, .3), M4(-77.2 + rnd(-.3, .3), .83 + i * .004, -44.8 + rnd(-.5, .4), 0, rnd(3)), 0xcfc8b8);
  for (let i = 0; i < 5; i++) B('metal', .5, 1.9, .55, -79.6, 0, -41 - i * .58, { c: i % 2 ? 0x49595a : 0x43504f }); col(-79.6, 1, -42.2, .5, 1.9, 3); B('metal', 3, 1.3, .5, -73.6, 0, -50.8, { c: 0x5a5d58, hit: 1 });

  // --- port : grues, cargo, entrepôts lointains
  function crane(x, z, s, ry, jib = .9) {
    const m = M4(x, 0, z, 0, ry), k = 0x4d463d, L = (a, b, t) => beam('plain', V(...a).multiplyScalar(s).applyMatrix4(m), V(...b).multiplyScalar(s).applyMatrix4(m), t * s, k);
    for (const [a, b] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) { L([a * 1.2, 0, b * 1.2], [a * .5, 11, b * .5], .5); } L([-3.2, 3, -3.2], [3.2, 3, -3.2], .3); L([-3.2, 3, 3.2], [3.2, 3, 3.2], .3); L([-3.2, 3, -3.2], [-1.6, 11, 1.6], .22); L([3.2, 3, 3.2], [1.6, 11, -1.6], .22);
    put('plain', new THREE.BoxGeometry(5 * s, 4 * s, 4 * s), m.clone().multiply(M4(-1 * s, 13 * s, 0)), 0x5f564a); put('plain', new THREE.BoxGeometry(3 * s, 3 * s, 3.4 * s), m.clone().multiply(M4(-4.6 * s, 13.4 * s, 0)), 0x39342e);
    const N = 9, len = 24, ex = Math.cos(jib) * len, ey = Math.sin(jib) * len, p = (i, o, q) => [2 + ex * i / N - Math.sin(jib) * o * (1 - i / N * .6), 14 + ey * i / N + Math.cos(jib) * o * (1 - i / N * .6), q * (1 - i / N * .6)];
    for (const q of [-1, 1]) for (let i = 0; i < N; i++) { L(p(i, 0, q), p(i + 1, 0, q), .2); L(p(i, 1.8, q), p(i + 1, 1.8, q), .16); L(p(i, i % 2 ? 0 : 1.8, q), p(i + 1, i % 2 ? 1.8 : 0, q), .11); }
    const tip = p(N, 0, 0), top = [-1, 23, 0]; L([-2, 15, 1], top, .3); L([-2, 15, -1], top, .3); L(top, p(N, 1.8, 0), .1); L(top, p(5, 1.8, 0), .1); L(top, [-5.6, 15, 0], .16); L(tip, [tip[0] + 5, tip[1] - 5, 0], .4); L([tip[0] + 5, tip[1] - 5, 0], [tip[0] + 5, tip[1] - 17, 0], .07);
  }
  crane(40, -52, 1.15, .5); crane(56, -96, 1.2, 2.6, 1); crane(34, -120, 1, .3, .8); crane(66, -20, 1.1, 2.9); crane(82, -130, 1.4, 1.9); crane(52, 30, 1, 2.4);
  B('plain', 14, 9, 70, 74, 0, -50, { c: 0x4a2f2a }); B('plain', 14.1, 1.2, 70.1, 74, 0, -50, { c: 0x2a1614 }); B('plain', 10, 9, 10, 74, 9, -26, { c: 0x8b857a }); B('plain', 3, 5, 3, 74, 18, -26, { c: 0x6e3a30 }); for (let i = 0; i < 9; i++) B('corr', 11, 2.6 * (1 + i % 3), 5.4, 74, 9, -38 - i * 5.6, { c: [0x7a5a48, 0x4f6068, 0x7b3b30][i % 3], s: 2 });
  B('con', 60, 1.4, 160, 116, 0, -60, { c: 0x6d665c }); for (let i = 0; i < 7; i++) B('stone', 12, rnd(8, 18), 16, 100, 0, -130 + i * 24, { c: 0x77706a }); for (let i = 0; i < 12; i++) B('stone', 14, rnd(12, 26), 12, -40 + i * 15, 0, -118 - rnd(20), { c: 0x8a8278 });

  // --- assemblage
  const meshes = [];
  for (const k in bag) { if (!bag[k].length) continue; const m = new THREE.Mesh(merge(bag[k]), MAT[k]); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); meshes.push(m); bag[k].length = 0; }

  // --- enseignes HOTEL
  const neon = (w, h, vert) => canvasTex(w, h, (c) => {
    c.fillStyle = '#120404'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ff2a22'; c.lineWidth = 5; c.shadowColor = '#ff1a10'; c.shadowBlur = 26; c.strokeRect(12, 12, w - 24, h - 24); c.fillStyle = '#ffb0a4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${vert ? 92 : 108}px "Barlow Condensed",Arial,sans-serif`;
    for (let k = 0; k < 3; k++) if (vert) [...'HOTEL'].forEach((l, i) => c.fillText(l, w / 2, h * (i + .62) / 5.25)); else c.fillText('HOTEL', w / 2, h / 2 + 6);
  });
  const signs = [];
  const sign = (w, h, x, y, z, ry, tex) => { const m = new THREE.MeshBasicMaterial({ map: tex, fog: true }); m.color.setScalar(2.4); const s = new THREE.Mesh(new THREE.BoxGeometry(w, h, .22), m); s.position.set(x, y, z); s.rotation.y = ry; scene.add(s); signs.push(m); };
  sign(2.6, .95, -10.4, 5.3, 25, 0, neon(360, 132, false)); sign(1.15, 5, -11.1, 11, 17.6, 0, neon(132, 560, true));
  const red = new THREE.PointLight(0xff2a1c, 60, 22, 1.7); red.position.set(-9.6, 5.2, 25.8); scene.add(red);

  // --- brouilleur
  const jam = new THREE.Group(); const jl = [];
  const J = (g, m, c) => jl.push({ g, m, c });
  J(rbox(1.15, .95, .7, .05), M4(0, .62, 0), 0x3d4438); J(rbox(1.2, .1, .74, .03), M4(0, 1.12, 0), 0x23271f); J(rbox(.44, .4, .06, .02), M4(-.26, .72, .36), 0x101210); J(rbox(.4, .5, .05, .02), M4(.32, .66, .36), 0x2c3228);
  for (const x of [-.45, .45]) for (const z of [-.24, .24]) J(new THREE.CylinderGeometry(.04, .04, .18, 6), M4(x, .09, z), 0x111111);
  for (const [x, h] of [[-.42, 1.5], [-.14, 2], [.14, 1.7], [.42, 1.3]]) { J(new THREE.CylinderGeometry(.012, .022, h, 6), M4(x, 1.15 + h / 2, -.12), 0x0e0e0e); J(new THREE.CylinderGeometry(.045, .045, .12, 8), M4(x, 1.2, -.12), 0x222222); }
  for (let i = 0; i < 5; i++) J(new THREE.BoxGeometry(.3, .025, .02), M4(.32, .5 + i * .08, .39), 0x0c0d0c);
  const jm = new THREE.Mesh(merge(jl), MAT.metal); jm.castShadow = true; jam.add(jm); const led = new THREE.Mesh(new THREE.BoxGeometry(.34, .28, .02), new THREE.MeshBasicMaterial({ color: 0xff2010 })); led.position.set(-.26, .74, .4); jam.add(led);
  jam.position.set(P.jammer[0], 0, P.jammer[1]); jam.rotation.y = .55; scene.add(jam); col(P.jammer[0], .6, P.jammer[1], 1.2, 1.2, 1);

  // --- rideau du dépôt
  const sh = new THREE.Mesh(uvBox(.12, 5, 10, 1.4), new THREE.MeshStandardMaterial({ map: corr, color: 0x8a8179, roughness: .6, metalness: .3 })); sh.position.set(-48.1, 2.5, -36); sh.castShadow = true; scene.add(sh);
  const shBox = { x0: -48.4, x1: -47.8, y0: 0, y1: 5, z0: -41, z1: -31 }; boxes.push(shBox);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(4.6, .9), new THREE.MeshStandardMaterial({ map: canvasTex(512, 100, (c, w, h) => { c.fillStyle = '#c9bfa9'; c.fillRect(0, 0, w, h); c.fillStyle = '#5d1614'; c.font = '700 74px "Barlow Condensed",Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText("DÉPÔT D'ADRIA", w / 2, h / 2 + 4); }), roughness: .8 })); plate.position.set(-47.3, 6.3, -36); plate.rotation.y = R; scene.add(plate);
  const bp = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .4), new THREE.MeshBasicMaterial({ map: canvasTex(256, 68, (c, w, h) => { c.fillStyle = '#e7dcc2'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a1512'; c.font = '700 50px "Barlow Condensed",Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BUREAU', w / 2, h / 2 + 3); }) })); bp.position.set(-70.18, 2.75, -45.25); bp.rotation.y = R; scene.add(bp);

  // --- clé de vol
  const key = new THREE.Group(); { const l = [{ g: rbox(.1, .05, .24, .015), m: M4(0, 0, 0), c: 0xb3241c }, { g: rbox(.06, .03, .1, .01), m: M4(0, 0, .16), c: 0xd8d4c8 }, { g: new THREE.TorusGeometry(.05, .01, 6, 14), m: M4(0, 0, -.17, R), c: 0xcfc9b8 }]; const m = new THREE.Mesh(merge(l), MAT.metal); m.scale.setScalar(1.5); key.add(m); }
  key.position.set(P.key[0], 1.05, P.key[1]); scene.add(key);
  const lamp = new THREE.PointLight(0xffc27a, 22, 14, 1.6); lamp.position.set(-75.5, 2.8, -45.4); scene.add(lamp);

  // --- checkpoint : caisse de munitions
  const cp = new THREE.Group(); { const l = [{ g: rbox(1.5, .6, .8, .05), m: M4(0, .3, 0), c: 0x4d5a3a }, { g: rbox(1.54, .1, .84, .03), m: M4(0, .64, 0), c: 0x3a452b }, { g: rbox(.9, .45, .6, .04), m: M4(.1, .9, 0, 0, .2), c: 0x5b6a45 }]; for (const x of [-.5, .5]) l.push({ g: rbox(.08, .16, .05, .01), m: M4(x, .56, .42), c: 0xb8b2a0 }); const m = new THREE.Mesh(merge(l), MAT.metal); m.castShadow = true; cp.add(m); }
  cp.position.set(P.checkpoint[0], 0, P.checkpoint[1] - 3.4); scene.add(cp); col(cp.position.x, .5, cp.position.z, 1.5, 1.1, .8);
  const halo = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 7, 40, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float t;void main(){float a=pow(1.-u.y,3.)*(.45+.15*sin(t*3.));gl_FragColor=vec4(vec3(.75,.95,1.)*a,a);}' })); halo.position.set(P.checkpoint[0], 3.5, P.checkpoint[1]); halo.visible = false; scene.add(halo);

  // la boîte à outils ressert pour les autres cartes
  const flush = (g, cut = 48) => { // par carreaux de 48 m, pour ne dessiner que ce qui est dans le champ
    for (const k in bag) { const parts = {}; for (const e of bag[k]) { e.g.computeBoundingBox(); const c = e.g.boundingBox.getCenter(new THREE.Vector3()); if (e.m) c.applyMatrix4(e.m); (parts[Math.floor(c.x / cut) + ',' + Math.floor(c.z / cut)] ||= []).push(e); } for (const p of Object.values(parts)) { const m = new THREE.Mesh(merge(p), MAT[k]); m.castShadow = k !== 'win' && k !== 'lit' && k !== 'sign'; m.receiveShadow = true; g.add(m); } bag[k].length = 0; }
  };
  // maison ouverte où l'on peut s'abriter : murs percés d'une porte et de fenêtres, toit plat, mobilier
  const hut = (x, z, w, d, o = {}) => {
    const h = 3.2, t = .3, c = o.c ?? 0xb9aa8f, door = o.door || 's', x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, fr = 0x2a241e;
    const wall = (ax, az, L, along, holes) => { // mur plein entre les ouvertures, linteaux et allèges
      let u = 0; const seg = (u0, u1, y0, y1) => { if (u1 - u0 < .02 || y1 - y0 < .02) return; const m = (u0 + u1) / 2 - L / 2; along === 'x' ? B('brick', u1 - u0, y1 - y0, t, ax + m, y0, az, { c, hit: 1, s: 2 }) : B('brick', t, y1 - y0, u1 - u0, ax, y0, az + m, { c, hit: 1, s: 2 }); };
      for (const [a, b, y0, y1] of holes) { seg(u, a, 0, h); seg(a, b, 0, y0); seg(a, b, y1, h); const m = (a + b) / 2 - L / 2, fx = along === 'x' ? ax + m : ax, fz = along === 'x' ? az : az + m; if (y0 > 0) B('plain', along === 'x' ? b - a + .2 : t + .14, .08, along === 'x' ? t + .14 : b - a + .2, fx, y0 - .04, fz, { c: fr }); B('plain', along === 'x' ? b - a + .2 : t + .1, .1, along === 'x' ? t + .1 : b - a + .2, fx, y1, fz, { c: fr }); u = b; }
      seg(u, L, 0, h);
    };
    const holes = (L, isDoor) => { const H = []; if (isDoor) { const a = L / 2 - 1.05; H.push([a, a + 2.1, 0, 2.3]); if (L > 6) H.push([.9, 2.1, 1, 2.15], [L - 2.1, L - .9, 1, 2.15]); } else { const n = L > 5.5 ? 2 : 1; for (let i = 0; i < n; i++) { const m = L * (i + .5) / n; H.push([m - .6, m + .6, 1, 2.15]); } } return H.sort((p, q) => p[0] - q[0]); };
    wall(x, z1 - t / 2, w, 'x', holes(w, door === 's')); wall(x, z0 + t / 2, w, 'x', holes(w, door === 'n'));
    wall(x1 - t / 2, z, d - 2 * t, 'z', holes(d - 2 * t, door === 'e')); wall(x0 + t / 2, z, d - 2 * t, 'z', holes(d - 2 * t, door === 'w'));
    B('slab', w + .4, .28, d + .4, x, h, z, { c: 0x8f8a80, hit: 1 });
    // escalier extérieur vers le toit, pour tirer de haut ; le parapet s'ouvre en haut des marches
    const north = door !== 'n', zp = north ? z0 - .1 : z1 + .1, zs = north ? z0 - .62 : z1 + .62, gx0 = x0 + 3.9, gx1 = x0 + 5.3;
    for (let i = 1; i <= 12; i++) B('slab', .42, i * .29, 1.1, x0 + .21 + (i - 1) * .4, 0, zs, { c: 0x8f8a80, hit: 1 });
    B('brick', gx0 - (x0 - .2), .5, .2, (x0 - .2 + gx0) / 2, h + .28, zp, { c }); B('brick', x1 + .2 - gx1, .5, .2, (gx1 + x1 + .2) / 2, h + .28, zp, { c }); B('brick', w + .4, .5, .2, x, h + .28, north ? z1 + .1 : z0 - .1, { c }); B('brick', .2, .5, d, x1 + .1, h + .28, z, { c }); B('brick', .2, .5, d, x0 - .1, h + .28, z, { c });
    B('plain', w - 2 * t, .03, d - 2 * t, x, 0, z, { c: 0x4a3a2a, s: 6 }); put('glass', new THREE.BoxGeometry(.5, .06, .5), M4(x, h - .05, z), 0xfff0c8);
    // mobilier : table renversée et caisses comme abris intérieurs
    B('plain', 1.6, .9, .12, x - w * .18, 0, z - d * .12, { c: 0x5a4030, hit: 1 }); crate(x + w / 2 - t - .5, z0 + t + .5, .8); crate(x + w / 2 - t - .45, z0 + t + .5, .6, .8); B('plain', .5, 1.8, 1.2, x0 + t + .25, 0, z + d * .2, { c: 0x6b5644, hit: 1 });
    return [[x + w * .12, z + d * .18], [x - w * .25, z + d * .22]];
  };
  const kit = { get mute() { return etat.mute; }, set mute(v) { etat.mute = v; }, get autos() { return etat.autos; }, set autos(v) { etat.autos = v; }, MAT, bag, B, put, cyl, beam, col, car, bus, jersey, crate, rub, uvBox, flush, hut, addMat(k, m) { if ((m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) && m.map && !m.bumpMap && !/glass|metal|neon/.test(k)) { m.bumpMap = m.map; m.bumpScale = /^f_/.test(k) ? 2.2 : 1.4; } MAT[k] = m; bag[k] = []; } };
  return { kit, T, MAT, meshes, signs, red, jam, led, sh, shBox, key, lamp, halo, glbs: GLBS, autos: AUTOS };
}

// ---------- requêtes de collision ----------
const vis = (o, top) => { for (; o; o = o.parent) { if (!o.visible) return false; if (o === top) return true; } return true; };
const RC = new THREE.Raycaster(), RO = new THREE.Vector3(), RD = new THREE.Vector3(), RN = new THREE.Vector3();
// toits à deux pans : on peut y marcher et y accrocher le grappin
export const roofs = [];
export function roofY(x, z) { let y = -1; for (const r of roofs) { if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue; const d = r.az ? Math.abs(x - r.m) / r.hw : Math.abs(z - r.m) / r.hw, h = r.y + r.rise * (1 - Math.min(1, d)); if (h > y) y = h; } return y; }
export function surToit(r, x, z) { x = Math.min(r.x1 - .7, Math.max(r.x0 + .7, x)); z = Math.min(r.z1 - .7, Math.max(r.z0 + .7, z)); const d = Math.abs(r.az ? x - r.m : z - r.m) / r.hw; return { x, z, y: r.y + r.rise * (1 - Math.min(1, d)) }; }
function rayRoof(ox, oy, oz, dx, dy, dz, max) { // marche le long du rayon dans les seuls toits qu'il traverse ; sur les bâtiments à intérieur occupé (coque), le toit ne remplit que l'espace entre l'égout et le faîtage : on tire par les fenêtres, dans les deux sens
  let best = null; const ex = ox + dx * max, ez = oz + dz * max, lx = Math.min(ox, ex), hx = Math.max(ox, ex), lz = Math.min(oz, ez), hz = Math.max(oz, ez);
  for (const r of roofs) { if (r.x1 < lx || r.x0 > hx || r.z1 < lz || r.z0 > hz) continue; if (Math.min(oy, oy + dy * max) > r.y + r.rise) continue;
    for (let t = 0; t < (best ? best.t : max); t += .35) { const x = ox + dx * t, z = oz + dz * t; if (x < r.x0 || x > r.x1 || z < r.z0 || z > r.z1) continue; const d = r.az ? (x - r.m) / r.hw : (z - r.m) / r.hw; if (Math.abs(d) > 1) continue; const h = r.y + r.rise * (1 - Math.abs(d)); if (oy + dy * t <= h && (!r.coque || oy + dy * t >= r.y - .1)) { const sl = r.rise / r.hw, n = r.az ? [Math.sign(d) * sl, 1, 0] : [0, 1, Math.sign(d) * sl], L = Math.hypot(...n); best = { t: Math.max(0, t - .3), nx: n[0] / L, ny: n[1] / L, nz: n[2] / L, r }; break; } } }
  return best; }
export function ray(ox, oy, oz, dx, dy, dz, max) { // premier impact du décor
  let best = max, nx = 0, ny = 1, nz = 0, hit = false;
  if (dy < 0) { const t = -oy / dy; if (t < best) { best = t; hit = true; } }
  const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (const b of boxes) {
    let a = (b.x0 - ox) * ix, c = (b.x1 - ox) * ix, t0 = Math.min(a, c), t1 = Math.max(a, c), ax = 0;
    a = (b.y0 - oy) * iy; c = (b.y1 - oy) * iy; let m = Math.min(a, c); if (m > t0) { t0 = m; ax = 1; } t1 = Math.min(t1, Math.max(a, c));
    a = (b.z0 - oz) * iz; c = (b.z1 - oz) * iz; m = Math.min(a, c); if (m > t0) { t0 = m; ax = 2; } t1 = Math.min(t1, Math.max(a, c));
    if (t1 >= t0 && t0 > 0 && t0 < best && b.obj) { // véhicule : la boîte sert de tri, l'impact se fait sur la carrosserie visible
      RC.set(RO.set(ox, oy, oz), RD.set(dx, dy, dz)); RC.far = best; RC.near = 0; const I = RC.intersectObject(b.obj, true).find(i => i.object.isMesh && i.face && !i.object.material?.transparent && vis(i.object, b.obj));
      if (I) { { best = I.distance; hit = true; RN.copy(I.face.normal).transformDirection(I.object.matrixWorld); if (RN.dot(RD) > 0) RN.negate(); nx = RN.x; ny = RN.y; nz = RN.z; } }
      continue; }
    if (t1 >= t0 && t0 > 0 && t0 < best) { best = t0; hit = true; nx = ny = nz = 0; if (ax === 0) nx = -Math.sign(dx); else if (ax === 1) ny = -Math.sign(dy); else nz = -Math.sign(dz); }
  }
  if (roofs.length) { const r = rayRoof(ox, oy, oz, dx, dy, dz, best); if (r && r.t < best) return { t: r.t, hit: true, nx: r.nx, ny: r.ny, nz: r.nz, roof: r.r }; }
  return { t: best, hit, nx, ny, nz };
}
export function clear(ax, ay, az, bx, by, bz) { const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 1; return ray(ax, ay, az, dx / L, dy / L, dz / L, L).t >= L - .05; }
export function pushOut(p, r, h) { // cercle contre boîtes ; renvoie la hauteur du sol
  let floor = 0;
  for (let it = 0; it < 2; it++) for (const b of boxes) {
    if (b.y1 <= p.y + .46 || b.y0 >= p.y + h) continue;
    const qx = Math.max(b.x0, Math.min(p.x, b.x1)), qz = Math.max(b.z0, Math.min(p.z, b.z1)); let dx = p.x - qx, dz = p.z - qz; const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = qx + dx / d * r; p.z = qz + dz / d * r; }
    else { const o = [[p.x - b.x0, -1, 0], [b.x1 - p.x, 1, 0], [p.z - b.z0, 0, -1], [b.z1 - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0]; p.x += o[1] * (o[0] + r); p.z += o[2] * (o[0] + r); }
  }
  for (const b of boxes) if (b.y1 <= p.y + .46 && b.y1 > floor && p.x > b.x0 - r * .6 && p.x < b.x1 + r * .6 && p.z > b.z0 - r * .6 && p.z < b.z1 + r * .6) floor = b.y1;
  if (roofs.length) { for (const q of roofs) { if (p.x < q.x0 - r || p.x > q.x1 + r || p.z < q.z0 - r || p.z > q.z1 + r || p.y + h < q.y) continue; // pan de toit trop haut devant soi : il fait mur, on ne passe plus au travers
      const d = Math.abs(q.az ? p.x - q.m : p.z - q.m) / q.hw, hh = q.y + q.rise * (1 - Math.min(1, d)); if (hh <= p.y + .6) continue;
      const o = [[p.x - (q.x0 - r), -1, 0], [(q.x1 + r) - p.x, 1, 0], [p.z - (q.z0 - r), 0, -1], [(q.z1 + r) - p.z, 0, 1]].sort((a, c) => a[0] - c[0])[0]; p.x += o[1] * o[0]; p.z += o[2] * o[0]; }
    const ry = roofY(p.x, p.z); if (ry > floor && ry <= p.y + .6) floor = ry; }
  return floor;
}

// ---------- navigation A* sur grille d'un mètre ----------
let GX = -82, GZ = -76, GW = 98, GH = 146, grid = new Uint8Array(GW * GH);
export function bakeNav() { grid.fill(0); for (const b of boxes) { if (b.y1 < .5 || b.y0 > 1.7) continue; const m = .42; for (let z = Math.max(0, Math.floor(b.z0 - m - GZ)); z <= Math.min(GH - 1, Math.floor(b.z1 + m - GZ)); z++) for (let x = Math.max(0, Math.floor(b.x0 - m - GX)); x <= Math.min(GW - 1, Math.floor(b.x1 + m - GX)); x++) { const cx = GX + x + .5, cz = GZ + z + .5; if (cx > b.x0 - m && cx < b.x1 + m && cz > b.z0 - m && cz < b.z1 + m) grid[z * GW + x] = 1; } } }
export function blockNav(W, docks = []) { for (const [cx, cz, hx, hz] of W) for (let z = Math.floor(cz - hz - GZ); z <= Math.floor(cz + hz - GZ); z++) for (let x = Math.floor(cx - hx - GX); x <= Math.floor(cx + hx - GX); x++) { if (x < 0 || z < 0 || x >= GW || z >= GH) continue; const px = GX + x + .5, pz = GZ + z + .5; if (docks.some(([a, b, c, d]) => px > a && px < b && pz > c && pz < d)) continue; grid[z * GW + x] = 1; } }
export const free = (x, z) => { const i = Math.floor(x - GX), j = Math.floor(z - GZ); return i >= 0 && j >= 0 && i < GW && j < GH && !grid[j * GW + i]; };
const cellNear = (x, z) => { for (let r = 0; r < 6; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (Math.max(Math.abs(a), Math.abs(b)) === r && free(x + a, z + b)) return Math.floor(z + b - GZ) * GW + Math.floor(x + a - GX); return -1; };
let G = new Float32Array(GW * GH), from = new Int32Array(GW * GH), mark = new Int32Array(GW * GH), run = 0;
export function path(ax, az, bx, bz) {
  const s = cellNear(ax, az), e = cellNear(bx, bz); if (s < 0 || e < 0) return null; run++;
  const ex = e % GW, ez = (e / GW) | 0, heap = [[0, s]]; G[s] = 0; mark[s] = run; from[s] = -1; const done = new Set();
  const push = n => { let i = heap.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break;[heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[i][0] <= heap[c][0]) break;[heap[c], heap[i]] = [heap[i], heap[c]]; i = c; } } return r; };
  while (heap.length) {
    const [, c] = pop(); if (c === e) { const out = []; for (let k = e; k >= 0; k = from[k]) out.push([GX + k % GW + .5, GZ + ((k / GW) | 0) + .5]); return out.reverse(); }
    if (done.has(c)) continue; done.add(c); const x = c % GW, z = (c / GW) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const X = x + dx, Z = z + dz; if (X < 0 || Z < 0 || X >= GW || Z >= GH) continue; const k = Z * GW + X; if (grid[k] || (dx && dz && (grid[z * GW + X] || grid[Z * GW + x]))) continue; const g = G[c] + (dx && dz ? 1.414 : 1); if (mark[k] !== run || g < G[k]) { mark[k] = run; G[k] = g; from[k] = c; push([g + Math.hypot(X - ex, Z - ez), k]); } }
  }
  return null;
}
