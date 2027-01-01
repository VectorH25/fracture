// Direction artistique « TORDAM », rue de la République (Pontarlier) : vie en façade et encombrement aérien.
// 100 % décoratif : aucune boîte de collision, aucun effet sur les tirs ni le grappin. Tirage isolé (graine fixe).
// Les fenêtres et vitrines sont lues dans la géométrie des immeubles 3D (vitres repérées par aVit), pour que
// jardinières et stores tombent pile sous les appuis et au-dessus des vitrines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let sd = 918273; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

import { ray } from './world.js';

// façade : mur plan perpendiculaire à l'axe ax ('x' : mur en x = c, qui court le long de z), normale n vers la rue, étendue a0–a1
const FACES_PONT = [{ ax: 'x', c: -9, n: 1, a0: 2.6, a1: 98.4 }, { ax: 'x', c: -10.6, n: 1, a0: 98.8, a1: 158 }, { ax: 'x', c: 8.2, n: -1, a0: 2.6, a1: 97.4 }];
const pos = (F, a, off) => F.ax === 'x' ? [F.c + F.n * off, a] : [a, F.c + F.n * off];
const ryDe = F => F.ax === 'x' ? (F.n > 0 ? 0 : Math.PI) : (F.n > 0 ? -Math.PI / 2 : Math.PI / 2);
// Adria : façades lues dans les emplacements des modules 3D (une par plan de mur)
function facesDeModules(glbs, emprise) {
  const M = new Map();
  for (const e of glbs || []) { const f = e.face; if (!f || !'eswn'.includes(f)) continue; const E = emprise, F = f === 'e' ? { ax: 'x', c: E ? e.x1 : e.x0, n: 1, a0: e.z0, a1: e.z1 } : f === 'w' ? { ax: 'x', c: E ? e.x0 : e.x1, n: -1, a0: e.z0, a1: e.z1 } : f === 's' ? { ax: 'z', c: E ? e.z1 : e.z0, n: 1, a0: e.x0, a1: e.x1 } : { ax: 'z', c: E ? e.z0 : e.z1, n: -1, a0: e.x0, a1: e.x1 }; /* emprise : le modèle couvre tout l'immeuble (villes) ; sinon tranche de façade posée devant le mur (Adria) */
    const k = `${F.ax}${F.n}${Math.round(F.c * 10)}`, q = M.get(k); if (q) { q.a0 = Math.min(q.a0, F.a0); q.a1 = Math.max(q.a1, F.a1); } else M.set(k, F); }
  return [...M.values()].filter(F => F.a1 - F.a0 > 3);
}

// --- vitres : triangles aVit = 1 regroupés en panneaux, puis en baies
const cacheVit = new Map();
function panneauxLocaux(g) {
  if (cacheVit.has(g.uuid)) return cacheVit.get(g.uuid);
  const P = g.attributes.position, V = g.attributes.aVit, out = [];
  if (V) { const n = P.count / 3 | 0, par = new Int32Array(n).map((_, i) => i), f = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }, cle = new Map();
    for (let t = 0; t < n; t++) { if (V.getX(t * 3) < .5) continue; for (let k = 0; k < 3; k++) { const i = t * 3 + k, key = `${Math.round(P.getX(i) * 50)},${Math.round(P.getY(i) * 50)},${Math.round(P.getZ(i) * 50)}`, o = cle.get(key); if (o == null) cle.set(key, t); else par[f(t)] = f(o); } }
    const bb = new Map(); for (let t = 0; t < n; t++) { if (V.getX(t * 3) < .5) continue; const r = f(t); let b = bb.get(r); if (!b) bb.set(r, b = new THREE.Box3()); for (let k = 0; k < 3; k++) b.expandByPoint(new THREE.Vector3().fromBufferAttribute(P, t * 3 + k)); }
    for (const b of bb.values()) out.push(b); }
  cacheVit.set(g.uuid, out); return out;
}
function baies(group, FACES) {
  const L = [], m = new THREE.Matrix4(), faceDe = (ax, c, a) => FACES.find(F => F.ax === ax && Math.abs(c - F.c) < 1.2 && a > F.a0 - .5 && a < F.a1 + .5);
  group.traverse(o => { if (!o.isInstancedMesh || o.material?.name !== 'unie') return; const loc = panneauxLocaux(o.geometry); if (!loc.length) return;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld);
      for (const b of loc) { const w = b.clone().applyMatrix4(m), sx = w.max.x - w.min.x, sz = w.max.z - w.min.z, cx = (w.min.x + w.max.x) / 2, cz = (w.min.z + w.max.z) / 2;
        if (sx < .35 && sz > .3) { const F = faceDe('x', cx, cz); if (F) L.push({ F, z0: w.min.z, z1: w.max.z, y0: w.min.y, y1: w.max.y }); }
        else if (sz < .35 && sx > .3) { const F = faceDe('z', cz, cx); if (F) L.push({ F, z0: w.min.x, z1: w.max.x, y0: w.min.y, y1: w.max.y }); } } } });
  // panneaux voisins d'une même baie fusionnés (meneaux, petits bois)
  L.sort((a, b) => FACES.indexOf(a.F) - FACES.indexOf(b.F) || a.z0 - b.z0); const B = [];
  for (const p of L) { const q = B.find(b => b.F === p.F && p.z0 < b.z1 + .16 && p.z1 > b.z0 - .16 && p.y0 < b.y1 + .2 && p.y1 > b.y0 - .2); if (q) { q.z0 = Math.min(q.z0, p.z0); q.z1 = Math.max(q.z1, p.z1); q.y0 = Math.min(q.y0, p.y0); q.y1 = Math.max(q.y1, p.y1); } else B.push({ ...p }); }
  return B;
}

