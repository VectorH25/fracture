// Direction artistique « TORDAM », rue de la République (Pontarlier) : vie en façade et encombrement aérien.
// 100 % décoratif : aucune boîte de collision, aucun effet sur les tirs ni le grappin. Tirage isolé (graine fixe).
// Les fenêtres et vitrines sont lues dans la géométrie des immeubles 3D (vitres repérées par aVit), pour que
// jardinières et stores tombent pile sous les appuis et au-dessus des vitrines.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let sd = 918273; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
const cv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

// façades de la rue : plan x, normale vers la rue, étendue en z
const FACES = [{ x: -9, n: 1, z0: 2.6, z1: 98.4 }, { x: -10.6, n: 1, z0: 98.8, z1: 158 }, { x: 8.2, n: -1, z0: 2.6, z1: 97.4 }];
const faceDe = (x, z) => FACES.find(f => Math.abs(x - f.x) < 1.2 && z > f.z0 - .5 && z < f.z1 + .5);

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
function baies(group) {
  const L = [], m = new THREE.Matrix4();
  group.traverse(o => { if (!o.isInstancedMesh || o.material?.name !== 'unie') return; const loc = panneauxLocaux(o.geometry); if (!loc.length) return;
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); m.premultiply(o.matrixWorld);
      for (const b of loc) { const w = b.clone().applyMatrix4(m), sx = w.max.x - w.min.x, sz = w.max.z - w.min.z, cx = (w.min.x + w.max.x) / 2, cz = (w.min.z + w.max.z) / 2; if (sx > .35 || sz < .3) continue; const F = faceDe(cx, cz); if (!F) continue; L.push({ F, z0: w.min.z, z1: w.max.z, y0: w.min.y, y1: w.max.y }); } } });
  // panneaux voisins d'une même baie fusionnés (meneaux, petits bois)
  L.sort((a, b) => a.F.x - b.F.x || a.z0 - b.z0); const B = [];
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
  const t = new THREE.TorusGeometry(.11, .012, 5, 14, Math.PI * 1.5); t.translate(.62, -.1, 0); L.push(t); const t2 = new THREE.TorusGeometry(.06, .01, 5, 12, Math.PI * 1.5); t2.rotateZ(Math.PI); t2.translate(.32, -.07, 0); L.push(t2);
  for (const x of [.58, .92]) bx(.01, .12, .01, x, -.07, 0);
  return mergeGeometries(L.map(g => g.toNonIndexed()));
}
function geoPanneau(cell) { const g = new THREE.BoxGeometry(.62, .34, .035), u = g.attributes.uv, ox = (cell % 2) * .5, oy = (cell / 2 | 0) * .5; for (let i = 0; i < u.count; i++) u.setXY(i, ox + u.getX(i) * .5, 1 - (oy + (1 - u.getY(i)) * .5)); g.translate(.75, -.33, 0); return g.toNonIndexed(); }
function geoTonneau() { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(.27 + Math.sin(t * Math.PI) * .05, t * .86)); } const g = new THREE.LatheGeometry(pts, 14); const c = new THREE.CircleGeometry(.27, 14); c.rotateX(-Math.PI / 2); c.translate(0, .86, 0); const u = c.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * .06, u.getY(i) * .3); return mergeGeometries([g.toNonIndexed(), c.toNonIndexed()]); }

function inst(group, geo, mat, L, ombre = true) {
  if (!L.length) return null; const im = new THREE.InstancedMesh(geo, mat, L.length), col = new THREE.Color();
  L.forEach((e, i) => { im.setMatrixAt(i, e.m); if (e.c != null) im.setColorAt(i, col.set(e.c)); });
  im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = ombre; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.glb = 'tordam'; group.add(im); return im;
}
const mat4 = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, sz));

