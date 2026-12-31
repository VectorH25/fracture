// Chargeur de bâtiments en vrais modèles 3D (.glb, emballés en modules base64 : un .glb nu se télécharge au lieu de s'afficher).
// Le modèle est mis à l'échelle et aligné sur l'emprise du bâtiment existant ; les boîtes de collision, le toit praticable
// et le grappin restent ceux du plan, invisibles. Garde-fous PBR : pierre, enduit, tuiles mates, aucun effet miroir.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// dimensions nominales de chaque modèle (mètres) : largeur le long de la façade, profondeur, hauteur de corniche
const MODELES = { pont1: { src: './d_b_pont1.js', w: 22.8, d: 11.4, h: 13.05 } };
const cache = {};

function gardeFous(m) {
  const n = (m.name || '').toLowerCase();
  m.envMapIntensity = .12;
  if (/verre|glass/.test(n)) { m.roughness = Math.max(m.roughness, .25); m.metalness = 0; m.envMapIntensity = .6; m.color.multiplyScalar(1.7); } // vitres sombres mais pas des trous noirs
  else if (/metal|zinc|fer/.test(n)) { m.roughness = Math.max(m.roughness, .5); m.metalness = Math.min(m.metalness, .6); m.envMapIntensity = .3; }
  else { m.roughness = Math.min(.98, Math.max(m.roughness, .85)); m.metalness = 0; } // pierre, enduit, tuile, brique, bois, volets
  if (m.map) m.map.anisotropy = 8;
  m.needsUpdate = true;
}

function charge(k) {
  return cache[k] ||= import(MODELES[k].src).then(mod => new Promise((ok, ko) => {
    const t = atob(mod.default), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i);
    new GLTFLoader().parse(a.buffer, '', gl => { gl.scene.traverse(o => { if (o.isMesh) { for (const m of [].concat(o.material)) gardeFous(m); o.castShadow = o.receiveShadow = true; } }); ok(gl.scene); }, ko);
  }));
}

// place les modèles d'une ville dans son groupe ; e = { k, x0, x1, z0, z1, h, face }
export async function poseModeles(group, liste) {
  for (const e of liste) {
    const M = MODELES[e.k]; if (!M) continue;
    try {
      const src = await charge(e.k), o = src.clone(true);
      const along = e.face === 'e' || e.face === 'w', L = along ? e.z1 - e.z0 : e.x1 - e.x0, P = along ? e.x1 - e.x0 : e.z1 - e.z0;
      o.scale.set(L / M.w, e.h / M.h, P / M.d);                                   // ajusté exactement à l'emprise et à la corniche du plan
      o.rotation.y = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[e.face] ?? 0; // façade principale (+Z du modèle) côté rue
      o.position.set((e.x0 + e.x1) / 2, 0, (e.z0 + e.z1) / 2);
      o.userData.glb = e.k; group.add(o);
    } catch (err) { console.error('[kitglb] modèle', e.k, err); }
  }
}
