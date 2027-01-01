// Pontarlier, centre-ville : de la place d'Arçon à la Porte Saint-Pierre, par la rue de la République.
// Emprises relevées sur OpenStreetMap (© contributeurs OpenStreetMap, ODbL), pivotées dans l'axe de la rue.
// Porte = origine ; z = vers la mairie ; x = côté place d'Arçon. Unités en mètres.
import * as THREE from 'three';
import { boxes, roofs, rbox, M4, rnd, canvasTex, FOG } from './world.js';
import { OSM } from './osm.js';
import { AB } from './abroad.js';
import { chargeMaillage } from './silhouette.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const ABK = { alger: 'alg', tunis: 'tun', valparaiso: 'val', newyork: 'nyc', kyoto: 'kyo', cracovie: 'kra', castelrosso: 'ita' };
// style de chaque ville, d'après les photos : couleurs d'enduit, hauteurs, toits
const ABST = {
  alg: { pal: [0xf4f2ec, 0xeeebe3, 0xf6f5f1, 0xe8e3d8, 0xdfd9cc], fl: [3, 6], flat: 1, balc: 1, trim: 0xe0dbd0, shop: .35, corn: 1, tex: () => 'fen' },
  tun: { pal: [0xf2eee6, 0xebe4d4, 0xf4f1ea, 0xe2d8c4, 0xd9ceb6, 0xe9dfc9], fl: [2, 5], flat: 1, balc: 1, trim: 0xe4dccb, shop: .4, corn: 1, tex: () => 'fen' },
  val: { pal: [0xd9a441, 0xc8553d, 0x4f7cac, 0x7fa36a, 0xe6c86e, 0xb86b8f, 0xe8e2d4, 0x6aa6a8, 0xd98a5a], fl: [1, 3], roof: [0x8a8f94, 0x9a9ea2, 0x7a7e82, 0x8a4a3a], rise: 2.2, pitch: .18, shop: .25, tex: () => 'fen' },
  nyc: { pal: [0xb7a48c, 0x9c6b50, 0xc9c2b6, 0x8e8a84, 0xa8794f, 0xd8d2c6, 0x7a6a5e, 0xbcae98], fl: [5, 14], flat: 1, tall: 1, shop: .6, corn: 1, tex: () => 'tow' },
  kyo: { pal: [0x5a4232, 0x4e3a2c, 0x6a4e3a, 0xd8d2c4, 0xcfc8ba, 0x5e4636], fl: [1, 2], roof: [0x3a3c40, 0x44464a, 0x34363a], rise: 2.4, pitch: .22, wood: 1, shop: .3, tex: fl => fl > 2 ? 'tow' : 'kos' },
  ita: { pal: [0xc98a5a, 0xd9a86c, 0xb5653d, 0xe0b98a, 0xc77a4c, 0xd8b48a, 0xa8603e, 0xe6c79c, 0xcf9466], fl: [2, 5], roof: [0xa4553a, 0x9a4a32, 0xb0613f, 0x8e4a34, 0xa85e44], rise: 1.7, pitch: .14, shop: .45, corn: 1, tex: () => 'fen' },
  kra: { pal: [0xe8d6b0, 0xdcc49a, 0xefe3c8, 0xd9b98c, 0xe6cfa8, 0xc9a77e, 0xf0e6d0, 0xd8c8b0], fl: [2, 4], roof: [0x9a4a32, 0x8a3e2a, 0x7a4a3a, 0xa0583a], rise: 6, pitch: .45, shop: .4, corn: 1, tex: () => 'fen' }
};
const H = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), C = (c, k) => new THREE.Color(c).multiplyScalar(k);
const RX = -.9; // axe de la chaussée
// bâtiments dont le visuel vient d'un vrai modèle 3D (.glb) : emprise exacte du plan existant
const GLBT = [{ city: 'pontarlier', k: 'pont1', x0: 23.2, x1: 46, z0: 86, z1: 97.4 }];

