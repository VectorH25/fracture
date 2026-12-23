// Opérations de FRACTURE. k : type, or/ar/br : temps en secondes (ou éliminations pour « purge »).
export default {
  color: 0xffa040, strikeS: 'Mortier', strike: 'Tir de mortier', boss: 'Blindé', who: ['Rook', 'Nix', 'Vega'],
  say: { zone: 'Position prise. La suivante est marquée.', cible: 'Lieutenant à terre. Je cherche le suivant.', vue: 'C’est lui, avec son escorte.', retour: 'Tu as la mallette. Toute la Colonne est sur toi, reviens au départ !', encore: 'Un deuxième blindé arrive !', garde: 'Un lieutenant te cherche. Ne reste pas en place.', frappe: 'Coordonnées reçues, mortier en l’air.' },
  maps: { adria: 'Adria', town: 'Pontarlier', besac: 'Besançon', mont: 'Montbéliard', orn: 'Ornans', belf: 'Belfort', mout: 'Mouthier-Haute-Pierre', vau: 'Vauréal', mort: 'Morteau' },
  img: { town: 'img/op_town.webp', besac: 'img/op_besac.webp', orn: 'img/op_orn.webp', belf: 'img/op_belf.webp', mont: 'img/op_mont.webp', mort: 'img/op_mort.webp', vau: 'img/op_vau.webp' },
  ops: [
    { id: 'grandrue', n: 'La grande rue', d: 'Deux minutes et demie pour repousser le plus de soldats possible.', map: 'town', k: 'purge', t: 150, or: 30, ar: 20, br: 10 },
    { id: 'positions', n: 'Trois positions', d: 'Prenez trois points de Besançon l’un après l’autre, vingt secondes chacun.', map: 'besac', k: 'zones', or: 170, ar: 240, br: 360 },
    { id: 'quad', n: 'Course en quad', d: 'Neuf balises à passer en quad dans les rues d’Ornans.', map: 'orn', k: 'course', veh: 'quad', n2: 9 },
    { id: 'lieutenants', n: 'Chasse aux lieutenants', d: 'Trois lieutenants de Varga et leur escorte, quelque part dans Belfort.', map: 'belf', k: 'chasse', or: 220, ar: 310, br: 480 },
    { id: 'mallette', n: 'La mallette', d: 'Récupérez la mallette et revenez au point de départ avec toute la Colonne derrière vous.', map: 'mont', k: 'extraction', or: 110, ar: 160, br: 270 },
    { id: 'seule', n: 'Sans équipe', d: 'Personne pour vous couvrir. Vingt éliminations dans Morteau.', map: 'mort', k: 'loup', solo: 1, n2: 20, or: 170, ar: 240, br: 380 },
    { id: 'colis', n: 'Colis de la résistance', d: 'Quatre caisses parachutées sur Vauréal. Ouvrez-les avant l’ennemi.', map: 'vau', k: 'largage', or: 130, ar: 190, br: 300 },
    { id: 'blindes', n: 'Deux blindés', d: 'Deux blindés patrouillent dans Montbéliard. Roquettes conseillées.', map: 'mont', k: 'blinde', n2: 2, or: 200, ar: 290, br: 450 },
    { id: 'moto', n: 'Moto à Pontarlier', d: 'Dix balises, à moto, entre les barrages.', map: 'town', k: 'course', veh: 'moto', n2: 10 },
  ] };