// --- matières et textures (faites ici)
const bois = cv(256, 256, (g, w, h) => { g.fillStyle = '#6b5a47'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const y = i * 51; g.fillStyle = ['#72604b', '#66553f', '#6f5d49', '#5f503f', '#6a5944'][i]; g.fillRect(0, y + 3, w, 46); for (let k = 0; k < 40; k++) { g.strokeStyle = `rgba(40,30,20,${.08 + hr() * .12})`; g.beginPath(); const yy = y + 5 + hr() * 42; g.moveTo(0, yy); g.bezierCurveTo(80, yy + hr() * 4 - 2, 170, yy + hr() * 4 - 2, 256, yy); g.stroke(); } g.fillStyle = '#2e241b'; g.fillRect(0, y, w, 3); g.fillStyle = '#3a3026'; for (const x of [14, 242]) { g.beginPath(); g.arc(x, y + 14, 3, 0, 7); g.arc(x, y + 38, 3, 0, 7); g.fill(); } } g.fillStyle = 'rgba(45,35,25,.55)'; g.fillRect(0, 0, 18, h); g.fillRect(w - 18, 0, 18, h); });
const douves = cv(256, 128, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = ['#6a5845', '#5e4e3d', '#725f4a', '#645341'][i % 4]; g.fillRect(i * 16, 0, 16, h); g.fillStyle = 'rgba(30,22,16,.6)'; g.fillRect(i * 16, 0, 1.5, h); } for (const y of [14, 50, 78, 114]) { g.fillStyle = '#2b2a28'; g.fillRect(0, y - 5, w, 9); g.fillStyle = 'rgba(120,110,95,.25)'; g.fillRect(0, y - 5, w, 2); } });
const rayures = c => cv(256, 128, (g, w, h) => { g.clearRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d8cfbd' : c; g.fillRect(i * 32, 0, 32, 96); } /* lambrequin à festons */ for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#d8cfbd' : c; g.beginPath(); g.moveTo(i * 32, 96); g.lineTo(i * 32 + 32, 96); g.lineTo(i * 32 + 32, 104); g.arc(i * 32 + 16, 104, 16, 0, Math.PI); g.closePath(); g.fill(); } g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 92, w, 3); });
const enseigne = cv(512, 256, (g, w, h) => { const C = [['#3c4a3a', '#c9b98f'], ['#5a2c26', '#d2c39a'], ['#2d3a48', '#cdbf99'], ['#4a3b2a', '#d8c9a0']]; C.forEach(([f, t], k) => { const x = (k % 2) * 256, y = (k / 2 | 0) * 128; g.fillStyle = f; g.fillRect(x + 4, y + 4, 248, 120); g.strokeStyle = t; g.lineWidth = 5; g.strokeRect(x + 14, y + 14, 228, 100); g.fillStyle = t; g.strokeStyle = t; g.lineWidth = 7; g.save(); g.translate(x + 128, y + 64);
  if (k === 0) { g.beginPath(); g.arc(-30, 0, 18, 0, 7); g.stroke(); g.fillRect(-12, -4, 66, 8); g.fillRect(34, 0, 7, 18); g.fillRect(48, 0, 7, 14); } // clé
  else if (k === 1) { g.beginPath(); g.ellipse(-16, 4, 22, 26, .5, 0, 7); g.stroke(); g.beginPath(); g.ellipse(16, 4, 22, 26, -.5, 0, 7); g.stroke(); } // bretzel
  else if (k === 2) { g.fillRect(-26, -20, 44, 44); g.beginPath(); g.arc(24, 2, 12, -1.6, 1.6); g.stroke(); g.fillRect(-36, 26, 66, 6); } // tasse
  else { g.beginPath(); g.moveTo(-40, -22); g.lineTo(40, 22); g.moveTo(-40, 22); g.lineTo(40, -22); g.stroke(); g.beginPath(); g.arc(-44, -24, 10, 0, 7); g.arc(-44, 24, 10, 0, 7); g.stroke(); } // ciseaux
  g.restore(); }); });
