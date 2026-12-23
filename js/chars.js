// Choix du personnage : quatre opérateurs, chacun avec un point fort. L'indicatif radio reste « Beacon ».
export const CHARS = [
  { id: 'eclaireuse', n: 'Léa Marchand', r: 'Éclaireuse', d: 'Vitesse +15 %', img: 'img/perso_eclaireuse.jpg', spd: 1.15, arm: 1, acc: 1, use: 1, gb: 0 },
  { id: 'commando', n: 'Karim Haddad', r: 'Commando', d: 'Blindage +35 %, vitesse −5 %', img: 'img/perso_commando.jpg', spd: .95, arm: 1.35, acc: 1, use: 1, gb: 0 },
  { id: 'tireur', n: 'Hugo Varenne', r: 'Tireur d’élite', d: 'Précision +30 %', img: 'img/perso_tireur.jpg', spd: 1, arm: 1, acc: .7, use: 1, gb: 0 },
  { id: 'sapeuse', n: 'Inès Duval', r: 'Sapeuse', d: 'Actions 40 % plus rapides, +2 grenades', img: 'img/perso_sapeuse.jpg', spd: 1, arm: 1, acc: 1, use: .6, gb: 2 },
];
const KEY = 'fracture-perso';
let cur = CHARS[0]; try { cur = CHARS.find(c => c.id === localStorage.getItem(KEY)) || CHARS[0]; } catch (e) { }
export const CH = () => cur;
export function setChar(id) { cur = CHARS.find(c => c.id === id) || CHARS[0]; try { localStorage.setItem(KEY, cur.id); } catch (e) { } }
// cartes de sélection dans le menu
export function picker(el, onPick) {
  el.innerHTML = CHARS.map(c => `<button class="pk" data-p="${c.id}" aria-pressed="${c === cur}"><img src="${c.img}" alt=""><b>${c.n}</b><span>${c.r}</span><em>${c.d}</em></button>`).join('');
  el.querySelectorAll('.pk').forEach(b => b.onclick = () => { setChar(b.dataset.p); el.querySelectorAll('.pk').forEach(x => x.setAttribute('aria-pressed', x === b)); onPick?.(cur); });
}
