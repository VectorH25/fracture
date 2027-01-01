// Voitures civiles garées : modèle Blender (berline et citadine, blender/autos_build.py) dessiné en instances.
// Chaque voiture garde sa boîte de collision du plan ; seul le visuel change. Quatre appels de dessin par modèle :
// peinture (teinte propre à chaque voiture), vitres sombres légèrement réfléchissantes, jantes, et le reste
// (pneus, plastiques, phares, feux, plaques) fusionné avec une couleur par sommet.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let modele = null;
function charge() {
  return modele ||= import('./d_v_civ.js').then(mod => new Promise((ok, ko) => {
    const t = atob(mod.default), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i);
    new GLTFLoader().parse(a.buffer, '', gl => {
      const sc = gl.scene; sc.updateMatrixWorld(true); const out = {};
      for (const nom of ['berline', 'citadine']) {
        const root = sc.getObjectByName(nom), grp = { peinture: [], vitre: [], jante: [], divers: [] };
        root.traverse(o => {
          if (!o.isMesh) return; const m = o.material, n = m.name || '';
          let g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); if (g.index) g = g.toNonIndexed();
          const k = /^peinture/.test(n) ? 'peinture' : /^vitre/.test(n) ? 'vitre' : /^jante/.test(n) ? 'jante' : 'divers';
          if (k === 'divers') { const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 3) { c[i] = m.color.r; c[i + 1] = m.color.g; c[i + 2] = m.color.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
          grp[k].push(g);
        });
        out[nom] = Object.fromEntries(Object.entries(grp).filter(([, L]) => L.length).map(([k, L]) => [k, mergeGeometries(L)]));
      }
      ok(out);
    }, ko);
  }));
}

// volume : carrosserie assombrie vers le bas (bas de caisse, passages de roue) et éclaircie vers le toit, pour qu'elle ne paraisse plus plate
function volume(m, k = 1) { m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAy = position.y;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAy;').replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= mix(1., mix(.34, 1., smoothstep(.2, 1.0, vAy)) * mix(1., 1.1, smoothstep(1.05, 1.45, vAy)), ${k.toFixed(2)});`); }; m.customProgramCacheKey = () => 'vol' + k; return m; }
const MATS = {
  peinture: () => volume(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .36, metalness: .35, envMapIntensity: .9, clearcoat: window.__CINE ? .4 : 0, clearcoatRoughness: .22, name: 'auto_peinture' })), // vernis : reflets nets du ciel en mode cinéma
  vitre: () => volume(new THREE.MeshStandardMaterial({ color: 0x0a1016, roughness: .05, metalness: .25, envMapIntensity: 2.1, name: 'auto_vitre' }), .7),
  jante: () => new THREE.MeshStandardMaterial({ color: 0x5b5e63, roughness: .42, metalness: .65, envMapIntensity: .45, name: 'auto_jante' }), // alliage gris foncé : plus de roues blanches au soleil
  divers: () => new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .55, metalness: 0, envMapIntensity: .6, name: 'auto_divers' }),
};

// liste = [{ x, z, ry, c, burnt }] ; le modèle est choisi par voiture d'après sa position (tirage stable)
export async function poseAutos(group, liste) {
  if (!liste?.length) return;
  ombres(group, liste);
  liste = liste.filter(e => !e.bus); if (!liste.length) return;
  try {
    const M = await charge(), par = { berline: [], citadine: [], brulee: [] };
    for (const e of liste) { const h = Math.abs(Math.sin(e.x * 12.9898 + e.z * 78.233) * 43758.5453) % 1; par[e.burnt ? 'brulee' : h < .4 ? 'citadine' : 'berline'].push(e); }
    const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), un = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), col = new THREE.Color();
    for (const [nom, L] of Object.entries(par)) {
      if (!L.length) continue;
      for (const [k, g] of Object.entries(M[nom === 'brulee' ? 'berline' : nom])) {
        const mat = MATS[k](); if (nom === 'brulee') Object.assign(mat, { roughness: .95, metalness: 0, envMapIntensity: .15, clearcoat: 0 }); else if (k === 'peinture') window.__cineHooks?.push(on => { mat.clearcoat = on ? .4 : 0; }); /* carcasse calcinée : mate, sans reflet */
        const im = new THREE.InstancedMesh(g, mat, L.length);
        L.forEach((e, i) => {
          im.setMatrixAt(i, mt.compose(p.set(e.x, 0, e.z), q.setFromAxisAngle(Y, e.ry), un));
          if (k === 'peinture') col.set(e.c); else col.setRGB(1, 1, 1);
          if (e.burnt) col.setRGB(.045, .035, .03).multiplyScalar(k === 'vitre' ? .3 : k === 'divers' ? 2 : 1);
          im.setColorAt(i, col);
        });
        im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
        im.castShadow = k !== 'jante'; im.receiveShadow = true; im.computeBoundingSphere(); im.userData.glb = 'autos_' + nom; group.add(im);
      }
    }
  } catch (err) { console.error('[autos]', err); }
}

// ombres de contact : un décalque sombre et diffus sous chaque voiture et chaque bus, pour les ancrer au sol (un appel de dessin)
let texOmbre = null;
function ombres(group, liste) {
  texOmbre ||= (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.filter = 'blur(14px)'; g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.roundRect(34, 30, 188, 68, 26); g.fill(); g.filter = 'blur(5px)'; g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.roundRect(48, 40, 160, 48, 14); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: 0x000000, map: texOmbre, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, fog: false, name: 'ombre_contact' /* sans brouillard : le noir brumeux éclaircissait le sol */ });
  const im = new THREE.InstancedMesh(geo, mat, liste.length), mt = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  liste.forEach((e, i) => im.setMatrixAt(i, mt.compose(p.set(e.x, .025, e.z), q.setFromAxisAngle(Y, e.ry), e.bus ? sc.set(15.5, 1, 5.2) : sc.set(6.2, 1, 3.6))));
  im.instanceMatrix.needsUpdate = true; im.renderOrder = 1; im.computeBoundingSphere(); im.userData.glb = 'ombres'; im.visible = !!window.__CINE; group.add(im);
  window.__cineHooks?.push(on => { im.visible = on; });
}
