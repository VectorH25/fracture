// Vitres cassables des intérieurs (version minimale) : une instance pour toutes les vitres d'une carte, une réserve d'éclats réutilisés.
// Aucune collision : une balle, une explosion ou un corps qui passe dans la baie brise la vitre, et la baie reste traversable comme avant.
// Réseau : chaque joueur publie la liste des vitres qu'il a brisées dans son état partagé ; chacun applique l'union de toutes les listes.
import * as THREE from 'three';

const W = 1.02, H = 1.7, N_ECL = 240;

export function creerVitres(scene, son) {
  const V = { carte: null, liste: [], brisees: new Set(), miennes: new Set(), im: null, t: 0, sonT: 0 };
  const matV = new THREE.MeshStandardMaterial({ color: 0xbcd4dc, roughness: .08, metalness: 0, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: .9, name: 'vitre' });
  const matE = new THREE.MeshStandardMaterial({ color: 0xcfe2e8, roughness: .1, metalness: 0, transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false, name: 'eclat' });
  // éclats : petits triangles irréguliers, animés sans moteur physique (chute, rebond, disparition)
  const gE = new THREE.BufferGeometry(); gE.setAttribute('position', new THREE.Float32BufferAttribute([-.07, -.05, 0, .08, -.04, 0, -.01, .09, 0], 3)); gE.computeVertexNormals();
  const ecl = new THREE.InstancedMesh(gE, matE, N_ECL); ecl.frustumCulled = false; ecl.renderOrder = 3; scene.add(ecl);
  const E = Array.from({ length: N_ECL }, () => ({ vie: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), sol: 0, s: 1 }));
  let prochain = 0; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), zero = new THREE.Matrix4().makeScale(0, 0, 0), un = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3();
  for (let i = 0; i < N_ECL; i++) ecl.setMatrixAt(i, zero); ecl.instanceMatrix.needsUpdate = true;

  // ---------- carte ----------
  V.charge = (map, id) => {
    if (V.carte === map) return; V.carte = map; V.id = id; V.brisees.clear(); V.miennes.clear();
    if (V.im) { V.im.parent?.remove(V.im); V.im = null; }
    // town.js range la vitre et son bâtiment à la suite : [vitre, bâtiment, vitre, bâtiment…]
    const raw = map?.pts?.vitres || []; V.liste = [];
    for (let k = 0; k + 1 < raw.length; k += 2) { const [x, y, z, ax] = raw[k]; V.liste.push({ i: V.liste.length, x, y, z, ax, b: raw[k + 1] }); }
    if (!V.liste.length) return;
    const g = new THREE.PlaneGeometry(W, H); V.im = new THREE.InstancedMesh(g, matV, V.liste.length); V.im.renderOrder = 2;
    for (const v of V.liste) { m4.compose(new THREE.Vector3(v.x, v.y, v.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), v.ax === 'x' ? Math.PI / 2 : 0), un); V.im.setMatrixAt(v.i, m4); }
    V.im.instanceMatrix.needsUpdate = true; V.im.computeBoundingSphere(); (map.group || scene).add(V.im);
  };

  // ---------- bris ----------
  const eclats = (v, dx, dz, fort) => {
    const n = fort ? 18 : 12, nx = v.ax === 'z' ? 0 : 1, nz = v.ax === 'z' ? 1 : 0, sgn = Math.sign(dx * nx + dz * nz) || 1;
    for (let k = 0; k < n; k++) { const e = E[prochain]; prochain = (prochain + 1) % N_ECL; const a = (Math.random() - .5) * W, b = (Math.random() - .5) * H;
      e.p.set(v.x + (v.ax === 'z' ? a : 0), v.y + b, v.z + (v.ax === 'x' ? a : 0));
      const f = (fort ? 3.2 : 1.8) * (.4 + Math.random()); e.v.set(nx * sgn * f + (Math.random() - .5) * 1.2, Math.random() * 1.6 - .2, nz * sgn * f + (Math.random() - .5) * 1.2);
      e.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); e.w.set((Math.random() - .5) * 18, (Math.random() - .5) * 18, (Math.random() - .5) * 18);
      e.s = .6 + Math.random() * .9; e.vie = 3.5 + Math.random();
      const bt = v.b, dedans = bt && e.p.x > bt[0] && e.p.x < bt[1] && e.p.z > bt[2] && e.p.z < bt[3]; e.sol = dedans ? bt[4] + .02 : .02; e.dedans = bt; }
  };
  V.casse = (i, dx = 0, dz = 1, fort = false, moi = true) => {
    const v = V.liste[i]; if (!v || V.brisees.has(i)) return; V.brisees.add(i); if (moi) V.miennes.add(i);
    V.im.setMatrixAt(i, zero); V.im.instanceMatrix.needsUpdate = true; eclats(v, dx, dz, fort);
    if (V.sonT <= 0) { V.sonT = .08; try { son?.(); } catch (e) { } }
  };
  // une balle : segment o + d·t, t < max ; toutes les vitres traversées se brisent, la balle continue
  V.rayon = (o, d, max) => {
    if (!V.liste.length) return;
    for (const v of V.liste) { if (V.brisees.has(v.i)) continue; const dn = v.ax === 'z' ? d.z : d.x; if (Math.abs(dn) < 1e-4) continue;
      const t = ((v.ax === 'z' ? v.z - o.z : v.x - o.x)) / dn; if (t <= 0 || t > max) continue;
      const px = o.x + d.x * t, py = o.y + d.y * t, pz = o.z + d.z * t, lat = v.ax === 'z' ? px - v.x : pz - v.z;
      if (Math.abs(lat) <= W / 2 && Math.abs(py - v.y) <= H / 2) V.casse(v.i, d.x, d.z, false); }
  };
  // un corps (joueur, allié, ennemi) qui passe dans la baie, en courant, en sautant ou en roulade
  V.corps = (p, vx = 0, vz = 0) => {
    if (!V.liste.length) return;
    for (const v of V.liste) { if (V.brisees.has(v.i)) continue; const dn = v.ax === 'z' ? p.z - v.z : p.x - v.x, lat = v.ax === 'z' ? p.x - v.x : p.z - v.z;
      if (Math.abs(dn) < .42 && Math.abs(lat) < W / 2 + .1 && p.y + 1.7 > v.y - H / 2 && p.y + .2 < v.y + H / 2) V.casse(v.i, vx || (v.ax === 'x' ? -dn : 0), vz || (v.ax === 'z' ? -dn : 0), true); }
  };
  V.boom = (p, r) => { for (const v of V.liste) if (!V.brisees.has(v.i) && Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) < r) V.casse(v.i, v.x - p.x, v.z - p.z, true); };

  // ---------- animation et réseau ----------
  V.update = (dt, pairs) => {
    V.sonT -= dt; let vu = false;
    for (let i = 0; i < N_ECL; i++) { const e = E[i]; if (e.vie <= 0) continue; vu = true; e.vie -= dt;
      if (e.p.y > e.sol) { e.v.y -= 9.8 * dt; e.p.addScaledVector(e.v, dt); e.r.x += e.w.x * dt; e.r.y += e.w.y * dt; e.r.z += e.w.z * dt; }
      if (e.p.y <= e.sol) { e.p.y = e.sol; if (Math.abs(e.v.y) > 1.2) { e.v.y *= -.25; e.v.x *= .4; e.v.z *= .4; e.p.y += .01; } else { e.v.set(0, 0, 0); e.r.x = -Math.PI / 2; e.w.set(0, 0, 0); } }
      const s = e.vie < .6 ? e.s * e.vie / .6 : e.s; ecl.setMatrixAt(i, e.vie > 0 ? m4.compose(e.p, q.setFromEuler(e.r), sc.set(s, s, s)) : zero); }
    if (vu) ecl.instanceMatrix.needsUpdate = true;
    if ((V.t -= dt) <= 0 && pairs) { V.t = .5; const cle = V.id;   // union des vitres brisées par les autres joueurs
      for (const p of pairs) { const vb = p.presence?.vb; if (!p.isMe && Array.isArray(vb) && vb[0] === cle) for (let k = 1; k < vb.length; k++) V.casse(+vb[k], 0, 1, false, false); } }
  };
  V.extra = () => V.miennes.size ? { vb: [V.id, ...V.miennes] } : {};
  return V;
}
