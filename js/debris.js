// Destruction : débris physiques qui volent, rebondissent et restent au sol, impacts de balles persistants,
// sol noirci par les explosions, chiffres de dégâts au point d'impact, poussière épaisse.
import * as THREE from 'three';

const R = Math.random, rr = (a, b) => a + R() * (b - a);
const MAT = { pierre: [0x9c907a, .9], crepi: [0xb8ae9c, .92], bois: [0x5a3c24, .85], metal: [0x34363a, .45], verre: [0x9fb4bf, .15], tuile: [0x7c3d2a, .8] };

export class Debris {
  constructor(scene, floorAt, cam) {
    this.scene = scene; this.floorAt = floorAt; this.cam = cam; this.list = []; this.N = 520;
    // éclats irréguliers : quelques formes de base déformées
    const forme = (w, h, d, k) => { const g = new THREE.BoxGeometry(w, h, d, 1, 1, 1).toNonIndexed(), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 + (Math.sin(i * 7.1 + k) * .25)), p.getY(i) * (1 + Math.cos(i * 3.3 + k) * .3), p.getZ(i) * (1 + Math.sin(i * 5.7 + k * 2) * .25)); g.computeVertexNormals(); return g; };
    this.mesh = {};
    const types = { bloc: forme(.26, .19, .22, 1), eclat: forme(.09, .06, .08, 2), planche: forme(.7, .05, .12, 3), tole: forme(.3, .02, .22, 4) };
    for (const [k, g] of Object.entries(types)) { const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: .85, envMapIntensity: .5 }), this.N); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 3), 3); m.count = 0; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; scene.add(m); this.mesh[k] = { m, items: [] }; }
    // impacts de balles et sol noirci : décalques sur un seul maillage chacun
    const tex = (f) => { const c = document.createElement('canvas'); c.width = c.height = 128; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const trou = tex(g => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 60); q.addColorStop(0, 'rgba(10,8,6,1)'); q.addColorStop(.18, 'rgba(25,20,16,.95)'); q.addColorStop(.35, 'rgba(70,62,52,.55)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); g.strokeStyle = 'rgba(30,25,20,.6)'; for (let i = 0; i < 7; i++) { const a = R() * 6.28; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * rr(20, 55), 64 + Math.sin(a) * rr(20, 55)); g.stroke(); } });
    const brule = tex(g => { const q = g.createRadialGradient(64, 64, 4, 64, 64, 62); q.addColorStop(0, 'rgba(8,7,6,.95)'); q.addColorStop(.5, 'rgba(20,16,12,.7)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${R() * .5})`; const a = R() * 6.28, r = rr(20, 60); g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, rr(2, 8), 0, 7); g.fill(); } });
    this.decals = {}; for (const [k, t, n] of [['trou', trou, 360], ['brule', brule, 40]]) { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 }), n); m.count = 0; m.frustumCulled = false; m.renderOrder = 2; scene.add(m); this.decals[k] = { m, i: 0, n }; }
    // chiffres de dégâts
    this.layer = document.createElement('div'); this.layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:6;overflow:hidden;font:800 22px/1 "Saira Condensed",Impact,sans-serif'; document.body.appendChild(this.layer); this.nums = [];
    this.M = new THREE.Matrix4(); this.Q = new THREE.Quaternion(); this.E = new THREE.Euler(); this.S = new THREE.Vector3(); this.P = new THREE.Vector3(); this.c = new THREE.Color();
  }
  // un débris : type, matière, position, vitesse
  jette(type, mat, x, y, z, vx, vy, vz, s = 1) { const B = this.mesh[type]; if (!B) return; if (B.items.length >= this.N) B.items.shift(); B.items.push({ x, y, z, vx, vy, vz, rx: R() * 6, ry: R() * 6, rz: R() * 6, wx: rr(-12, 12), wy: rr(-12, 12), wz: rr(-12, 12), s: Math.min(1.3, s * rr(.5, 1)), col: MAT[mat] ? MAT[mat][0] : mat, l: rr(.7, 1.15), repos: 0, t: 0 }); }
  decal(k, x, y, z, nx, ny, nz, s) { const D = this.decals[k], n = this.P.set(nx, ny, nz).normalize(); this.Q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); const tw = new THREE.Quaternion().setFromAxisAngle(n, R() * 6.28); this.Q.premultiply(tw); this.M.compose(new THREE.Vector3(x + nx * .015, y + ny * .015, z + nz * .015), this.Q, this.S.set(s, s, s)); D.m.setMatrixAt(D.i, this.M); D.i = (D.i + 1) % D.n; D.m.count = Math.min(D.n, D.m.count + 1); D.m.instanceMatrix.needsUpdate = true; }
  // impact de balle sur le décor : trou, éclats, poussière (via fx de la scène)
  impact(x, y, z, nx, ny, nz, fx) { this.decal('trou', x, y, z, nx, ny, nz, rr(.07, .12)); const mat = y < .1 ? 'pierre' : R() < .5 ? 'crepi' : 'pierre'; for (let i = 0; i < 3; i++) this.jette('eclat', mat, x + nx * .05, y + ny * .05, z + nz * .05, nx * rr(1, 3.5) + rr(-1, 1), ny * rr(1, 3) + rr(.5, 2.5), nz * rr(1, 3.5) + rr(-1, 1), rr(.3, .7)); if (fx && R() < .5) fx.puff?.(x, z, 2); }
  // explosion : gros blocs, éclats, planches, tôles ; sol noirci ; si un mur est proche, il se fend et crache ses pierres
  boom(x, y, z, size, mur) { this.decal('brule', x, Math.max(.02, y - .9 * 0) + .0, z, 0, 1, 0, 2.2 + size * 1.6); const n = Math.round(26 * Math.min(2.2, size));
    for (let i = 0; i < n; i++) { const a = R() * 6.28, h = rr(.25, 1), sp = rr(5, 13) * Math.min(1.6, size), t = R(); this.jette(t < .45 ? 'bloc' : t < .8 ? 'eclat' : t < .92 ? 'planche' : 'tole', t < .8 ? (R() < .5 ? 'pierre' : 'crepi') : t < .92 ? 'bois' : 'metal', x + rr(-.4, .4), y + rr(.1, .6), z + rr(-.4, .4), Math.cos(a) * sp * (1 - h * .5), sp * h * 1.1 + 2, Math.sin(a) * sp * (1 - h * .5), rr(.7, 1.6) * Math.min(1.5, size)); }
    if (mur) { const [mx, my, mz, nx, nz] = mur; for (let i = 0; i < 18; i++) this.jette(R() < .6 ? 'bloc' : 'eclat', R() < .5 ? 'pierre' : 'crepi', mx + rr(-1, 1) * Math.abs(nz) + nx * .2, my + rr(-1, 1.2), mz + rr(-1, 1) * Math.abs(nx) + nz * .2, nx * rr(3, 9) + rr(-1.5, 1.5), rr(1, 6), nz * rr(3, 9) + rr(-1.5, 1.5), rr(1, 2.2)); for (let i = 0; i < 6; i++) this.decal('trou', mx + rr(-1.2, 1.2) * Math.abs(nz), my + rr(-1, 1.4), mz + rr(-1.2, 1.2) * Math.abs(nx), nx, 0, nz, rr(.3, .7)); } }
  // chiffre de dégâts à l'écran
  chiffre(x, y, z, v, tete) { if (this.nums.length > 24) this.nums.shift().el.remove(); const el = document.createElement('div'); el.textContent = Math.round(v); el.style.cssText = `position:absolute;left:0;top:0;color:${tete ? '#ffcf2e' : '#fff'};text-shadow:0 2px 3px #000a;font-size:${tete ? 28 : 21}px;will-change:transform`; this.layer.appendChild(el); this.nums.push({ el, x: x + rr(-.25, .25), y, z: z + rr(-.25, .25), t: 0, dx: rr(-30, 30) }); }
  update(dt) {
    for (const [k, B] of Object.entries(this.mesh)) { const L = B.items; B.m.count = L.length;
      for (let i = 0; i < L.length; i++) { const d = L[i]; d.t += dt;
        if (!d.repos) { d.vy -= 15 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt; const f = this.floorAt(d.x, d.z, d.y + .3); const hs = .06 * d.s;
          if (d.y < f + hs) { d.y = f + hs; if (Math.abs(d.vy) < 1.6) { d.vy = 0; d.vx *= .6; d.vz *= .6; d.wx *= .5; d.wy *= .5; d.wz *= .5; if (Math.hypot(d.vx, d.vz) < .25) { d.repos = 1; d.rx = Math.round(d.rx / 1.5708) * 1.5708; d.rz = Math.round(d.rz / 1.5708) * 1.5708; } } else { d.vy *= -.32; d.vx *= .7; d.vz *= .7; } } }
        this.Q.setFromEuler(this.E.set(d.rx, d.ry, d.rz)); this.M.compose(this.P.set(d.x, d.y, d.z), this.Q, this.S.set(d.s, d.s, d.s)); B.m.setMatrixAt(i, this.M); B.m.setColorAt(i, this.c.setHex(d.col).multiplyScalar(d.l)); }
      B.m.instanceMatrix.needsUpdate = true; if (B.m.instanceColor) B.m.instanceColor.needsUpdate = true; }
    const w = innerWidth, h = innerHeight; for (let i = this.nums.length - 1; i >= 0; i--) { const n = this.nums[i]; n.t += dt; const p = this.P.set(n.x, n.y + n.t * .9, n.z).project(this.cam); if (n.t > 1.1 || p.z > 1) { n.el.remove(); this.nums.splice(i, 1); continue; } const sc = n.t < .12 ? 1.6 - n.t * 5 : 1; n.el.style.transform = `translate(${(p.x * .5 + .5) * w + n.dx * n.t}px,${(-p.y * .5 + .5) * h}px) translate(-50%,-50%) scale(${sc})`; n.el.style.opacity = Math.min(1, (1.1 - n.t) * 3); }
  }
  vide() { for (const B of Object.values(this.mesh)) { B.items.length = 0; B.m.count = 0; } for (const D of Object.values(this.decals)) { D.m.count = 0; D.i = 0; } for (const n of this.nums) n.el.remove(); this.nums.length = 0; }
}