const M = {
  fer: new THREE.MeshStandardMaterial({ color: 0x1c1b1a, roughness: .6, metalness: .5, name: 'td_fer' }),
  cable: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: .8, metalness: 0, name: 'td_cable' }),
  bac: new THREE.MeshStandardMaterial({ color: 0x48483c, roughness: .85, metalness: .1, name: 'td_bac' }),
  feuille: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9, metalness: 0, name: 'td_feuille' }),
  bois: new THREE.MeshStandardMaterial({ map: bois, roughness: .9, metalness: 0, name: 'td_caisse' }),
  douves: new THREE.MeshStandardMaterial({ map: douves, roughness: .85, metalness: .05, name: 'td_tonneau' }),
  enseigne: new THREE.MeshStandardMaterial({ map: enseigne, roughness: .8, metalness: 0, name: 'td_enseigne' }),
};
const store = c => new THREE.MeshStandardMaterial({ map: rayures(c), alphaTest: .5, side: THREE.DoubleSide, roughness: .95, metalness: 0, name: 'td_store' });

// --- géométries
function geoStore() { // toile inclinée (1 m de large, 1,15 m de saillie, 0,45 m de pente) et lambrequin de 0,3 m
  const P = [0, 0, 0, 1.15, -.45, 0, 1.15, -.45, 1, 0, 0, 1, 1.15, -.45, 0, 1.15, -.75, 0, 1.15, -.75, 1, 1.15, -.45, 1], U = [0, 1, 0, .25, 1, .25, 1, 1, 0, .25, 0, 0, 1, 0, 1, .25];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); g.translate(0, 0, -.5); g.computeVertexNormals(); return g;
}
function geoPotence() { // potence en fer forgé : bras, jambe de force, volute ; le long de +X depuis le mur
  const L = [], bx = (w, h, d, x, y, z, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateZ(rz); g.translate(x, y, z); L.push(g); };
  bx(1.0, .035, .035, .5, 0, 0); bx(.04, .3, .06, .02, -.1, 0); bx(.62, .025, .025, .28, -.2, 0, .5);
  const t = new THREE.TorusGeometry(.11, .012, 3, 10, Math.PI * 1.5); t.translate(.62, -.1, 0); L.push(t); const t2 = new THREE.TorusGeometry(.06, .01, 3, 8, Math.PI * 1.5); t2.rotateZ(Math.PI); t2.translate(.32, -.07, 0); L.push(t2);
  for (const x of [.58, .92]) bx(.01, .12, .01, x, -.07, 0);
  return mergeGeometries(L.map(g => g.toNonIndexed()));
}
function geoPanneau(cell) { const g = new THREE.BoxGeometry(.62, .34, .035), u = g.attributes.uv, ox = (cell % 2) * .5, oy = (cell / 2 | 0) * .5; for (let i = 0; i < u.count; i++) u.setXY(i, ox + u.getX(i) * .5, 1 - (oy + (1 - u.getY(i)) * .5)); g.translate(.75, -.33, 0); return g.toNonIndexed(); }
function geoTonneau() { const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(new THREE.Vector2(.27 + Math.sin(t * Math.PI) * .05, t * .86)); } const g = new THREE.LatheGeometry(pts, 10); const c = new THREE.CircleGeometry(.27, 10); c.rotateX(-Math.PI / 2); c.translate(0, .86, 0); const u = c.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .06, u.getY(i) * .3); return mergeGeometries([g.toNonIndexed(), c.toNonIndexed()]); }