export function buildTown(scene, K, city = 'pontarlier') {
  const g = new THREE.Group(); scene.add(g); roofs.length = 0; const GLBS = [], AUTOS = []; K.autos = AUTOS; /* voitures garées : modèle instancié (autos.js) */
  // chaises en bois (modèle 3D texturé) : posées en instances une fois le maillage chargé
  const CH = [], chaise = (x, y, z, ry) => { CH.push([x, y, z, ry + rnd(-.25, .25)]); col(x, y + .25, z, .5, .5, .5); }; const { B, put, cyl, beam, col, car, bus, jersey, rub, uvBox, hut, crate } = K; boxes.length = 0;
  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, envMapIntensity: .55, ...o });
  // --- matières
  { const t = new THREE.TextureLoader().load('img/tuiles.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(.35, .35); K.addMat('tile', std({ roughness: .85, map: t, vertexColors: false })); }
  //K.addMat('tile', std({ roughness: .8, map: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#6a6a6a'; c.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = -1; x < 16; x++) { const v = 150 + Math.random() * 90 | 0; c.fillStyle = `rgb(${v},${v * .97 | 0},${v * .95 | 0})`; c.beginPath(); c.roundRect(x * 16 + (y % 2) * 8, y * 16 - 5, 15, 20, 6); c.fill(); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(x * 16 + (y % 2) * 8, y * 16 + 13, 15, 2); } for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(40,60,30,${Math.random() * .16})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, 6 + Math.random() * 26, 0, 7); c.fill(); } }, true) }));
  const blocks = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#cfcfcf'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) { const o = (y % 2) * 64; for (let x = -1; x < 4; x++) { const v = 196 + Math.random() * 44 | 0; c.fillStyle = `rgb(${v},${v - 3},${v - 8})`; c.fillRect(x * 128 + o + 1, y * 64 + 1, 126, 62); } } for (let i = 0; i < 9000; i++) { const v = Math.random() * 255 | 0; c.fillStyle = `rgba(${v},${v},${v},.05)`; c.fillRect(Math.random() * w, Math.random() * h, 3, 2); } for (let i = 0; i < 26; i++) { const x = Math.random() * w, q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(50,40,30,.06)'); q.addColorStop(1, 'rgba(50,40,30,0)'); c.fillStyle = q; c.fillRect(x, 0, 4 + Math.random() * 26, h); } }, true);
  { const t = new THREE.TextureLoader().load('img/pierre.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.repeat.set(.55, .55); K.addMat('ash', std({ map: t, roughness: .88 })); } // pierre de taille (image Gemini d'après Besançon)
  { const t = new THREE.TextureLoader().load('img/enduit.jpg'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; K.addMat('plas', std({ map: t, roughness: .85 })); }
  //K.addMat('plas', std({ map: canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#e4e4e4'; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { const v = Math.random() < .5 ? 60 : 255; c.fillStyle = `rgba(${v},${v},${v},.05)`; c.beginPath(); c.ellipse(Math.random() * w, Math.random() * h, 10 + Math.random() * 60, 8 + Math.random() * 40, Math.random() * 3, 0, 7); c.fill(); } for (let i = 0; i < 9000; i++) { const v = Math.random() * 255 | 0; c.fillStyle = `rgba(${v},${v},${v},.06)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } }, true) }));
  // fenêtre à deux vantaux : [éteinte | allumée]
  const winDraw = lit => (c, w, h) => { const q = c.createLinearGradient(0, 0, w * .4, h); if (lit) { q.addColorStop(0, '#ffd99a'); q.addColorStop(1, '#c9853f'); } else { q.addColorStop(0, '#8c9aa6'); q.addColorStop(.45, '#38434c'); q.addColorStop(1, '#1b2127'); } c.fillStyle = q; c.fillRect(0, 0, w, h); c.fillStyle = lit ? 'rgba(255,245,220,.5)' : 'rgba(225,228,226,.28)'; c.fillRect(8, 0, 26, h); c.fillRect(w - 34, 0, 26, h); c.fillStyle = lit ? '#8a6a48' : '#dcd8ce'; for (const [x, y, a, b] of [[0, 0, w, 7], [0, h - 9, w, 9], [0, 0, 7, h], [w - 7, 0, 7, h], [w / 2 - 6, 0, 12, h], [0, h * .3, w, 7], [0, h * .65, w, 5]]) c.fillRect(x, y, a, b); };
  const ph = f => { const t = new THREE.TextureLoader().load(f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }; // fenêtres photographiques (images Gemini) : de jour et éclairée la nuit
  K.addMat('win', std({ map: ph('img/fenetre.jpg'), roughness: .28, envMapIntensity: 1 })); const lit = new THREE.MeshBasicMaterial({ map: ph('img/fenetre_nuit.jpg'), vertexColors: true }); lit.color.setScalar(1.2); K.addMat('lit', lit);
  // enseignes inventées, en bandeau
  const NAMES = [['BOULANGERIE', '#5a2417', '#f3e2c0'], ['TABAC PRESSE', '#7c1a17', '#f6eee0'], ['FROMAGERIE', '#d7b36a', '#33210f'], ['HORLOGERIE', '#1c2b2b', '#d9c48d'], ['CAFÉ DE LA PORTE', '#17382b', '#efe3c4'], ['LIBRAIRIE', '#23344a', '#ece5d6'], ['PHARMACIE', '#e9e6dc', '#1d6b3b'], ['ABSINTHE', '#2f4a25', '#e4edbe'], ['CHOCOLATERIE', '#3a2018', '#e9c9a0'], ['SPORTS DE NEIGE', '#a82f22', '#ffffff']];
  K.addMat('sign', std({ roughness: .6, map: canvasTex(512, 640, (c, w) => { NAMES.forEach(([t, a, b], i) => { c.fillStyle = a; c.fillRect(0, i * 64, w, 64); c.fillStyle = b; c.font = '700 42px "Barlow Condensed",Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, w / 2, i * 64 + 34); }); }) }));
  const text = (t, w, h, px, fg, x, y, z, ry, bg) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ transparent: !bg, roughness: .8, map: canvasTex(1024, Math.round(1024 * h / w), (c, W, HH) => { if (bg) { c.fillStyle = bg; c.fillRect(0, 0, W, HH); } c.fillStyle = fg; c.font = `600 ${px}px Georgia,serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; t.split('\n').forEach((l, i, a) => c.fillText(l, W / 2, HH * (i + .5) / a.length + px * .06)); }) })); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); };

  // --- repère d'une façade : u le long, y en hauteur, o vers la rue
  const face = (x0, x1, z0, z1, f) => { const ry = { e: H, w: -H, s: 0, n: Math.PI }[f], L = f === 'e' || f === 'w' ? z1 - z0 : x1 - x0, fx = f === 'e' ? x1 : f === 'w' ? x0 : (x0 + x1) / 2, fz = f === 's' ? z1 : f === 'n' ? z0 : (z0 + z1) / 2, c = Math.cos(ry), s = Math.sin(ry), at = (u, y, o) => M4(fx + u * c + o * s, y, fz - u * s + o * c, 0, ry); return { L, ry, at, b: (m, w, h, d, u, y, o, cl, sc) => put(m, uvBox(w, h, d, sc ?? 3), at(u, y + h / 2, o), cl), q: (m, w, h, u, y, o, cl, fn) => { const p = new THREE.PlaneGeometry(w, h); fn?.(p.attributes.uv); put(m, p, at(u, y + h / 2, o), cl); } }; };
  const roof = (x0, x1, z0, z1, y, rise, c, alongZ, tm = 'tile', gc = 0xa59c8e) => { // toit à deux pans et pignons
    const o = .45, a = alongZ ? [x0 - o, x1 + o] : [z0 - o, z1 + o], b = alongZ ? [z0, z1] : [x0, x1], mid = (a[0] + a[1]) / 2, sl = Math.hypot(mid - a[0], rise), P = [], N = [], U = [], nx = rise / sl, ny = (mid - a[0]) / sl; const v = (p, h, q, n, m, u, w) => { alongZ ? P.push(p, h, q) : P.push(q, h, p); alongZ ? N.push(n, m, 0) : N.push(0, m, n); U.push(u, w); }, e = y - o * rise / (mid - a[0] - 0);
    const quad = (A, s) => { const l = b[1] - b[0], t = [[A, e, b[0], 0, 0], [A, e, b[1], l / 3, 0], [mid, y + rise, b[1], l / 3, sl / 3], [mid, y + rise, b[0], 0, sl / 3]], ord = (s > 0) === alongZ ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]; for (const i of ord) v(t[i][0], t[i][1], t[i][2], s * nx, ny, t[i][3], t[i][4]); };
    quad(a[1], 1); quad(a[0], -1); const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); put(tm, G, null, c); if (rise > .3) roofs.push(alongZ ? { x0: a[0], x1: a[1], z0: b[0], z1: b[1], y: e + .05, rise: y + rise - e, m: mid, hw: mid - a[0], az: 1 } : { x0: b[0], x1: b[1], z0: a[0], z1: a[1], y: e + .05, rise: y + rise - e, m: mid, hw: mid - a[0], az: 0 });
    const sh = new THREE.Shape([V(a[0] + o, 0), V(a[1] - o, 0), V(mid, rise * .93)].map(p => new THREE.Vector2(p.x - mid, p.y))), ge = new THREE.ExtrudeGeometry(sh, { depth: b[1] - b[0] - .1, bevelEnabled: false }); ge.translate(0, 0, .05); put('plas', ge, alongZ ? M4(mid, y, b[0]) : M4(b[0], y, mid, 0, H), gc); return { mid, sl };
  };
  const SHUT = city === 'pontarlier' ? [0x8a5a64, 0x7a4e58, 0x94646c, 0x6e4a52, 0x9a7078] : [0x55646b, 0x6d5a48, 0x7a8a86, 0x8d2f24, 0x4b5a47]; let shop = 0;
  // maison praticable : murs percés de vraies fenêtres, planchers, escalier tournant d'étage en étage
  // intérieurs (version minimale) : deux coques visitables par ville française reçoivent des vitres cassables, du mobilier et deux abris bas
  const CIBLES = { pontarlier: [[-23, 15.2], [8.2, 69]], besancon: [[-24, 186], [7.5, 84]], belfort: [[-46, 6], [-47, 64]], montbeliard: [[-22, 98], [36, 86]],
    ornans: [[-24, 114], [7.5, 102]], morteau: [[10, 98], [-22, 78]], mouthier: [[-64, -16], [-22.4, 46.4]], vaureal: [[-22, 118], [7, 38]] }[city] || [];
  function shell(x0, x1, z0, z1, fl, G, F, h, main, tint, o) {
    (pts.ent ||= []).push([x0, x1, z0, z1, fl, main]);
    const cible = CIBLES.some(([a, b]) => Math.abs(a - x0) < .2 && Math.abs(b - z0) < .2);
    if (o.jail) { const cxx = (x0 + x1) / 2, czz = (z0 + z1) / 2, d = { s: [cxx, z1 - .15, 'x'], n: [cxx, z0 + .15, 'x'], e: [x1 - .15, czz, 'z'], w: [x0 + .15, czz, 'z'] }[main]; pts.jail = { door: d, inside: [[cxx - 2, czz + 3], [cxx, czz + 4], [cxx - 1.5, czz + 6], [cxx + .5, czz + 6.5]] }; }
    const T = .3, mat = o.ash ? 'ash' : 'plas', cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
    const seg = (side, u0, u1, y0, y1) => { if (u1 - u0 < .05 || y1 - y0 < .05) return; const m = (u0 + u1) / 2, l = u1 - u0; if (side === 's' || side === 'n') B(mat, l, y1 - y0, T, cx + m, y0, side === 's' ? z1 - T / 2 : z0 + T / 2, { c: tint, hit: 1, s: 4 }); else B(mat, T, y1 - y0, l, side === 'e' ? x1 - T / 2 : x0 + T / 2, y0, cz + m, { c: tint, hit: 1, s: 4 }); };
    for (const side of ['n', 's', 'e', 'w']) { const L = side === 'n' || side === 's' ? W : D, n = Math.max(1, Math.round(L / 2.7)), w = L / n, wins = Array.from({ length: n }, (_, i) => -L / 2 + w * (i + .5));
      if (side === main) { seg(side, -L / 2, -.75, 0, G); seg(side, .75, L / 2, 0, G); seg(side, -.75, .75, 2.5, G); } else seg(side, -L / 2, L / 2, 0, G);
      for (let k = 0; k < fl; k++) { const b = G + k * F; seg(side, -L / 2, L / 2, b, b + .75); seg(side, -L / 2, L / 2, b + 2.45, b + F); let a = -L / 2; for (const u of wins) { seg(side, a, u - .51, b + .75, b + 2.45); a = u + .51; } seg(side, a, L / 2, b + .75, b + 2.45); } }
    if (cible) { /* vitres : une par baie d'étage (1,02 × 1,70 m), au milieu de l'épaisseur du mur ; aucune collision */
      for (const side of ['n', 's', 'e', 'w']) { const L = side === 'n' || side === 's' ? W : D, n = Math.max(1, Math.round(L / 2.7)), w = L / n;
        for (let k = 0; k < fl; k++) for (let i = 0; i < n; i++) { const u = -L / 2 + w * (i + .5), y = G + k * F + 1.6;
          (pts.vitres ||= []).push(side === 's' ? [cx + u, y, z1 - T / 2, 'z'] : side === 'n' ? [cx + u, y, z0 + T / 2, 'z'] : side === 'e' ? [x1 - T / 2, y, cz + u, 'x'] : [x0 + T / 2, y, cz + u, 'x'], [x0, x1, z0, z1, G + k * F]); } } }
    B('plain', W - 2 * T, .04, D - 2 * T, cx, 0, cz, { c: 0x6a5a48 });
    const fw = main === 'w', lx0 = fw ? x1 - T - 2.4 : x0 + T, zs = z0 + T + .4, lane = j => ((j % 2 === 1) !== fw) ? [lx0 + 1.2, lx0 + 2.4] : [lx0, lx0 + 1.2], fz = j => j === 0 ? [zs, zs + 4.16] : [zs + .96, zs + 4.16];
    for (let j = 0; j < fl; j++) { const [la, lb] = lane(j), [za, zb] = fz(j), N = j === 0 ? 13 : 10, base = j === 0 ? 0 : G + (j - 1) * F, top = G + j * F, rise = (top - base) / N, run = (zb - za) / N, up = j % 2 === 0;
      for (let i = 0; i < N; i++) { const zc = up ? za + run * (i + .5) : zb - run * (i + .5), yt = base + rise * (i + 1); B('plain', lb - la, Math.min(yt, rise * 2.2), run + .02, (la + lb) / 2, yt - Math.min(yt, rise * 2.2), zc, { c: 0x8a6a4a, hit: 1 }); }
      // plancher de l'étage d'arrivée, troué au-dessus de la volée
      const yy = top - .2, X0 = x0 + T, X1 = x1 - T, Z0 = z0 + T, Z1 = z1 - T, sl = (a, b2, c, d) => { if (b2 - a > .05 && d - c > .05) B('plain', b2 - a, .2, d - c, (a + b2) / 2, yy, (c + d) / 2, { c: 0x7a6650, hit: 1 }); };
      sl(X0, X1, Z0, za); sl(X0, X1, zb, Z1); sl(lb, X1, za, zb); sl(X0, la, za, zb);
      // mobilier de l'étage
      const fx = fw ? x0 + T + 1.6 : x1 - T - 1.6, fzz = cz + rnd(-1, 1); B('plain', 1.4, .75, .8, fx, top, fzz, { c: 0x6a4a30, hit: 1 }); chaise(fx + (fw ? 1.1 : -1.1), top, fzz, fw ? H : -H); if (j % 2) B('plain', .4, 1.9, 1.6, fw ? x0 + T + .25 : x1 - T - .25, top, z1 - T - 1.5, { c: 0x5a4030, hit: 1 }); else B('plain', 1.8, .5, 1, fw ? x0 + T + 1.2 : x1 - T - 1.2, top, z1 - T - 1, { c: 0x8a7a6a, hit: 1 }); }
    B('plain', W - 2 * T, .15, D - 2 * T, cx, h - .15, cz, { c: 0x5a4a3a }); B('plain', 1.4, .75, .8, fw ? x0 + T + 1.6 : x1 - T - 1.6, 0, z1 - T - 1.2, { c: 0x6a4a30, hit: 1 }); chaise((fw ? x0 + T + 1.6 : x1 - T - 1.6) + (fw ? 1.05 : -1.05), 0, z1 - T - 1.2, fw ? H : -H); chaise(fw ? x0 + T + 1.6 : x1 - T - 1.6, 0, z1 - T - 2.05, 0);
    if (cible) { /* mobilier décoratif (sans collision) et deux abris bas au rez-de-chaussée, côté opposé à l'escalier, à l'écart de la porte */
      const FX = fw ? x0 + T + 1.2 : x1 - T - 1.2, off = Math.min(2.4, D / 2 - T - 2.3);
      if (off >= 1.2) {
        B('plain', 1.5, .92, .12, FX, 0, cz - off, { c: 0x5e4028, hit: 1 });                              // table renversée
        B('plain', .9, .9, .9, FX, 0, cz + off, { c: 0x7a6238, hit: 1 }); B('plain', .6, .5, .6, FX + (fw ? .2 : -.2), .9, cz + off, { c: 0x6e5630 });   // caisses (la petite, posée dessus, reste décorative)
      }
      for (let k = 0; k < fl; k++) { const y = G + k * F, sx = fw ? x0 + T : x1 - T, sg = fw ? 1 : -1;
        B('plain', 2.2, .02, 1.5, cx, y + .01, cz, { c: [0x7a2e2a, 0x2e4a6a, 0x5a6a3a][k % 3] });                    // tapis
        B('plain', .9, .45, 2.0, sx + sg * .5, y, z0 + T + 1.4, { c: 0x4a5a6a }); B('plain', .25, .5, 2.0, sx + sg * .15, y + .45, z0 + T + 1.4, { c: 0x44525f });   // canapé
        B('plain', .35, 1.8, 1.2, sx + sg * .2, y, z1 - T - 3.2, { c: 0x5a4030 }); for (let r = 0; r < 3; r++) B('plain', .28, .22, 1.0, sx + sg * .2, y + .35 + r * .5, z1 - T - 3.2, { c: [0x8a3a2a, 0x2a5a6a, 0xc8a050][r] });   // étagère et livres
        B('plain', .12, 1.5, .12, sx + sg * .3, y, z0 + T + .3, { c: 0x2a2a2a }); B('lueur', .4, .3, .4, sx + sg * .3, y + 1.5, z0 + T + .3, { c: 0xfff0d0 });   // lampadaire à abat-jour lumineux
      }
      // postes d'occupation (IA chez l'hôte) : une fenêtre de la façade principale par étage, décalée d'un étage à l'autre, et un garde au pied de l'escalier
      { const L = main === 'n' || main === 's' ? W : D, n = Math.max(1, Math.round(L / 2.7)), w = L / n, ya = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[main], b = pts.occ ||= [];
        const poste = u => main === 's' ? [cx + u, z1 - T - .6] : main === 'n' ? [cx + u, z0 + T + .6] : main === 'e' ? [x1 - T - .6, cz + u] : [x0 + T + .6, cz + u];
        const arm = (k, [px, pz]) => k % 2 === 1 && Math.abs(px - (fw ? x0 + T + .25 : x1 - T - .25)) < .9 && Math.abs(pz - (z1 - T - 1.5)) < 1.3;   /* armoire des étages impairs : on ne poste personne devant */
        const pris = new Set();   /* une fenêtre différente par étage : le poste se retrouve par sa seule position x, z (le réseau ne transmet pas la hauteur) */
        for (let k = fl - 1; k >= 0; k--) { let q = null; for (let t = 0; t < n && !q; t++) { const i = (Math.floor(n / 2) + k + t) % n, c = poste(-L / 2 + w * (i + .5)); if (!pris.has(i) && !arm(k, c)) { q = c; pris.add(i); } }
          if (q) b.push([q[0], G + k * F, q[1], ya, 'f', x0, z0]); }
        const [la, lb] = lane(0), [za] = fz(0), ex = fw ? la - 1 : lb + 1, ez = za + 1, dx = { s: cx, n: cx, e: x1, w: x0 }[main], dz = { s: z1, n: z0, e: cz, w: cz }[main];
        b.push([ex, 0, ez, Math.atan2(dx - ex, dz - ez), 'e', x0, z0]); }
      // éclairage sans lumière dynamique : plafond clair légèrement émissif et plancher clair sur la moitié opposée à l'escalier, plafonnier lumineux à chaque niveau
      const xa = fw ? x0 + T : x0 + T + 2.5, xb = fw ? x1 - T - 2.5 : x1 - T, xm = (xa + xb) / 2;
      for (let k = 0; k <= fl; k++) { const sol = k ? G + (k - 1) * F : .04, pl = k < fl ? G + k * F - .23 : h - .17;
        if (xb - xa > 1) { B('plafond', xb - xa, .02, D - 2 * T, xm, pl, cz, { c: 0xece6da }); B('plain', xb - xa, .015, D - 2 * T, xm, sol + .005, cz, { c: 0xb89a72 }); }
        B('lueur', .7, .06, .7, xm, pl - .06, cz, { c: 0xfff4dc }); } }
    return cible;
  }
  // habillage alpin (visuel seulement, aucune collision) : chaînages d'angle en pierre de taille, soubassement, balcons de bois, chevrons d'avant-toit
  // villes comtoises en modèles 3D sans toit (le toit du jeu reste) : famille de façades et couleurs de volets
  const FAMC = { besancon: 'B', belfort: 'R', montbeliard: 'R', ornans: 'W', morteau: 'W', mouthier: 'W' }[city], VOLC = { B: [0x7a8288, 0x9aa0a4, 0x5f676c], R: [0x3f5a3c, 0x56704e, 0x8a6a48], W: [0x8a6040, 0x9a7048, 0x7a5638] }[FAMC];
  const famSegs = (x0, x1, z0, z1, az, face, fl, h, tint, seed) => { /* façade découpée en maisons de ~9 m, générateur isolé */
    let sd = (Math.abs(Math.round(seed)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
    const along = az ? z1 - z0 : x1 - x0, etroit = along / Math.max(1, Math.round(along / 9)) < 6.5, n = Math.max(1, Math.round(along / (etroit ? 4.5 : 9))), sl = along / n, vc = VOLC[hr() * 3 | 0];
    for (let i = 0; i < n; i++) { const k = etroit ? FAMC + 'N_' + fl : FAMC + (hr() < .5 ? 1 : 2) + '_' + fl, a0 = (az ? z0 : x0) + i * sl, a1 = a0 + sl; /* parcelles étroites : maison de 4,5 m à deux travées */
      GLBS.push(az ? { k, x0, x1, z0: a0, z1: a1, h, face, tint, c2: vc } : { k, x0: a0, x1: a1, z0, z1, h, face, tint, c2: vc }); } };
  const ALP = ['pontarlier', 'besancon', 'ornans', 'belfort', 'morteau', 'montbeliard', 'mouthier', 'vaureal'].includes(city), BOIS = 0x4e3626, BOIS2 = 0x3a281c;
  function alpin(q, L, f, h, G, F, fl, az, main, stone, ent) {
    const m0 = q.at(0, 0, 0).elements; let sd = (Math.abs(Math.round(m0[12] * 7.3 + m0[14] * 13.1)) % 2147483646) + 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; // tirage propre à la façade : ne touche pas la suite aléatoire de la ville (collisions identiques)
    const pt = city === 'pontarlier' ? C(0xd2b06a, .97) : C(0xd8cdb6, .97); q.b('ash', L + .02, .55, .09, 0, 0, .045, C(0xb9ad98, .95)); // soubassement en pierre
    for (const sd of [-1, 1]) for (let y = .55, k = 0; y < h - .45; y += .58, k++) { const w = k % 2 ? .38 : .64; q.b('ash', w, .54, .07, sd * (L / 2 - w / 2), y, .035, pt); } // chaînages alternés, long et court
    const eave = az ? (f === 'e' || f === 'w') : (f === 'n' || f === 's');
    if (eave) { for (let u = -L / 2 + .3; u <= L / 2 - .3; u += .78) q.b('plain', .12, .15, .5, u, h - .2, .25, BOIS2); q.b('plain', L + .9, .2, .05, 0, h - .32, .5, BOIS); } // chevrons et planche de rive
    else q.b('ash', L, .26, .5, 0, h - .26, .22, stone);
    if (city !== 'pontarlier' && city !== 'vaureal' && f === main && fl >= 2 && rnd() < .45) { const bw = Math.min(L - 1.4, 2.7 * (1 + (rnd() * 2 | 0))), y = G + F - .12, u = (rnd() - .5) * (L - bw - 1.2); // balcon de bois à l'étage, au-dessus de 2,5 m
      q.b('plain', bw, .14, .95, u, y, .48, BOIS); q.b('plain', bw, .08, .08, u, y + 1, .92, BOIS2); q.b('plain', bw, .08, .06, u, y + .2, .92, BOIS2);
      for (let x = -bw / 2 + .1; x <= bw / 2 - .1; x += .19) q.b('plain', .06, .8, .045, u + x, y + .22, .92, BOIS);
      for (const sx of [-1, 1]) { q.b('plain', .08, 1, .08, u + sx * (bw / 2 - .04), y + .1, .93, BOIS2); q.b('plain', .14, .5, .14, u + sx * (bw / 2 - .25), y - .5, .12, BOIS2); } }
  }
  function house(x0, x1, z0, z1, faces, fl, tint, o = {}) {
    const G = 3.9, F = 3.05, h = G + fl * F, main = faces[0], az = main === 'e' || main === 'w', stone = city === 'pontarlier' ? C(0xd6b978, .97) : C(0xcdbb95, .95), ent = o.enter ?? (fl >= 1 && x1 - x0 >= 8 && z1 - z0 >= 8 && rnd() < .16);
    { // bâtiment remplacé par un vrai modèle 3D : on garde collisions, toit praticable et tirages aléatoires, on retire seulement le visuel (jamais les bâtiments visitables)
      let gk = GLBT.find(t => t.city === city && Math.abs(t.x0 - x0) < .01 && Math.abs(t.z0 - z0) < .01 && Math.abs(t.x1 - x1) < .01 && Math.abs(t.z1 - z1) < .01)?.k;
      if (!gk && city === 'pontarlier' && !ent && !o.blind && ((x0 === -23 && x1 === -9) || (x0 === 8.2 && x1 === 23)) && (fl === 2 || fl === 3)) gk = fl === 3 ? 'pA' : (Math.round(z0) % 2 ? 'pB' : 'pC');
      if (gk && !ent) { K.mute = 1; GLBS.push({ k: gk, x0, x1, z0, z1, h: 3.9 + fl * 3.05, face: faces[0], tint }); }
      else if (!gk && city === 'pontarlier' && !ent && !o.blind && (fl === 2 || fl === 3)) { /* rues secondaires : la façade est découpée en travées de ~10 m, chacune un modèle 3D ; générateur isolé */
        const along = az ? z1 - z0 : x1 - x0, dep = az ? x1 - x0 : z1 - z0;
        if (along >= 7 && dep >= 7.5 && dep <= 21) { let sd = (Math.abs(Math.round(x0 * 11.7 + z0 * 5.3 + fl)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr(); /* premiers tirages d'une petite graine biaisés : écartés */
          const pal = [tint, tint, 0xe8d8b8, 0xdccbaa, 0xf0e2c8, 0xe2caa2], segs = [], ws = []; /* largeurs de travées : ~10 m, parfois une maison étroite (~6,5 m) sur les 3 étages */
          { let rest = along; while (rest > 0.1) { const w = fl === 3 && rest >= 13 && hr() < .3 ? 6.5 : 10.5; if (rest - w < 5) { ws.push(rest); break; } ws.push(w); rest -= w; } }
          const n = ws.length, sumw = ws.reduce((a, b) => a + b, 0), corner = {};
          if (n > 1) for (const f2 of faces.slice(1)) { if (az ? f2 === 'n' : f2 === 'w') corner[0] = 1; else if (az ? f2 === 's' : f2 === 'e') corner[n - 1] = 1; }
          else if (faces.length > 1 && faces.slice(1).some(f2 => (az ? 'ns' : 'ew').includes(f2))) corner[0] = 1;
          for (let i = 0; i < n; i++) { if (corner[i]) { segs.push([fl === 3 ? 'pD' : 'pG', i, 1]); continue; }
            if (fl === 3 && i + 1 < n && !corner[i + 1] && ws[i] > 8 && ws[i + 1] > 8 && hr() < .4) { segs.push(['pont1', i, 2]); i++; continue; }
            segs.push([fl === 3 ? (ws[i] < 8 ? 'pE' : 'pA') : (r => r < .35 ? 'pB' : r < .65 ? 'pC' : 'pF')(hr()), i, 1]); }
          const cf = {}; /* l'immeuble d'angle a deux flancs à volets : il garde l'orientation de la rue principale */
          K.mute = 1;
          for (const [k, i, w] of segs) { const off = ws.slice(0, i).reduce((a, b) => a + b, 0), a0 = (az ? z0 : x0) + off * along / sumw, a1 = a0 + ws.slice(i, i + w).reduce((a, b) => a + b, 0) * along / sumw, c = pal[hr() * pal.length | 0];
            GLBS.push(az ? { k, x0, x1, z0: a0, z1: a1, h: 3.9 + fl * 3.05, face: cf[i] || faces[0], tint: c } : { k, x0: a0, x1: a1, z0, z1, h: 3.9 + fl * 3.05, face: cf[i] || faces[0], tint: c }); } } }
      else if (!gk && FAMC && !ent && !o.blind && fl >= 1 && fl <= 4 && (az ? z1 - z0 : x1 - x0) >= 3.5) { famSegs(x0, x1, z0, z1, az, faces[0], fl, 3.9 + fl * 3.05, tint, x0 * 9.7 + z0 * 4.3 + fl * 13); K.mute = 1; } }
    let cib = false; if (ent) cib = shell(x0, x1, z0, z1, fl, G, F, h, main, tint, o); else B(o.ash ? 'ash' : 'plas', x1 - x0, h, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, { c: tint, hit: 1, s: 4 });
    const amH = K.mute && FAMC; if (amH) K.mute = 0; /* villes comtoises : toit du jeu et cheminées restent visibles au-dessus du modèle */
    const rc = [0x7a3426, 0x6b3a2c, 0x5e4038, 0x84402c][rnd(4) | 0], rise = Math.min(5.2, (az ? x1 - x0 : z1 - z0) * .36); if (o.flat) B('slab', x1 - x0 + .3, .55, z1 - z0 + .3, (x0 + x1) / 2, h, (z0 + z1) / 2, { c: C(tint, .82) }); else roof(x0, x1, z0, z1, h, rise, rc, az);
    if (cib && !o.flat) roofs[roofs.length - 1].coque = 1; /* intérieur occupé : le toit ne bouche plus les fenêtres (tirs dans les deux sens) */
    if (amH) K.mute = 1;
    for (const f of faces) {
      const q = face(x0, x1, z0, z1, f), L = q.L, n = Math.max(1, Math.round(L / 2.7)), w = L / n, sc = SHUT[rnd(5) | 0], hasS = rnd() < .6;
      for (let k = 0; k < fl; k++) for (let i = 0; i < n; i++) { const u = -L / 2 + w * (i + .5), y = G + k * F + .75, li = rnd() < .13; if (k < 2 && rnd() < .22) { q.b('ash', 1.7, .12, .62, u, y - .26, .31, stone); q.b('metal', 1.7, .04, .04, u, y + .72, .6, 0x1a1a1a); for (let j = 0; j < 8; j++) q.b('metal', .025, .95, .025, u - .8 + j * .228, y - .14, .6, 0x1a1a1a); if (rnd() < .5) q.b('plain', 1.2, .22, .2, u, y - .14, .45, 0x6a3b22); } else if (rnd() < .07) q.b('metal', .8, .55, .36, u + .9, y - .75, .2, 0xd6d4cc); q.b('ash', 1.32, 1.98, .1, u, y - .12, .03, stone); if (!ent) q.q(li ? 'lit' : 'win', 1.02, 1.7, u, y, .09, 0xffffff); q.b('ash', 1.46, .1, .26, u, y - .13, .11, stone); q.b('ash', 1.4, .12, .16, u, y + 1.74, .07, stone); if (hasS) for (const s of [-1, 1]) { q.b('plain', .52, 1.72, .05, u + s * .84, y, .06, sc); for (let j = 0; j < 5; j++) q.b('plain', .44, .03, .02, u + s * .84, y + .2 + j * .32, .09, C(sc, .6)); } }
      q.b('ash', L, .2, .2, 0, G - .1, .08, stone); if (ALP) alpin(q, L, f, h, G, F, fl, az, main, stone, ent); else { q.b('ash', L, .26, .5, 0, h - .26, .22, stone); q.b('ash', .42, h, .1, -L / 2 + .21, 0, .03, stone); } q.b('metal', .1, h, .1, L / 2 - .15, 0, .1, 0x3a3634);
      if (f === main && ent) { q.b('ash', 1.9, 2.9, .14, 0, 0, .04, stone); q.b('plain', 1.4, 2.5, .02, 0, 0, -.02, 0x0a0908); }
      if (f === main && o.arc) { const m = Math.max(1, Math.round(L / 3.8)), mw = L / m, r = (mw - .9) / 2; for (let i = 0; i < m; i++) { const u = -L / 2 + mw * (i + .5); q.b('plain', mw - .9, 2.2 + r, .05, u, 0, .02, 0x14120f); if (rnd() < .4) q.q('lit', mw - 1.4, 1.2, u, .8, .06, 0xc9a77a); q.b('ash', .9, 2.2, .5, u - mw / 2 + .45, 0, .22, stone); const sh = new THREE.Shape([[-mw / 2, 0], [mw / 2, 0], [mw / 2, r + .5], [-mw / 2, r + .5]].map(p => new THREE.Vector2(...p))), hp = new THREE.Path(); hp.moveTo(r, 0); hp.absarc(0, 0, r, 0, Math.PI, false); hp.lineTo(r, 0); sh.holes.push(hp); put('ash', new THREE.ExtrudeGeometry(sh, { depth: .5, bevelEnabled: false, curveSegments: 12 }), q.at(u, 2.2, -.03), stone); } q.b('ash', .9, 2.2, .5, L / 2 - .45, 0, .22, stone); q.b('ash', L, .3, .6, 0, G - .1, .25, stone); }
      else if (f === main && !o.blind) { const m = Math.max(1, Math.round(L / 6.5)), mw = L / m; for (let i = 0; i < m; i++) { const u = -L / 2 + mw * (i + .5), id = shop++ % NAMES.length, tc = NAMES[id][1]; q.b('plain', mw - .5, 3.1, .06, u, 0, .02, 0x0d0c0b); q.b('glass', mw * .36, 2.15, .05, u - mw * .22, .55, .07, 0x39434a); q.b('glass', mw * .36, 2.15, .05, u + mw * .22, .55, .07, 0x39434a); if (rnd() < .55) q.q('lit', mw * .33, .9, u - mw * .22, .7, .1, 0xc9a77a); q.b('plain', mw - .5, .5, .14, u, 0, .05, C(tc, .7)); q.b('glass', .95, 2.5, .05, u, .05, .08, 0x23282b); for (const s of [-1, 1]) q.b('plain', .14, 3, .16, u + s * (mw / 2 - .3), 0, .07, tc); q.b('plain', mw - .45, .66, .2, u, 2.95, .08, tc); q.q('sign', Math.min(mw - .7, 5.2), .56, u, 3, .19, 0xffffff, a => { for (let e = 0; e < 4; e++) a.setY(e, 1 - (id + 1 - a.getY(e)) / 10); }); if (rnd() < .45) { const aw = new THREE.BoxGeometry(mw - .6, .05, 1.5); put('plain', aw, q.at(u, 2.72, .85).multiply(M4(0, 0, 0, .28)), C(tc, 1.15)); q.b('plain', mw - .6, .22, .03, u, 2.32, 1.55, tc); } } }
      else for (let i = 0; i < n; i++) { const u = -L / 2 + w * (i + .5); q.b('ash', 1.3, 2, .1, u, .9, .03, stone); q.q('win', 1, 1.75, u, 1, .09, 0xffffff); }
      const dn = o.flat ? 0 : Math.max(1, Math.round(L / 5)); for (let i = 0; i < dn; i++) { const u = -L / 2 + L * (i + .5) / dn, ob = -1.35, y = h + .25; q.b(city === 'pontarlier' ? 'metal' : 'plas', 1.15, 1.35, 1.7, u, y, ob, city === 'pontarlier' ? 0xaeb4b8 : tint); q.q('win', .8, 1, u, y + .18, ob + .87, 0xffffff); const r = uvBox(1, .07, 2, 2); for (const s of [-1, 1]) put(city === 'pontarlier' ? 'metal' : 'tile', uvBox(.86, .07, 2, 2), q.at(u + s * .34, y + 1.55, ob + .05).multiply(M4(0, 0, 0, 0, 0, -s * .62)), city === 'pontarlier' ? 0x9ea4a8 : rc); }
    }
    if (amH) K.mute = 0;
    for (let i = 0; i < (o.flat ? 0 : 2); i++) { const x = (x0 + x1) / 2 + (az ? rnd(-1, 1) : (i - .5) * (x1 - x0) * .7), z = (z0 + z1) / 2 + (az ? (i - .5) * (z1 - z0) * .7 : rnd(-1, 1)); B('brick', .7, 2, .9, x, h + rise - .9, z, { c: city === 'pontarlier' ? 0xb0442e : 0xa88f80 }); for (const s of [-.2, .2]) cyl('plain', .1, .12, .4, x, h + rise + 1.1, z + s, 0x7d4633, 8); }
    K.mute = 0;
  }
  // --- mobilier commun
  const lamp = (x, z) => { const c = 0x46161a; cyl('metal', .06, .1, 3.7, x, 0, z, c, 10); cyl('metal', .14, .2, .8, x, 0, z, c, 10); for (const [a, b, h] of [[0, 0, 4.1], [-.5, 0, 3.7], [.5, 0, 3.7]]) { if (a) beam('metal', V(x, 3.35, z), V(x + a, 3.65, z), .05, c); cyl('metal', .17, .1, .42, x + a, h - .1, z, c, 6); put('lit', new THREE.BoxGeometry(.2, .3, .2), M4(x + a, h + .13, z), 0xffe0ae); put('metal', new THREE.ConeGeometry(.24, .24, 6), M4(x + a, h + .44, z), c); } col(x, 2, z, .3, 4, .3); };
  const POTS = [], pot = (x, z) => { if (city === 'pontarlier') { POTS.push([x, z]); col(x, .55, z, 1.1, 1.1, 1.1); return; } /* visuel : bac fin de tordam.js, même collision */ cyl('plain', .55, .4, .7, x, .25, z, 0x2b2c2c, 12); for (const s of [-.4, .4]) beam('metal', V(x + s, 0, z), V(x + s * .6, .7, z), .06, 0x2b2c2c); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .12 + (i % 5) * .1; put('plain', new THREE.IcosahedronGeometry(.17, 0), M4(x + Math.cos(a) * r, 1.02 + (i % 3) * .1, z + Math.sin(a) * r, i, i), [0x3f5a2c, 0xa8231f, 0x51703a, 0xc78b3a][i % 4]); } col(x, .55, z, 1.1, 1.1, 1.1); };
  const bench = (x, z, r) => { B('plain', 2, .1, .5, x, .42, z, { c: 0x5d4128, ry: r }); for (const s of [-.8, .8]) B('metal', .1, .42, .45, x + s * Math.cos(r), 0, z - s * Math.sin(r), { c: 0x222222, ry: r }); boxes.push({ x0: x - (r ? .3 : 1), x1: x + (r ? .3 : 1), y0: 0, y1: .52, z0: z - (r ? 1 : .3), z1: z + (r ? 1 : .3) }); };
  const tree = (x, z, h) => { const br = (a, d, l, r, n) => { const b = a.clone().addScaledVector(d, l); beam('plain', a, b, r, 0x33291f); if (n) for (let i = 0; i < 3; i++) br(b, d.clone().add(V(rnd(-.8, .8), rnd(0, .5), rnd(-.8, .8))).normalize(), l * .68, r * .58, n - 1); }; br(V(x, 0, z), V(0, 1, 0), h * .34, .24, 4); col(x, 1.5, z, .45, 3, .45); };
  const fir = (x, z, h) => { cyl('plain', .14, .2, 1.2, x, 0, z, 0x2f241a, 7); for (let i = 0; i < 6; i++) put('plain', new THREE.ConeGeometry((1 - i / 7) * h * .22, h * .3, 9), M4(x, 1.2 + i * h * .135, z, 0, i), i % 2 ? 0x1f3322 : 0x27402a); col(x, 1.5, z, .8, 3, .8); };
  const sand = (x, z, r) => { for (let y = 0; y < 4; y++) for (let i = 0; i < 6 - (y > 2 ? 1 : 0); i++) { const u = (i - 2.5) * .56 + (y % 2) * .24; put('plas', rbox(.58, .24, .36, .1, 1), M4(x + u * Math.cos(r), .13 + y * .22, z - u * Math.sin(r), 0, r + rnd(-.06, .06)), 0x7d6c4c); } const a = Math.abs(Math.cos(r)), b = Math.abs(Math.sin(r)); col(x, .5, z, 3.4 * a + .4 * b, 1, 3.4 * b + .4 * a); };
  function flag(x, y, z, ry) { [0x1d3c8c, 0xf0ede4, 0xc02a22].forEach((c, i) => put('plain', new THREE.BoxGeometry(.34, .95, .02), M4(x, y - .55, z, 0, ry).multiply(M4(-.34 + i * .34, -i * .1, 0, 0, (i - 1) * .3)), c)); }
  let clock = () => { }; const pts = {};
  if (city === 'pontarlier') {
  const T = [0xd9cdc4, 0xd4c6bf, 0xe0d2bf, 0xcfc4bd, 0xe2d8cc, 0xd8c2a8, 0xc9bfb6, 0xdcc9b0, 0xdcd3cc, 0xcdbba4]; // enduits rosés, beiges et gris clair
  // rue de la République, côté ouest (n° 95 vers 69) puis côté est (n° 76 vers la rue de la Halle)
  [[2.6, 11.3, 2], [15.2, 24, 3], [24, 34, 3], [34, 44, 2], [44, 53, 3], [53, 63.6, 3], [68.2, 75, 3], [75, 84, 2], [84, 98.4, 3]].forEach(([a, b, f], i) => house(-23, -9, a, b, a > 15 && a < 16 || a > 68 && a < 69 ? ['e', 'n'] : b < 12 || b > 63 && b < 64 ? ['e', 's'] : ['e'], f, T[i]));
  [[98.8, 115, 3], [115, 129, 3], [129, 158, 3]].forEach(([a, b, f], i) => house(-26, -10.6, a, b, ['e'], f, [0xcdb98f, 0xc4bfb3, 0xd3c094][i], { blind: i === 2, ash: i !== 1 }));
  [[2.6, 13, 2], [13, 23, 3], [23, 33, 2], [33, 40.5, 3], [40.5, 49, 3], [49, 59, 2], [59, 69, 3], [69, 77, 3], [77, 87, 2], [87, 97.4, 3]].forEach(([a, b, f], i) => house(8.2, 23, a, b, b > 97 ? ['w', 's'] : ['w'], f, T[(i * 3 + 4) % 10]));
  house(23.2, 46, 86, 97.4, ['s'], 3, T[6]); house(-46, -23.2, 15.6, 27, ['n'], 2, T[3]); house(-46, -23.2, 3.4, 11, ['s', 'n'], 2, T[1]); house(-46, -23.2, 53, 63.6, ['s'], 2, T[5]); house(-46, -23.2, 68.2, 78, ['n'], 3, T[8]);
  // nord : place Saint-Pierre, faubourg, rue du Vieux-Château
  house(-30, -10, -60, -36, ['e', 's'], 3, T[2]); house(-50, -30.2, -44, -29, ['s'], 2, T[4]); house(12, 32, -60, -36, ['w', 's'], 3, T[7]); house(32.2, 52, -42, -24, ['s'], 2, T[0]); house(36, 52, -4, 12, ['n', 'w'], 2, T[8]); house(23.2, 36, 4, 14, ['n'], 2, T[5]);
  // est : place d'Arçon
  house(50, 64, 108, 130, ['w'], 3, T[1]); house(50, 64, 130.2, 172, ['w'], 3, T[7]); house(-26, -9, 172, 186, ['n', 'e'], 3, T[9]); house(8.2, 50, 172, 186, ['n', 'w'], 3, T[3]); // la rue de la République continue au-delà de la place d'Arçon house(46.2, 60, 84, 97.4, ['s'], 2, T[4]);

  porte(); mairie();

  // ========== Porte Saint-Pierre, 1771 : arc, étage d'horloge et campanile ==========
  function porte() {
    const s = 0xcdbd98, s2 = 0xb9a985, dkk = 0x8f8160, z0 = -.3, D = 2.6, zc = z0 + D / 2, F = [[1, z0 + D, 0], [-1, z0, Math.PI]];
    const arch = (x, w, h0, h1) => { const p = new THREE.Path(), r = w / 2; p.moveTo(x - r, h0); p.lineTo(x + r, h0); p.lineTo(x + r, h1); p.absarc(x, h1, r, 0, Math.PI, false); p.lineTo(x - r, h0); return p; }, door = (x, w, h) => new THREE.Path([[x - w / 2, .01], [x + w / 2, .01], [x + w / 2, h], [x - w / 2, h]].map(q => new THREE.Vector2(...q)));
    const ext = (sh, d, m, c) => { const e = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 20 }), u = e.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 4, u.getY(i) / 4); put('ash', e, m, c); };
    const rect = (a, b, h) => new THREE.Shape([[a, 0], [b, 0], [b, h], [a, h]].map(q => new THREE.Vector2(...q))), box = (w, h, d, x, y, z, c = s) => B('ash', w, h, d, RX + x, y, z, { c, s: 4 });
    const w = rect(-9.1, 9.1, 11); w.holes.push(arch(0, 4.5, .01, 6.2), door(-6.1, 1.6, 3.5), door(6.1, 1.6, 3.5)); ext(w, D, M4(RX, 0, z0), s);
    for (const [a, b] of [[-9.1, -6.9], [-5.3, -2.25], [2.25, 5.3], [6.9, 9.1]]) col(RX + (a + b) / 2, 5.5, zc, b - a, 11, D); for (const x of [-6.1, 6.1]) col(RX + x, 7.25, zc, 1.6, 7.5, D); col(RX, 9.7, zc, 4.5, 2.6, D);
    for (const q of [-1, 1]) { box(7, 8.8, 1.6, q * 12.6, 0, z0 + .5); box(7.3, .4, 2, q * 12.6, 8.7, z0 + .5, s2); col(RX + q * 12.6, 4.4, z0 + .5, 7, 8.8, 1.6); const a = arch(0, 2.2, 1, 3.4); ext(new THREE.Shape(a.getPoints(16)), .12, M4(RX + q * 12.3, 0, z0 - .32, 0, Math.PI), dkk); box(2.6, .22, .3, q * 12.3, 5, z0 - .4, s2); }
    for (const [n, zf, ry] of F) {
      const o = (m, d) => zf + n * d; // relief : pilastres à bossages, archivolte, cartouches, frise
      for (const x of [-8.55, -7.55, -4.75, -2.85, 2.85, 4.75, 7.55, 8.55]) { const pw = Math.abs(x) < 3 ? .9 : .62; box(pw + .22, .9, .34, x, 0, o(0, .12), 0xcfc8b8); for (let y = .95; y < 9.7; y += .52) box(pw - (Math.round(y / .52) % 2) * .16, .46, .24, x, y, o(0, .1)); box(pw + .16, .22, .36, x, 9.7, o(0, .14), s2); }
      for (let i = 0; i <= 16; i++) { const a = Math.PI * i / 16; put('ash', uvBox(.36, .46, .2, 4), M4(RX + Math.cos(a) * 2.46, 6.2 + Math.sin(a) * 2.46, o(0, .08), 0, 0, a - H), i % 2 ? s : s2); } box(.55, 1, .42, 0, 8.45, o(0, .16), s2); for (const q of [-1, 1]) { box(.9, .24, .3, q * 2.6, 6, o(0, .12), s2); for (let i = 0; i < 5; i++) put('ash', new THREE.SphereGeometry(.15, 8, 6), M4(RX + q * (.55 + i * .3), 9.05 - Math.sin(i / 4 * Math.PI) * .28, o(0, .14)), s2); box(2.1, .2, .42, q * 6.1, 5, o(0, .16), s2); box(1.7, .9, .16, q * 6.1, 3.95, o(0, .06), s2); box(.5, .7, .3, q * 6.1, 4.05, o(0, .14)); }
      box(18.6, .34, .5, 0, 10, o(0, .16), s2); box(18.9, .3, .8, 0, 11.05, o(0, .22), s2); for (let i = 0; i < 46; i++) box(.18, .16, .3, -8.9 + i * .396, 10.88, o(0, .3), s2); for (const x of [-3, -2.2, 2.2, 3]) box(.24, .75, .4, x, 10.3, o(0, .2), s2);
      text('LIBERTÉ ET ÉGALITÉ', 4, .5, 92, '#5d4f34', RX, 10.62, o(0, .055), ry); text('RÉPUBLIQUE\nFRANÇAISE', 3.2, 1.15, 118, '#5d4f34', RX, 12.75, o(0, .17), ry, '#d9c698');
      for (const q of [-1, 1]) { box(1.5, 1.1, .1, q * 3, 12.2, o(0, .02), s2); beam('metal', V(RX + q * 3, 12.6, o(0, .1)), V(RX + q * 3.2, 14, o(0, 1.1)), .05, 0x222222); flag(RX + q * 3.2, 13.9, o(0, 1.1), ry); }
      for (let i = 0; i < 9; i++) cyl('ash', .1, .1, .8, RX - 1.4 + i * .35, 14.62, o(0, -.1), s, 8); box(3.5, .16, .4, 0, 15.4, o(0, -.1), s2); box(3.5, .16, .4, 0, 14.5, o(0, -.1), s2);
      for (const x of [-1.85, 1.85]) for (let y = 15.6; y < 19.2; y += .5) box(.5 - (Math.round(y * 2) % 2) * .1, .46, .2, x, y, o(0, -.02)); put('ash', new THREE.TorusGeometry(1.12, .17, 10, 36), M4(RX, 17.5, o(0, .02)), s2);
      for (const q of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 8, yy = 15.4 + (1 - t) ** 2 * 3.2; box(.34, Math.max(.3, yy - 15.2), 1.3, q * (2.5 + t * 1.75), 15.2, o(0, -.8)); } for (const q of [-1, 1]) put('ash', new THREE.CylinderGeometry(.5, .5, 1.4, 16).rotateX(H), M4(RX + q * 4, 15.8, o(0, -.8)), s2);
    }
    box(18.9, .25, D + .8, 0, 11.3, zc, 0x6d675c); box(8.6, 3, D + .1, 0, 11.4, zc); box(9, .3, D + .6, 0, 14.2, zc, s2); box(8.2, 1, D - .5, 0, 14.4, zc); box(4.4, 4, D - .3, 0, 15.3, zc); box(5.2, .34, D + .5, 0, 19.2, zc, s2);
    { const p = new THREE.Shape(); p.moveTo(-2.7, 0); p.quadraticCurveTo(0, 2.6, 2.7, 0); ext(p, D + .3, M4(RX, 19.5, z0 - .15), s); for (let i = -8; i <= 8; i++) { const x = i / 8 * 2.75, y = (1 - (i / 8) ** 2) * 1.3; put('ash', uvBox(.4, .26, D + .7, 4), M4(RX + x, 19.55 + y, zc, 0, 0, -i / 8 * .85), s2); } }
    box(2.7, .5, 2.3, 0, 20.6, zc, s2); for (const x of [-1, 1]) for (const z of [-.85, .85]) { box(.5, 2.7, .5, x, 21.1, zc + z); cyl('ash', .09, .13, .5, RX + x * 1.05, 24.6, zc + z * 1.05, s2, 8); put('ash', new THREE.SphereGeometry(.16, 10, 8), M4(RX + x * 1.05, 25.2, zc + z * 1.05), s2); }
    for (const z of [-.85, .85]) { const a = rect(-.8, .8, 1); a.holes.push(arch(0, 1.3, .0, .1)); ext(a, .4, M4(RX, 22.9, zc + z - .2), s); } box(3, .34, 2.6, 0, 23.8, zc, s2); box(2.5, .5, 2.1, 0, 24.1, zc); put('metal', new THREE.ConeGeometry(.75, 1.5, 4).rotateY(Math.PI / 4), M4(RX, 25.3, zc), 0x33353a); put('metal', new THREE.CylinderGeometry(.2, .46, .7, 16), M4(RX, 22.3, zc), 0x6b5a30); beam('metal', V(RX, 25.8, zc), V(RX, 28.6, zc), .06, 0x18181a); beam('metal', V(RX - .6, 26.7, zc), V(RX + .6, 26.7, zc), .05, 0x18181a); beam('metal', V(RX, 26.7, zc - .6), V(RX, 26.7, zc + .6), .05, 0x18181a); [0x1d3c8c, 0xf0ede4, 0xc02a22].forEach((c, i) => B('plain', .32, .6, .03, RX + .2 + i * .32, 27.7, zc, { c }));
  }
  // ========== hôtel de ville ==========
  function mairie() {
    const s = 0xcfbd95, s2 = 0xbcaa80, x0 = 5.4, x1 = 26, a = 111, b = 147.5, h = 13.6; B('ash', x1 - x0, h, b - a, (x0 + x1) / 2, 0, (a + b) / 2, { c: s, hit: 1, s: 4 });
    for (const f of ['w', 's', 'n', 'e']) {
      const q = face(x0, x1, a, b, f), L = q.L, n = f === 'w' || f === 'e' ? 11 : 6, w = L / n;
      for (let i = 0; i < n; i++) { const u = -L / 2 + w * (i + .5); q.b('ash', 1.7, 2.6, .12, u, .7, .02, s2); q.q('win', 1.3, 2.2, u, .85, .1, 0xffffff); q.b('ash', 2.5, .2, .24, u, 3.5, .08, s2); const ar = new THREE.Shape(); ar.absarc(0, 0, 1.12, 0, Math.PI); put('ash', new THREE.ExtrudeGeometry(ar, { depth: .1, bevelEnabled: false, curveSegments: 16 }), q.at(u, 4.1, .02), s2); const ai = new THREE.Shape(); ai.absarc(0, 0, .8, 0, Math.PI); put('glass', new THREE.ExtrudeGeometry(ai, { depth: .04, bevelEnabled: false, curveSegments: 16 }), q.at(u, 4.1, .12), 0x3a464e); q.b('ash', 1.85, 3.2, .12, u, 6.5, .02, s2); q.q(rnd() < .25 ? 'lit' : 'win', 1.35, 2.75, u, 6.65, .1, 0xffffff); q.b('ash', 2.3, .22, .5, u, 9.75, .2, s2); q.q('win', 1, .8, u, 11.2, .06, 0xffffff); if (f === 'w' && Math.abs(i - 5) > 1) { q.b('plain', 1.5, .3, .4, u, 6.3, .25, 0x33352c); for (let k = 0; k < 7; k++) put('plain', new THREE.IcosahedronGeometry(.17, 0), q.at(u - .6 + k * .2, 6.72, .3), [0xa8231f, 0x3f5a2c, 0xc65a6a][k % 3]); } }
      q.b('ash', L + .2, .36, .4, 0, 5.75, .12, s2); q.b('ash', L + .6, .5, .9, 0, h - .3, .35, s2); q.b('ash', L + .1, .5, .16, 0, 0, .04, 0xb8b0a0); for (let i = 0; i <= n; i++) for (let y = .5; y < 5.6; y += .55) if (i % (n > 8 ? 4 : 6) === 0) q.b('ash', .55, .46, .14, -L / 2 + Math.max(.3, Math.min(L - .3, w * i)), y, .05, s);
    }
    const q = face(x0, x1, a, b, 'w'), W = 9.8; q.b('ash', W, h + .6, .5, 0, 0, .1, s); for (const i of [-1, 0, 1]) { const u = i * 3.1; q.q('win', 1.4, 2.8, u, 6.6, .37, 0xffffff); q.b('ash', 2.2, .24, .5, u, 9.7, .45, s2); q.b('plain', i ? 1.3 : 1.9, 3, .06, u, .1, .36, i ? 0x1c2420 : 0x2a2018); q.b('ash', .3, 3.3, .2, u - 1.15, 0, .42, s2); q.b('ash', .3, 3.3, .2, u + 1.15, 0, .42, s2); } q.b('ash', 7.6, .3, 1.5, 0, 5.75, .9, s2); q.b('metal', 7.6, .07, .06, 0, 7, 1.55, 0x141414); for (let i = 0; i < 30; i++) q.b('metal', .035, .95, .035, -3.7 + i * .255, 6.05, 1.55, 0x141414);
    { const p = new THREE.Shape([[-5.4, 0], [5.4, 0], [0, 3]].map(v => new THREE.Vector2(...v))), e = new THREE.ExtrudeGeometry(p, { depth: 1.1, bevelEnabled: false }); put('ash', e, q.at(0, h + .5, -.5), s); for (const sg of [-1, 1]) put('ash', uvBox(6.3, .34, 1.7, 4), q.at(sg * 2.75, h + 2.05, .1).multiply(M4(0, 0, 0, 0, 0, -sg * .507)), s2); q.b('ash', 11, .34, 1.4, 0, h + .35, .3, s2); }
    text('HÔTEL DE VILLE', 7.6, .72, 82, '#2c251a', x0 - .37, 12.1, (a + b) / 2, -H); for (let i = 0; i < 6; i++) { const z = 129.2 + (i - 2.5) * 1.05; beam('metal', V(x0 - 1.5, 6.9, z), V(x0 - 2.2, 8.7, z), .04, 0x2a2a2a); flag(x0 - 2.2, 8.6, z, -H); }
    const r = roof; r(x0, x1, a, b, h + .2, 4.2, 0x4b4744, true); for (const z of [118, 140]) B('brick', .9, 2, .9, 15.7, h + 3.8, z, { c: 0xa88f80 });
  }

  for (const z of [10, 27, 44, 61, 78]) { lamp(4.6, z); lamp(-6.6, z + 8); } for (const z of [112, 128, 146]) lamp(-7, z); lamp(3.6, 150); lamp(30, 118); lamp(30, 146); lamp(-8, -8); lamp(8, -14);
  [[3.6, 16], [-5.6, 32], [3.6, 52], [-5.6, 72], [-6.4, 106], [-6.4, 118], [3.3, 134], [-6.4, 140], [30, 128], [34, 152]].forEach(p => pot(...p));
  bench(-7, 122, H); bench(3.4, 141, H); bench(33, 122, 0); bench(33, 140, 0);
  { const x = 31, z = 134; B('plain', 4.4, 1, 2.6, x, 0, z, { c: 0x8a5226, hit: 1 }); for (const a of [-2.1, 2.1]) for (const b of [-1.2, 1.2]) B('plain', .14, 2.4, .14, x + a, 0, z + b, { c: 0x6b3d1b }); B('plain', 4.3, 1.4, .1, x, 1, z + 1.25, { c: 0x7c4820 }); for (const s of [-1, 1]) put('tile', uvBox(4.9, .08, 1.9, 2), M4(x, 2.78, z + s * .78, s * .5), 0x7a3426); col(x, 1.4, z + 1.25, 4.4, 2.8, .2); }
  [[36, 113.5, 9], [44, 114.5, 8], [38, 125, 9], [42, 150, 9], [36, 162, 8], [-18, -6, 9], [-28, -4, 8], [15, -6, 9], [28, -7, 8]].forEach(t => tree(...t));
  fir(-13.5, -7, 6); fir(9.5, -4, 5.5); fir(24, -4, 6.5);
  // hélicoptère de l'escouade, posé sur la place d'Arçon
  { const x = 19, z = 159, m = M4(x, 0, z, 0, .5), c = 0x3d4438, A = (gm, l, cc = c, mt = 'metal') => put(mt, gm, m.clone().multiply(l), cc); const e = new THREE.SphereGeometry(1.5, 22, 16); e.scale(1.65, 1, .95); A(e, M4(0, 1.95, 0)); const n = new THREE.SphereGeometry(1.35, 20, 14); n.scale(1.1, .85, .9); A(n, M4(-1.55, 1.85, 0), 0x12181c, 'glass'); A(new THREE.CylinderGeometry(.2, .55, 5.4, 12).rotateZ(-H + .06), M4(4.4, 2.4, 0)); A(rbox(.9, 1.9, .12, .04), M4(7, 3.2, 0, 0, 0, -.35)); A(rbox(.08, 2, .16, .03), M4(6.95, 2.8, .3, 0, 0, .5), 0x111111); A(rbox(1.9, .7, 1.1, .2), M4(.2, 3.45, 0)); A(new THREE.CylinderGeometry(.09, .12, .7, 8), M4(.1, 4, 0), 0x111111); for (let i = 0; i < 4; i++) A(rbox(5.4, .04, .3, .015), M4(0, 4.35, 0, 0, i * H + .3).multiply(M4(2.7, 0, 0)), 0x151617); for (const s of [-1, 1]) { A(new THREE.CylinderGeometry(.05, .05, 4, 8).rotateZ(H), M4(-.1, .12, s * 1.15), 0x161616); for (const u of [-1, 1]) A(new THREE.CylinderGeometry(.04, .04, 1, 6), M4(u, .55, s * .95, s * -.35), 0x161616); A(rbox(1.3, 1.1, .05, .08), M4(.35, 1.95, s * 1.38), 0x10161a, 'glass'); } col(x, 1.5, z, 5, 3, 3.6); }

  // --- combat : blocs, voitures, bus en travers et feu
  [[-4, 142, 0], [1.4, 126, .06], [-5, 110, .05], [3, 108, -.05], [-3.6, 90, 0], [1.6, 84, .08], [4.6, 70, 0], [-4.6, 64, .05], [1.8, 50, 0], [-3.4, 40, -.05], [3.2, 30, .06], [-4.8, 20, 0], [1, 16, 0], [-5, -14, .1], [4.2, -13, 0], [-14, -14.5, .1], [15, -16, 0], [0, -26, 0]].forEach(a => jersey(...a));
  const cc = [0x5d6266, 0x7a2420, 0xb9b5aa, 0x2c3a46, 0x4b4f3f]; [[5.3, 22], [5.3, 37.5], [5.4, 57], [-6.7, 47.5], [-6.8, 81], [5.4, 90]].forEach(([x, z], i) => car(x, z, H + rnd(-.05, .05), cc[i % 5])); car(-1.6, 72.5, .5, 0x17120f, true); car(17, 104, .1, cc[1]); car(-28, 13.4, .06, cc[2]); car(24, 118, .5, cc[3]);
  bus(33, 102.6, .06, 0xffffff); bus(-36, 66.2, .05, 0xe2d6d0); bus(-1, -57, .1, 0xf0e4dc); bus(-37, 13.2, 0, 0xe8d8d0); bus(47, -14, -.3); bus(-46, -10, .25, 0xd8c6bf);
  sand(-4.4, 5.5, 0); sand(2.8, 5.6, 0); sand(-3.6, -5, 0); sand(2, -5.2, 0); sand(6, 96, H);
  // bords infranchissables
  pts.huts = [hut(-40, 140, 8, 7, { door: 'e', c: 0xc9b79a })]; crate(-30, 132, 1.1); crate(-30.2, 133.3, .9); sand(-6, 120, 0); sand(4, 60, 0); jersey(-30, 150, H);
  pts.med = [[-42, 141], [5, 104], [-2, 30], [6, 40], [-4, -20]];
  // cœurs d'îlots, autrefois murés : de vrais bâtiments
  lite(-54, -27.5, 79, 97, ['w', 'n'], 2, T[2], 0); lite(-54, -27.5, 99, 130, ['w'], 3, T[6], 0); lite(24.5, 51, 15, 48, ['e', 'n'], 2, T[3], 0); lite(24.5, 51, 49, 84, ['e'], 3, T[9], 0);
  osmFill(OSM.pont, T, { cx: 0, cz: 90, r1: 220 }); // le reste de Pontarlier, jusqu'au Doubs
  // le Larmont, tel qu'on le voit au bout de la rue de la République : un grand versant de pâtures vertes semé de sapins,
  // couronné de forêt (sommet ~490 m au-dessus de la ville, à l'est), ramené au fond du décor
  { const P = [], I = [], Co = [], N = 96, M = 16, x0 = -760, x1 = 860, z0 = 560, z1 = 690, fog = FOG.clone(), past = new THREE.Color(0x86ad4c), past2 = new THREE.Color(0x6f9a3e), wood = new THREE.Color(0x2c4524), H0 = 118;
    const hgt = (x, z) => { const u = (z - z0) / (z1 - z0), rise = u < .02 ? 0 : Math.sin(Math.min(1, u * 1.1) * Math.PI / 2) ** 1.5, along = .55 + .45 * Math.exp(-(((x - 60) / 650) ** 2)); return rise * H0 * along + Math.sin(x * .011) * 5 * rise + Math.sin(x * .037 + z * .02) * 2 * rise; };
    const forest = (x, z, h, H) => h / H > .74 + Math.sin(x * .02) * .06 || (Math.sin(x * .013 + z * .05) > .82 && h / H > .35);
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const x = x0 + i / N * (x1 - x0), z = z0 + j / M * (z1 - z0), h = hgt(x, z), H = H0 * (.55 + .45 * Math.exp(-(((x - 60) / 650) ** 2))); P.push(x, h - 1, z); const c = (forest(x, z, h, H) ? wood.clone() : past.clone().lerp(past2, Math.abs(Math.sin(i * 1.3 + j * .7)) * .6)).lerp(fog, .14); Co.push(c.r, c.g, c.b); if (i < N && j < M) { const q = j * (N + 1) + i; I.push(q, q + N + 1, q + 1, q + 1, q + N + 1, q + N + 2); } }
    const G2 = new THREE.BufferGeometry(); G2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G2.setAttribute('color', new THREE.Float32BufferAttribute(Co, 3)); G2.setIndex(I); G2.computeVertexNormals(); const mm = new THREE.Mesh(G2, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); mm.frustumCulled = false; g.add(mm);
    // sapins épars dans les pâtures, et la lisière
    const cone = new THREE.ConeGeometry(1, 1, 7); cone.translate(0, .5, 0); const tm = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x203a1c).lerp(fog, .12), fog: false, emissive: 0x0c160a }), n = 420, inst = new THREE.InstancedMesh(cone, tm, n), m4 = new THREE.Matrix4(); let k = 0;
    for (let t = 0; t < n * 4 && k < n; t++) { const x = x0 + 60 + rnd() * (x1 - x0 - 120), z = z0 + 18 + rnd() * (z1 - z0 - 30), h = hgt(x, z); if (h < 8) continue; const hh = 9 + rnd() * 9, w = hh * (.28 + rnd() * .08); m4.makeScale(w, hh, w).setPosition(x, h - 1, z); inst.setMatrixAt(k++, m4); } inst.count = k; inst.frustumCulled = false; g.add(inst); }

  // --- horloge à l'heure réelle, sur les deux faces
  const clk = document.createElement('canvas'); clk.width = clk.height = 256; const ct = new THREE.CanvasTexture(clk); ct.colorSpace = THREE.SRGBColorSpace; for (const [z, ry] of [[2.37, 0], [-.37 + .1, Math.PI]]) { const m = new THREE.Mesh(new THREE.CircleGeometry(1.05, 40), new THREE.MeshStandardMaterial({ map: ct, roughness: .4, emissive: 0xffffff, emissiveMap: ct, emissiveIntensity: .35 })); m.position.set(RX, 17.5, z); m.rotation.y = ry; g.add(m); }
  clock = () => { const c = clk.getContext('2d'), d = new Date(); c.fillStyle = '#e9eef2'; c.fillRect(0, 0, 256, 256); c.save(); c.translate(128, 128); c.fillStyle = '#1b2430'; c.font = '700 26px Georgia,serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { c.save(); c.rotate(i * Math.PI / 6); c.fillText(t, 0, -98); c.restore(); }); const hd = (a, l, w) => { c.save(); c.rotate(a); c.fillRect(-w / 2, -l, w, l + 14); c.restore(); }; hd((d.getHours() % 12 + d.getMinutes() / 60) * Math.PI / 6, 58, 11); hd(d.getMinutes() * Math.PI / 30, 86, 7); c.restore(); ct.needsUpdate = true; }; clock();
  } else if (city === 'besancon') besancon(); else if (city === 'ornans') ornans(); else if (city === 'belfort') belfort(); else if (city === 'mouthier') mouthier(); else if (city === 'vaureal') vaureal(); else if (city === 'morteau') morteau(); else if (ABK[city]) abroad(ABK[city]); else montbeliard();
  // --- mobilier contre les façades : caisses, bancs, jardinières, bannières ; collé aux murs, jamais au milieu des lignes de tir
  { let sd = 4242 + city.length * 97; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647, bl = boxes.filter(b => b.y1 > 5 && !b.obj && b.x1 - b.x0 > 4 && b.z1 - b.z0 > 4), occ = (x, z, m) => boxes.some(b => b.y0 < 2.2 && x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m), TOILE = [0x8d2f24, 0x2f4f6b, 0x4b5a3a, 0xb08a3a, 0x6b2f4f], sel = [];
    for (const b of bl) for (const [ax, c, nx, nz] of [['x', b.z0, 0, -1], ['x', b.z1, 0, 1], ['z', b.x0, -1, 0], ['z', b.x1, 1, 0]]) { const a0 = ax === 'x' ? b.x0 : b.z0, a1 = ax === 'x' ? b.x1 : b.z1; for (let u = a0 + 2.5; u < a1 - 2.5; u += 6.5) { if (r() > .2) continue; const x = ax === 'x' ? u : c + nx * .75, z = ax === 'x' ? c + nz * .75 : u, fx = x + nx * 3.2, fz = z + nz * 3.2; if (occ(x, z, .45) || occ(fx, fz, .3)) continue; sel.push([x, z, nx, nz, ax === 'x' ? 0 : Math.PI / 2, r()]); } }
    for (const [x, z, nx, nz, ry, v] of sel.slice(0, 70)) {
      // purement décoratif, sans collision ni nouveau couvert : jardinières de fenêtre collées à la façade, bannières de tissu en hauteur
      const wx = x - nx * .6, wz = z - nz * .6; // à 15 cm du mur
      if (v < .6) { if (city === 'pontarlier') continue; /* remplacées par les jardinières fines de tordam.js */ const hy = 3.2 + (v * 10 | 0) % 2 * 3; B('plain', ry ? .28 : 1.1, .24, ry ? 1.1 : .28, wx, hy, wz, { c: 0x8f6a4a }); put('plain', new THREE.IcosahedronGeometry(.24, 0).scale(ry ? .9 : 2.2, .8, ry ? 2.2 : .9), M4(wx, hy + .34, wz), [0x4f6a35, 0x5d7a3c, 0x8a3a5a][(v * 30 | 0) % 3]); }
      else B('plain', ry ? .05 : 1.1, 2.4, ry ? 1.1 : .05, wx, 3.4, wz, { c: TOILE[(v * 50 | 0) % TOILE.length] }); } }
  K.flush(g);
  // --- horizon bâti : une couronne de silhouettes d'immeubles et de remparts au-delà des rues, voilée par la brume (sans collision, une seule instance)
  { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const b of boxes) if (b.y1 > 3 && !b.obj) { x0 = Math.min(x0, b.x0); x1 = Math.max(x1, b.x1); z0 = Math.min(z0, b.z0); z1 = Math.max(z1, b.z1); }
    if (x1 > x0) { const KY = city === 'kyoto', H = { kyoto: [7, 12], newyork: [30, 90], valparaiso: [9, 20], alger: [12, 24], tunis: [9, 16], cracovie: [14, 24], castelrosso: [12, 22] }[city] || [10, 18], rs = s0 => () => (s0 = (s0 * 16807) % 2147483647) / 2147483647, r = rs(9871), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ex = (x1 - x0) / 2 + 30, ez = (z1 - z0) / 2 + 30, L = [];
      for (let ring = 0; ring < 3; ring++) { const k = 1 + ring * .32, per = 2 * (ex + ez) * k, n = Math.round(per / (11 + ring * 6)); for (let i = 0; i < n; i++) { const t = i / n * 4, side = t | 0, u = t - side, px = side === 0 ? cx - ex * k + u * 2 * ex * k : side === 1 ? cx + ex * k : side === 2 ? cx + ex * k - u * 2 * ex * k : cx - ex * k, pz = side === 0 ? cz - ez * k : side === 1 ? cz - ez * k + u * 2 * ez * k : side === 2 ? cz + ez * k : cz + ez * k - u * 2 * ez * k; if (KY) { if (ring === 2 && i % 2 === 0) { const w = 110 + r() * 70; L.push([cx + (px - cx) * 1.7, cz + (pz - cz) * 1.7, w, 45 + r() * 30, w * (.8 + r() * .4), r(), 1]); } continue; } /* collines boisées seules, loin et hautes */ const h = H[0] + (H[1] - H[0]) * r() ** 1.6 + ring * 4, w = 8 + r() * 10; L.push([px + (r() - .5) * 6, pz + (r() - .5) * 6, w, h, 8 + r() * 8, r()]); if (r() < .07) L.push([px, pz, 4, h * 1.7, 4, r()]); } }
      const ge = KY ? new THREE.SphereGeometry(.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1) : new THREE.BoxGeometry(1, 1, 1); if (!KY) ge.translate(0, .5, 0); /* Kyoto : toits bas en croupe et collines boisées au lieu d'immeubles */ const mt = new THREE.MeshLambertMaterial({ color: 0xffffff }), im = new THREE.InstancedMesh(ge, mt, L.length), fc = FOG.clone(), base = new THREE.Color(ABST[city]?.pal?.[0] ?? 0xcdbfa8);
      L.forEach(([x, z, w, h, d, v, hl], i) => { im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (v - .5) * .3), new THREE.Vector3(w, h, d))); im.setColorAt(i, (KY ? new THREE.Color(0x2f4229) : base.clone()).multiplyScalar(.7 + v * .25).lerp(fc, KY ? .32 : .6)); });
      im.castShadow = false; im.receiveShadow = false; g.add(im); } }
  // --- le Larmont et les crêtes du Jura, déjà voilés par la brume
  if (!ABK[city]) { const N = 120, M = 7, P = [], Co = [], I = [], a0 = new THREE.Color(0x35402c), f = FOG.clone().multiplyScalar(1.15), h = (t, k) => (Math.sin(t * 3 + 1) * .5 + Math.sin(t * 7 + 2) * .28 + Math.sin(t * 17) * .1 + 1.2) * k; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const t = i / N * 6.2832, k = j / M, r = 150 + k * 190, y = k * k * 38 * h(t, 1) + k * 8 + (j ? Math.sin(i * 12.99 + j * 7.1) * 1.8 * k : -3); P.push(Math.cos(t) * r, y, 60 + Math.sin(t) * r); const c = a0.clone().multiplyScalar(.75 + .5 * Math.abs(Math.sin(i * 5.3 + j * 2.1))).lerp(new THREE.Color(0xd9dde0), k > .75 ? (k - .75) * 1.6 : 0).lerp(f, .35 + k * .3); Co.push(c.r, c.g, c.b); if (i < N && j < M) { const q = i * (M + 1) + j; I.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); } } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(Co, 3)); G.setIndex(I); const m = new THREE.Mesh(G, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; g.add(m); }
  pts.chairs = CH; if (CH.length) chargeMaillage('chaise').then(M => { if (!M) return; const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(M.P, 3)); const n = new Float32Array(M.N.length); for (let i = 0; i < n.length; i++) n[i] = M.N[i] / 127; ge.setAttribute('normal', new THREE.BufferAttribute(n, 3)); ge.setAttribute('uv', new THREE.BufferAttribute(M.UV, 2)); ge.setIndex(new THREE.BufferAttribute(M.I, 1)); ge.scale(.92, .92, .92);
    const im = new THREE.InstancedMesh(ge, new THREE.MeshStandardMaterial({ map: M.tex, roughness: .75 }), CH.length); CH.forEach(([x, y, z, r], i) => im.setMatrixAt(i, M4(x, y, z, 0, r))); im.castShadow = im.receiveShadow = true; g.add(im); });
  pts.pots = POTS; return { group: g, boxes: boxes.slice(), roofs: roofs.slice(), clock, pts, glbs: GLBS, autos: AUTOS };
  // ================= Besançon : le pont Battant, la Grande Rue et la Porte Noire =================
  // Plan inspiré du centre (Battant, quai Vauban, Grande Rue, palais Granvelle, square Castan, cathédrale Saint-Jean, citadelle) : non relevé au mètre.
  function besancon() {
    const S = [0xbcb8ac, 0xc9b48b, 0xb1ada3, 0xccb991, 0xa8a69e], sv = i => S[i % 5], A = { ash: 1 };
    // Battant, sur la rive du départ
    house(-24, -7.5, 186, 200, ['e', 's'], 3, sv(0), A); house(-24, -7.5, 200.2, 216, ['e'], 3, sv(1), A); house(7.5, 24, 186, 199, ['w', 's'], 3, sv(2), A); house(7.5, 24, 199.2, 216, ['w'], 2, sv(3), A);
    house(-50, -24.2, 186, 200, ['s'], 3, sv(4), A); house(24.2, 50, 186, 199, ['s'], 2, sv(0), A);
    // quai Vauban : arcades face au Doubs
    for (let i = 0; i < 4; i++) { const a = -72 + i * 16; house(a, a + 15.8, 124, 144, i === 3 ? ['s', 'e'] : ['s'], 3, sv(i), { ash: 1, arc: 1 }); }
    for (let i = 0; i < 3; i++) { const a = 7.5 + i * 16; house(a, a + 15.8, 124, 144, i ? ['s'] : ['s', 'w'], 3, sv(i + 2), { ash: 1, arc: 1 }); }
    // la Grande Rue, du pont à la Porte Noire
    [[104, 121.8], [84, 96], [64, 72], [76, 84], [42, 64], [20, 42], [-2, 14], [-22, -2], [-40, -22]].forEach(([a, b], i) => house(-24, -7.5, a, b, a === 76 ? ['e', 's'] : a === 64 ? ['e', 'n'] : ['e'], i % 3 ? 3 : 4, sv(i + 1), A));
    [[104, 121.8], [84, 96], [62, 71], [75, 84], [-2, 14], [-22, -2], [-40, -22]].forEach(([a, b], i) => house(7.5, 24, a, b, a === 75 ? ['w', 's'] : a === 62 ? ['w', 'n'] : ['w'], i % 2 ? 3 : 4, sv(i + 3), A));
    backRow(-42.5, -33, [[84, 96], [64, 84], [42, 63], [20, 40], [-2, 14], [-22, -3], [-40, -24]], 'e', sv, 3); backRow(33, 42.5, [[104, 121.8], [84, 96], [64, 84], [-2, 14], [-22, -3], [-40, -24]], 'w', sv, 3);
    dress(-28.5, -38, 96, 1); dress(28.5, -38, 120, -1); wires(-24, -7.5, 74); wires(7.5, 24, 73); bollards(-24, 72.4, -24, 75.6, 3); sign(-8, 72, H, 0); sign(8, 75.6, -H, 1); bin(-20, 73); bin(20, 72.2, 0x5a5a5a); house(7.5, 24, 20, 26.6, ['w'], 3, sv(2), A);
    granvelle(7.5, 30, 27, 60);
    // la place : maisons, square Castan, Porte Noire, cathédrale, citadelle
    house(-42, -16, -84, -62, ['e'], 3, sv(2), A); house(-42, -24, -61.8, -42, ['e', 's'], 3, sv(4), A); house(16, 42, -84, -42, ['w', 's'], 3, sv(1), A);
    portenoire(0, -70); cathedrale(0, -92); citadelle();
    for (const [x, z, h] of [[-21, -58, 7], [-19, -63, 4.5], [-17, -68, 7], [-23, -68, 2.2], [-25, -62, 6]]) { cyl('ash', .42, .48, h, x, .5, z, 0xa39c8d, 14); put('ash', new THREE.CylinderGeometry(.55, .6, .5, 14), M4(x, .25, z), 0x9c9586); if (h > 6) B('ash', 1.3, .5, 1.3, x, h + .5, z, { c: 0x9c9586 }); col(x, 1.5, z, 1, 3, 1); }
    B('ash', 11, .5, 15, -21, 0, -63, { c: 0x8c8678 }); for (let i = 0; i < 12; i++) rub(-21 + rnd(-4, 4), -63 + rnd(-6, 6), rnd(.2, .5));
    // le pont Battant et les parapets du Doubs
    B('slab', 11, .3, 33, 0, 0, 167, { c: 0x8e8a80, hit: 1, s: 2.4 }); for (const x of [-5.7, 5.7]) { B('ash', .5, 1.15, 33, x, 0, 167, { c: 0xa19c90, hit: 1 }); for (let z = 152; z < 183; z += 2.2) B('ash', .62, .2, .62, x, 1.15, z, { c: 0x948f84 }); }
    for (const z of [152.5, 181.5]) for (const [a, b] of [[-262, -5.6], [5.6, 262]]) { B('ash', b - a, 1.05, .5, (a + b) / 2, 0, z, { c: 0xa19c90, hit: 1 }); for (let x = a + 1; x < b; x += 2.6) B('ash', .32, .25, .62, x, 1.05, z, { c: 0x948f84 }); }
    // mobilier et barricades
    for (const z of [192, 140, 112, 74, 34, -10, -32]) { lamp(z > 150 && z < 185 ? -5 : -6.4, z); lamp(6.2, z + 9); } for (const z of [-50, -78]) { lamp(-12, z); lamp(12, z); } [[-6, 120], [5.8, 88], [-6, 50], [5.8, 10], [-10, -46], [10, -46]].forEach(p => pot(...p)); bench(-12, -54, H); bench(12, -60, H);
    [[-11, -70, 8], [11, -76, 7], [-30, 158, 8], [30, 158, 9]].forEach(t => tree(...t));
    [[-3.6, 160, 0], [-3.4, 177, .08], [-1.6, 120, 0], [3.4, 108, .05], [-4, 78, 0], [2.4, 46, -.06], [-3, 18, 0], [3.6, -14, .05], [-5, -48, 0], [5, -52, .1]].forEach(a => jersey(...a));
    const cc = [0x5d6266, 0x7a2420, 0xb9b5aa, 0x2c3a46]; [[5, 118], [-5.6, 92], [5, 70], [-5.6, 30], [5, -4]].forEach(([x, z], i) => car(x, z, H + rnd(-.05, .05), cc[i % 4])); car(-1.9, 166, .4, 0x17120f, true); car(-2, 58, .6, 0x17120f, true);
    bus(-1, 101, H + .1, 0xe2d6d0); bus(-30, 17, .05); sand(-5.2, 144, 0); sand(5.3, 147, 0); sand(-2.6, -34, 0); sand(3, -36, 0); sand(-1, -84, 0);
    osmFill(OSM.besac, S, { cx: 0, cz: 60, r1: 240 }); // Battant, la Boucle et les quais, relevés sur OpenStreetMap
    pts.huts = [hut(-33, 108, 8, 7, { door: 'e', c: 0xc7b391 })]; sand(-30, 98, 0); crate(-26, 120, 1.1); crate(28, 60, 1); sand(30, 14, 0); jersey(-30, -42, 0); jersey(30, 98, 0);
    pts.med = [[-35, 108.5], [6, 120], [-5, 40], [30, 30], [-20, -50], [8, -78]];
    Object.assign(pts, { charges: [[0, -70], [5.5, -90.4], [-15, -60]], ride: [[3.2, 204, Math.PI, 'vbl'], [-3.2, 196, Math.PI, 'jeep'], [-30, 89, 0, 'sedan'], [31.8, 48, 0, 'moto'], [-3.6, 52, 0, 'van']] });
  }
  function granvelle(x0, x1, a, b) { // palais Granvelle, 1534-1547 : façade Renaissance sur la Grande Rue
    const s = 0xc2b08a, s2 = 0xae9c78, h = 15; B('ash', x1 - x0, h, b - a, (x0 + x1) / 2, 0, (a + b) / 2, { c: s, hit: 1, s: 4 }); const q = face(x0, x1, a, b, 'w'), L = q.L, n = 7, w = L / n;
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) { const u = -L / 2 + w * (i + .5), y = 1.2 + k * 4.4; if (k === 0 && i === 3) continue; q.b('ash', 1.9, 2.8, .14, u, y, .02, s2); q.q(k && rnd() < .2 ? 'lit' : 'win', 1.5, 2.45, u, y + .15, .12, 0xffffff); q.b('ash', 1.6, .14, .2, u, y + 1.55, .14, s2); q.b('ash', .14, 2.45, .2, u, y + .15, .14, s2); q.b('ash', 2.3, .3, .34, u, y + 2.85, .16, s2); }
    for (let i = 0; i <= n; i++) { const u = -L / 2 + w * i; for (let k = 0; k < 3; k++) q.b('ash', .5, 4.1, .24, Math.max(-L / 2 + .25, Math.min(L / 2 - .25, u)), k * 4.4, .1, s); }
    for (let k = 1; k < 4; k++) q.b('ash', L + .3, .32, .4, 0, k * 4.4 - .2, .16, s2);
    const ar = new THREE.Shape([[-2.2, 0], [2.2, 0], [2.2, 5.2], [-2.2, 5.2]].map(p => new THREE.Vector2(...p))), hl = new THREE.Path(); hl.moveTo(-1.5, 0); hl.lineTo(1.5, 0); hl.lineTo(1.5, 3); hl.absarc(0, 3, 1.5, 0, Math.PI, false); ar.holes.push(hl); put('ash', new THREE.ExtrudeGeometry(ar, { depth: .5, bevelEnabled: false, curveSegments: 16 }), q.at(0, 0, 0), s2); q.b('plain', 3, 4.4, .06, 0, 0, .01, 0x15120e);
    text('PALAIS GRANVELLE', 5, .5, 74, '#3a2f22', x0 - .2, 5.75, (a + b) / 2, -H); roof(x0, x1, a, b, h, 6.4, 0x4a4643, true); for (let i = 0; i < 6; i++) { const z = a + 3 + i * (b - a - 6) / 5; B('ash', 1.6, 2.2, 1.3, x0 + 2.2, h + .6, z, { c: s }); put('win', new THREE.PlaneGeometry(.9, 1.3), M4(x0 + 1.54, h + 1.6, z, 0, -H), 0xffffff); }
  }
  function portenoire(x, z) { // arc romain, fin du IIe siècle
    const s = 0x8d8574, s2 = 0x7b7464, D = 4, W = 11.6, Hh = 16; const sh = new THREE.Shape([[-W / 2, 0], [W / 2, 0], [W / 2, Hh], [-W / 2, Hh]].map(p => new THREE.Vector2(...p))), hl = new THREE.Path(); hl.moveTo(-3, .01); hl.lineTo(3, .01); hl.lineTo(3, 7.6); hl.absarc(0, 7.6, 3, 0, Math.PI, false); sh.holes.push(hl);
    const e = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: false, curveSegments: 22 }), u = e.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 3, u.getY(i) / 3); put('ash', e, M4(x, 0, z - D / 2), s);
    for (const [a, b] of [[-W / 2, -3], [3, W / 2]]) col(x + (a + b) / 2, Hh / 2, z, b - a, Hh, D); col(x, 13, z, 6, 6, D);
    for (const n of [-1, 1]) { const zf = z + n * (D / 2 + .1); for (const cx of [-5.1, -3.7, 3.7, 5.1]) { cyl('ash', .38, .42, 6.6, x + cx, .9, zf, 0x948c7a, 14); B('ash', 1.1, .9, 1.1, x + cx, 0, zf, { c: s2 }); B('ash', 1.1, .5, 1.1, x + cx, 7.5, zf, { c: s2 }); cyl('ash', .32, .36, 5, x + cx, 8.4, zf, 0x948c7a, 14); B('ash', 1, .4, 1, x + cx, 13.4, zf, { c: s2 }); } for (const y of [7.6, 8, 13.8, 14.4]) B('ash', W + .6, y % 1 ? .3 : .45, .7, x, y, zf, { c: s2 }); for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14; put('ash', uvBox(.6, .55, .35, 3), M4(x + Math.cos(a) * 3.3, 7.6 + Math.sin(a) * 3.3, zf, 0, 0, a - H), i % 2 ? s : s2); } for (const cx of [-4.4, 4.4]) for (const y of [2.5, 9.8]) { B('ash', 1.3, 2.6, .2, x + cx, y, zf, { c: 0x857d6c }); for (let k = 0; k < 4; k++) put('ash', new THREE.IcosahedronGeometry(.32, 0), M4(x + cx + rnd(-.3, .3), y + .5 + k * .5, zf + n * .15, k, k), 0x8a826f); } }
    for (let i = 0; i < 40; i++) put('ash', new THREE.IcosahedronGeometry(rnd(.12, .3), 0), M4(x + rnd(-W / 2, W / 2), Hh - rnd(0, 1.4), z + rnd(-D / 2, D / 2), rnd(3), rnd(3)), 0x7f7868);
  }
  function cathedrale(x, z) { // cathédrale Saint-Jean, derrière la Porte Noire
    const s = 0xb9b1a0, s2 = 0xa49c8b, z1 = z - 38, W = 24; B('ash', W, 19, 38, x, 0, (z + z1) / 2, { c: s, hit: 1, s: 4 }); roof(x - W / 2, x + W / 2, z1, z, 19, 8, 0x4a4643, true);
    const q = face(x - W / 2, x + W / 2, z1, z, 's'); for (const u of [-7, 7]) { q.b('ash', 2, 19, 1.4, u, 0, .6, s2); } q.b('ash', 8, 10, .6, 0, 0, .2, s2); const ar = new THREE.Shape(); ar.moveTo(-2.4, 0); ar.lineTo(2.4, 0); ar.lineTo(2.4, 4.5); ar.absarc(0, 4.5, 2.4, 0, Math.PI, false); put('plain', new THREE.ShapeGeometry(ar, 16), q.at(0, 0, .52), 0x221a14);
    for (const u of [-9.5, 9.5, 0]) { const r = new THREE.Shape(); r.moveTo(-1, 0); r.lineTo(1, 0); r.lineTo(1, 3); r.absarc(0, 3, 1, 0, Math.PI, false); put('glass', new THREE.ShapeGeometry(r, 12), q.at(u, u ? 9 : 12, u ? .05 : .55), 0x3d4652); }
    put('ash', new THREE.TorusGeometry(1.6, .3, 8, 28), q.at(0, 15.5, .3), s2); put('glass', new THREE.CircleGeometry(1.5, 28), q.at(0, 15.5, .25), 0x5a3f4e);
    for (const f of ['e', 'w']) { const p = face(x - W / 2, x + W / 2, z1, z, f); for (let i = 0; i < 6; i++) { const u = -16 + i * 6.4; p.b('ash', 1.3, 16, 1.6, u - 3.2, 0, .7, s2); const r = new THREE.Shape(); r.moveTo(-1.1, 0); r.lineTo(1.1, 0); r.lineTo(1.1, 4); r.absarc(0, 4, 1.1, 0, Math.PI, false); put('glass', new THREE.ShapeGeometry(r, 12), p.at(u, 9, .05), 0x3d4652); } }
    const tz = z1 + 6, th = 34; B('ash', 11, th, 11, x, 0, tz, { c: s, hit: 1, s: 4 }); for (const y of [19, 27]) B('ash', 11.8, .5, 11.8, x, y, tz, { c: s2 }); for (const f of ['e', 'w', 's', 'n']) { const p = face(x - 5.5, x + 5.5, tz - 5.5, tz + 5.5, f); for (const u of [-2.2, 2.2]) { const r = new THREE.Shape(); r.moveTo(-.9, 0); r.lineTo(.9, 0); r.lineTo(.9, 3.4); r.absarc(0, 3.4, .9, 0, Math.PI, false); put('plain', new THREE.ShapeGeometry(r, 12), p.at(u, 28.5, .05), 0x16120e); } }
    const dome = new THREE.LatheGeometry([[0, 0], [5.6, 0], [5.4, 1.6], [4.4, 3.6], [2.4, 5.2], [1, 5.8], [.9, 7], [1.3, 7.4], [.4, 9.6], [0, 10.4]].map(p => new THREE.Vector2(...p)), 24); put('metal', dome, M4(x, th, tz), 0x3c4447);
  }
  function citadelle() { // la citadelle de Vauban, sur son mont, au-dessus de la cathédrale
    const P = [], I = [], Co = [], N = 70, M = 26, c0 = new THREE.Color(0x3e4a33), r0 = new THREE.Color(0x8a8472), f = FOG.clone();
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const x = -260 + i / N * 520, z = -150 - j / M * 190, t = Math.max(0, 1 - Math.abs(x) / 230), h = (Math.sin(j / M * Math.PI) ** .7) * 92 * t ** .55 + Math.sin(i * .9 + j) * 1.5; P.push(x, h - 2, z); const c = c0.clone().multiplyScalar(.75 + .35 * Math.abs(Math.sin(i * 3.1 + j * 1.7))).lerp(r0, h > 70 ? .45 : 0).lerp(f, .2 + j / M * .4); Co.push(c.r, c.g, c.b); if (i < N && j < M) { const k = j * (N + 1) + i; I.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); } }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(Co, 3)); G.setIndex(I); G.computeVertexNormals(); const m = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); m.receiveShadow = true; g.add(m);
    const wall = 0xa49d8a, top = 88; for (const [a, b] of [[[-70, -205], [70, -205]], [[-70, -235], [70, -235]], [[-70, -205], [-70, -235]], [[70, -205], [70, -235]]]) { const A2 = V(a[0], top, a[1]), B2 = V(b[0], top, b[1]); beam('ash', A2, B2, 6, wall); } for (const [x, zz] of [[-70, -205], [70, -205], [-70, -235], [70, -235], [0, -205]]) { cyl('ash', 7, 8, 12, x, top - 6, zz, wall, 6); } B('ash', 30, 10, 14, -20, top, -220, { c: 0xb1a993 }); roof(-35, -5, -227, -213, top + 10, 4, 0x4a4643, false); B('ash', 26, 9, 12, 26, top, -218, { c: 0xb1a993 }); roof(13, 39, -224, -212, top + 9, 4, 0x4a4643, false);
  }
  // ================= Montbéliard : la vieille ville, la place Saint-Martin et le château =================
  // Plan inspiré du centre ancien (façades colorées, temple Saint-Martin, château des ducs de Wurtemberg) : non relevé au mètre.
  function montbeliard() {
    const P0 = [0xd8a59d, 0xe0c27a, 0xa9c09b, 0x9fb5c7, 0xdba06d, 0xe7dbc5, 0xc8a8c1, 0xd6ce99], pv = i => P0[i % 8];
    [[98, 114], [86, 98], [74, 86], [62, 74], [50, 62], [32, 50]].forEach(([a, b], i) => { if (a === 62) { house(-22, -6.5, 62, 66.5, ['e', 's'], 3, pv(i)); house(-22, -6.5, 70, 74, ['e', 'n'], 3, pv(i + 1)); } else house(-22, -6.5, a, b, b === 50 ? ['e', 'n'] : ['e'], 3, pv(i)); if (a === 74) { house(6.5, 22, 74, 78.5, ['w', 's'], 3, pv(i + 3)); house(6.5, 22, 82, 86, ['w', 'n'], 2, pv(i + 4)); } else house(6.5, 22, a, b, b === 50 ? ['w', 'n'] : ['w'], i % 2 ? 2 : 3, pv(i + 3)); });
    backRow(-47, -37, [[100, 114], [86, 98], [74, 84], [62, 72], [33, 48]], 'e', pv, 2); backRow(36, 46, [[98, 114], [86, 96], [60, 74], [44, 58]], 'w', pv, 2); dress(-30, 34, 112, 1); dress(29, 44, 112, -1); wires(-22, -6.5, 68); wires(6.5, 22, 80); bollards(-22, 66.8, -22, 69.7, 3); bin(-19, 68); sign(7, 80, -H, 2);
    house(-44, -22.2, 22, 32, ['n', 'e'], 3, pv(5)); house(22.2, 46, 24, 40, ['n'], 3, pv(1)); house(14, 44, -44, -12, ['s', 'w'], 3, pv(6), { enter: 1, jail: 1 }); pts.jailName = 'Maison du temple'; pts.jailSay = 'On a la clé. La maison à côté du temple, porte côté place.'; house(-25, -14, -44, -20, ['s', 'e'], 2, pv(2));
    temple(0, -12); hotelville(26, 44, -8, 22.4); chateau();
    for (const z of [104, 80, 56]) { lamp(-5.4, z); lamp(5.2, z + 10); } for (const [x, z] of [[-16, 6], [16, 6], [-16, 24], [16, 18], [-30, -10]]) lamp(x, z); [[-5, 92], [4.6, 68], [-12, 14], [12, 14], [0, 26]].forEach(p => pot(...p)); bench(-8, 4, 0); bench(8, 4, 0);
    { const x = 0, z = 6; cyl('ash', 2.4, 2.6, .7, x, 0, z, 0xb5aa96, 24); cyl('ash', 2.1, 2.1, .2, x, .6, z, 0x2a3a40, 24); cyl('ash', .28, .34, 2.6, x, .6, z, 0xb5aa96, 10); put('ash', new THREE.SphereGeometry(.7, 14, 10), M4(x, 3.4, z), 0xb5aa96); col(x, .6, z, 4.8, 1.2, 4.8); }
    [[-18, -4, 8], [18, -4, 7], [-36, 12, 8]].forEach(t => tree(...t));
    [[-3, 94, 0], [2, 80, .05], [-2.4, 60, 0], [3, 44, 0], [-10, 20, .1], [10, 22, 0], [-24, -6, H], [-24, -24, H]].forEach(a => jersey(...a));
    const cc = [0x5d6266, 0x7a2420, 0xb9b5aa, 0x2c3a46]; [[4.6, 88], [-4.8, 72], [4.6, 58]].forEach(([x, z], i) => car(x, z, H + rnd(-.05, .05), cc[i])); car(-2, 66, .5, 0x17120f, true); bus(-34, 0, H + .1, 0xe2d6d0); sand(-2.4, 36, 0); sand(3, 37, 0); sand(-27, -16, H); sand(-27, 4, H);
    osmFill(OSM.mont, [0, 1, 2, 3, 4, 5].map(pv), { cx: 0, cz: 30, r1: 200 }); // la vieille ville, relevée sur OpenStreetMap
    pts.huts = [hut(-36, 56, 8, 8, { door: 'e', c: 0xd8b98f })]; sand(-30, 40, H); crate(-28, 72, 1.1); crate(-28, 73.4, .9); jersey(-30, 16, 0); sand(-14, -20, H);
    pts.med = [[-38, 57], [5, 100], [-6, 50], [-30, 0], [20, -10]]; pts.evac = [0, 112];
    Object.assign(pts, { key: [0, 44], hostages: pts.jail ? pts.jail.inside : [[-5, -8.6], [0, -9.4], [5, -8.6]], crates: [[8, 40], [-20, 16]], boss: [[-42, -36], [-42, 6], [-32, 6], [-32, -36]], ride: [[3.4, 104, Math.PI, 'vbl'], [-31, 79, 0, 'sedan'], [4.6, 75, 0, 'moto'], [-3, 51, 0, 'van']] });
  }
  // ---------- rues arrière et mobilier urbain ----------
  function backRow(x0, x1, blocks, face, pal, fl = 2) { blocks.forEach(([a, b], i) => house(x0, x1, a, b, [face], fl + (i % 2), pal(i + 2), { blind: i % 3 !== 1 })); }
  function bin(x, z, c = 0x2f5a34) { B('plain', .62, .95, .58, x, 0, z, { c, hit: 1 }); B('plain', .66, .06, .62, x, .95, z, { c: 0x1d1f1c }); cyl('metal', .1, .1, .06, x - .2, .02, z + .3, 0x111111, 8); }
  function bollards(x0, z0, x1, z1, n) { for (let i = 0; i <= n; i++) { const t = i / n; cyl('metal', .07, .08, .9, x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t, 0x2c2e2f, 8); } }
  function sign(x, z, ry, kind = 0) { cyl('metal', .04, .04, 2.5, x, 0, z, 0x8a8e90, 6); const c = [0xc8281e, 0x1f4fa8, 0xe8c030][kind]; put('plain', new THREE.CylinderGeometry(.32, .32, .03, 18), M4(x, 2.6, z, H, ry, 0), c); put('plain', new THREE.BoxGeometry(.4, .08, .035), M4(x, 2.6, z + .02, 0, ry, 0), 0xf2f2f2); }
  function wires(x0, x1, z, h = 6.4) { for (const dz of [0, .5]) { let p = V(x0, h, z + dz); for (let i = 1; i <= 8; i++) { const t = i / 8, q = V(x0 + (x1 - x0) * t, h - Math.sin(t * Math.PI) * .7, z + dz); beam('metal', p, q, .012, 0x161616); p = q; } } }
  function scooter(x, z, ry) { put('metal', new THREE.BoxGeometry(1.4, .35, .35), M4(x, .55, z, 0, ry, 0), [0xc0c4c6, 0x8a1c1c, 0x1d4d7a][(Math.abs(x * 7 + z) | 0) % 3]); put('plain', new THREE.BoxGeometry(.5, .12, .3), M4(x, .8, z, 0, ry, 0), 0x151515); }
  function dress(x, z0, z1, side) { for (let z = z0; z < z1; z += 13) { lamp(x + side * 1.2, z); if (rnd() < .6) bin(x + side * 1.6, z + 4); if (rnd() < .45) scooter(x + side * 1.4, z + 8, H); } }
  // ================= Ornans : la Loue, les maisons sur pilotis, le Grand Pont et Saint-Laurent =================
  // Plan inventé d'après la ville (rue principale, quais de la Loue, Grand Pont, place et église), non relevé au mètre.
  function falaise(x0, x1, z0, z1, h, c) { // falaise calcaire, avec des sapins au sommet
    const n = Math.max(4, Math.round(Math.max(x1 - x0, z1 - z0) / 7)); for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, gq = new THREE.DodecahedronGeometry(rnd(6, 10), 1); gq.scale(1, rnd(1.4, 2.2), 1); put('con', gq, M4(x + rnd(-2, 2), h * rnd(.35, .6), z + rnd(-2, 2), rnd(3), rnd(3), 0), new THREE.Color(c).multiplyScalar(rnd(.8, 1.1))); if (rnd() < .7) fir(x + rnd(-3, 3), z + rnd(-3, 3), rnd(7, 11)); }
  }
  function ornans() {
    const P0 = [0xdcccab, 0xcdb894, 0xe6d8bd, 0xbfa57e, 0xd8c39d, 0xc9b38f, 0xe2d0ae, 0xcfc0a2], pv = i => P0[i % 8], W0 = 0x6e5a44;
    // rue principale, rive gauche, de l'entrée de la ville jusqu'au Grand Pont
    [[114, 128], [102, 114], [90, 102], [78, 90], [66, 78], [54, 66], [40, 54], [26, 40]].forEach(([a, b], i) => { if (a === 66) { house(-24, -7.5, 66, 70, ['e', 's'], 3, pv(i)); house(-24, -7.5, 74, 78, ['e', 'n'], 2, pv(i + 1)); } else house(-24, -7.5, a, b, ['e'], i % 2 ? 2 : 3, pv(i)); if (a === 90) { house(7.5, 24, 90, 94, ['w', 's'], 3, pv(i + 4)); house(7.5, 24, 98, 102, ['w', 'n'], 2, pv(i + 5)); } else if (a !== 40) house(7.5, 24, a, b, ['w'], i % 3 ? 3 : 2, pv(i + 4)); });
    backRow(-46, -34, [[30, 46], [48, 64], [66, 84], [86, 104], [106, 124]], 'e', pv, 2); backRow(34, 46, [[30, 46], [48, 64], [66, 84], [86, 104], [106, 124]], 'w', pv, 2); dress(-29, 30, 124, 1); dress(29, 30, 124, -1); wires(-24, -7.5, 72); wires(7.5, 24, 96); bollards(-24, 70.4, -24, 73.6, 3); sign(8, 96, -H, 0); bin(-20, 72);
    // maisons sur pilotis, au bord de la Loue
    const pil = (x0, x1, z0, z1, f, fl, c) => { house(x0, x1, z0, z1, [f], fl, c, { blind: 1 }); const zb = f === 'n' ? z0 - .9 : z1 + .9, n = Math.round((x1 - x0) / 3); B('plain', x1 - x0, .16, 1.8, (x0 + x1) / 2, 3.1, zb, { c: W0 }); B('plain', x1 - x0, .9, .06, (x0 + x1) / 2, 3.26, f === 'n' ? z0 - 1.75 : z1 + 1.75, { c: W0 }); for (let i = 0; i <= n; i++) { const x = x0 + .3 + (x1 - x0 - .6) * i / n; cyl('plain', .12, .14, 3.2, x, -.1, f === 'n' ? z0 - 1.6 : z1 + 1.6, 0x4b3d2f, 7); cyl('plain', .07, .07, 1, x, 3.2, f === 'n' ? z0 - 1.72 : z1 + 1.72, W0, 6); } };
    pil(-46, -30, 12.5, 24, 'n', 2, pv(1)); pil(-29.6, -8, 12.5, 24, 'n', 3, pv(3)); pil(8, 27, 12.5, 24, 'n', 3, pv(5)); pil(27.4, 46, 12.5, 24, 'n', 2, pv(2));
    pil(-46, -27, -24, -9.5, 's', 3, pv(6)); pil(-26.6, -8, -24, -9.5, 's', 2, pv(0)); pil(8, 26, -24, -9.5, 's', 2, pv(4)); pil(26.4, 46, -24, -9.5, 's', 3, pv(7));
    text('MUSÉE COURBET', 7, .7, 80, '#3a2a1a', -17.3, 4.6, -9.15, 0, '#e8dcc4');
    // Grand Pont : tablier de pierre, parapets
    B('ash', 8.6, .3, 22, 0, 0, 2, { c: 0xb4a78d }); for (const sx of [-4.5, 4.5]) { B('ash', .45, 1.05, 22, sx, .3, 2, { c: 0xa69a80, hit: 1 }); for (let z = -8; z <= 12; z += 2.5) B('ash', .55, 1.25, .55, sx, .3, z, { c: 0x9d917a }); }
    for (const z of [-3, 6]) for (const sx of [-1, 1]) { const ar = new THREE.Shape([[-3.4, -1.2], [3.4, -1.2], [3.4, .3], [-3.4, .3]].map(p => new THREE.Vector2(...p))), hl = new THREE.Path(); hl.absarc(0, -1.2, 2.8, 0, Math.PI, false); ar.holes.push(hl); put('ash', new THREE.ExtrudeGeometry(ar, { depth: .3, bevelEnabled: false }), M4(sx * 4.3, 0, z, 0, H), 0xa89b80); }
    // rive droite : la place et l'église Saint-Laurent
    house(-46, -14, -70, -46, ['s', 'e'], 3, pv(2)); house(14, 46, -70, -46, ['s', 'w'], 3, pv(5)); house(-46, -30, -44, -27, ['e'], 2, pv(7));
    eglise(0, -48);
    pts.huts = [hut(17.5, 47, 10, 9, { door: 'w', c: 0xd3c3a3 }), hut(-22, -36, 9, 8, { door: 'e', c: 0xc9b694 })];
    falaise(-282, 282, -236, -236, 44, 0xc0b9a7); falaise(-282, 282, 256, 256, 38, 0xbab3a1); falaise(-286, -286, -236, 256, 34, 0xbab3a1); falaise(286, 286, -236, 256, 30, 0xb3ac9a); // la vallée de la Loue, plus large
    for (const z of [110, 86, 62, 34]) { lamp(-5.6, z); lamp(5.4, z + 12); } for (const [x, z] of [[-10, -30], [10, -30], [-10, -42], [10, -42]]) lamp(x, z); [[-5.2, 100], [5, 72], [-12, -28], [12, -28]].forEach(p => pot(...p)); bench(-9, -36, H); bench(9, -36, H);
    [[-14, -40, 7], [14, -38, 6]].forEach(t => tree(...t));
    [[-3, 108, 0], [2.6, 92, .05], [-2.4, 70, 0], [3, 56, .08], [-1.8, 30, 0], [-12, -30, H], [12, -40, H], [24, 30, 0], [-24, 30, 0]].forEach(a => jersey(...a));
    const cc = [0x5d6266, 0x7a2420, 0xb9b5aa, 0x2c3a46]; [[5, 98], [-5, 84], [5, 64], [-5, 46]].forEach(([x, z], i) => car(x, z, H + rnd(-.05, .05), cc[i])); car(-2.5, 36, .4, 0x17120f, true); sand(-3, 18, 0); sand(3, 18.5, 0); sand(-4, -14, 0); sand(4, -14.5, 0); sand(18, -30, H); sand(-18, -42, H);
    crate(-6, 60, 1.1); crate(6.2, 80, 1.1); crate(6.2, 81.4, .9); crate(-12, -44, 1.1); crate(12.5, -33, 1.1);
    osmFill(OSM.orn, [0, 1, 2, 3, 4, 5, 6, 7].map(pv), { cx: 0, cz: 0, r1: 140 }); // Ornans au-delà du Grand Pont, relevé sur OpenStreetMap
    Object.assign(pts, { hostages: [[14.8, 49], [19.5, 44.5], [-3.5, -43], [3.5, -43.5]], evac: [0, 126], claire: [0, -45.2], ride: [[2.5, 121, Math.PI, 'pick'], [-3.5, 116, Math.PI, 'quad'], [-2.5, 100, 0, 'sedan'], [-1, 60, 0, 'moto'], [0, -30, 0, 'van']], med: [[20, 48], [-24, -35], [-5.5, 112], [5.5, 30], [-14, -46], [16, -44]], hold: [0, -38] });
  }
  function eglise(x, z) { // église Saint-Laurent : nef, clocher comtois à l'impériale
    const s = 0xd4c6a6, s2 = 0xbcae8e, W = 13, D = 22; B('ash', W, 11, D, x, 0, z - D / 2 - 3, { c: s, hit: 1, s: 4 }); roof(x - W / 2, x + W / 2, z - D - 3, z - 3, 11, 5, 0x5e4038, true);
    for (const f of ['e', 'w']) { const q = face(x - W / 2, x + W / 2, z - D - 3, z - 3, f); for (let i = 0; i < 4; i++) { const u = -q.L / 2 + q.L * (i + .5) / 4, r = new THREE.Shape(); r.moveTo(-.8, 0); r.lineTo(.8, 0); r.lineTo(.8, 3); r.absarc(0, 3, .8, 0, Math.PI, false); put('glass', new THREE.ShapeGeometry(r, 12), q.at(u, 4, .05), 0x3d4652); } }
    B('ash', 6, 18, 6, x, 0, z, { c: s, hit: 1, s: 4 }); B('ash', 6.6, .5, 6.6, x, 18, z, { c: s2 }); const q = face(x - 3, x + 3, z - 3, z + 3, 's'); q.b('plain', 2.2, 3.6, .1, 0, 0, .06, 0x3b2616); q.b('ash', 3.2, 4.4, .4, 0, 0, .1, s2);
    const r = new THREE.Shape(); r.moveTo(-.6, 0); r.lineTo(.6, 0); r.lineTo(.6, 2.4); r.absarc(0, 2.4, .6, 0, Math.PI, false); for (const f of ['s', 'e', 'w', 'n']) { const qq = face(x - 3, x + 3, z - 3, z + 3, f); put('plain', new THREE.ShapeGeometry(r, 10), qq.at(0, 13.5, .03), 0x1b1714); }
    text('SAINT-LAURENT', 4.6, .5, 70, '#3a2e1e', x, 4.7, z + 3.06, 0);
    const imp = new THREE.LatheGeometry([[0, 0], [3.4, 0], [3.5, .5], [2.6, 2], [1.4, 3], [.9, 3.6], [1.25, 4.2], [.7, 5], [.35, 5.6], [.5, 6], [.12, 6.6], [0, 8]].map(p => new THREE.Vector2(...p)), 24); put('tile', imp, M4(x, 18.5, z), 0x6b4a32);
    beam('metal', V(x, 26.4, z), V(x, 28.4, z), .06, 0x2a2a2a); beam('metal', V(x - .5, 27.7, z), V(x + .5, 27.7, z), .05, 0x2a2a2a);
  }

  // ===== ville élargie d'après OpenStreetMap : maisons relevées sur les tuiles (bâti réel découpé en lots), eau, pontons, barques, bords =====
  function osmFill(D, P, o = {}) {
    if (!D) return; const [X0, X1, Z0, Z1] = D.lim, keep = boxes.filter(b => b.y0 < 2).map(b => [b.x0 - 1.2, b.x1 + 1.2, b.z0 - 1.2, b.z1 + 1.2]).concat(o.keep || []);
    const hit = (a, b, c, d) => keep.some(([p, q, r, t]) => a < q && b > p && c < t && d > r);
    let n = 0;
    for (const [x0, x1, z0, z1, fs] of D.houses) {
      if (hit(x0, x1, z0, z1)) continue; const dc = Math.hypot((x0 + x1) / 2 - (o.cx || 0), (z0 + z1) / 2 - (o.cz || 0)), fl = dc < (o.r1 || 160) ? 2 + (rnd() < .45 ? 1 : 0) : 1 + (rnd() < .5 ? 1 : 0), faces = fs.split('');
      if (x1 - x0 >= 8 && z1 - z0 >= 8 && rnd() < .07) house(x0, x1, z0, z1, faces, fl, P[rnd(P.length) | 0], { blind: rnd() > .25, enter: 1 }); else lite(x0, x1, z0, z1, faces, fl, P[rnd(P.length) | 0], dc < (o.r1 || 160) && rnd() < .3);
      n++;
    }
    // l'eau : rectangles infranchissables à pied, navigables en barque ; pontons et barques sur le plus long
    const W = (D.water || []).filter(w => (w[1] - w[0]) * (w[3] - w[2]) > 120); pts.water = W.map(([a, b, c, d]) => [(a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2]);
    pts.docks ||= [];
    const big = W.slice().sort((p, q) => Math.max(q[1] - q[0], q[3] - q[2]) - Math.max(p[1] - p[0], p[3] - p[2]))[0];
    if (big && !o.noBoat) { const [a, b, c, d] = big, along = b - a < d - c, cx = (a + b) / 2, cz = (c + d) / 2; pts.boats = [];
      for (const k of [-1, 1]) { const bx = along ? cx : cx + k * (b - a) * .3, bz = along ? cz + k * (d - c) * .3 : cz; pts.boats.push([bx, bz, 0, 'boat']);
        const [px, pz] = along ? [a - .2, bz] : [bx, c - .2], w = along ? 4 : 2.4, dd = along ? 2.4 : 4; const dx = along ? a + 1.4 : bx, dz = along ? bz : c + 1.4; B('plain', w, .25, dd, dx, .05, dz, { c: 0x6a4a30 }); for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl('plain', .08, .08, .9, dx + ox * (w / 2 - .1), -.6, dz + oz * (dd / 2 - .1), 0x3a2a1a, 6); pts.docks.push([dx - w / 2 - .6, dx + w / 2 + .6, dz - dd / 2 - .6, dz + dd / 2 + .6]); const ax0 = dx - w / 2 - (along ? 3 : 0), ax1 = dx + w / 2, az0 = dz - dd / 2 - (along ? 0 : 3), az1 = dz + dd / 2; for (let i = boxes.length - 1; i >= 0; i--) { const q = boxes[i]; if (q.y1 < 1.4 && q.x0 < ax1 && q.x1 > ax0 && q.z0 < az1 && q.z1 > az0) boxes.splice(i, 1); } } }
    // bords de la carte
    col((X0 + X1) / 2, 5, Z0 - 1, X1 - X0 + 4, 10, 2); col((X0 + X1) / 2, 5, Z1 + 1, X1 - X0 + 4, 10, 2); col(X0 - 1, 5, (Z0 + Z1) / 2, 2, 10, Z1 - Z0 + 4); col(X1 + 1, 5, (Z0 + Z1) / 2, 2, 10, Z1 - Z0 + 4);
    pts.nOsm = n;
  }
  // maison légère pour les quartiers relevés : corps, toit, fenêtres sur les façades sur rue, rez-de-chaussée commerçant parfois
  function lite(x0, x1, z0, z1, faces, fl, tint, shopF) {
    const G = 3.4, F = 3, h = G + fl * F, az = faces[0] === 'e' || faces[0] === 'w', stone = C(0xcdbb95, .95);
    const vmod = city === 'vaureal' && fl >= 1 && fl <= 3;
    const amod = FAMC && fl >= 1 && fl <= 4 && (az ? z1 - z0 : x1 - x0) >= 3.5;
    if (amod) { famSegs(x0, x1, z0, z1, az, faces[0], fl, h, tint, x0 * 6.1 + z0 * 7.9 + fl * 17); K.mute = 1; }
    if (vmod) { /* Vauréal : immeubles modernes en modèles 3D (travées de ~10 m) ; générateur isolé ; le toit du jeu reste (zinc anthracite), masqué côté rue par un acrotère */
      let sd = (Math.abs(Math.round(x0 * 6.9 + z0 * 8.7 + fl * 11)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
      const along = az ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(along / 10)), sl = along / n;
      for (let i = 0; i < n; i++) { const r = hr(), kk = (r < .4 ? 'vA' : r < .7 ? 'vB' : 'vC') + fl, a0 = (az ? z0 : x0) + i * sl, a1 = a0 + sl;
        GLBS.push(az ? { k: kk, x0, x1, z0: a0, z1: a1, h, face: faces[0], tint } : { k: kk, x0: a0, x1: a1, z0, z1, h, face: faces[0], tint }); }
      K.mute = 1; }
    B('plas', x1 - x0, h, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2, { c: tint, hit: 1, s: 4 });
    { const rc = [0x7a3426, 0x6b3a2c, 0x5e4038, 0x84402c][rnd(4) | 0]; K.mute = 0; roof(x0, x1, z0, z1, h, Math.min(4.6, (az ? x1 - x0 : z1 - z0) * .34), vmod ? 0x4c5054 : rc, az, 'tile', vmod ? 0xd8d6d0 : 0xa59c8e); K.mute = vmod || amod ? 1 : 0; }
    for (const f of ['n', 's', 'e', 'w']) if (!faces.includes(f)) { const q = face(x0, x1, z0, z1, f), L = q.L, n = Math.max(1, Math.round(L / 3.4)), w = L / n; for (let k = 0; k < fl; k++) for (let i = 0; i < n; i++) if (rnd() < .7) q.q(rnd() < .08 ? 'lit' : 'win', .9, 1.4, -L / 2 + w * (i + .5), G + k * F + .8, .05, 0xffffff); }
    for (const f of faces) { const q = face(x0, x1, z0, z1, f), L = q.L, n = Math.max(1, Math.round(L / 2.8)), w = L / n;
      for (let k = 0; k < fl; k++) for (let i = 0; i < n; i++) q.q(rnd() < .1 ? 'lit' : 'win', 1, 1.6, -L / 2 + w * (i + .5), G + k * F + .7, .05, 0xffffff);
      if (shopF && f === faces[0]) { q.b('plain', L - .6, 2.9, .06, 0, 0, .02, 0x15120f); q.b('glass', L - 1.4, 2, .05, 0, .5, .06, 0x39434a); const id = shop++ % NAMES.length; q.b('plain', L - .6, .5, .2, 0, 3, .1, 0x2a2420); }
      else { q.b('plain', 1.1, 2.3, .05, (rnd() - .5) * (L - 2), 0, .03, 0x3a2a1e); for (let i = 0; i < n; i++) if (rnd() < .5) q.q('win', .9, 1.3, -L / 2 + w * (i + .5), .9, .05, 0xffffff); }
      q.b('ash', L, .22, .3, 0, h - .22, .12, stone); }
    K.mute = 0;
  }
  // ================= Mouthier-Haute-Pierre : vallée de la Loue, pont, église Saint-Laurent, ancien prieuré =================
  // Plan simplifié d'après OpenStreetMap (© contributeurs OpenStreetMap, ODbL) : la Loue et son pont au sud, Mouthier-Bas
  // le long de la rue du Pont, la route des Gorges de Nouailles, puis Mouthier-Haut par la rue Pavée jusqu'à l'église.
  // village : maisons mitoyennes le long de rues réelles (polylignes), placées automatiquement sans empiéter sur la chaussée
  function village(roads, keep, lim, P, o = {}) {
    const placed = keep.map(r => r.slice()), segs = []; for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) segs.push([...r.p[i], ...r.p[i + 1], r.w]);
    const dist = (x, z) => { let m = 1e9; for (const [ax, az, bx, bz, w] of segs) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t) - w); } return m; };
    const ok = ([x0, x1, z0, z1]) => { if (x0 < lim[0] || x1 > lim[1] || z0 < lim[2] || z1 > lim[3]) return false; for (const [a, b, c, d] of placed) if (x0 < b - .05 && x1 > a + .05 && z0 < d - .05 && z1 > c + .05) return false; for (let x = x0; x <= x1 + .01; x += Math.max(1, (x1 - x0) / 6)) for (let z = z0; z <= z1 + .01; z += Math.max(1, (z1 - z0) / 6)) if (dist(x, z) < .5) return false; return true; };
    let n = 0;
    for (const pass of [0, 1]) for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) { const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, ew = Math.abs(ux) > Math.abs(uz);
      for (let t = 1.5; t < L - 1.5; t += rnd(6.5, 9.5)) for (const sd of [-1, 1]) { if (pass && rnd() > (o.back ?? .45)) continue; const w = rnd(7, 10.5), d = rnd(8, 11), off = r.w + .9 + d / 2 + (pass ? d + rnd(1.5, 4) : 0), cx = ax + ux * t - uz * sd * off, cz = az + uz * t + ux * sd * off, hw = (ew ? w : d) / 2, hd = (ew ? d : w) / 2, R = [cx - hw, cx + hw, cz - hd, cz + hd];
        if (!ok(R)) continue; placed.push(R); const fc = ew ? (cz < az + uz * t ? 's' : 'n') : (cx < ax + ux * t ? 'e' : 'w'); house(R[0], R[1], R[2], R[3], [fc], 1 + (rnd() < .55 ? 1 : 0) + (rnd() < .12 ? 1 : 0), P[rnd(P.length) | 0], { blind: rnd() > (o.shop ?? .05), ash: rnd() < .5 }); n++; } }
    return n;
  }
  // ================= Mouthier-Haute-Pierre : vallée de la Loue, ruelles, église Saint-Laurent, ancien prieuré =================
  // Rues relevées sur OpenStreetMap (© contributeurs OpenStreetMap, ODbL), en mètres depuis l'église (x vers l'est, z vers le sud) :
  // route des Gorges de Nouailles, rue Pavée, rue de l'Église, rue du Chapitre, rue de Charrière, rue de la Marsotte, rue du Chemin Neuf,
  // rue du Pont, rue de Tannerie, rue Ernest Reyer, chemin des Vignes ; la Loue et son pont au sud, Mouthier-Bas entre les deux.
  function mouthier() {
    const P0 = [0xdccfb3, 0xcfc0a0, 0xe4d8c0, 0xc9b593, 0xd9c8a6, 0xbfad8c, 0xe0d2b4, 0xd2c3a4, 0xe8dcc6, 0xc4b89c];
    const R = [
      { p: [[-200, 112], [-120, 140], [-17, 165], [60, 150], [200, 82]], w: 3.4 }, { p: [[-26, -12], [-25, 60], [-22, 117], [-17, 165]], w: 1.8 }, { p: [[-26, 20], [-82, 18], [-125, 10]], w: 1.6 },
      { p: [[-4, 86], [8, 120], [15, 150]], w: 1.5 }, { p: [[-155, 168], [-8, 177]], w: 1.7 }, { p: [[-155, 168], [-122, 222], [-92, 252]], w: 1.7 }, { p: [[-116, 192], [-30, 234], [69, 276]], w: 1.8 },
      { p: [[-150, 286], [-90, 288], [-34, 291], [24, 294], [78, 290], [150, 288]], w: 2.0 }, { p: [[-92, 252], [-90, 288]], w: 1.6 }, { p: [[90, 160], [155, 196]], w: 1.6 }, { p: [[-24, -12], [60, -30], [150, -36]], w: 1.6 },
      { p: [[24, 296], [24, 332], [10, 350], [-60, 356], [-190, 356]], w: 2.2 }, { p: [[60, 150], [70, 200], [69, 276]], w: 1.5 }];
    // monuments et espaces gardés libres
    const keep = [[-15, 20, -9, 9], [-66, -40, -18, 2], [10, 46, 24, 90], [80, 120, -70, -20], [-210, 210, 298, 326], [-36, -14, 24, 44], [-230, -170, 330, 350], [-10, 40, 296, 330]];
    eglise3(-13, 0);
    house(-64, -42, -16, 0, ['e', 's'], 2, 0xe6dcc6, { blind: 1, enter: 1 }); text('MAIRIE', 3.2, .6, 70, '#2a2a2a', -41.9, 4.6, -8, H, '#efe8d8'); flag(-41.6, 7.6, -5, H);
    // l'ancien prieuré : grand corps de pierre en L ; l'aile basse sert de geôle (porte verrouillée)
    const PR = 0xd9caa8; house(12, 44, 26, 38, ['s'], 2, PR, { blind: 1, ash: 1, enter: 0 }); house(30, 44, 38, 64, ['w'], 1, PR, { blind: 1, ash: 1, enter: 1, jail: 1 }); house(30, 44, 64, 88, ['w'], 2, PR, { blind: 1, ash: 1, enter: 0 });
    pts.jailName = 'Aile basse du prieuré'; pts.jailSay = 'On a la clé. Direction le prieuré, l’aile basse côté rue.'; text('ANCIEN PRIEURÉ', 5, .55, 70, '#3a2e1e', 28, 4.4, 38.1, 0, '#e8dcc4'); cyl('ash', 1.6, 1.8, .8, 18, 0, 52, 0xb8aa8c, 16); cyl('ash', .25, .3, 2.2, 18, .8, 52, 0xa89a7c, 10); put('glass', new THREE.CylinderGeometry(1.45, 1.45, .05, 16), M4(18, .78, 52), 0x3a5a66); col(18, .4, 52, 3.4, .8, 3.4);
    const nV = village(R, keep, [-196, 196, -66, 372], P0, { back: .5 }); pts.nV = nV;
    // la Loue, ses quais, le vieux pont à arches (barricadé) et deux pontons
    for (const zq of [297.4, 326.6]) for (const [a, b] of [[-205, 19], [29, 205]]) B('ash', b - a, 1.1, .7, (a + b) / 2, 0, zq, { c: 0x9d917a, hit: 1 });
    B('ash', 8.6, .3, 32, 24, 0, 312, { c: 0xb4a78d }); for (const sx of [-4.5, 4.5]) { B('ash', .45, 1.05, 32, 24 + sx, .3, 312, { c: 0xa69a80, hit: 1 }); }
    for (const z of [304, 320]) { const ar = new THREE.Shape([[-6, -1.8], [6, -1.8], [6, .3], [-6, .3]].map(p => new THREE.Vector2(...p))), hl = new THREE.Path(); hl.absarc(0, -1.8, 5, 0, Math.PI, false); ar.holes.push(hl); for (const sx of [-1, 1]) put('ash', new THREE.ExtrudeGeometry(ar, { depth: .3, bevelEnabled: false }), M4(24 + sx * 4.3, 0, z, 0, H), 0xa89b80); }
    [[21.6, 300, 0], [26.4, 300.5, 0], [24, 299, H], [21.6, 324, 0], [26.4, 324.5, 0]].forEach(a => jersey(...a)); car(24, 314, .2, 0x17120f, true); text('PONT FERMÉ', 3, .6, 60, '#ffffff', 24, 1.8, 297.7, 0, '#a02a1a');
    for (const [x, z, s2] of [[-200, 327, 1], [12, 297, -1]]) { B('plain', 3, .25, 6, x, .05, z + s2 * 3.2, { c: 0x6a4a30 }); for (const d of [0, 2.5, 5]) cyl('plain', .1, .1, 1.4, x - 1.3, -.6, z + s2 * (1 + d), 0x3a2a1a, 6), cyl('plain', .1, .1, 1.4, x + 1.3, -.6, z + s2 * (1 + d), 0x3a2a1a, 6); }
    text('PONTON DU MOULIN', 5, .55, 70, '#ffffff', -200, 1.6, 333.4, Math.PI, '#2a4a6a'); text('MOUTHIER-BAS', 4.4, .55, 70, '#ffffff', 12, 1.6, 291.2, 0, '#2a4a6a');
    // l'antenne relais de la Colonne Grise, au-dessus du village, et son enclos
    for (const [x0, z0, w, d] of [[92, -60, .2, 22], [108, -60, .2, 22], [100, -71, 16, .2], [95, -49, 6, .2], [105, -49, 6, .2]]) B('metal', w, 2, d, x0, 0, z0, { c: 0x4a4e4a, hit: 1 }); text('RELAIS', 2.4, .5, 60, '#ffffff', 100, 1.4, -48.8, 0, '#2a2a2a');
    // vergers de cerisiers, pré au sud de la Loue, falaises de Haute-Pierre
    for (let i = 0; i < 60; i++) { const x = rnd(-190, 190), z = rnd(-60, 370); if (Math.abs(z - 312) < 16) continue; tree(x, z, rnd(4, 6.5)); }
    falaise(-210, 210, -86, -86, 60, 0xc8c0ae); falaise(-212, -212, -84, 380, 40, 0xbdb5a2); falaise(212, 212, -84, 380, 44, 0xc4bca9); falaise(-210, 210, 392, 392, 50, 0xb5ad9a); for (let i = 0; i < 24; i++) fir(rnd(-200, 200), rnd(-82, -70), rnd(7, 12)); for (let i = 0; i < 20; i++) fir(rnd(-200, 200), rnd(365, 386), rnd(7, 12));
    { const py = new THREE.ConeGeometry(2.6, 6, 4); put('ash', py, M4(-150, 3, 100, 0, Math.PI / 4, 0), 0xb9ab8e); put('ash', rbox(.8, 1.9, .6, .2), M4(-150, 7, 100), 0xcfc3a6); col(-150, 3, 100, 4, 6, 4); text('SAINTE FOY', 3, .5, 60, '#2a2a2a', -150, 1.2, 102.4, 0, '#e0d6c0'); }
    text('HÔTEL DE LA CASCADE', 7, .75, 80, '#f0e6d0', 40, 6, 162, Math.PI, '#5a2a1e'); text('DISTILLERIE · KIRSCH DE MOUTHIER', 9, .7, 80, '#2a1a10', -60, 6, 150, 0, '#e8d8b0');
    for (const [x, z] of [[-17, 160], [24, 290], [-25, 40], [-90, 270], [60, -28]]) lamp(x + 2.2, z);
    col(0, 5, -90, 430, 10, 2); col(-205, 5, 150, 2, 10, 470); col(205, 5, 150, 2, 10, 470); col(0, 5, 380, 430, 10, 2);
    Object.assign(pts, { boatTo: [12, 300, 9], tower: [100, -60], key: [-52, -8], hostages: pts.jail ? pts.jail.inside : [], boss: [[-150, 128], [-60, 157], [20, 160], [120, 120], [20, 160], [-60, 157]],
      ride: [[-196.6, 321, 0, 'boat'], [-203.4, 321, 0, 'boat'], [-180, 348, 0, 'moto'], [-160, 352, 0, 'pick'], [-40, 160, 0, 'sedan'], [100, 140, 0, 'quad']], med: [[-200, 342], [10, 286], [-30, 140], [-40, -20], [30, 20], [90, -40], [-120, 220]] });
  }
  function eglise3(x, z) { // église Saint-Laurent de Mouthier : nef est-ouest, clocher-porche de pierre et sa flèche
    const s = 0xd8cbaa, s2 = 0xbfb193, L = 26, W = 12; B('ash', L, 10, W, x + L / 2 + 3, 0, z, { c: s, hit: 1, s: 4 }); roof(x + 3, x + L + 3, z - W / 2, z + W / 2, 10, 4.6, 0x5e4038, false);
    for (const f of ['s', 'n']) { const q = face(x + 3, x + L + 3, z - W / 2, z + W / 2, f); for (let i = 0; i < 4; i++) { const u = -q.L / 2 + q.L * (i + .5) / 4, r = new THREE.Shape(); r.moveTo(-.8, 0); r.lineTo(.8, 0); r.lineTo(.8, 3); r.absarc(0, 3, .8, 0, Math.PI, false); put('glass', new THREE.ShapeGeometry(r, 12), q.at(u, 3.8, .05), 0x3d4652); } }
    B('ash', 7, 20, 7, x, 0, z, { c: s, hit: 1, s: 4 }); B('ash', 7.6, .6, 7.6, x, 20, z, { c: s2 }); for (const y of [6.5, 13.5]) B('ash', 7.3, .35, 7.3, x, y, z, { c: s2 });
    const sp = new THREE.ConeGeometry(4.9, 13, 4); put('ash', sp, M4(x, 27.1, z, 0, Math.PI / 4, 0), 0xb4a68a); beam('metal', V(x, 33.6, z), V(x, 35.6, z), .06, 0x2a2a2a); beam('metal', V(x - .5, 34.9, z), V(x + .5, 34.9, z), .05, 0x2a2a2a);
    const r = new THREE.Shape(); r.moveTo(-.65, 0); r.lineTo(.65, 0); r.lineTo(.65, 2.6); r.absarc(0, 2.6, .65, 0, Math.PI, false); for (const f of ['s', 'e', 'w', 'n']) { const qq = face(x - 3.5, x + 3.5, z - 3.5, z + 3.5, f); put('plain', new THREE.ShapeGeometry(r, 10), qq.at(0, 15, .03), 0x1b1714); }
    const q = face(x - 3.5, x + 3.5, z - 3.5, z + 3.5, 'w'); q.b('plain', 2.2, 3.6, .1, 0, 0, .06, 0x3b2616); q.b('ash', 3.4, 4.6, .4, 0, 0, .1, s2); text('ÉGLISE SAINT-LAURENT', 6, .55, 70, '#3a2e1e', x + L / 2 + 3, 4.6, z + W / 2 + .06, 0, '#e6dcc4');
  }
  // ================= Vauréal (Val-d'Oise) : le vieux village, rue Nationale, l'église, la Cour des Arts =================
  // Plan simplifié et resserré d'après OpenStreetMap (© contributeurs OpenStreetMap, ODbL) et le patrimoine communal.
  function vaureal() {
    const P1 = [0xe8e0d0, 0xddd2bd, 0xd2c4a8, 0xe9e4da, 0xcdbfa6, 0xe1d6c2, 0xd8cdb8, 0xc8b89c], pv = i => P1[i % 8];
    // rue Nationale, du lavoir des Dames Gilles (sud) à la Cour des Arts (nord)
    [[118, 132], [102, 116], [86, 100], [70, 84], [54, 68], [38, 52], [20, 34]].forEach(([a, b], i) => { house(-22, -7, a, b, ['e'], 2, pv(i), { blind: i % 3 !== 1 }); if (a !== 54) house(7, 22, a, b, ['w'], 2, pv(i + 3), { blind: i % 3 !== 0 }); });
    [[-34, -46], [-48, -60], [-62, -76], [-84, -96]].forEach(([b, a], i) => { house(-22, -7, a, b, ['e'], 2, pv(i + 2), { blind: i !== 1 }); });
    house(7, 22, -30, -16, ['w', 's'], 2, pv(5), { blind: 1 }); house(7, 22, -76, -62, ['w'], 2, pv(1), { blind: 0 }); house(7, 22, -94, -80, ['w'], 2, pv(6), { blind: 1 });
    backRow(-44, -32, [[24, 40], [44, 60], [64, 80], [84, 100]], 'e', pv, 1);
    // maisons de la ville nouvelle (années 1980), à l'ouest, enduit blanc et brique
    for (const [x0, z0] of [[-80, 20], [-80, 44], [-80, 68], [-62, 20], [-62, 44]]) { B('plas', 14, 6.5, 10, x0 + 7, 0, z0 + 5, { c: 0xf2efe8, hit: 1, s: 4 }); B('brick', 14.2, 1.2, 10.2, x0 + 7, 0, z0 + 5, { c: 0xa0523a }); roof(x0, x0 + 14, z0, z0 + 10, 6.5, 2.4, 0x3a3a3c, false); }
    text('CŒUR DE VILLE · MAIRIE ←', 6, .55, 70, '#ffffff', -30, 2.6, 10.3, 0, '#2a5a9a');
    // l'église Notre-Dame-de-l'Assomption : gothique flamboyant, sans transept, tour à l'angle de la façade, clocher en bâtière
    egliseND(10, 0);
    // monument aux morts
    B('ash', 3.4, .5, 3.4, 13, 0, -50, { c: 0xb5ab98, hit: 1 }); { const ob = new THREE.CylinderGeometry(.35, .75, 5.5, 4); put('ash', ob, M4(13, 3.2, -50, 0, Math.PI / 4, 0), 0xcfc6b2); } for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; cyl('metal', .03, .03, .7, 13 + Math.cos(a) * 2.2, 0, -50 + Math.sin(a) * 2.2, 0x1a1a1a, 5); } text('À NOS MORTS', 2.2, .4, 60, '#2a2a2a', 13, 1.4, -49.2, 0, '#d8d0bc'); col(13, 2, -50, 3.4, 4, 3.4);
    // la Cour des Arts : ancien corps de ferme en U autour d'une cour pavée
    const F0 = 0xd9ccb0; house(-58, -26, -136, -126, ['s'], 1, F0, { blind: 1, ash: 1 }); house(-58, -48, -126, -98, ['e'], 1, F0, { blind: 1, ash: 1 }); house(-36, -26, -126, -106, ['w'], 1, F0, { blind: 1, ash: 1 });
    for (const x of [-47.5, -36.5]) cyl('ash', .35, .4, 3.4, x, 0, -97, 0xbfb193, 8); B('plain', 11.6, .9, .2, -42, 2.8, -97, { c: 0x4a3a2a }); text('COUR DES ARTS', 5, .6, 70, '#3a2a1a', -42, 3.25, -96.85, 0, '#efe6d2'); for (const [x, z] of [[-42, -110], [-42, -120]]) lamp(x, z);
    // le Clos (château), derrière son mur
    house(30, 54, -144, -124, ['s'], 2, 0xe4dcc8, { blind: 1, ash: 1 }); B('ash', 30, 2.6, .6, 42, 0, -112, { c: 0xc8bca2, hit: 1 }); text('LE CLOS', 3, .5, 60, '#3a2e1e', 42, 2.1, -111.6, 0, '#e6dcc4');
    house(8, 22, 136, 150, ['w'], 2, pv(4), { blind: 1 }); house(-44, -28, 130, 150, ['e'], 2, pv(6), { blind: 1 }); house(26, 40, 120, 136, ['w'], 1, pv(2), { blind: 1 }); text('CITÉ DES DAMES GILLES', 6, .55, 70, '#ffffff', 7.9, 3.6, 143, -H, '#2a5a9a');
    // le lavoir des Dames Gilles : deux bacs sous un toit sur poteaux
    B('ash', 8, .6, 5, -14, 0, 142, { c: 0xb7ad98, hit: 1 }); put('glass', new THREE.BoxGeometry(7, .05, 4), M4(-14, .58, 142), 0x3a5a66); for (const [a, b] of [[-17.8, 139.8], [-10.2, 139.8], [-17.8, 144.2], [-10.2, 144.2]]) cyl('plain', .14, .16, 3, a, 0, b, 0x4a3828, 8); roof(-18.4, -9.6, 139.2, 144.8, 3, 1.6, 0x6b3a2c, false); text('LAVOIR DES DAMES GILLES', 6, .5, 70, '#3a2e1e', -14, 1.2, 144.6, 0, '#e8dcc4');
    // le cimetière et sa croix, l'allée couverte néolithique (cimetière des Anglais)
    for (const [x, z, w, d] of [[-60, 66, 30, .5], [-60, 96, 30, .5], [-75, 81, .5, 30], [-45, 81, .5, 30]]) B('ash', w, 2, d, x, 0, z, { c: 0xc9bea6, hit: 1 }); { cyl('ash', .7, .8, .8, -60, 0, 81, 0xb5ab98, 8); cyl('ash', .16, .2, 4, -60, .8, 81, 0xcfc6b2, 8); B('ash', 1.6, .25, .25, -60, 3.8, 81, { c: 0xcfc6b2 }); } for (let i = 0; i < 14; i++) B('ash', .7, .9, .2, -70 + (i % 7) * 3.2, 0, 72 + Math.floor(i / 7) * 14, { c: 0xa9a294 });
    for (let i = 0; i < 6; i++) { B('con', 1.8, 1.6, .5, -86, 0, 106 + i * 2.2, { c: 0x8f887a, hit: 1 }); B('con', 1.8, 1.6, .5, -83, 0, 106 + i * 2.2, { c: 0x8a8274, hit: 1 }); } B('con', 4.6, .7, 13, -84.5, 1.6, 111.5, { c: 0x7e776a }); text('ALLÉE COUVERTE', 4, .5, 60, '#2a2a2a', -84.5, 1.2, 100.6, 0, '#e0d6c0');
    // le Parc, l'Oise et, au loin, la passerelle rouge de l'Axe Majeur
    for (let i = 0; i < 18; i++) tree(rnd(32, 96), rnd(-90, 130), rnd(6, 9)); for (let i = 0; i < 6; i++) tree(rnd(-30, -12), rnd(-150, -140), rnd(6, 8));
    { const R = 0xe02a1e; for (let i = 0; i < 9; i++) { const z = -200 + i * 14; beam('metal', V(128, -2, z), V(128, 14, z), .5, R); } B('metal', 4, .7, 120, 128, 14, -144, { c: R }); B('metal', .15, 1.4, 120, 126.1, 14.7, -144, { c: R }); B('metal', .15, 1.4, 120, 129.9, 14.7, -144, { c: R }); text('AXE MAJEUR', 6, .9, 70, '#ffffff', 126, 13.4, -88, -H, '#c8281e'); }
    for (const z of [126, 100, 76, 50, 24, -20, -56, -86]) { lamp(-5.6, z); lamp(5.6, z + 12); } [[-5, 112], [5, 40], [-5, -30], [5, -88]].forEach(p => pot(...p)); bench(-28, -110, H); bench(18, -44, 0);
    wires(-22, -7, 60); dress(-27, 24, 100, 1); bin(-8, 14); sign(8, 12, H, 1); scooter(-8, 80, .2); bollards(6, -8, 6, 8, 5);
    [[-2.4, 120, 0], [2.6, 96, .05], [-2.6, 60, 0], [2.4, 30, 0], [-12, -112, H], [-2, -60, 0]].forEach(a => jersey(...a));
    const cc = [0x2c3a46, 0xb9b5aa, 0x7a2420, 0x5d6266]; [[4, 110], [-4, 86], [4, 44], [-4, -40]].forEach(([x, z], i) => car(x, z, H + rnd(-.05, .05), cc[i])); car(2, 66, .5, 0x17120f, true); sand(-3, 18, 0); sand(3, 18.5, 0); sand(-36, -104, H); sand(-36, -116, H);
    crate(-6, 92, 1.1); crate(6.2, 70, 1.1); crate(-10, -20, 1.1); crate(-30, -118, 1.1);
    pts.huts = [hut(36, 80, 10, 9, { door: 'w', c: 0xe0d6c2 }), hut(-36, -60, 9, 8, { door: 'e', c: 0xd8ccb4 })];
    osmFill(OSM.vau, [0xe8e0d0, 0xddd2bd, 0xd2c4a8, 0xe9e4da, 0xcdbfa6, 0xe1d6c2], { cx: 0, cz: 0, r1: 120, keep: [[104, 146, -300, 300]] }); // le reste de Vauréal et l'Oise navigable, relevés sur OpenStreetMap
    Object.assign(pts, { reach: [2, 4, 8], charges: [[13, -46.5], [-24.5, -100], [4, 12]], hold: [-40, -114], ride: [[3, 150, Math.PI, 'van'], [-3, 146, Math.PI, 'moto'], [-3, 104, 0, 'sedan'], [30, 0, 0, 'quad']], med: [[37, 80], [-36, -60], [-5, 130], [5, 56], [-30, -112], [18, -36], [-16, 10]] });
  }
  function egliseND(x, z) { // Notre-Dame-de-l'Assomption : nef sans transept, tour d'angle à toit en bâtière
    const s = 0xd6cbb2, s2 = 0xbdb196, L = 24, W = 11; B('ash', L, 11, W, x + L / 2, 0, z, { c: s, hit: 1, s: 4 }); roof(x, x + L, z - W / 2, z + W / 2, 11, 5.4, 0x4a4a4c, false);
    for (const f of ['s', 'n']) { const q = face(x, x + L, z - W / 2, z + W / 2, f); for (let i = 0; i < 4; i++) { const u = -q.L / 2 + q.L * (i + .5) / 4, r = new THREE.Shape(); r.moveTo(-.9, 0); r.lineTo(.9, 0); r.lineTo(.9, 3.4); r.lineTo(0, 4.6); r.lineTo(-.9, 3.4); put('glass', new THREE.ShapeGeometry(r, 1), q.at(u, 3.6, .05), 0x3d4652); } for (let i = 0; i <= 4; i++) q.b('ash', .7, 9, .8, -q.L / 2 + q.L * i / 4, 0, .3, s2); }
    const fq = face(x, x + L, z - W / 2, z + W / 2, 'w'); fq.b('plain', 2.4, 3.8, .1, 1.5, 0, .06, 0x3b2616); fq.b('ash', 3.6, 5, .4, 1.5, 0, .1, s2); { const r = new THREE.Shape(); r.moveTo(-1.3, 0); r.lineTo(1.3, 0); r.lineTo(1.3, 2.4); r.lineTo(0, 4); r.lineTo(-1.3, 2.4); put('glass', new THREE.ShapeGeometry(r, 1), fq.at(1.5, 6, .05), 0x3d4652); }
    const tx = x + 3, tz = z - W / 2 + 3; B('ash', 6, 19, 6, tx, 0, tz, { c: s, hit: 1, s: 4 }); for (const y of [7, 13]) B('ash', 6.4, .35, 6.4, tx, y, tz, { c: s2 }); roof(tx - 3.2, tx + 3.2, tz - 3.2, tz + 3.2, 19, 4.2, 0x4a4a4c, true);
    const r = new THREE.Shape(); r.moveTo(-.55, 0); r.lineTo(.55, 0); r.lineTo(.55, 2.4); r.lineTo(0, 3.1); r.lineTo(-.55, 2.4); for (const f of ['s', 'e', 'w', 'n']) { const qq = face(tx - 3, tx + 3, tz - 3, tz + 3, f); put('plain', new THREE.ShapeGeometry(r, 1), qq.at(0, 14.5, .03), 0x1b1714); }
    text('NOTRE-DAME-DE-L’ASSOMPTION', 6.4, .5, 70, '#3a2e1e', x + L / 2, 4.6, z + W / 2 + .06, 0, '#e6dcc4');
  }

  // ================= Morteau : le lycée Edgar Faure, la Grande Rue, l'église, le château Pertusier =================
  // Plan simplifié d'après OpenStreetMap (© contributeurs OpenStreetMap, ODbL) : le lycée entre la rue du Docteur Sauzé et
  // l'avenue Charles de Gaulle, le centre-ville rapproché au sud. L'externat du lycée est praticable au rez-de-chaussée.
  // ================= Six villes du voyage : relevées sur OpenStreetMap, décor d'après photos =================
  // Le sol reste plat (les collines de Valparaíso, d'Alger et de Kyoto sont en toile de fond).
  function abroad(k) {
    const D = AB[k], S = ABST[k], tint = c => C(c, 1);
    // textures de façade : une travée par répétition (3 m × 3,2 m)
    if (!K.MAT.fen) {
      K.addMat('fen', std({ roughness: .8, map: canvasTex(96, 102, (c, w, h) => { c.fillStyle = '#f4f4f4'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = Math.random() * 255 | 0; c.fillStyle = `rgba(${v},${v},${v},.05)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.fillStyle = '#d8d8d8'; c.fillRect(30, 14, 36, 66); const q = c.createLinearGradient(0, 18, 0, 76); q.addColorStop(0, '#6d7c88'); q.addColorStop(1, '#1e252b'); c.fillStyle = q; c.fillRect(33, 18, 30, 58); c.fillStyle = '#cfcfcf'; c.fillRect(47, 18, 2, 58); c.fillRect(33, 40, 30, 2); c.fillStyle = '#9aa4aa'; c.fillRect(18, 16, 11, 62); c.fillRect(67, 16, 11, 62); c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 18; y < 78; y += 4) { c.fillRect(18, y, 11, 1); c.fillRect(67, y, 11, 1); } }, true) }));
      K.addMat('tow', std({ roughness: .7, map: canvasTex(96, 102, (c, w, h) => { c.fillStyle = '#efefef'; c.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { const v = Math.random() * 255 | 0; c.fillStyle = `rgba(${v},${v},${v},.06)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } for (const x of [10, 52]) { const q = c.createLinearGradient(0, 22, 0, 82); q.addColorStop(0, '#7f8f9a'); q.addColorStop(1, '#232a30'); c.fillStyle = q; c.fillRect(x, 22, 34, 60); c.fillStyle = '#bdbdbd'; c.fillRect(x + 16, 22, 2, 60); } c.fillStyle = '#d6d6d6'; c.fillRect(0, 90, w, 6); }, true) }));
      K.addMat('kos', std({ roughness: .9, map: canvasTex(96, 102, (c, w, h) => { c.fillStyle = '#8a8a8a'; c.fillRect(0, 0, w, h); c.fillStyle = '#2a2a2a'; c.fillRect(8, 10, 80, 70); c.fillStyle = '#b0b0b0'; for (let x = 10; x < 88; x += 5) c.fillRect(x, 10, 2.4, 70); c.fillStyle = '#6a6a6a'; c.fillRect(0, 84, w, 4); }, true) }));
    }
    // façades photographiques (images Gemini) : 2 travées × 2 étages par répétition, 6,4 m de côté
    const fk = { alg: 'f_alg', tun: 'f_alg', val: 'f_val', nyc: 'f_nyc', kyo: 'f_kyo', kra: 'f_kra' }[k];
    // Castelrosso : façades composées d'après des photos de Sienne (Wikimedia Commons), avec relief (normal map), soubassement de travertin, tuiles canal, pavés
    if (k === 'ita' && !K.MAT.f_ita0) { const tl = (n, srgb, r = 1) => { const t = new THREE.TextureLoader().load(`img/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
      for (let i = 0; i < 4; i++) K.addMat('f_ita' + i, std({ map: tl('f_ita' + i, 1), normalMap: tl('f_ita' + i + '_n'), normalScale: new THREE.Vector2(1.4, 1.4), roughness: .88 }));
      for (const n of ['ph_jaune', 'ph_rouge', 'ph_abime', 'ph_brique', 'ph_pierre', 'ph_pave', 'ph_toit']) K.addMat(n, std({ map: tl(n + '_c', 1), normalMap: tl(n + '_n'), normalScale: new THREE.Vector2(1.3, 1.3), roughness: n === 'ph_toit' ? .8 : .9 })); K.addMat('ph_brique2', std({ map: tl('ph_brique2_c', 1), normalMap: tl('ph_brique_n'), roughness: .9 }));
      for (const n of ['soub_ita', 'tuile_ita', 'campo_ita', 'dalle_ita', 'brique_ita']) K.addMat(n, std({ map: tl(n, 1), normalMap: tl(n + '_n'), normalScale: new THREE.Vector2(1.2, 1.2), roughness: n === 'tuile_ita' ? .78 : .92 })); }
    if (fk && !K.MAT[fk]) { const t = new THREE.TextureLoader().load(`img/${fk}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; K.addMat(fk, std({ map: t, roughness: .82 })); }
    const fkt = c => new THREE.Color(0xffffff).lerp(new THREE.Color(c), k === 'alg' || k === 'tun' || k === 'kra' ? .3 : 0);
    const pv = i => S.pal[i % S.pal.length];
    // un immeuble : rez-de-chaussée, étages texturés, toiture selon la ville
    // ---- Castelrosso en vrai relief : murs percés de vraies ouvertures, embrasures, appuis, linteaux, volets et menuiseries en 3D (instanciés par carreaux de 48 m)
    const WIN = k === 'ita' ? (() => { const P = {}, T = new THREE.Matrix4(), tl = n => { const t = new THREE.TextureLoader().load(`img/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
      const vol = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#c8c8c8'; x.fillRect(0, 0, 64, 256); for (let y = 10; y < 246; y += 9) { x.fillStyle = '#777'; x.fillRect(6, y, 52, 3); x.fillStyle = '#fff'; x.fillRect(6, y + 3, 52, 2); } x.strokeStyle = '#555'; x.lineWidth = 6; x.strokeRect(3, 3, 58, 250); x.fillStyle = '#666'; x.fillRect(6, 124, 52, 8); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; })();
      const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
      const D = .3, rev = (() => { const L = new THREE.PlaneGeometry(D, 1).rotateY(H).translate(-.5, 0, -D / 2), R = new THREE.PlaneGeometry(D, 1).rotateY(-H).translate(.5, 0, -D / 2), U = new THREE.PlaneGeometry(1, D).rotateX(H).translate(0, .5, -D / 2), Dn = new THREE.PlaneGeometry(1, D).rotateX(-H).translate(0, -.5, -D / 2); return mergeGeometries([L, R, U, Dn]); })();
      const frame = mergeGeometries([box(1, .06, .07, 0, .47, -.12), box(1, .06, .07, 0, -.47, -.12), box(.06, 1, .07, -.47, 0, -.12), box(.06, 1, .07, .47, 0, -.12), box(.04, 1, .05, 0, 0, -.13), box(1, .04, .05, 0, .1, -.13)]);
      const M = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: .85, metalness: 0 }, o));
      const defs = { rev: [rev, M({ map: tl('ph_jaune_c'), color: 0xf2e6d2 }), 0], vit: [new THREE.PlaneGeometry(1, 1).translate(0, 0, -D + .02), M({ map: tl('ph_fenetre_c'), roughness: .35, metalness: .1, emissive: 0x18120c }), 0], vit2: [new THREE.PlaneGeometry(1, 1).translate(0, 0, -D + .02), M({ map: tl('ph_fenetre2_c'), roughness: .35, metalness: .1, emissive: 0x18120c }), 0],
        cad: [frame, M({ roughness: .7 }), 0], app: [box(1.22, .06, .2, 0, -.5 - .03, .07), M({ map: tl('ph_pierre_c'), color: 0xe8e0d0 }), 1], lin: [box(1.3, .1, .08, 0, .5 + .05, .03), M({ map: tl('ph_pierre_c'), color: 0xe8e0d0 }), 1], vol: [box(.5, 1, .035, 0, 0, 0), M({ map: vol, roughness: .7 }), 1],
        porte: [new THREE.PlaneGeometry(1, 1).translate(0, 0, -D + .03), M({ map: tl('ph_fenetre2_c'), color: 0x8a6a4a, roughness: .8 }), 0], bout: [new THREE.PlaneGeometry(1, 1).translate(0, 0, -D + .02), M({ map: tl('ph_fenetre_c'), color: 0xffe2b8, emissive: 0x3a2a18, roughness: .3, metalness: .2 }), 0] };
      const add = (k, m, col) => { if (K.mute) return; const e = m.elements, key = Math.floor(e[12] / 48) + ',' + Math.floor(e[14] / 48); ((P[k] ||= {})[key] ||= []).push([m.clone(), col]); };
      return { T, add, build(grp) { let n = 0; for (const k in P) for (const key in P[k]) { const L = P[k][key], [g, mt, sh] = defs[k], im = new THREE.InstancedMesh(g, mt, L.length), c = new THREE.Color(); L.forEach(([m, cl], i) => { im.setMatrixAt(i, m); im.setColorAt(i, c.setHex(cl ?? 0xffffff)); }); im.castShadow = !!sh; im.receiveShadow = true; im.computeBoundingSphere(); grp.add(im); n += L.length; } return n; } }; })() : null;
    const itaBld = (x0, x1, z0, z1, faces, fl) => {
      const G = 3.6, F = 3.2, h = G + fl * F, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, Dd = z1 - z0, az = faces[0] === 'e' || faces[0] === 'w';
      col(cx, h / 2, cz, W, h, Dd);
      { // immeuble remplacé par un vrai modèle 3D méditerranéen (collisions, toit praticable et tirages aléatoires inchangés)
        const along = az ? Dd : W, dep = az ? W : Dd, gk = { 2: 'iM1', 3: 'iM2', 4: 'iM3' }[fl];
        if (gk && along >= 6.5 && along <= 13.5 && dep >= 7.5 && dep <= 9.8) { let sd = (Math.abs(Math.round(x0 * 7.3 + z0 * 13.1)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr(); /* premiers tirages d'une petite graine biaisés : écartés */
          const tint = [0xf0c890, 0xe8b07a, 0xf2d6a8, 0xdc9a6a, 0xf6e2c0, 0xe4a878][hr() * 6 | 0]; let k = gk; /* variantes 3 étages : angle, maison étroite à loggia, brique rouge */
          { const r = hr(), r2 = hr(), angle = faces.length >= 2 && r < .45;
            if (fl === 3) k = angle ? 'iM4' : along <= 8.6 ? 'iM5' : r2 < .4 ? 'iM6' : 'iM2';
            else if (fl === 2) k = r2 < .4 ? 'iM7' : 'iM1';
            else if (fl === 4) k = angle ? 'iM8' : 'iM3'; }
          K.mute = 1; GLBS.push({ k, x0, x1, z0, z1, h, face: faces[0], tint: k === 'iM6' || k === 'iM7' ? [0xffffff, 0xf4e4dc, 0xffe8d8][hr() * 3 | 0] : tint }); } }
      const wm = ['ph_jaune', 'ph_jaune', 'ph_rouge', 'ph_abime', 'ph_brique', 'ph_jaune'][rnd(6) | 0], tint = wm === 'ph_jaune' ? [0xffffff, 0xfff0dc, 0xffe2c4, 0xf4e8d0][rnd(4) | 0] : C(0xffffff, .92 + rnd() * .1), uo = rnd() * 7;
      const shut = [0x3e5a3c, 0x4a6a48, 0x5a4030, 0x6a6a5e, 0x3a4a3a][rnd(5) | 0], wood = [0x5a3a24, 0x3e2a1c, 0x6a4a30][rnd(3) | 0], vid = rnd() < .5 ? 'vit' : 'vit2';
      for (const f of ['n', 's', 'e', 'w']) { const q = face(x0, x1, z0, z1, f), L = q.L, street = faces.includes(f), sh = new THREE.Shape(); sh.moveTo(-L / 2, 0); sh.lineTo(L / 2, 0); sh.lineTo(L / 2, h); sh.lineTo(-L / 2, h); sh.closePath();
        const ops = []; // [u, y0, w, h, sorte]
        if (street) { const nw = Math.max(1, Math.floor((L - .6) / 2.9)); for (let j = 0; j < fl; j++) for (let i = 0; i < nw; i++) { const u = -L / 2 + L * (i + .5) / nw; ops.push([u, G + j * F + .8, 1.1, 1.9, 'f']); }
          const ng = Math.max(1, Math.round(L / 5)); for (let i = 0; i < ng; i++) { const u = -L / 2 + L * (i + .5) / ng; ops.push(rnd() < S.shop ? [u, 0, Math.min(2.6, L / ng - .8), 2.9, 'b'] : [u, 0, 1.25, 2.55, 'p']); } }
        for (const [u, y0, w, hh] of ops) { const p = new THREE.Path(); p.moveTo(u - w / 2, y0 + .001); p.lineTo(u - w / 2, y0 + hh); p.lineTo(u + w / 2, y0 + hh); p.lineTo(u + w / 2, y0 + .001); p.closePath(); sh.holes.push(p); }
        const gq = new THREE.ShapeGeometry(sh), uv = gq.attributes.uv, ps = gq.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) + uo) / 2.4, ps.getY(i) / 2.4);
        put(wm, gq, q.at(0, 0, 0), tint);
        q.b('ph_pierre', L + .08, .7, .06, 0, 0, .03, 0xd8d0c0, 1.6); // soubassement
        if (street) { q.b('slab', L + .1, .16, .14, 0, G - .1, .07, 0xd8ccb4); q.b('slab', L + .2, .28, .32, 0, h - .34, .16, 0xd2c6ae); q.b('slab', L + .5, .1, .55, 0, h - .1, .27, 0xcfc2a8);
          for (const [u, y0, w, hh, t] of ops) { const m = q.at(u, y0 + hh / 2, 0).multiply(WIN.T.makeScale(w, hh, 1)); WIN.add('rev', m, tint);
            if (t === 'f') { WIN.add(vid, m); WIN.add('cad', m, wood); WIN.add('app', m); WIN.add('lin', m); const st = rnd(); if (st < .7) { for (const sg of [-1, 1]) WIN.add('vol', q.at(u + sg * (w / 2 + .27), y0 + hh / 2, .04).multiply(WIN.T.makeScale(1.02 * w / 1.1, hh, 1)), shut); } else if (st < .9) { for (const sg of [-1, 1]) WIN.add('vol', q.at(u + sg * w / 4, y0 + hh / 2, -.06).multiply(WIN.T.makeScale(w / 1.0, hh, 1)), shut); } }
            else if (t === 'p') { WIN.add('porte', m); WIN.add('lin', m); }
            else { WIN.add('bout', m); WIN.add('cad', m, wood); WIN.add('lin', m); if (rnd() < .65) { const ac = [0x7a2a22, 0x2f4a36, 0xb08a4a, 0x4a3a2a, 0x8a3a1e][rnd(5) | 0]; q.b('plain', w + .4, .06, 1.2, u, hh + .35, .6, ac); q.b('plain', w + .4, .3, .04, u, hh + .05, 1.2, ac); } } } } }
      put('plain', new THREE.BoxGeometry(W + 1.1, .12, Dd + 1.1), M4(cx, h - .02, cz), 0x4a3426); // avant-toit débordant
      roof(x0 - .5, x1 + .5, z0 - .5, z1 + .5, h + .1, Math.min(S.rise, (az ? W : Dd) * S.pitch), C(0xffffff, .85 + rnd() * .2), az, 'ph_toit');
      if (rnd() < .35) { const ccx = x0 + W * (.2 + rnd() * .6), ccz = z0 + Dd * (.2 + rnd() * .6); B('ph_brique', .6, 1.5, .6, ccx, h + .5, ccz, { c: 0xffffff, s: 1.2 }); B('slab', .8, .1, .8, ccx, h + 2, ccz, { c: 0x9a8a78 }); }
      K.mute = 0;
    };
    // habillage méditerranéen (visuel seulement, aucune collision, tirage isolé) : soubassement, pilastres d'angle, bandeau, arcs aveugles autour des portes, couronnement, pots de fleurs aux balcons
    const MED = ['alg', 'tun', 'val', 'kra', 'nyc'].includes(k), ARC = new Map();
    // habillage de machiya (visuel seulement, aucune collision, tirage isolé) : socle de pierre, poteaux et poutres sombres, rive d'auvent en tuiles, fenêtres à lattes à l'étage, noren et lanternes
    const kyoto = (q, L, h, G, F, fl, n) => {
      const m0 = q.at(0, 0, 0).elements; let sd = (Math.abs(Math.round(m0[12] * 7.3 + m0[14] * 13.1)) % 2147483646) + 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const BO = 0x2c2018, BO2 = 0x3a2a1e;
      q.b('slab', L + .02, .32, .1, 0, 0, .05, 0x7e7b74);
      for (const u of [-L / 2 + .08, L / 2 - .08]) q.b('slab', .16, h - .32, .1, u, .32, .07, BO); // poteaux d'angle seulement : budget de triangles
      q.b('slab', L, .2, .12, 0, h - .3, .08, BO);
      q.b('slab', L + .1, .13, .14, 0, G - .1, .88, 0x34363a);
      if (fl >= 2) for (let i = 0; i < n; i++) if (rnd() < .5) { const u = -L / 2 + L * (i + .5) / n; q.b('kos', .9, .8, .05, u, G + .75, .1, 0x5a4636); q.b('slab', .98, .07, .08, u, G + 1.55, .1, BO); }
      for (let i = 0; i < n; i++) { const u = -L / 2 + L * (i + .5) / n, v = rnd(); if (v < .35) q.b('slab', 1.1, .62, .02, u, G - .92, .52, [0x1f2a44, 0x3a2a2a, 0x6a1e1a][rnd() * 3 | 0]); else if (v < .55) { put('slab', new THREE.IcosahedronGeometry(.2, 0).scale(1, 1.35, 1), q.at(u + .75, 2.35, .45), v < .45 ? 0xb8402c : 0xe8dcc0); q.b('slab', .03, .3, .03, u + .75, 2.62, .45, BO); } }
    };
    const medit = (q, L, h, G, F, S, c, n) => {
      const m0 = q.at(0, 0, 0).elements; let sd = (Math.abs(Math.round(m0[12] * 7.3 + m0[14] * 13.1)) % 2147483646) + 1; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      const tr = C(S.trim ?? C(c, 1.12), 1.06), pi = C(tr, .86), so = k === 'val' ? C(c, .66) : C(0xbfb29a, .95); // encadrements plus clairs que l'enduit, pilastres et soubassement plus sombres
      q.b('slab', L + .02, .62, .08, 0, 0, .04, so); q.b('slab', L, .16, .14, 0, G - .1, .07, tr);
      if (k !== 'kra') for (const sd2 of [-1, 1]) q.b('slab', .4, h - .62, .06, sd2 * (L / 2 - .2), .62, .03, pi);
      if (S.flat) q.b('slab', L, .18, .24, 0, h - .22, .12, C(tr, .92)); else q.b('slab', L, .3, .3, 0, h - .32, .15, C(tr, .9)); /* corniche simple sous le toit : budget de triangles */
      if (k !== 'nyc') for (let i = 0; i < n; i++) { if (rnd() > (k === 'kra' ? .15 : .55)) continue; /* pas d'arcs à New York : devantures droites */ const u = -L / 2 + L * (i + .5) / n, aw = Math.round(Math.min(2.7, L / n - .3) * 5) / 5, r = aw / 2, ry = Math.min(.6, G - 3.05) / r; if (ry <= .05) continue;
        const ck = aw + ':' + ry.toFixed(2); let ag = ARC.get(ck); if (!ag) { const sh = new THREE.Shape(); sh.absarc(0, 0, r + .2, 0, Math.PI, false); sh.lineTo(-r, 0); sh.absarc(0, 0, r, Math.PI, 0, true); sh.lineTo(r + .2, 0); ag = new THREE.ExtrudeGeometry(sh, { depth: .1, bevelEnabled: false, curveSegments: 6 }).scale(1, ry, 1); ARC.set(ck, ag); } // un seul arc par taille, recopié à la fusion
        put('slab', ag, q.at(u, 2.95, .01), tr);
        for (const sx of [-1, 1]) q.b('slab', .2, 2.95, .1, u + sx * (r + .1), 0, .05, tr); }
      if (S.balc && !fk) for (let x = -L / 2 + .9; x < L / 2 - .7; x += 1.6) if (rnd() < .5) { const y = G + .12; q.b('plain', .34, .3, .34, x, y, .35, 0xa5553a); put('plain', new THREE.IcosahedronGeometry(.24, 0), q.at(x, y + .45, .35), [0x4f6a35, 0x5d7a3c, 0xb03a5a, 0xc8553d][rnd() * 4 | 0]); }
    };
    const bld = (x0, x1, z0, z1, faces, fl, c) => { if (WIN) return itaBld(x0, x1, z0, z1, faces, fl); if (k === 'nyc') c = C(c, 1.12); /* tours de New York un peu plus claires */
      const G = 3.6, F = 3.2, h = G + fl * F, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, Dd = z1 - z0, az = faces[0] === 'e' || faces[0] === 'w';
      if (k === 'kyo' && (fl === 1 || fl === 2)) { /* Kyoto : façade découpée en machiya de ~6,5 m, modèles 3D ; générateur isolé, volumes, toits praticables et collisions inchangés */
        let sd = (Math.abs(Math.round(x0 * 8.3 + z0 * 6.1 + fl * 5)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
        const along = az ? Dd : W, n = Math.max(1, Math.round(along / 6.5)), sl = along / n, angle = {};
        for (const f2 of faces.slice(1)) { if (az ? f2 === 'n' : f2 === 'w') angle[0] = 1; else if (az ? f2 === 's' : f2 === 'e') angle[n - 1] = 1; }
        const TK = [0xffffff, 0xf4ecdc, 0xe8dcc4, 0xf8f0e4, 0xe0d0b4];
        for (let i = 0; i < n; i++) { const r = hr(), kk = angle[i] ? (fl === 2 ? 'kyK4' : 'kyK4b') : fl === 2 ? (r < .6 ? 'kyK1' : 'kyK3') : (r < .5 ? 'kyK1b' : 'kyK2');
          const a0 = (az ? z0 : x0) + i * sl, a1 = a0 + sl, t = TK[hr() * TK.length | 0];
          GLBS.push(az ? { k: kk, x0, x1, z0: a0, z1: a1, h, face: faces[0], tint: t } : { k: kk, x0: a0, x1: a1, z0, z1, h, face: faces[0], tint: t }); }
        K.mute = 1; }
      if (k === 'kra' && fl >= 2 && fl <= 4) { /* Cracovie : façade découpée en kamienice de ~9 m, modèles 3D sans toit (le toit du jeu reste) ; générateur isolé */
        let sd = (Math.abs(Math.round(x0 * 7.7 + z0 * 9.3 + fl * 7)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
        const along = az ? Dd : W, n = Math.max(1, Math.round(along / 9)), sl = along / n, PK = [0xf2d58a, 0xe9a98f, 0xa9cfb4, 0xa8c4de, 0xe8b4c0, 0xe6c08a, 0xf0e6d0, 0xd8c8e8];
        for (let i = 0; i < n; i++) { const r = hr(), kk = (r < .4 ? 'kA' : r < .75 ? 'kC' : 'kB') + fl, a0 = (az ? z0 : x0) + i * sl, a1 = a0 + sl, t = PK[hr() * PK.length | 0];
          if (!i) { const cc = new THREE.Color(kk[1] === 'B' ? 0x9a5a48 : t), m = Math.max(cc.r, cc.g, cc.b, .001); bld.pig = cc.multiplyScalar(1 / m).lerp(new THREE.Color(1, 1, 1), .3).multiplyScalar(.9).getHex(); } /* pignons du toit du jeu à la couleur de la façade */
          GLBS.push(az ? { k: kk, x0, x1, z0: a0, z1: a1, h, face: faces[0], tint: t } : { k: kk, x0: a0, x1: a1, z0, z1, h, face: faces[0], tint: t }); }
        K.mute = 1; }
      if ((k === 'alg' || k === 'tun') && fl >= 2 && fl <= 6 || k === 'val' && fl >= 1 && fl <= 3) { /* Alger, Tunis, Valparaíso : façades en modèles 3D sans toit (toit ou terrasse du jeu conservés) ; générateur isolé */
        let sd = (Math.abs(Math.round(x0 * 8.9 + z0 * 5.7 + fl * 19)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr();
        const along = az ? Dd : W, n = Math.max(1, Math.round(along / 8)), sl = along / n, val = k === 'val';
        const PC = val ? [0x6a4a30, 0xe8e6e0, 0x3a4a5a, 0x7a3a2a] : [0x2f6fa8, 0x3a7fb8, 0x2e7a5a, 0x3f8f6a, 0x1f5f8a];
        for (let i = 0; i < n; i++) { const r = hr(), kk = (val ? (r < .5 ? 'V1' : 'V2') : (r < (k === 'alg' ? .7 : .35) ? 'M1' : 'M2')) + '_' + fl, a0 = (az ? z0 : x0) + i * sl, a1 = a0 + sl, c2 = PC[hr() * PC.length | 0];
          const t = val ? S.pal[hr() * S.pal.length | 0] : c;
          if (!i) { const cc = new THREE.Color(val ? t : 0xeeeae2), m = Math.max(cc.r, cc.g, cc.b, .001); bld.pig = cc.multiplyScalar(1 / m).lerp(new THREE.Color(1, 1, 1), val ? .3 : .1).multiplyScalar(.9).getHex(); }
          GLBS.push(az ? { k: kk, x0, x1, z0: a0, z1: a1, h, face: faces[0], tint: t, c2 } : { k: kk, x0: a0, x1: a1, z0, z1, h, face: faces[0], tint: t, c2 }); }
        K.mute = 1; }
      const ita = k === 'ita', fq = ita ? 'f_ita' + (rnd() * 4 | 0) : fk; B(ita ? 'soub_ita' : 'plas', W, G, Dd, cx, 0, cz, { c: ita ? C(0xffffff, .92 + rnd() * .1) : C(c, .9), hit: 1, s: ita ? 3 : 4 }); if (fq) B(fq, W, fl * F, Dd, cx, G, cz, { c: ita ? C(0xffffff, .9 + rnd() * .14) : fkt(c), hit: 1, s: 6.4 }); else B(S.tex(fl), W, fl * F, Dd, cx, G, cz, { c, hit: 1, s: 3.2 });
      const kraM = K.mute && (k === 'kra' || k === 'alg' || k === 'tun' || k === 'val'); if (kraM) K.mute = 0; else bld.pig = 0xa59c8e; /* toit ou terrasse du jeu restent visibles au-dessus du modèle */ /* Cracovie : le toit du jeu reste visible au-dessus du modèle */
      if (S.flat) { B('slab', W + .3, .55, Dd + .3, cx, h, cz, { c: C(c, .82) }); if (fl > 6) B('slab', W * .4, 3, Dd * .4, cx + W * .1, h + .5, cz, { c: 0x6a6a6a }); }
      else if (ita) roof(x0, x1, z0, z1, h, Math.min(S.rise, (az ? W : Dd) * S.pitch), C(0xffffff, .82 + rnd() * .22), az, 'tuile_ita'); else roof(x0, x1, z0, z1, h, Math.min(S.rise, (az ? W : Dd) * S.pitch), S.roof[rnd(S.roof.length) | 0], az, 'tile', kraM ? bld.pig : 0xa59c8e);
      if (kraM) K.mute = 1;
      if (k === 'nyc') { /* New York : façades côté rue en modules 3D par travée et par étage ; générateur isolé, volumes et collisions inchangés */
        let sd = (Math.abs(Math.round(x0 * 9.1 + z0 * 4.7 + fl * 3)) % 2147483646) + 1; const hr = () => (sd = (sd * 16807) % 2147483647) / 2147483647; hr(); hr(); const r = hr(); /* les premiers tirages d'une petite graine sont biaisés : on les écarte */
        const st = fl >= 10 ? (r < .5 ? 'nyL' : 'nyG') : (r < .42 ? 'nyB' : r < .74 ? 'nyW' : 'nyL'), sec0 = st === 'nyB' && hr() < .65; let sec = sec0;
        const ST = [0x2c4a3a, 0x5a2626, 0x23324a, 0x3a3a3a, 0x6a5a3a, 0x4a2a3a];
        const OCC = bld.occ ||= D.houses.map(h => [h[0], h[1], h[2], h[3]]).concat(boxes.filter(b => b.y0 < 2).map(b => [b.x0, b.x1, b.z0, b.z1])), [LX0, LX1, LZ0, LZ1] = D.lim;
        const libre = (px, pz) => px > LX0 && px < LX1 && pz > LZ0 && pz < LZ1 && !OCC.some(r => px > r[0] + .05 && px < r[1] - .05 && pz > r[2] + .05 && pz < r[3] - .05); /* travée visible : rien de bâti juste devant */
        for (const f of ['n', 's', 'e', 'w']) { const L = f === 'e' || f === 'w' ? Dd : W, nb = Math.max(1, Math.round(L / 3)), bw = L / nb; let fe = -9;
          const vu = i => { const a = (f === 'e' || f === 'w' ? z0 : x0) + (i + .5) * bw; return f === 's' ? libre(a, z1 + 1.2) : f === 'n' ? libre(a, z0 - 1.2) : f === 'e' ? libre(x1 + 1.2, a) : libre(x0 - 1.2, a); };
          const slot = (i, y, hh, kk, o = {}) => { const a0 = (f === 'e' || f === 'w' ? z0 : x0) + i * bw, a1 = a0 + bw;
            GLBS.push(Object.assign(f === 's' ? { x0: a0, x1: a1, z0: z1, z1: z1 + .6 } : f === 'n' ? { x0: a0, x1: a1, z0: z0 - .6, z1: z0 } : f === 'e' ? { x0: x1, x1: x1 + .6, z0: a0, z1: a1 } : { x0: x0 - .6, x1: x0, z0: a0, z1: a1 }, { k: kk, y, h: hh, face: f, tint: c }, o)); };
          if (sec && nb >= 3 && vu(Math.floor(nb / 2)) && vu(Math.floor(nb / 2) - 1)) { fe = Math.floor(nb / 2) - 1; sec = false; } /* un escalier de secours, sur la première façade visible */
          for (let i = 0; i < nb; i++) { if (!vu(i)) continue; slot(i, 0, G, 'nyS'); if (hr() < .34) slot(i, 0, G, 'nyA', { c2: ST[hr() * ST.length | 0] });
            for (let j = 0; j < fl; j++) { slot(i, G + j * F, F, st); if (j >= 1 && (i === fe || i === fe + 1)) slot(i, G + j * F, F, 'nyF'); }
            slot(i, h - .5, st === 'nyG' ? 1.2 : 1.1, st === 'nyG' ? 'nyK' : 'nyC'); } }
        K.mute = 1; }
      for (const f of faces) { const q = face(x0, x1, z0, z1, f), L = q.L, n = Math.max(1, Math.round(L / 5));
        if (S.wood) { q.b('kos', L - .4, 2.6, .08, 0, .2, .04, C(c, 1.2)); q.b('slab', L, .18, .9, 0, G - .2, .45, 0x3a3c40); kyoto(q, L, h, G, F, fl, n); }
        else for (let i = 0; i < n; i++) { const u = -L / 2 + L * (i + .5) / n; if (ita) { const sw = Math.min(2.6, L / n - .6); // boutique ou porte à la toscane : encadrement de pierre, menuiserie de bois, store de toile
            if (rnd() < S.shop) { q.b('slab', sw + .5, 3.1, .12, u, 0, .06, 0xd8ccb4); q.b('plain', sw, 2.8, .1, u, 0, .1, 0x3b2a1c); q.b('glass', sw - .3, 2.3, .06, u, .35, .16, 0x6a5840); q.b('plain', sw - .3, .1, .08, u, 1.5, .19, 0x2a1d12);
              if (rnd() < .7) { const ac = [0x7a2a22, 0x2f4a36, 0xb08a4a, 0x4a3a2a, 0x8a3a1e][rnd(5) | 0]; q.b('plain', sw + .4, .08, 1.3, u, 3.25, .7, ac); q.b('plain', sw + .4, .35, .05, u, 2.9, 1.34, ac); } }
            else { q.b('slab', 1.6, 2.75, .1, u, 0, .05, 0xd2c6ae); q.b('plain', 1.2, 2.5, .1, u, 0, .1, [0x4a3020, 0x2e3a2c, 0x5a3a24][rnd(3) | 0]); if (rnd() < .4) { q.b('metal', .1, .35, .1, u + 1.1, 2.6, .3, 0x1c1a18); q.b('glass', .16, .2, .16, u + 1.1, 2.45, .32, 0xffe2b0); } } }
          else if (rnd() < S.shop) { q.b('plain', L / n - .5, 2.9, .06, u, 0, .02, 0x14110e); q.b('glass', L / n - 1.3, 2, .05, u, .5, .06, 0x3a464e); } else q.b('plain', 1.1, 2.4, .05, u, 0, .03, 0x2e2620); }
        // les drapeaux des contrade, pendus aux façades
        if (ita && rnd() < .16) { const u = (rnd() - .5) * L * .6, y = G + F * .9, c1 = [0xc8a020, 0x1e4a8a, 0x9a1e1e, 0x2a6a3a, 0xe8e0d0, 0x6a2a6a][rnd(6) | 0], c2 = [0x1e4a8a, 0xc8a020, 0xf0ece0, 0x111111, 0x9a1e1e][rnd(5) | 0];
          q.b('metal', .05, .05, 1.5, u, y, .75, 0x2a2826); q.b('plain', .03, 1.7, .5, u, y - 1.7, 1.2, c1); q.b('plain', .03, 1.7, .5, u, y - 1.7, 1.45, c2); }
        if (S.balc && !fk) for (let j = 0; j < Math.min(fl, 6); j++) if (j === 0 || rnd() < .55) { const y = G + j * F; q.b('slab', L - .4, .12, .7, 0, y, .35, S.trim); q.b('metal', L - .4, .9, .03, 0, y + .12, .68, 0x1c1c1c); }
        if (S.corn) q.b('slab', L, .6, .5, 0, h - .6, .25, C(c, .8));
        if (MED) medit(q, L, h, G, F, S, c, n);
      }
      K.mute = 0;
    };
    const P = S.pal; let n = 0;
    for (const [x0, x1, z0, z1, fs, flo] of D.houses) { if (boxes.some(b => b.y0 < 2 && x0 < b.x1 - .05 && x1 > b.x0 + .05 && z0 < b.z1 - .05 && z1 > b.z0 + .05)) continue;
      const fl = flo || S.fl[0] + (rnd() * (S.fl[1] - S.fl[0] + 1) | 0), big = (x1 - x0) * (z1 - z0); bld(x0, x1, z0, z1, (fs || 's').split(''), S.tall && big > 300 ? fl + (rnd() * 10 | 0) : fl, P[rnd(P.length) | 0]); n++; }
    pts.nOsm = n; const [X0, X1, Z0, Z1] = D.lim;
    col((X0 + X1) / 2, 5, Z0 - 1, X1 - X0 + 4, 10, 2); col((X0 + X1) / 2, 5, Z1 + 1, X1 - X0 + 4, 10, 2); col(X0 - 1, 5, (Z0 + Z1) / 2, 2, 10, Z1 - Z0 + 4); col(X1 + 1, 5, (Z0 + Z1) / 2, 2, 10, Z1 - Z0 + 4);
    // l'eau
    pts.water = (D.water || []).filter(w => (w[1] - w[0]) * (w[3] - w[2]) > 120).map(([a, b, c, d]) => [(a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2]);
    // toile de fond : collines bâties ou boisées
    const ridge = (ax, az2, bx, bz, H0, base, dots) => { const N = 90, M = 6, Pp = [], Co = [], I = [], f = FOG.clone().multiplyScalar(1.1), nx = -(bz - az2), nz = bx - ax, nl = Math.hypot(nx, nz); for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const t = i / N, kk = j / M, x = ax + (bx - ax) * t + nx / nl * kk * 160, z = az2 + (bz - az2) * t + nz / nl * kk * 160, y = kk * H0 * (.75 + .25 * Math.sin(t * 9 + 1) + .12 * Math.sin(t * 23)); Pp.push(x, y - 1, z); let cc = new THREE.Color(base).multiplyScalar(.8 + .4 * Math.abs(Math.sin(i * 3.1 + j * 1.7))); if (dots && kk < .85 && Math.sin(i * 12.9898 + j * 78.233) * 43758.5 % 1 > .25) cc = new THREE.Color(dots[(i * 7 + j * 3) % dots.length]); cc.lerp(f, .12 + kk * .22); Co.push(cc.r, cc.g, cc.b); if (i < N && j < M) { const q = i * (M + 1) + j; I.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); } } const G2 = new THREE.BufferGeometry(); G2.setAttribute('position', new THREE.Float32BufferAttribute(Pp, 3)); G2.setAttribute('color', new THREE.Float32BufferAttribute(Co, 3)); G2.setIndex(I); G2.computeVertexNormals(); const mm = new THREE.Mesh(G2, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); mm.frustumCulled = false; g.add(mm); };
    const arch = (q, w, hgt, u, y, o, c) => { q.b('plain', w, hgt - w / 2, .06, u, y, o, c); put('plain', new THREE.CircleGeometry(w / 2, 16, 0, Math.PI), q.at(u, y + hgt - w / 2, o + .03), c); };
    if (k === 'alg') { // la Grande Poste : néo-mauresque, blanche, trois grands arcs outrepassés sur le parvis
      const x = -65, z0 = 160, W = 44; B('plas', W, 15, 20, x, 0, z0 + 10, { c: 0xf6f4ee, hit: 1, s: 4 }); B('plas', 16, 21, 16, x, 0, z0 + 9, { c: 0xf6f4ee, hit: 1, s: 4 });
      const q = face(x - W / 2, x + W / 2, z0, z0 + 20, 'n'); for (const u of [-5, 0, 5]) arch(q, 4, 11, u, 0, .1, 0x2a2620); for (const u of [-17, -12, 12, 17]) { arch(q, 2.6, 6, u, 1, .08, 0x2e3a44); arch(q, 2.6, 4, u, 8, .08, 0x2e3a44); }
      for (const s of [-1, 1]) { B('plas', 6, 19, 6, x + s * (W / 2 - 3), 0, z0 + 3, { c: 0xf6f4ee, hit: 1, s: 4 }); put('plas', new THREE.SphereGeometry(2.4, 14, 8, 0, 6.3, 0, 1.6), M4(x + s * (W / 2 - 3), 19, z0 + 3), 0xf2eee4); }
      put('plas', new THREE.SphereGeometry(5.5, 18, 10, 0, 6.3, 0, 1.6), M4(x, 21, z0 + 9), 0xf2eee4); B('slab', W + .6, .6, 20.6, x, 15, z0 + 10, { c: 0xe8e2d4 });
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) tree(x + s * (8 + i * 6), z0 - 12, 6);
      ridge(-330, -300, -330, 300, 70, 0x6a7350, [0xf2efe8, 0xe8e3d8, 0xdcd6c8]); // les hauteurs bâties d'El Biar et de Bouzaréah
      house(...D.pts.jailbox, ['n'], 2, 0xf2f0ea, { blind: 1, enter: 1, jail: 1, flat: 1 }); pts.jailName = 'Immeuble de la rue Ben M’hidi'; pts.jailSay = 'On a la clé. L’immeuble aux volets fermés, porte côté rue.';
    }
    if (k === 'tun') { // cathédrale Saint-Vincent-de-Paul, et la Porte de France (Bab el Bhar)
      const x = 131, z1 = -30, W = 28, c0 = 0xe3d3b0; B('plas', W, 18, 28, x, 0, z1 - 14, { c: c0, hit: 1, s: 4 }); const q = face(x - W / 2, x + W / 2, z1 - 28, z1, 's'); arch(q, 4.4, 8, 0, 0, .1, 0x2a2018); arch(q, 2.4, 5.5, -7, 0, .1, 0x2a2018); arch(q, 2.4, 5.5, 7, 0, .1, 0x2a2018); put('glass', new THREE.CircleGeometry(2.6, 24), q.at(0, 12, .12), 0x5a4a6a);
      for (const s of [-1, 1]) { B('plas', 7, 30, 7, x + s * 11, 0, z1 - 3.5, { c: c0, hit: 1, s: 4 }); put('plas', new THREE.CylinderGeometry(1.6, 3.4, 4, 8), M4(x + s * 11, 32, z1 - 3.5), c0); }
      cyl('plas', 6, 6.4, 6, x, 18, z1 - 16, c0, 20); put('plas', new THREE.SphereGeometry(6, 20, 10, 0, 6.3, 0, 1.6), M4(x, 24, z1 - 16), 0xcab07a);
      const px = -144, pz = 40; B('ash', 6, 11, 4, px - 5, 0, pz, { c: 0xd8c39a, hit: 1 }); B('ash', 6, 11, 4, px + 5, 0, pz, { c: 0xd8c39a, hit: 1 }); B('ash', 4, 3.4, 4, px, 7.6, pz, { c: 0xd8c39a }); put('ash', new THREE.CylinderGeometry(2, 2, 4, 16, 1, false, 0, Math.PI), M4(px, 7.6, pz, H, 0, H), 0xd8c39a);
      for (let i = 0; i < 8; i++) B('ash', .9, 1, 4.2, px - 7 + i * 2, 11, pz, { c: 0xd2bb90 });
      for (let i = 0; i < 16; i++) { tree(-120 + i * 16, 20 - i * 3.3, 7); } // le terre-plein planté de l'avenue
    }
    if (k === 'val') { // l'ascenseur funiculaire au flanc du cerro, le Muelle Prat sur la baie
      const x = 150, za = 112, zb = 168, y1 = 30; for (const s of [-1, 1]) beam('metal', V(x + s * .8, .6, za), V(x + s * .8, y1, zb), .12, 0x3a3a3a); for (let z = za + 4; z < zb; z += 7) { const y = (z - za) / (zb - za) * y1; B('plain', .3, y, .3, x - 1.4, 0, z, { c: 0x5a4a3a }); B('plain', .3, y, .3, x + 1.4, 0, z, { c: 0x5a4a3a }); B('plain', 3.2, .3, .3, x, y, z, { c: 0x4a3a2a }); }
      B('plas', 6, 4, 5, x, 0, za - 3, { c: 0xd9a441, hit: 1 }); B('plas', 7, 4.5, 6, x, y1, zb + 2, { c: 0xc8553d }); B('plain', 7, 30, 6, x, 0, zb + 2, { c: 0x6a5a4a, hit: 1 });
      const cab = new THREE.Group(); const cm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 3.4), new THREE.MeshStandardMaterial({ color: 0xc23b2e, roughness: .6 })); cm.position.y = 1.5; cab.add(cm); cab.position.set(x, (130 - za) / (zb - za) * y1, 130); cab.rotation.x = -Math.atan2(y1, zb - za); g.add(cab);
      text('ASCENSOR', 4, .6, 70, '#ffffff', x, 3.2, za - .4, Math.PI, '#2a3a5a');
      B('plain', 8, .35, 36, -5, .05, -186, { c: 0x6a5a48 }); for (let z = -170; z > -205; z -= 4) for (const s of [-1, 1]) cyl('plain', .18, .18, 2, -5 + s * 3.6, -1.6, z, 0x3a2e22, 6); pts.docks = [[-9.6, -.4, -204, -167]];
      for (const [dx, dz] of D.pts.docks) { B('plain', 4, .25, 2.4, dx, .05, dz - 1, { c: 0x6a4a30 }); pts.docks.push([dx - 2.6, dx + 2.6, dz - 3, dz + .6]); } pts.boats = D.pts.boats;
      ridge(-300, 330, 300, 330, 95, 0x7a7a5a, [0xd9a441, 0xc8553d, 0x4f7cac, 0x7fa36a, 0xe6c86e, 0xe8e2d4, 0xb86b8f]); // les cerros couverts de maisons de couleur
    }
    if (k === 'nyc') { // Trinity Church au bout de Wall Street, et Federal Hall
      const x = -200, z = 4, c0 = 0x5e4a3e; B('ash', 20, 17, 44, x - 4, 0, z, { c: c0, hit: 1 }); roof(x - 14, x + 6, z - 22, z + 22, 17, 7, 0x3a3634, true); B('ash', 10, 42, 10, x + 10, 0, z, { c: c0, hit: 1 }); put('ash', new THREE.ConeGeometry(4.6, 44, 8), M4(x + 10, 64, z), 0x544236);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) cyl('ash', .4, .4, 4, x + 10 + s * 4.6, 42, z + (i - 1.5) * 3, c0, 6); const q = face(x + 5, x + 15, z - 5, z + 5, 'e'); arch(q, 3, 8, 0, 0, .1, 0x1c1410); put('glass', new THREE.CircleGeometry(1.6, 18), q.at(0, 14, .12), 0x3a4a6a);
      for (let i = 0; i < 14; i++) B('ash', .5, .8 + rnd(), .2, x - 12 + rnd(14), 0, z + (rnd() < .5 ? -26 : 26) + rnd(-3, 3), { c: 0x7a7670 }); // le cimetière
      const fx = -124, fz = -46, cf = 0xd2cdc2; B('ash', 26, 1.6, 18, fx, 0, fz, { c: cf, hit: 1 }); B('ash', 22, 12, 12, fx, 1.6, fz - 2, { c: cf, hit: 1 }); for (let i = 0; i < 6; i++) cyl('ash', .75, .85, 10, fx - 9 + i * 3.6, 1.6, fz + 5.6, 0xe2ddd2, 14);
      put('ash', new THREE.CylinderGeometry(4, 4, 23, 3, 1), M4(fx, 13.6, fz + 5.2, H, 0, H).multiply(new THREE.Matrix4().makeScale(.6, 1, .4)), cf); B('ash', 23, 1.4, 14, fx, 11.6, fz - 1, { c: 0xc8c2b6 }); for (let i = 0; i < 7; i++) B('ash', 26, .2, .6, fx, 1.4 - i * .2, fz + 9.3 + i * .6, { c: cf });
      cyl('metal', .6, .7, 2.4, fx, 1.6, fz + 8.2, 0x4a5a52, 10); cyl('metal', .45, .35, 1.9, fx, 4, fz + 8.2, 0x50625a, 10);
      house(...D.pts.jailbox, ['n'], 3, 0x9c6b50, { blind: 1, enter: 1, jail: 1, flat: 1 }); pts.jailName = 'Immeuble de Pearl Street'; pts.jailSay = 'On a la clé. L’immeuble de brique, porte côté rue.';
    }
    if (k === 'kyo') { // la porte ouest du sanctuaire Yasaka, et la pagode Yasaka-no-tō
      const x = 178, z = -178, ver = 0xc8402a; for (const s of [-1, 1]) for (const t of [-1, 1]) cyl('plain', .45, .45, 9, x + s * 5.5, 0, z + t * 2.4, ver, 12); for (const s of [-1, 0, 1]) cyl('plain', .4, .4, 9, x + s * 2.8, 0, z, ver, 10);
      B('plain', 14, 3.4, 6, x, 5.6, z, { c: ver }); B('plas', 13, 2.2, 5.2, x, 9, z, { c: 0xf2ece0 }); for (const [y, w] of [[8.6, 16.5], [12, 15]]) { B('slab', w, .5, 8.6, x, y, z, { c: 0x2f3a36 }); roof(x - w / 2 + .6, x + w / 2 - .6, z - 3.6, z + 3.6, y + .5, 1.8, 0x3a4440, false); }
      B('ash', 16, .6, 3, x, 0, z + 6, { c: 0xb8b0a0 }); for (let i = 0; i < 5; i++) B('ash', 16, .2, .6, x, .6 - i * .12, z + 7.8 + i * .6, { c: 0xb0a898 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) cyl('plain', .2, .2, .6, x + s * (3 + i * 1.4), 7.5, z + 3.2, 0xf6f0e0, 8);
      const px = -33, pz = 222, cw = 0x6a3a2a; let y = 0; for (let i = 0; i < 5; i++) { const w = 8.6 - i * .9, hh = i ? 5.6 : 7; B('plain', w, hh, w, px, y, pz, { c: cw, hit: !i }); B('plas', w - .2, hh * .4, w + .05, px, y + hh * .3, pz, { c: 0xe8e0cc }); y += hh; const r = w + 3.4; put('slab', new THREE.CylinderGeometry(r * .5, r * .74, 1.2, 4, 1), M4(px, y + .4, pz, 0, Math.PI / 4), 0x30302e); y += 1; }
      cyl('metal', .25, .4, 10, px, y, pz, 0x5a5048, 8); for (let i = 0; i < 9; i++) cyl('metal', .7, .7, .14, px, y + 1.5 + i * .8, pz, 0x6a5a48, 12);
      ridge(330, -300, 330, 300, 26, 0x55584c, [0x5c5a58, 0x6e655a, 0x4a4844, 0x7a6a58, 0x55504a]); // Higashiyama, boisé et parsemé de toits
    }
    if (k === 'ita') { // Castelrosso : le Campo en coquille, le palais communal et sa tour, le dôme rayé, la loggia, l'enceinte
      const br = 0xf4e4d8, pi = 0xd8c8a8, L0 = 182;
      // le Campo : pavé de brique en éventail, rigoles de travertin, fontaine
      { const gq = new THREE.PlaneGeometry(2 * L0, 2 * L0).rotateX(-H), u = gq.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * L0 / 1.4, u.getY(i) * L0 / 1.4); put('ph_pave', gq, M4(0, .015, 0), 0xfff2e2); const cg = new THREE.CircleGeometry(40, 48, 0, Math.PI).rotateX(-H), cu = cg.attributes.uv, cp = cg.attributes.position; for (let i = 0; i < cu.count; i++) cu.setXY(i, cp.getX(i) / 1.6, cp.getZ(i) / 1.6); put('ph_brique2', cg, M4(0, .03, 30), 0xf0e0d4); } for (let i = 0; i <= 8; i++) { const a = Math.PI + i / 8 * Math.PI; beam('slab', V(0, .05, 30), V(Math.cos(a) * 40, .05, 30 + Math.sin(a) * 40), .25, 0xd8ccb4); }
      B('slab', 12, .8, 3, 0, 0, -24, { c: 0xe8e0d0, hit: 1 }); B('slab', 12, 2.2, .5, 0, .8, -25.2, { c: 0xe2d8c4 }); for (const s of [-1, 1]) B('slab', .5, 2.2, 3, s * 5.8, .8, -24, { c: 0xe2d8c4 }); B('glass', 11, .1, 2.2, 0, .55, -23.8, { c: 0x4a6a72 });
      // palais communal : rez de travertin, étages de brique, créneaux, fenêtres trilobées
      B('ash', 46, 4.5, 16, 0, 0, 40, { c: pi, hit: 1 }); B('ph_brique', 46, 13, 16, 0, 4.5, 40, { c: br, hit: 1 }); B('ph_brique', 18, 6, 16, 0, 17.5, 40, { c: br, hit: 1 });
      for (let i = 0; i < 23; i++) B('ph_brique', 1.1, 1.3, 16.4, -22.4 + i * 2, 17.5, 40, { c: br }); for (let i = 0; i < 9; i++) B('ph_brique', 1.1, 1.3, 16.4, -8.4 + i * 2, 23.5, 40, { c: br });
      { const q = face(-23, 23, 32, 48, 'n'); for (let i = 0; i < 9; i++) { arch(q, 2.6, 4.2, -20 + i * 5, 0, .1, 0x241a14); arch(q, 1.8, 3, -20 + i * 5, 7, .08, 0x2a221c); arch(q, 1.8, 3, -20 + i * 5, 12, .08, 0x2a221c); } }
      // la tour : fût de brique de 62 m, loggia de pierre et créneaux en haut, cloche
      const tx = 26.5, tz = 35.5; B('ph_brique', 7, 58, 7, tx, 0, tz, { c: br, hit: 1 }); B('ash', 8.4, 1.4, 8.4, tx, 58, tz, { c: pi, hit: 1 }); for (const [ox, oz] of [[-3.4, -3.4], [3.4, -3.4], [-3.4, 3.4], [3.4, 3.4]]) B('ash', 1, 4.6, 1, tx + ox, 59.4, tz + oz, { c: pi, hit: 1 });
      B('ash', 8.6, 1, 8.6, tx, 64, tz, { c: pi, hit: 1 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { B('ash', .8, 1.2, .5, tx - 3.4 + i * 1.7, 65, tz + s * 4, { c: pi }); B('ash', .5, 1.2, .8, tx + s * 4, 65, tz - 3.4 + i * 1.7, { c: pi }); }
      put('metal', new THREE.SphereGeometry(1.1, 12, 8, 0, 6.3, 0, 1.8), M4(tx, 61.4, tz), 0x6a5a3a); B('ash', 3, 3.2, 3, tx, 65, tz, { c: pi }); put('ash', new THREE.ConeGeometry(1.6, 2.4, 4), M4(tx, 69.4, tz, 0, Math.PI / 4), 0x9a8a6a);
      // le dôme sur sa colline : terrasse de pierre de 4 m, grand escalier, marbre blanc et noir en bandes, coupole, campanile rayé
      const dx = -102, dz = -88, Wd = 26, Dd = 60, Y = 4;
      B('ph_pierre', 66, Y, 72, dx, 0, dz - 1, { c: 0xe8dccb, hit: 1, s: 2.4 }); B('slab', 66.6, .3, 72.6, dx, Y - .3, dz - 1, { c: 0xd8ccb4 });
      for (let i = 0; i < 12; i++) B('slab', 30, Y - i * Y / 12, 1, dx, 0, dz + 35 + .5 + i, { c: i % 2 ? 0xe2d8c4 : 0xd8cdb6, hit: 1 }); // grand escalier
      for (const sx of [-1, 1]) { B('ph_pierre', 1.2, Y + 1, 12, dx + sx * 15.6, 0, dz + 41, { c: 0xe8dccb, hit: 1, s: 2.4 }); B('slab', 1.5, .25, 12.3, dx + sx * 15.6, Y + 1, dz + 41, { c: 0xd8ccb4 }); }
      for (const [ax, az2, L2, rot] of [[dx, dz - 37, 66, 0], [dx - 33, dz - 1, 72, 1], [dx + 33, dz - 1, 72, 1]]) B('slab', rot ? .5 : L2, 1, rot ? L2 : .5, ax, Y, az2, { c: 0xd8ccb4, hit: 1 }); // parapets
      B('slab', 20, 1, .5, dx - 23, Y, dz + 35, { c: 0xd8ccb4, hit: 1 }); B('slab', 20, 1, .5, dx + 23, Y, dz + 35, { c: 0xd8ccb4, hit: 1 });
      for (let y = 0, i = 0; y < 22; y += 1.1, i++) B('ash', Wd, 1.1, Dd, dx, Y + y, dz, { c: i % 2 ? 0x2c2a28 : 0xece6da });
      boxes.push({ x0: dx - Wd / 2, x1: dx + Wd / 2, y0: Y, y1: Y + 22, z0: dz - Dd / 2, z1: dz + Dd / 2 });
      roof(dx - Wd / 2, dx + Wd / 2, dz - Dd / 2, dz + Dd / 2, Y + 22, 6, 0x6a6a68, false); cyl('ash', 7, 7, 6, dx, Y + 22, dz - 6, 0xe8e2d6, 20); put('ash', new THREE.SphereGeometry(7, 20, 10, 0, 6.3, 0, 1.6), M4(dx, Y + 28, dz - 6), 0x8a8a86); cyl('ash', .8, .8, 3, dx, Y + 34.6, dz - 6, 0xe8e2d6, 8);
      { const q = face(dx - Wd / 2, dx + Wd / 2, dz - Dd / 2, dz + Dd / 2, 's'); B('ash', Wd + 1, 30, 1.2, dx, Y, dz + Dd / 2 + .4, { c: 0xf6f0e4, hit: 1 }); for (let y = 2, i2 = 0; y < 29; y += 2.4, i2++) if (i2 % 2) B('plain', Wd + 1.1, .45, .1, dx, Y + y, dz + Dd / 2 + 1.03, { c: 0x2c2a28 });
        for (const u of [-8, 0, 8]) arch(q, u ? 3.4 : 4.4, u ? 7 : 9, u, Y, 1.1, 0x2a221c); put('glass', new THREE.CircleGeometry(3.4, 32), q.at(0, Y + 18, 1.12), 0x2a2430); put('slab', new THREE.TorusGeometry(3.5, .3, 6, 32), q.at(0, Y + 18, 1.15), 0xf2ece0);
        for (const u of [-9, 0, 9]) put('ash', new THREE.CylinderGeometry(.01, 5, 6, 3, 1), q.at(u, Y + 33, 1).multiply(new THREE.Matrix4().makeScale(1, 1, .15)), 0xf2ece0); }
      for (let y = 0, i = 0; y < 46; y += 1.6, i++) B('ash', 7, 1.6, 7, dx + 20, Y + y, dz + 16, { c: i % 2 ? 0x2c2a28 : 0xece6da }); put('ash', new THREE.ConeGeometry(4.6, 7, 4), M4(dx + 20, Y + 49.5, dz + 16, 0, Math.PI / 4), 0x7a7a76); B('ash', 7.4, 1, 7.4, dx + 20, Y + 46, dz + 16, { c: 0xece6da });
      boxes.push({ x0: dx + 16.5, x1: dx + 23.5, y0: Y, y1: Y + 46, z0: dz + 12.5, z1: dz + 19.5 });
      // la loggia des marchands : arcades ouvertes, toit en terrasse où l'on peut monter par l'escalier extérieur
      const lx = 91, lz = -80; for (const ox of [-9, -3, 3, 9]) for (const oz of [-6, 6]) B('ash', 1.2, 6, 1.2, lx + ox, 0, lz + oz, { c: pi, hit: 1 }); B('ash', 20, 1.2, 14, lx, 6, lz, { c: pi, hit: 1 }); for (let i = 0; i < 10; i++) B('ash', .6, 1, .6, lx - 9.5 + i * 2.1, 7.2, lz - 6.8, { c: pi });
      for (let i = 0; i < 15; i++) B('ash', 2.2, .4, .8, lx + 11.5, i * .4, lz + 6 - i * .8, { c: 0xd2c2a2, hit: 1 });
      // l'enceinte : courtine crénelée tout autour, porte à tour carrée au sud
      const E = 180; for (const [cx, cz, w, d] of [[0, -E, 2 * E, 2.4], [0, E, 2 * E, 2.4], [-E, 0, 2.4, 2 * E], [E, 0, 2.4, 2 * E]]) { if (cz === E) { for (const s of [-1, 1]) B('ph_brique', E - 9, 11, d, s * (E + 9) / 2, 0, cz, { c: 0xd8c8bc, hit: 1 }); } else B('ph_brique', w, 11, d, cx, 0, cz, { c: 0xd8c8bc, hit: 1 }); }
      B('ph_brique', 18, 20, 8, 0, 0, E + 1, { c: 0xd8c8bc }); { const q = face(-9, 9, E - 3, E + 5, 'n'); arch(q, 6, 9, 0, 0, .1, 0x1a1410); } for (let i = 0; i < 8; i++) B('ph_brique', 1.2, 1.4, 8.4, -8.4 + i * 2.4, 20, E + 1, { c: 0xd8c8bc });
      for (const s of [-1, 1]) boxes.push({ x0: s > 0 ? 3 : -9, x1: s > 0 ? 9 : -3, y0: 0, y1: 20, z0: E - 3, z1: E + 5 });
      // les puits, les cyprès et les jardins derrière les murs
      for (const [x, z] of [[-60, 100], [70, 40], [-40, -120], [120, 120]]) { cyl('ash', 1.2, 1.2, 1, x, 0, z, 0xd2c6ae, 14); B('metal', .1, 2.2, 2.6, x, 1, z, { c: 0x2a2a2a }); }
      for (let i = 0; i < 18; i++) put('plain', new THREE.ConeGeometry(.9, 9, 8), M4(-150 + (i % 6) * 6, 4.5, 150 + (i / 6 | 0) * 6), 0x2f4a2a);
      ridge(-300, -330, 300, -330, 80, 0x6a7a48, [0xd9a86c, 0xc98a5a, 0xe6c79c]); ridge(330, 300, 330, -300, 60, 0x5a6a3e); ridge(-330, 300, -330, -300, 70, 0x62723f);
      pts.node = D.pts.node; WIN.build(g);
    }
    if (k === 'kra') { // le Rynek : les Sukiennice au milieu, Notre-Dame (Mariacki) à l'angle
      const x = -85, z = 20, c0 = 0xe2c89c; B('ash', 16, 11, 100, x, 0, z, { c: c0, hit: 1 }); roof(x - 8, x + 8, z - 50, z + 50, 11, 5, 0x9a4a32, true); for (const f of ['e', 'w']) { const q = face(x - 8, x + 8, z - 50, z + 50, f); for (let i = 0; i < 17; i++) arch(q, 3.6, 5, -48 + i * 6, 0, .1, 0x2a2018); }
      for (let i = 0; i < 25; i++) for (const s of [-1, 1]) B('ash', .5, 2.2, .6, x + s * 8, 11, z - 48 + i * 4, { c: 0xe8d4ac }); for (const s of [-1, 1]) B('ash', 16, 5, 1, x, 11, z + s * 50, { c: c0 });
      const mx = 41, mz = -50, cb = 0x9c4a32; B('brick', 60, 22, 20, mx + 22, 0, mz, { c: cb, hit: 1 }); roof(mx - 8, mx + 52, mz - 10, mz + 10, 22, 9, 0x3e4a44, false);
      B('brick', 10, 80, 10, mx - 8, 0, mz - 6, { c: cb, hit: 1 }); put('metal', new THREE.ConeGeometry(4.6, 22, 8), M4(mx - 8, 91, mz - 6), 0x2f4a3e); for (const [ox, oz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) put('metal', new THREE.ConeGeometry(.8, 7, 6), M4(mx - 8 + ox, 83.5, mz - 6 + oz), 0x2f4a3e);
      B('brick', 9, 69, 9, mx - 8, 0, mz + 6.5, { c: cb, hit: 1 }); put('metal', new THREE.SphereGeometry(3.2, 12, 8, 0, 6.3, 0, 1.6), M4(mx - 8, 69, mz + 6.5), 0x2f4a3e); cyl('metal', .3, .6, 6, mx - 8, 72, mz + 6.5, 0x2f4a3e, 8);
      const q = face(mx - 13, mx - 3, mz - 11, mz + 11, 'w'); arch(q, 3.4, 9, 0, 0, .1, 0x1c1410); put('glass', new THREE.CircleGeometry(2.6, 20), q.at(0, 16, .12), 0x3a3a5a);
      cyl('ash', 4, 4, 1, -150, 0, 60, 0xcfc6b4, 16); cyl('metal', .8, 1, 3.6, -150, 1, 60, 0x3f4a44, 10); // le monument à Mickiewicz
    }
    Object.assign(pts, D.pts, { ride: D.pts.ride, med: D.pts.med }); if (k === 'val') { pts.boats = D.pts.boats; pts.docks ||= []; }
    if (pts.jail) pts.hostages = pts.jail.inside;
  }
  function morteau() {
    const CO = 0xf1eee6, CO2 = 0xc9c6be, P2 = [0xe6dccb, 0xd4c7ae, 0xe9e1d2, 0xcbbd9f, 0xdcd0b8, 0xc4b597, 0xe2d8c4, 0xd0c2a6], pv = i => P2[i % 8];
    const wx = (x0, x1, z, h, gaps = [], c = CO) => { let a = x0; for (const [g0, g1] of [...gaps, [x1, x1]]) { if (g0 - a > .05) B('plas', g0 - a, h, .3, (a + g0) / 2, 0, z, { c, hit: 1 }); if (g1 > g0) B('plas', g1 - g0, h - 2.4, .3, (g0 + g1) / 2, 2.4, z, { c }); a = g1; } };
    const wz = (z0, z1, x, h, gaps = [], c = CO) => { let a = z0; for (const [g0, g1] of [...gaps, [z1, z1]]) { if (g0 - a > .05) B('plas', .3, h, g0 - a, x, 0, (a + g0) / 2, { c, hit: 1 }); if (g1 > g0) B('plas', .3, h - 2.4, g1 - g0, x, 2.4, (g0 + g1) / 2, { c }); a = g1; } };
    const band = (x0, x1, z, y, h = 1.3) => B('glass', x1 - x0, h, .12, (x0 + x1) / 2, y, z, { c: 0x40505c });
    const bandz = (z0, z1, x, y, h = 1.3) => B('glass', .12, h, z1 - z0, x, y, (z0 + z1) / 2, { c: 0x40505c });
    // ---- l'externat : rez-de-chaussée praticable (couloir et salles de classe), deux étages au-dessus
    const X0 = -30, X1 = 50, Z0 = -50, Z1 = -36, ZC = -39.6, HG = 3.6;
    wx(X0, X1, Z0, HG); wx(X0, X1, Z1, HG, [[-12, -9.6], [8, 10.4], [28, 30.4]]); wz(Z0, Z1, X0, HG, [[-38.8, -36.4]]); wz(Z0, Z1, X1, HG, [[-38.8, -36.4]]);
    B('plain', X1 - X0, .03, Z1 - Z0, (X0 + X1) / 2, 0, (Z0 + Z1) / 2, { c: 0x8a9088 }); for (let c = X0; c < X1; c += 10) { if (c > X0) wz(Z0, ZC, c, HG); }
    wx(X0, X1, ZC, HG, Array.from({ length: 8 }, (_, i) => [X0 + i * 10 + 1, X0 + i * 10 + 2.4]));
    B('slab', X1 - X0 + .3, .3, Z1 - Z0 + .3, (X0 + X1) / 2, HG, (Z0 + Z1) / 2, { c: CO2 });
    B('plas', X1 - X0 + .6, 6.6, Z1 - Z0 + .6, (X0 + X1) / 2, HG + .3, (Z0 + Z1) / 2, { c: CO }); B('slab', X1 - X0 + 1, .5, Z1 - Z0 + 1, (X0 + X1) / 2, HG + 6.9, (Z0 + Z1) / 2, { c: CO2 });
    for (const y of [5, 8]) { band(X0 + 1, X1 - 1, Z1 + .32, y); band(X0 + 1, X1 - 1, Z0 - .32, y); }
    for (let c = X0; c < X1; c += 10) { band(c + 3, c + 9, Z0 - .17, 1.2, 1.1); if (c !== -20 && c !== 0 && c !== 20) band(c + 3.2, c + 7.4, Z1 + .17, 1.2, 1.1); }
    for (let c = X0; c < X1; c += 10) { // mobilier : bureaux, estrade, tableau, plafonnier
      for (const x of [c + 5, c + 7.6]) for (const z of [-47.6, -45]) { B('plain', 1.3, .75, .6, x, 0, z, { c: 0xb08a5c, hit: 1 }); B('metal', .45, .45, .45, x, 0, z + .6, { c: 0x2f4a6a }); }
      B('plain', 1.6, .8, .7, c + 2.6, 0, -48.3, { c: 0x8a6a4a, hit: 1 }); B('plain', 4, 1.2, .06, c + 5.5, 1.1, Z0 + .2, { c: 0x1d2a22 }); B('plain', 3.6, .04, .5, c + 5, HG - .06, -44.5, { c: 0xfff3dc });
    }
    for (let c = X0; c < X1; c += 10) for (const [k, x] of [c + 4.5, c + 6, c + 7.5].entries()) B('metal', .9, 1.9, .45, x, 0, ZC + .38, { c: [0x2f5a8a, 0x8a2f2f, 0x2f7a4a][k] });
    text('EXTERNAT · BÂTIMENT A', 7, .7, 70, '#ffffff', 10, 3.0, Z1 + .5, 0, '#2a4a6a');
    // ---- ailes : administration (ouest), pôle bijouterie et sciences (est), plein, avec bandeaux vitrés
    B('plas', 14, 10.5, 56, -23, 0, -8, { c: CO, hit: 1 }); for (const y of [1.4, 5, 8]) { bandz(-34, 18, -15.9, y); bandz(-34, 18, -30.1, y); }
    B('plas', 14, 7.5, 46, 43, 0, -13, { c: 0xe8e4da, hit: 1 }); for (const y of [1.4, 5]) { bandz(-34, 8, 35.9, y); bandz(-34, 8, 50.1, y); }
    text('LYCÉE EDGAR FAURE', 11, 1.3, 90, '#ffffff', -15.8, 7.4, -4, H, '#1f3a5a'); text('ADMINISTRATION', 5, .6, 70, '#1f3a5a', -15.8, 2.9, 8, H, '#e8e4da'); text('PÔLE BIJOUTERIE · SCIENCES', 8, .6, 70, '#1f3a5a', 35.8, 2.9, -12, -H, '#e8e4da');
    B('glass', .2, 2.4, 3, -15.9, 0, 8, { c: 0x2a3a46 });
    // ---- la cour : préau, arbres, bancs, panier de basket, abri à vélos
    for (const x of [-8, 2, 12, 22]) for (const z of [24, 32]) cyl('slab', .22, .22, 3.4, x, 0, z, CO2, 10); B('slab', 34, .35, 10, 7, 3.4, 28, { c: 0x8a8a86 }); text('PRÉAU', 2.4, .5, 60, '#ffffff', 7, 3.0, 23, 0, '#2a4a6a');
    [[-6, -20, 6], [24, -22, 6], [-6, 6, 5], [26, 4, 6]].forEach(t => tree(...t)); bench(4, -24, 0); bench(16, -24, 0); bench(10, 10, Math.PI);
    cyl('metal', .1, .1, 3, 30, 0, -28, 0x3a3a3a, 8); B('plain', 1.8, 1.1, .06, 30, 3, -28.1, { c: 0xffffff }); B('metal', .06, 6, 14, 54, 0, 30, { c: 0x6a6e70 }); for (let z = 24; z < 37; z += 1.6) B('metal', .8, .9, .06, 54.5, 0, z, { c: 0x2a2a2a });
    // ---- gymnase et internat
    B('plas', 26, 9, 34, 69, 0, -3, { c: 0xe6e2d8, hit: 1 }); { const r = new THREE.CylinderGeometry(13.4, 13.4, 34.4, 24, 1, false, 0, Math.PI); r.rotateZ(H); r.rotateY(H); r.scale(1, .22, 1); put('slab', r, M4(69, 9, -3), 0x6a7076); } text('GYMNASE', 4, .8, 70, '#ffffff', 55.8, 5, -3, -H, '#7a2a2a'); B('glass', .2, 2.6, 4, 55.9, 0, -14, { c: 0x2a3a46 });
    B('plas', 16, 13, 22, -38, 0, 45, { c: 0xece8de, hit: 1 }); for (const y of [1.4, 4.6, 7.8, 11]) bandz(36, 54, -29.9, y); text('INTERNAT', 4, .6, 70, '#1f3a5a', -29.8, 2.9, 40, H, '#e8e4da');
    // ---- clôture du lycée, portail sur l'avenue
    for (const [a, b] of [[-56, -4], [8, 90]]) { B('metal', b - a, 1.8, .08, (a + b) / 2, 0, 62, { c: 0x2a4a3a, hit: 1 }); for (let x = a; x <= b; x += 2.5) cyl('metal', .05, .05, 1.9, x, 0, 62, 0x1a2a22, 5); } B('metal', .08, 1.8, 116, -56, 0, 4, { c: 0x2a4a3a, hit: 1 }); text('LYCÉE POLYVALENT EDGAR FAURE', 8, .7, 70, '#ffffff', 2, 2.6, 62.2, 0, '#1f3a5a'); cyl('metal', .12, .12, 3, -4, 0, 62, 0x2a2a2a, 8); cyl('metal', .12, .12, 3, 8, 0, 62, 0x2a2a2a, 8);
    // ---- l'usine voisine au nord-est, et les immeubles des Charrières
    B('con', 36, 11, 24, 74, 0, -68, { c: 0x9a9ea2, hit: 1 }); text('PLASTURGIE', 6, .9, 70, '#ffffff', 74, 8.6, -55.8, 0, '#3a4a5a');
    for (const [x, z] of [[80, 26], [80, 46]]) { B('plas', 12, 12, 16, x, 0, z, { c: 0xeeeae0, hit: 1 }); for (const y of [1.4, 4.4, 7.4, 10.4]) bandz(z - 7, z + 7, x - 6.1, y, 1.1); }
    // ---- le centre-ville, au sud de l'avenue : Grande Rue, place de l'église, château Pertusier, hôtel de ville
    [[78, 92], [94, 106], [108, 120], [122, 134], [136, 150]].forEach(([a, b], i) => { house(-22, -7, a, b, ['e'], 2, pv(i), { blind: i === 2 }); if (a < 96) house(7, 22, a, b, ['w'], 2, pv(i + 3), { blind: i === 4 }); });
    text('SAUCISSE DE MORTEAU · CHARCUTERIE', 9, .7, 80, '#f2e6c8', -6.9, 4.4, 85, H, '#5a1e1a'); text('HORLOGERIE · BIJOUTERIE', 7, .7, 80, '#1d2a3a', 6.9, 4.4, 85, -H, '#e6d8b0'); text('FROMAGERIE · COMTÉ', 6, .7, 80, '#2a2a1a', -6.9, 4.4, 128, H, '#e8d890');
    eglise(-32, 150);
    { // château Pertusier (1576), musée de l'horlogerie : corps Renaissance, tour d'escalier ronde, tourelles
      const s = 0xd8c9a6; house(10, 34, 98, 118, ['w'], 3, s, { blind: 1, ash: 1 }); cyl('ash', 3, 3, 16, 9.5, 0, 108, 0xcdbd98, 16); put('tile', new THREE.ConeGeometry(3.6, 5, 16), M4(9.5, 18.5, 108), 0x5a4a40); for (const [x, z] of [[10, 98], [10, 118]]) { cyl('ash', 1.6, 1.6, 15, x, 0, z, 0xcdbd98, 12); put('tile', new THREE.ConeGeometry(2, 4, 12), M4(x, 17, z), 0x5a4a40); } col(9.5, 8, 108, 6, 16, 6);
      text('CHÂTEAU PERTUSIER · MUSÉE DE L’HORLOGERIE', 9, .6, 80, '#3a2e1e', 6.3, 3.2, 108, -H, '#e8dcc4');
    }
    { // l'hôtel de ville, dans un château
      house(10, 34, 124, 146, ['w'], 3, 0xe2d6bc, { blind: 1, ash: 1, enter: 1 }); cyl('ash', 1.8, 1.8, 16, 10, 0, 124, 0xd6c8a8, 12); put('tile', new THREE.ConeGeometry(2.2, 4.4, 12), M4(10, 18.2, 124), 0x4a4a4c); text('HÔTEL DE VILLE', 5, .6, 70, '#2a2a2a', 9.8, 4.6, 135, -H, '#efe8d8'); flag(9.6, 8.6, 132, -H);
    }
    house(48, 76, 140, 152, ['n'], 1, 0xe6dcc6, { blind: 1 }); text('GARE DE MORTEAU', 6, .7, 80, '#ffffff', 62, 4.6, 139.6, Math.PI, '#2a4a7a');
    // ---- avenue, rond-point, mobilier, montagnes du val de Morteau
    cyl('con', 6, 6.2, .3, -70, 0, 70, 0x6a7a5a, 24); col(-70, .4, 70, 9, .8, 9); for (let i = 0; i < 4; i++) tree(-70 + rnd(-3, 3), 70 + rnd(-3, 3), rnd(5, 7));
    for (const x of [-50, -20, 20, 50]) { lamp(x, 64.5); lamp(x + 10, 75.5); } for (const z of [90, 112, 134]) { lamp(-5.6, z); lamp(5.6, z + 10); } bench(-2, -30, 0); pot(-5, 100); pot(5, 120);
    falaise(-252, 262, -166, -166, 44, 0xb8b2a0); falaise(-254, -254, -166, 334, 32, 0xb0aa98); falaise(264, 264, -166, 334, 34, 0xbab4a2); falaise(-252, 262, 336, 336, 36, 0xb4ae9c); for (let i = 0; i < 16; i++) fir(rnd(-240, 250), rnd(-160, -152), rnd(8, 12)); // le val de Morteau, élargi
    wires(-60, 60, 66); dress(-27, 80, 150, 1); bin(-8, 82); sign(8, 74, H, 2); scooter(-8, 100, .3);
    [[-2.4, 120, 0], [2.6, 96, .05], [-30, 70, H], [30, 70, H], [-10, 34, H], [24, 34, H], [-12, -28, 0], [32, -32, H]].forEach(a => jersey(...a));
    const cc = [0x5d6266, 0x7a2420, 0xb9b5aa, 0x2c3a46]; [[4, 110], [-4, 88], [-40, 67], [40, 73]].forEach(([x, z], i) => car(x, z, (i > 1 ? 0 : H) + rnd(-.05, .05), cc[i])); car(-12, 73, .3, 0x17120f, true); sand(-4, 44, 0); sand(8, 44, 0); sand(-2, -2, 0); sand(20, -2, 0); sand(60, -24, H);
    crate(-6, 120, 1.1); crate(30, -6, 1.1); crate(-10, -6, 1.1); crate(48, 20, 1.1);
    osmFill(OSM.mort, [0xe2d6bc, 0xd8cdb6, 0xe8e0cc, 0xcfc2a6, 0xdcd2bf, 0xc9bda2], { cx: 0, cz: 100, r1: 160 }); // Morteau autour du lycée, relevé sur OpenStreetMap
    Object.assign(pts, { hostages: [[-27.5, -42], [-7.5, -42], [12.5, -42], [32.5, -42]], rush: [[10, -14, 'la cour'], [2, 54, 'le portail'], [62, -26, 'le gymnase']], crates: [[8, -4], [-4, 46], [50, -30]], boss: [[-60, 70], [-20, 70], [2, 70], [2, 46], [2, 70], [40, 70], [70, 70], [40, 70]], ride: [[3, 156, Math.PI, 'pick'], [-3, 152, Math.PI, 'moto'], [-3, 104, 0, 'sedan'], [-50, 70, H, 'quad']], med: [[-36, -40], [52, -40], [-5, 140], [6, 64], [10, 0], [40, 24], [-12, 34]] });
    pts.huts = [hut(-44, 10, 9, 8, { door: 'e', c: 0xd8d2c4 })];
  }
  // ================= Belfort : la Savoureuse, la Grande Rue, la place d'Armes et le Lion =================
  // Plan inventé d'après la vieille ville (Grande Rue, place d'Armes, cathédrale Saint-Christophe, Lion sous la citadelle), non relevé au mètre.
  function belfort() {
    const G0 = 0xb06e52, G1 = 0xc38a6a, P0 = [0xe1c9a8, 0xd7b892, 0xe8d6bb, 0xcfa98a, 0xdcc19d, 0xc7a184, 0xe4cfb0, 0xd1b597], pv = i => P0[i % 8];
    // rive sud, puis la Grande Rue jusqu'à la place d'Armes
    house(-44, -8, 143, 152, ['n'], 2, pv(1)); house(8, 44, 143, 152, ['n'], 3, pv(4));
    [[108, 120], [96, 108], [84, 96], [72, 84], [60, 72], [48, 60]].forEach(([a, b], i) => { if (a === 72) { house(-24, -7.5, 72, 76.5, ['e', 's'], 2, pv(i)); house(-24, -7.5, 80, 84, ['e', 'n'], 3, pv(i + 1)); } else if (a !== 60) house(-24, -7.5, a, b, ['e'], i % 2 ? 3 : 2, pv(i)); if (a === 96) { house(7.5, 24, 96, 100, ['w', 's'], 3, pv(i + 3)); house(7.5, 24, 104, 108, ['w', 'n'], 3, pv(i + 4)); } else if (a !== 84) house(7.5, 24, a, b, ['w'], 3, pv(i + 3)); });
    backRow(-47, -36, [[50, 62], [64, 78], [82, 94]], 'e', pv, 2); backRow(36, 47, [[86, 100], [104, 120]], 'w', pv, 2); dress(-30, 50, 94, 1); dress(30, 86, 120, -1); wires(-24, -7.5, 78); wires(7.5, 24, 102); bollards(-24, 76.8, -24, 79.7, 3); sign(-8, 78, H, 1); bin(20, 102);
    house(-46, -24, 96, 120, ['e', 'n'], 2, pv(6)); house(24, 46, 48, 84, ['w'], 2, pv(2));
    pts.huts = [hut(-14.5, 66, 10, 9, { door: 'e', c: 0xd9bf9c }), hut(14.5, 90, 10, 9, { door: 'w', c: 0xcfb08e })];
    // pont sur la Savoureuse
    B('ash', 10.6, .3, 20, 0, 0, 131, { c: 0xa9937a }); for (const sx of [-5.5, 5.5]) B('metal', .2, 1.1, 20, sx, .3, 131, { c: 0x2c2f30, hit: 1 });
    // place d'Armes : cathédrale Saint-Christophe en grès rose, hôtel de ville, fontaine
    cathedrale2(34, 20); house(-46, -26, 6, 34, ['e'], 3, 0xe7c7b8, { blind: 1, enter: 1 }); text('HÔTEL DE VILLE', 7, .7, 80, '#4a2a22', -25.7, 4, 20, H); for (let i = 0; i < 3; i++) flag(-25, 7.6, 18.8 + i * 1.2, H);
    house(-46, -26, 36, 46, ['e', 's'], 3, pv(3)); house(18, 46, 36, 46, ['w', 's'], 3, pv(5)); house(-46, -26, -4, 4, ['e'], 2, pv(0));
    { const x = 0, z = 20; cyl('ash', 2.6, 2.8, .7, x, 0, z, G1, 24); cyl('ash', 2.3, 2.3, .2, x, .6, z, 0x2a3a40, 24); cyl('ash', .3, .36, 2.4, x, .6, z, G1, 10); put('ash', new THREE.SphereGeometry(.6, 14, 10), M4(x, 3.2, z), G1); col(x, .6, z, 5.2, 1.2, 5.2); }
    [[-16, 30, 8], [-16, 10, 7], [16, 6, 8], [-16, -14, 7], [16, -20, 8]].forEach(t => tree(...t));
    // l'esplanade, l'émetteur et ses deux relais
    for (const [x, z] of [[-12, -38], [12, -38]]) { B('metal', 2.4, 1.8, 1.6, x, 0, z, { c: 0x3d4440, hit: 1 }); B('metal', 2.5, .1, 1.7, x, 1.8, z, { c: 0x2b302d }); beam('metal', V(x - .6, 1.9, z), V(x - .6, 4.4, z), .05, 0x1c1c1c); beam('metal', V(x + .5, 1.9, z), V(x + .5, 3.6, z), .04, 0x1c1c1c); put('plain', new THREE.BoxGeometry(.5, .3, .05), M4(x, 1.1, z + .83), 0xd8d2c0); }
    { const mx = 0, mz = -44.5, h = 22; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam('metal', V(mx + a * 1.3, 0, mz + b * 1.3), V(mx + a * .3, h, mz + b * .3), .08, 0x9a2a22); for (let y = 2; y < h; y += 2.2) { const k = 1.3 - y / h; for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) beam('metal', V(mx + a * k, y, mz + b * k), V(mx + c * k, y, mz + d * k), .04, 0xd8d2c8); } put('plain', new THREE.CylinderGeometry(.9, .9, .3, 16), M4(mx, h - 3, mz + .8, H), 0xe8e4da); col(mx, 4, mz, 2.8, 8, 2.8); }
    sand(-6, -30, 0); sand(6, -30.5, 0); sand(-20, -26, H); sand(20, -26, H); sand(-12, -44, 0); sand(12, -44, 0); jersey(0, -20, 0);
    // la falaise de la citadelle et le Lion de Bartholdi, sculpté dans le grès rose
    B('con', 110, 26, 30, 0, 0, -67, { c: G0, hit: 1 }); for (let i = 0; i < 9; i++) B('con', 110, rnd(.4, 1), .6, 0, 2 + i * 2.6 + rnd(0, 1), -51.9, { c: new THREE.Color(G0).multiplyScalar(rnd(.82, 1.08)) }); for (let i = 0; i < 18; i++) { const gq = new THREE.DodecahedronGeometry(rnd(1.5, 3), 0); gq.scale(1.4, .7, .5); put('con', gq, M4(rnd(-54, 54), rnd(0, 4), -51.5, rnd(.3), rnd(.3), rnd(.3)), new THREE.Color(G0).multiplyScalar(rnd(.75, 1))); }
    lion(-4, 9, -52); for (let x = -54; x <= 54; x += 3) B('ash', 1.6, 1.4, 1.2, x, 26, -53, { c: 0x8d5a46 }); B('ash', 110, 2.4, 2, 0, 26, -54, { c: 0x9a6550 }); for (const x of [-40, 40]) { cyl('ash', 4, 4.3, 7, x, 26, -58, 0x9a6550, 16); } flag(0, 33, -54, 0); beam('metal', V(0, 26, -54), V(0, 33.4, -54), .06, 0x333333);
    for (const z of [112, 88, 64]) { lamp(-5.6, z); lamp(5.4, z + 12); } for (const [x, z] of [[-10, 40], [10, 40], [-10, 0], [10, 0], [-14, -30], [14, -30]]) lamp(x, z); bench(-8, 30, 0); bench(8, 10, 0);
    [[-3, 112, 0], [2.6, 98, .05], [-2.4, 76, 0], [3, 54, .08], [-6, 44, 0], [8, 32, .1], [-20, 8, H], [22, -8, H]].forEach(a => jersey(...a));
    const cc = [0x5d6266, 0x7a2420, 0xb9b5aa, 0x2c3a46]; [[5, 104], [-5, 90], [5, 70], [-12, 26], [14, 14]].forEach(([x, z], i) => car(x, z, H + rnd(-.1, .1), cc[i % 4])); car(-2.4, 58, .5, 0x17120f, true); bus(-30, -12, .1, 0xe2d6d0); sand(-3, 118, 0); sand(3, 118.5, 0);
    crate(-6, 82, 1.1); crate(6.2, 64, 1.1); crate(6.2, 65.4, .9); crate(-24, -32, 1.1); crate(24, -34, 1.1); crate(24.2, -32.6, .9);
    osmFill(OSM.belf, [0xe7c7b8, 0xd9b8a6, 0xe2d2bd, 0xcfae96, 0xe8dcc8, 0xd4c0a4, 0xc9a48c], { cx: 0, cz: 60, r1: 200 }); // Belfort, de la Savoureuse au faubourg de France, relevé sur OpenStreetMap
    Object.assign(pts, { relays: [[-12, -38], [12, -38]], varga: [0, -37], ride: [[6, 147, Math.PI, 'truck'], [-5.5, 146, Math.PI, 'pick'], [-20, 30, Math.PI, 'quad'], [-4, 100, 0, 'sedan'], [4, 40, 0, 'moto'], [-10, 8, 0, 'van']], med: [[-16, 67], [16, 91], [5.5, 110], [-5.5, 50], [-14, 16], [16, -14], [-24, -28], [24, -28]] });
  }
  function cathedrale2(x, z) { // cathédrale Saint-Christophe, XVIIIe siècle, grès rose
    const s = 0xb47a60, s2 = 0xa06850, W = 22, D = 26; B('ash', D, 15, W, x + 1, 0, z, { c: s, hit: 1, s: 4 }); roof(x - D / 2 + 1, x + D / 2 + 1, z - W / 2, z + W / 2, 15, 5, 0x4a3530, false);
    const q = face(x - D / 2 + 1, x + D / 2 + 1, z - W / 2, z + W / 2, 'w'); for (const u of [-7, -3.5, 3.5, 7]) q.b('ash', .9, 15, .5, u, 0, .2, s2); q.b('ash', 4.4, 6.4, .7, 0, 0, .3, s2); q.b('plain', 2.6, 4.4, .1, 0, 0, .66, 0x2b1a12); q.b('ash', q.L + .4, .8, .8, 0, 15, .3, s2);
    { const p = new THREE.Shape([[-6, 0], [6, 0], [0, 3.4]].map(v => new THREE.Vector2(...v))); put('ash', new THREE.ExtrudeGeometry(p, { depth: .7, bevelEnabled: false }), q.at(0, 15.8, -.1), s2); }
    for (const sz of [-1, 1]) { const tz = z + sz * (W / 2 - 3); B('ash', 6, 25, 6, x - D / 2 + 3, 0, tz, { c: s, hit: 1, s: 4 }); B('ash', 6.6, .6, 6.6, x - D / 2 + 3, 25, tz, { c: s2 }); put('metal', new THREE.LatheGeometry([[0, 0], [2.8, 0], [2.4, 1.6], [1.2, 2.6], [.5, 3.6], [0, 4.6]].map(p => new THREE.Vector2(...p)), 20), M4(x - D / 2 + 3, 25.6, tz), 0x2d3a3a); }
    text('SAINT-CHRISTOPHE', 6, .6, 70, '#2a160e', x - D / 2 + 1 - .72, 7.4, z, -H);
  }
  function lion(x, y, z) { // le Lion couché, tête vers l'ouest, en relief sur la falaise
    const c = 0xcf9a7a, k = 1.3, sh = (r, sx, sy, sz, px, py, pz) => { const gq = new THREE.SphereGeometry(r * k, 18, 12); gq.scale(sx, sy, sz); put('con', gq, M4(x + px * k, y + py * k, z + 1.6 + pz * 1.15), new THREE.Color(c).multiplyScalar(rnd(.94, 1.04))); };
    sh(1, 8.5, 3.4, 2.4, 2, 0, .4); sh(1, 4, 3, 2.6, 6.5, .6, .5); sh(1, 3.6, 4, 2.8, -6, 1.6, 1);
    for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; sh(1.2, 1, 1.4, 1, -7.5 + Math.cos(a) * 2.6, 3.4 + Math.sin(a) * 2.8, 1.6); }
    sh(1, 2.2, 2.4, 2.2, -9.6, 3.6, 2.4); sh(1, 1.3, .9, 1.2, -11.4, 2.8, 2.8); sh(.35, 1, 1, 1, -10.4, 4.4, 4.3); sh(.35, 1, 1, 1, -9.2, 4.4, 4.4);
    sh(1, 4.4, 1, 1.4, -10, -2.4, 2.4); sh(1, 1.4, .9, 1.4, -14.2, -2.6, 2.6); sh(1, 3.6, 1, 1.3, -8, -3.2, 3.4); sh(1, 1.3, .8, 1.3, -11.8, -3.3, 3.8);
    sh(1, 3, 1.2, 1.4, 9, -2.8, 1.6); for (let i = 0; i < 8; i++) sh(.8, 1, 1, 1, 11 + i * .9, -2.4 + Math.sin(i * .6) * 1.6, 1.6 + i * .1);
    B('ash', 40, 2.6, 4.4, x - 1, y - 7.4, z + 1.4, { c: 0xa9705a });
  }
  function temple(x, z) { // temple Saint-Martin, 1601-1607
    const s = 0xd8c08e, s2 = 0xc2a978, W = 22, D = 30, h = 12; B('ash', W, h, D, x, 0, z - D / 2, { c: s, hit: 1, s: 4 }); roof(x - W / 2, x + W / 2, z - D, z, h, 6, 0x6b3a2c, true);
    for (const f of ['s', 'e', 'w']) { const q = face(x - W / 2, x + W / 2, z - D, z, f), n = f === 's' ? 5 : 7, w = q.L / n; for (let i = 0; i <= n; i++) q.b('ash', .8, h, .3, -q.L / 2 + Math.max(.4, Math.min(q.L - .4, w * i)), 0, .1, s2); for (let i = 0; i < n; i++) { const u = -q.L / 2 + w * (i + .5); if (f === 's' && i === 2) continue; const r = new THREE.Shape(); r.moveTo(-.9, 0); r.lineTo(.9, 0); r.lineTo(.9, 3.6); r.absarc(0, 3.6, .9, 0, Math.PI, false); put('glass', new THREE.ShapeGeometry(r, 12), q.at(u, 4.2, .05), 0x3d4652); q.b('ash', 2.2, .25, .3, u, 3.95, .12, s2); } q.b('ash', q.L + .4, .5, .6, 0, h - .5, .2, s2); q.b('ash', q.L + .2, .4, .3, 0, 0, .1, 0xb2a17c); }
    const q = face(x - W / 2, x + W / 2, z - D, z, 's'); q.b('ash', 5.4, 7, .6, 0, 0, .25, s2); q.b('plain', 2.6, 4, .1, 0, 0, .56, 0x3b2616); { const p = new THREE.Shape([[-3.2, 0], [3.2, 0], [0, 1.8]].map(v => new THREE.Vector2(...v))); put('ash', new THREE.ExtrudeGeometry(p, { depth: .5, bevelEnabled: false }), q.at(0, 7, .2), s2); } text('TEMPLE SAINT-MARTIN', 5.6, .5, 70, '#4a3a22', x, 5.2, z + .62, 0);
    B('ash', 3.2, 3, 3.2, x, h + 3.6, z - 4, { c: s }); put('metal', new THREE.ConeGeometry(2.4, 3.4, 4).rotateY(Math.PI / 4), M4(x, h + 8.3, z - 4), 0x3c4447);
  }
  function hotelville(x0, x1, a, b) { const s = 0xe3d2ac; house(x0, x1, a, b, ['w'], 3, s, { blind: 1, enter: 1 }); const q = face(x0, x1, a, b, 'w'); q.b('ash', 7, 11.9, .4, 0, 2.6, .1, 0xcdb88e); q.b('ash', 2.6, 2.6, .4, -2.2, 0, .1, 0xcdb88e); q.b('ash', 2.6, 2.6, .4, 2.2, 0, .1, 0xcdb88e); { const p = new THREE.Shape([[-4.2, 0], [4.2, 0], [0, 2.4]].map(v => new THREE.Vector2(...v))); put('ash', new THREE.ExtrudeGeometry(p, { depth: .6, bevelEnabled: false }), q.at(0, 13.1, -.2), 0xcdb88e); } text('HÔTEL DE VILLE', 6, .6, 76, '#3a3022', x0 - .32, 3.6, (a + b) / 2, -H); for (let i = 0; i < 3; i++) flag(x0 - 1, 7.2, (a + b) / 2 - 1.2 + i * 1.2, -H); }
  function chateau() { // château des ducs de Wurtemberg, sur son rocher
    const rock = 0x7d7a70, s = 0xe4ded1, s2 = 0xcfc8b8, x = -70, z = -8, top = 12;
    for (let i = 0; i < 60; i++) { const a = rnd(6.28), r = rnd(0, 24), y = top * (1 - (r / 26) ** 2) * rnd(.6, 1); const gq = new THREE.DodecahedronGeometry(rnd(4, 9), 1); gq.scale(1, rnd(.5, .9), 1); put('con', gq, M4(x + Math.cos(a) * r, y * .55, z + Math.sin(a) * r * 1.3, rnd(3), rnd(3), 0), new THREE.Color(rock).multiplyScalar(rnd(.75, 1.1))); }
    B('con', 30, top, 44, x - 4, 0, z, { c: rock, hit: 1 }); col(-49.5, 5, z, 1, 10, 60);
    const bx0 = x - 14, bx1 = x + 6, bz0 = z - 16, bz1 = z + 12, bh = 16; B('plas', bx1 - bx0, bh, bz1 - bz0, (bx0 + bx1) / 2, top, (bz0 + bz1) / 2, { c: s, s: 4 }); roof(bx0, bx1, bz0, bz1, top + bh, 9, 0x3e3d3b, true);
    const qe = face(bx0, bx1, bz0, bz1, 'e'); for (let k = 0; k < 4; k++) for (let i = 0; i < 8; i++) { const u = -qe.L / 2 + qe.L * (i + .5) / 8, y = top + 1.4 + k * 3.7; qe.b('ash', 1.4, 2.1, .1, u, y, .02, s2); qe.q(rnd() < .15 ? 'lit' : 'win', 1.05, 1.8, u, y + .12, .08, 0xffffff); }
    for (let i = 0; i < 4; i++) { const zz = bz0 + 4 + i * 6.6; B('plas', 1.5, 2.2, 1.3, bx1 - 2.6, top + bh + 1, zz, { c: s }); put('win', new THREE.PlaneGeometry(.8, 1.2), M4(bx1 - 1.84, top + bh + 2, zz, 0, H), 0xffffff); }
    const tower = (tx, tz, r, h) => { cyl('plas', r, r * 1.04, h, tx, top, tz, s, 28); for (let k = 0; k < 4; k++) for (let i = 0; i < 4; i++) { const a = -H + (i - 1.5) * .45, y = top + 2 + k * 4.2; put('win', new THREE.PlaneGeometry(1, 1.7), M4(tx + Math.sin(a + H) * (r + .03), y, tz + Math.cos(a + H) * (r + .03), 0, a + H), 0xffffff); } cyl('ash', r * 1.08, r * 1.08, .5, tx, top + h - .5, tz, s2, 28);
      const bulb = new THREE.LatheGeometry([[0, 0], [r * 1.06, 0], [r * 1.12, r * .5], [r * .92, r * 1.2], [r * .45, r * 1.75], [r * .22, r * 2.05], [r * .3, r * 2.25], [r * .12, r * 2.6], [r * .2, r * 2.9], [0, r * 3.6]].map(p => new THREE.Vector2(...p)), 28); put('metal', bulb, M4(tx, top + h, tz), 0x2f3a3c); };
    tower(bx1 - 1, bz1 + 2, 5.8, 22); tower(bx1 - 1, bz0 - 2, 5, 19);
    { let y = 0; for (let i = 0; i < 9; i++) { B('con', 3, .4, 1.3, -52 - i * .1, y, -36 + i * 1.3, { c: 0x8a8578 }); y += .4; } }
  }

}