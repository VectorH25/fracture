// Mode test « planche-contact » : jamais chargé en jeu normal, seulement avec ?planche=<carte> dans l'adresse.
// Pour une carte : 1 vue d'ensemble puis une roquette vue à 0,1 s, 0,5 s, 1,5 s, 4 s et 8 s, en grille 3 × 2.
// Rendu forcé après chaque avance de la simulation, shaders compilés avant la première capture,
// garde-fou contre les images noires ou vides (signalées puis refaites, jamais écrites).
import * as THREE from 'three';

const att = ms => new Promise(r => setTimeout(r, ms));
const $ = id => document.getElementById(id);

// luminosité moyenne de l'image rendue, sur une vignette 32 × 18
function lum(cv) {
  const v = document.createElement('canvas'); v.width = 32; v.height = 18; const c = v.getContext('2d'); c.drawImage(cv, 0, 0, 32, 18);
  const d = c.getImageData(0, 0, 32, 18).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; return s / (d.length / 4);
}

export async function planche() {
  const q = new URLSearchParams(location.search), carte = q.get('planche') || 'town', F = window.FRACTURE;
  console.info('[planche] carte', carte);
  try { localStorage.setItem('fracture-prog', JSON.stringify({ un: 48 })); } catch (e) { }
  while ($('go')?.hidden) await att(300);
  const sv = $('sv'); if (![...sv.options].some(o => o.value === carte)) { console.error('[planche] carte inconnue', carte); return; }
  sv.value = carte; $('svgo').click();
  for (let i = 0; i < 400 && !(F.mode === 'play' && !$('chg')?.offsetParent); i++) await att(250);
  const G = F.G, ren = F.ren, cam = F.cam, scene = F.scene; G.hp = 1e9;
  const ecarte = () => { for (const f of F.foes) if (Math.abs(f.p.x) < 600) f.p.x += 900; for (const a of F.allies || []) { if (Math.abs(a.p.x) < 600) a.p.x += 900; a.o.visible = false; if (a.gun) a.gun.visible = false; } };
  ecarte(); await att(1800); ecarte(); // l'arme finit de se lever dans la vraie boucle, puis on fige
  window.__planche = 1; // la boucle du jeu se tait : le test pilote seul simulation et rendu
  F.avance(.05);

  // direction la plus dégagée depuis le point de départ, pour voir la place et l'explosion
  let best = 0, by = G.yaw; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, d = F.DEB.ray(G.p.x, 1.6, G.p.z, -Math.sin(a), 0, -Math.cos(a), 60).t; if (d > best) { best = d; by = a; } }
  G.yaw = by; G.pit = -.04; const dist = Math.max(8, Math.min(18, best - 4)), bx = G.p.x - Math.sin(by) * dist, bz = G.p.z - Math.cos(by) * dist;

  // plan de sol neutre devant la caméra : on y verrait tout pic ou arête parasite
  const sol = new THREE.Mesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8c877f, roughness: .92, metalness: 0 }));
  sol.position.set(G.p.x - Math.sin(by) * 3.4, (G.p.y || 0) + .012, G.p.z - Math.cos(by) * 3.4); sol.rotation.y = by; sol.receiveShadow = true; scene.add(sol);

  ren.compile(scene, cam); for (let i = 0; i < 50; i++) { F.avance(.05); ecarte(); } /* 2,5 s simulées : l'arme a fini de se lever */ for (let i = 0; i < 3; i++) { F.avance(.016); F.draw(); } await att(50);

  const W = 640, H = 360, sheet = document.createElement('canvas'); sheet.width = W * 3; sheet.height = H * 2; const sc = sheet.getContext('2d'); sc.fillStyle = '#20242a'; sc.fillRect(0, 0, sheet.width, sheet.height);
  const prend = async (label, k) => { // rendu synchrone puis copie, refait si l'image est noire ou vide
    for (let essai = 0; essai < 4; essai++) {
      F.draw(); const L = lum(ren.domElement);
      if (L > 8) { const x = (k % 3) * W, y = (k / 3 | 0) * H, cv = ren.domElement, r = Math.min(cv.width / W, cv.height / H), sw = W * r, sh = H * r; sc.drawImage(cv, (cv.width - sw) / 2, (cv.height - sh) / 2, sw, sh, x, y, W, H); sc.fillStyle = '#000a'; sc.fillRect(x + 8, y + 8, 150, 26); sc.fillStyle = '#fff'; sc.font = '600 16px Barlow, Arial'; sc.fillText(label, x + 16, y + 27); console.info('[planche]', label, 'lum', L.toFixed(1)); return; }
      console.error('[planche] image quasi noire ou vide (lum ' + L.toFixed(1) + '), nouvel essai', label); ren.compile(scene, cam); await att(120);
    }
    console.error('[planche] échec définitif', label);
  };

  ecarte(); await prend('Vue d’ensemble', 0);
  F.fx.boom(bx, 0, bz, 2.4); F.ruine?.(bx, 0, bz, 2.4, 0);
  let t = 0; const avance = async T => { while (t < T - 1e-6) { const d = Math.min(.05, T - t); F.avance(d); ecarte(); t += d; } };
  for (const [T, k] of [[.1, 1], [.5, 2], [1.5, 3], [4, 4], [8, 5]]) { await avance(T); await prend('Roquette ' + String(T).replace('.', ',') + ' s', k); }
  scene.remove(sol);

  const url = sheet.toDataURL('image/jpeg', .9); window.PLANCHE = url; console.info('[planche] terminée');
  const o = document.createElement('div'); o.style.cssText = 'position:fixed;inset:0;z-index:99;background:#0b0d10ee;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px';
  const im = new Image(); im.src = url; im.style.cssText = 'max-width:96vw;max-height:86vh'; const a = document.createElement('a'); a.href = url; a.download = `planche_${carte}.jpg`; a.textContent = 'Télécharger la planche'; a.style.cssText = 'color:#fff;font:600 18px Barlow,Arial';
  o.append(im, a); document.body.append(o);
}