function inst(group, geo, mat, L, ombre = true, max = 400) {
  if (!L.length) return null; if (L.length > max) { const k = L.length / max; L = L.filter((_, i) => Math.floor(i / k) !== Math.floor((i - 1) / k) || i === 0).slice(0, max); } /* plafond par carte : le décor reste léger même sur les grandes villes */ const im = new THREE.InstancedMesh(geo, mat, L.length), col = new THREE.Color();
  L.forEach((e, i) => { im.setMatrixAt(i, e.m); if (e.c != null) im.setColorAt(i, col.set(e.c)); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = ombre; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.glb = 'tordam'; group.add(im); return im;
}
const mat4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// réglages par famille de ville : jardinières, stores, enseignes, câbles, caisses (probabilités)
const FAM = { pont: [.38, .7, .55, 1, 1], adria: [.34, .35, .55, 1, 0], com: [.34, .55, .45, .8, .35], ita: [.36, .5, .4, .9, .3], med: [.16, .6, .35, 1, .3], val: [.12, .4, .3, 1.3, .3], kra: [.3, .5, .45, .7, .3], nyc: [.08, .65, .25, .6, .35], kyo: [0, 0, .45, 1.4, .25] };
const FAM_DE = { town: 'pont', adria: 'adria', besac: 'com', mont: 'com', orn: 'com', belf: 'com', mout: 'com', mort: 'com', vau: 'com', ita: 'ita', alg: 'med', tun: 'med', val: 'val', kra: 'kra', nyc: 'nyc', kyo: 'kyo' };
// cfg : { ville: 'pont' | 'adria' | id de carte, glbs } ; tirage isolé propre à chaque ville (l'ordre de chargement ne change rien)
export function decorRue(group, pts = {}, cfg = { ville: 'pont' }) {
  const PONT = cfg.ville === 'pont', ADR = cfg.ville === 'adria', FACES = PONT ? FACES_PONT : facesDeModules(cfg.glbs, !ADR), P = FAM[FAM_DE[cfg.id] || (PONT ? 'pont' : ADR ? 'adria' : 'com')];
  sd = PONT ? 918273 : 552211 + [...String(cfg.id || cfg.ville)].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 99991; hr(); hr();
  group.updateMatrixWorld(true); const B = baies(group, FACES), stats = { faces: FACES.length, baies: B.length };
  const jard = [], feu = [], stores = [[], [], []], pot = [], pan = [[], [], [], []], caisses = [], tonneaux = [];
  const GREENS = [0x55603f, 0x4a5639, 0x5f6a46, 0x66704c], FLEURS = [0x8e4a4a, 0x9a6a72, 0xb09a6a, 0x7d5a6e];
  const G0 = PONT ? 4.2 : ADR ? 4.6 : 3.6, YS = PONT ? 3.55 : ADR ? 4.0 : 3.7; // premier étage
  // densité plafonnée par carte (grandes villes) : jardinières ~300, stores ~180, enseignes ~60
  const nJ = B.filter(b => b.y0 >= G0 && b.z1 - b.z0 <= 2.2).length || 1, pJ = Math.min(P[0], 300 / nJ);
  // jardinières fines sous les appuis des étages
  for (const b of B) { if (b.y0 < G0 || b.z1 - b.z0 > 2.2 || hr() > pJ) continue; const F = b.F, ry = ryDe(F), w = b.z1 - b.z0 + .12, ac = (b.z0 + b.z1) / 2, y = b.y0 - .19, [x, z] = pos(F, ac, .13);
    jard.push({ m: mat4(x, y + .08, z, ry, .2, .16, w) });
    const n = Math.max(3, Math.round(w * 5)); for (let i = 0; i < n; i++) { const a = ac - w / 2 + (i + .5) * w / n + (hr() - .5) * .08, s = .09 + hr() * .07, fl = hr() < .22, [px, pz] = pos(F, a, .13 + (hr() - .5) * .06); feu.push({ m: mat4(px, y + .2 + hr() * .05, pz, hr() * 6, s * 1.3, s * (fl ? .8 : 1.2), s * 1.3), c: fl ? FLEURS[hr() * 4 | 0] : GREENS[hr() * 4 | 0] }); if (hr() < .3) { const [qx, qz] = pos(F, a, .21); feu.push({ m: mat4(qx, y + .04, qz, hr() * 6, .05, .16, .07), c: GREENS[hr() * 4 | 0] }); } } }
  // stores à festons au-dessus des vitrines du rez-de-chaussée (Adria en a déjà sur ses arcades : moins)
  const vitrines = B.filter(b => b.y0 < 1.6 && b.y1 > 1.9 && b.y1 < 4.2 && b.z1 - b.z0 > 1.1);
  const pS = Math.min(P[1], 180 / (vitrines.length || 1)), pE = Math.min(P[2], 60 / (vitrines.length * .15 || 1)); for (const b of vitrines) { if (hr() > pS) continue; const F = b.F, w = b.z1 - b.z0 + .35, ac = (b.z0 + b.z1) / 2, y = Math.min(YS, b.y1 + .28), [x, z] = pos(F, ac, .02); stores[hr() * 3 | 0].push({ m: mat4(x, y, z, ryDe(F), 1, 1, w) }); }
  // enseignes en fer forgé, perpendiculaires aux façades, entre deux vitrines
  { let last = null; for (const b of vitrines) { if ((last && last.F === b.F && Math.abs(b.z0 - last.z0) < 14) || hr() > pE || pot.length >= 60) continue; last = b; const F = b.F, [x, z] = pos(F, b.z0 - .35, .02), m = mat4(x, YS, z, ryDe(F)); pot.push({ m }); pan[hr() * 4 | 0].push({ m }); } }
  // caisses et tonneaux groupés contre le mur aveugle (Pontarlier, n° 129–158) et au pied des murs sans vitrine
  const groupe = (F, a) => { const k = hr(), ry = ryDe(F); for (let i = 0; i < 2 + (k * 3 | 0); i++) { const da = (hr() - .5) * 2.2; if (hr() < .55) { const s = .55 + hr() * .25, [x, z] = pos(F, a + da, s / 2 + .04); caisses.push({ m: mat4(x, s / 2, z, ry + (hr() - .5) * .5, s, s, s) }); if (hr() < .4) { const [x2, z2] = pos(F, a + da + (hr() - .5) * .2, s / 2 + .06); caisses.push({ m: mat4(x2, s + .21, z2, hr(), .42, .42, .42) }); } } else { const [x, z] = pos(F, a + da, .32); tonneaux.push({ m: mat4(x, 0, z, hr() * 6) }); } } };
  if (PONT) for (const a of [133, 141.5, 152]) groupe(FACES[1], a); if (P[4] > 0) for (const F of PONT ? [FACES[0], FACES[2]] : FACES) { let run0 = F.a0 + 1; const gl = B.filter(b => b.F === F && b.y0 < 1.6).sort((a, b) => a.z0 - b.z0); for (const b of gl.concat([{ z0: F.a1 - 1 }])) { if (b.z0 - run0 > 5.5 && hr() < (PONT ? .6 : P[4])) groupe(F, (run0 + b.z0) / 2); run0 = b.z1 ?? run0; } }
  // câbles : en travers de la rue (Pontarlier : entre les deux rangs ; Adria : vers le mur d'en face trouvé par un rayon), et le long des façades
  const tubes = []; const cable = (a, b, sag) => { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14; P.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))); } tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 12, .024, 3, false).toNonIndexed()); };
  if (PONT) for (let z = 6 + hr() * 3; z < 96; z += 5.5 + hr() * 5) { const za = z + (hr() - .5) * 3, zb = z + (hr() - .5) * 5; cable(new THREE.Vector3(-8.95, 6.6 + hr() * 2.2, za), new THREE.Vector3(8.15, 6.6 + hr() * 2.2, zb), .35 + hr() * .45); if (hr() < .55) cable(new THREE.Vector3(-8.95, 7.5 + hr(), za + .4), new THREE.Vector3(8.15, 7.5 + hr(), zb + .5), .5 + hr() * .3); }
  else for (const F of FACES) for (let a = F.a0 + 2 + hr() * 3; a < F.a1 - 1; a += (6 + hr() * 6) / P[3]) { const y = 6.8 + hr() * 2.4, [x, z] = pos(F, a, .06), dx = F.ax === 'x' ? F.n : 0, dz = F.ax === 'z' ? F.n : 0; let h = null; try { h = ray(x, y, z, dx, 0, dz, 26); } catch (e) {} if (!h?.hit || !(h.t > 5) || h.t > 25.5) continue; const da = (hr() - .5) * 3; cable(new THREE.Vector3(x, y, z), new THREE.Vector3(x + dx * (h.t - .08) + (F.ax === 'z' ? da : 0), y + (hr() - .5) * 1.6, z + dz * (h.t - .08) + (F.ax === 'x' ? da : 0)), .3 + hr() * .5); }
  for (const F of FACES) for (let a = F.a0 + 2; a < F.a1 - 8; a += (14 + hr() * 10) / P[3]) { const y = (PONT ? 4.05 : ADR ? 4.5 : 3.95) + hr() * .3, L = 6 + hr() * 5, [x, z] = pos(F, a, .06), [x2, z2] = pos(F, a + L, .06); cable(new THREE.Vector3(x, y, z), new THREE.Vector3(x2, y + (hr() - .5) * .2, z2), .12); }
  if (tubes.length) { const tb = tubes.length > 260 ? tubes.filter((_, i) => i % Math.ceil(tubes.length / 260) === 0) : tubes; const m = new THREE.Mesh(mergeGeometries(tb), M.cable); m.userData.glb = 'tordam'; group.add(m); }
  // bacs de rue (remplacent les anciens pots à boules) : caisson fin en bois sombre, feuillage dense
  const bacs = [];
  for (const [x, z] of pts.pots || []) { bacs.push({ m: mat4(x, .32, z, 0, 1.0, .64, 1.0) }); for (let i = 0; i < 26; i++) { const a = hr() * 6.28, r = Math.sqrt(hr()) * .42, fl = hr() < .18, s = .1 + hr() * .09; feu.push({ m: mat4(x + Math.cos(a) * r, .68 + hr() * .22 * (1 - r), z + Math.sin(a) * r, hr() * 6, s * 1.2, s * (fl ? .7 : 1.1), s * 1.2), c: fl ? FLEURS[hr() * 4 | 0] : GREENS[hr() * 4 | 0] }); } }
  // pose
  inst(group, new THREE.BoxGeometry(1, 1, 1), M.bac, jard, true, 2000);
  inst(group, new THREE.IcosahedronGeometry(1, 0), M.feuille, feu, false, 1e5); /* feuillage léger : 20 triangles par touffe, 3 000 touffes au plus */
  const gs = geoStore(); ['#7a3a32', '#4f5d48', '#4d5866'].forEach((c, i) => inst(group, gs, store(c), stores[i]));
  inst(group, geoPotence(), M.fer, pot, true, 1e4); pan.forEach((L, i) => inst(group, geoPanneau(i), M.enseigne, L, true, 1e4));
  inst(group, new THREE.BoxGeometry(1, 1, 1), M.bois, caisses.concat(bacs.map(b => ({ m: b.m })))); inst(group, geoTonneau(), M.douves, tonneaux);
  Object.assign(stats, { jardinieres: jard.length, stores: stores.flat().length, enseignes: pot.length, caisses: caisses.length, tonneaux: tonneaux.length, cables: tubes.length });
  (window.__tordam ||= {})[cfg.id || cfg.ville] = stats; return stats;
}