export function decorRue(group, pts = {}) {
  group.updateMatrixWorld(true); const B = baies(group), stats = { baies: B.length };
  const jard = [], feu = [], stores = [[], [], []], pot = [], pan = [[], [], [], []], caisses = [], tonneaux = [];
  const GREENS = [0x55603f, 0x4a5639, 0x5f6a46, 0x66704c], FLEURS = [0x8e4a4a, 0x9a6a72, 0xb09a6a, 0x7d5a6e];
  // jardinières fines sous les appuis des étages (une fenêtre sur trois environ)
  for (const b of B) { if (b.y0 < 4.2 || b.z1 - b.z0 > 2.2 || hr() > .38) continue; const F = b.F, w = b.z1 - b.z0 + .12, zc = (b.z0 + b.z1) / 2, x = F.x + F.n * .13, y = b.y0 - .19;
    jard.push({ m: mat4(x, y + .08, zc, 0, .2, .16, w) });
    const n = Math.max(3, Math.round(w * 5)); for (let i = 0; i < n; i++) { const z = zc - w / 2 + (i + .5) * w / n + (hr() - .5) * .08, s = .09 + hr() * .07, fl = hr() < .22; feu.push({ m: mat4(x + (hr() - .5) * .06, y + .2 + hr() * .05, z, hr() * 6, s * 1.3, s * (fl ? .8 : 1.2), s * 1.3), c: fl ? FLEURS[hr() * 4 | 0] : GREENS[hr() * 4 | 0] }); if (hr() < .3) feu.push({ m: mat4(x + F.n * .08, y + .04, z, hr() * 6, .05, .16, .07), c: GREENS[hr() * 4 | 0] }); } }
  // stores à festons au-dessus des vitrines du rez-de-chaussée
  const vitrines = B.filter(b => b.y0 < 1.6 && b.y1 > 1.9 && b.y1 < 3.8 && b.z1 - b.z0 > 1.1);
  for (const b of vitrines) { if (hr() > .7) continue; const F = b.F, w = b.z1 - b.z0 + .35, zc = (b.z0 + b.z1) / 2, y = Math.min(3.55, b.y1 + .28); stores[hr() * 3 | 0].push({ m: mat4(F.x + F.n * .02, y, zc, F.n > 0 ? 0 : Math.PI, 1, 1, w) }); }
  // enseignes en fer forgé, perpendiculaires aux façades, entre deux vitrines
  { let last = -99; for (const b of vitrines.sort((a, b) => a.F.x - b.F.x || a.z0 - b.z0)) { if (Math.abs(b.z0 - last) < 14 || hr() > .55) continue; last = b.z0; const F = b.F, z = b.z0 - .35, ry = F.n > 0 ? 0 : Math.PI, m = mat4(F.x + F.n * .02, 3.55, z, ry); pot.push({ m }); pan[hr() * 4 | 0].push({ m }); } }
  // caisses et tonneaux groupés contre le mur aveugle (n° 129–158, côté ouest) et au pied des murs sans vitrine
  const groupe = (x, n, z) => { const k = hr(); for (let i = 0; i < 2 + (k * 3 | 0); i++) { const dz = (hr() - .5) * 2.2; if (hr() < .55) { const s = .55 + hr() * .25, y = 0; caisses.push({ m: mat4(x + n * (s / 2 + .04), y + s / 2, z + dz, (hr() - .5) * .5, s, s, s) }); if (hr() < .4) caisses.push({ m: mat4(x + n * (s / 2 + .06), s + .21, z + dz + (hr() - .5) * .2, hr(), .42, .42, .42) }); } else tonneaux.push({ m: mat4(x + n * .32, 0, z + dz, hr() * 6) }); } };
  for (const z of [133, 141.5, 152]) groupe(-10.6, 1, z);
  for (const F of FACES.slice(0, 1).concat(FACES.slice(2))) { let run0 = F.z0 + 1; const gl = B.filter(b => b.F === F && b.y0 < 1.6).sort((a, b) => a.z0 - b.z0); for (const b of gl.concat([{ z0: F.z1 - 1 }])) { if (b.z0 - run0 > 5.5 && hr() < .6) groupe(F.x, F.n, (run0 + b.z0) / 2); run0 = b.z1 ?? run0; } }
  // câbles tendus en travers de la rue, avec leur flèche, et quelques uns le long des façades
  const tubes = []; const cable = (a, b, sag) => { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14; P.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3(0, -sag * 4 * t * (1 - t), 0))); } tubes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 20, .024, 4, false).toNonIndexed()); };
  for (let z = 6 + hr() * 3; z < 96; z += 5.5 + hr() * 5) { const za = z + (hr() - .5) * 3, zb = z + (hr() - .5) * 5; cable(new THREE.Vector3(-8.95, 6.6 + hr() * 2.2, za), new THREE.Vector3(8.15, 6.6 + hr() * 2.2, zb), .35 + hr() * .45); if (hr() < .55) cable(new THREE.Vector3(-8.95, 7.5 + hr(), za + .4), new THREE.Vector3(8.15, 7.5 + hr(), zb + .5), .5 + hr() * .3); }
  for (const F of FACES) for (let z = F.z0 + 2; z < F.z1 - 8; z += 14 + hr() * 10) { const y = 4.05 + hr() * .3; cable(new THREE.Vector3(F.x + F.n * .06, y, z), new THREE.Vector3(F.x + F.n * .06, y + (hr() - .5) * .2, z + 6 + hr() * 5), .12); }
  if (tubes.length) { const m = new THREE.Mesh(mergeGeometries(tubes), M.cable); m.userData.glb = 'tordam'; group.add(m); }
  // bacs de rue (remplacent les anciens pots à boules) : caisson fin en bois sombre cerclé de fer, feuillage dense
  const bacs = [];
  for (const [x, z] of pts.pots || []) { bacs.push({ m: mat4(x, .32, z, 0, 1.0, .64, 1.0) }); for (let i = 0; i < 26; i++) { const a = hr() * 6.28, r = Math.sqrt(hr()) * .42, fl = hr() < .18, s = .1 + hr() * .09; feu.push({ m: mat4(x + Math.cos(a) * r, .68 + hr() * .22 * (1 - r), z + Math.sin(a) * r, hr() * 6, s * 1.2, s * (fl ? .7 : 1.1), s * 1.2), c: fl ? FLEURS[hr() * 4 | 0] : GREENS[hr() * 4 | 0] }); } }
  // pose
  inst(group, new THREE.BoxGeometry(1, 1, 1), M.bac, jard);
  inst(group, new THREE.IcosahedronGeometry(1, 1), M.feuille, feu, false);
  const gs = geoStore(); ['#7a3a32', '#4f5d48', '#4d5866'].forEach((c, i) => inst(group, gs, store(c), stores[i]));
  inst(group, geoPotence(), M.fer, pot); pan.forEach((L, i) => inst(group, geoPanneau(i), M.enseigne, L));
  inst(group, new THREE.BoxGeometry(1, 1, 1), M.bois, caisses.concat(bacs.map(b => ({ m: b.m })))); inst(group, geoTonneau(), M.douves, tonneaux);
  Object.assign(stats, { jardinieres: jard.length, stores: stores.flat().length, enseignes: pot.length, caisses: caisses.length, tonneaux: tonneaux.length, cables: tubes.length });
  window.__tordam = stats; return stats;
}
