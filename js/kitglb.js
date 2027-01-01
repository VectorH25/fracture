// Chargeur de bâtiments en vrais modèles 3D (.glb, emballés en modules base64 : un .glb nu se télécharge au lieu de s'afficher).
// Chaque modèle est mis à l'échelle et aligné sur l'emprise du bâtiment existant ; les boîtes de collision, le toit praticable
// et le grappin restent ceux du plan, invisibles. Un même type d'immeuble posé plusieurs fois est dessiné en instances
// (un appel de dessin par matière et par type, quel que soit le nombre d'immeubles), teinté par immeuble.
// Garde-fous PBR : pierre, enduit, tuiles mates, aucun effet miroir.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// dimensions nominales (mètres) : largeur le long de la façade, profondeur, hauteur de corniche ; scene = n° de scène dans le fichier
const MODELES = {
  pont1: { src: './d_b_pont1.js', scene: 0, w: 22.8, d: 11.4, h: 13.05 },
  pA: { src: './d_b_pABC.js', scene: 0, w: 10, d: 14.4, h: 13.05 },   // immeuble 3 étages, arcade de boutique, petit balcon
  pB: { src: './d_b_pABC.js', scene: 1, w: 10, d: 14.4, h: 10 },      // maison à lucarnes, vitrine droite
  pC: { src: './d_b_pABC.js', scene: 2, w: 10, d: 14.4, h: 10 },      // immeuble à galerie couverte
  pD: { src: './d_b_pABC.js', scene: 3, w: 10, d: 14.4, h: 13.05 },   // immeuble d'angle, 3 étages : façades à volets sur les deux flancs
  pE: { src: './d_b_pABC.js', scene: 4, w: 6.5, d: 14.4, h: 13.05 },   // maison étroite, 3 étages
  pF: { src: './d_b_pABC.js', scene: 5, w: 10, d: 14.4, h: 10 },       // façade à pans de pierre de taille, 2 étages
  pG: { src: './d_b_pABC.js', scene: 6, w: 10, d: 14.4, h: 10 },       // immeuble d'angle, 2 étages
  // Kyoto : machiya (largeur 6,5 m, profondeur 12 m, hauteur d'égout : 1 étage 6,8 m, 2 étages 10 m)
  kyK1: { src: './d_b_kyo.js', scene: 'kyK1', w: 6.5, d: 12, h: 10, cell: 180 },    // machiya de boutique, 2 étages
  kyK1b: { src: './d_b_kyo.js', scene: 'kyK1b', w: 6.5, d: 12, h: 6.8, cell: 180 }, // machiya de boutique à étage bas
  kyK2: { src: './d_b_kyo.js', scene: 'kyK2', w: 6.5, d: 12, h: 6.8, cell: 180 },   // zushi-nikai, lanterne et banc
  kyK3: { src: './d_b_kyo.js', scene: 'kyK3', w: 6.5, d: 12, h: 10, cell: 180 },    // maison de thé à balcon
  kyK4: { src: './d_b_kyo.js', scene: 'kyK4', w: 6.5, d: 12, h: 10, cell: 180 },    // machiya d'angle, 2 étages
  kyK4b: { src: './d_b_kyo.js', scene: 'kyK4b', w: 6.5, d: 12, h: 6.8, cell: 180 }, // machiya d'angle, étage bas
  // Cracovie : kamienice sans toit (largeur 9 m, profondeur 10 m ; hauteur d'égout 10 / 13,2 / 16,4 m pour 2 / 3 / 4 étages)
  kA2: { src: './d_b_kra.js', scene: 'kA2', w: 9, d: 10, h: 10.0, cell: 180 },   // baroque pastel à attique, 2 étages
  kA3: { src: './d_b_kra.js', scene: 'kA3', w: 9, d: 10, h: 13.2, cell: 180 },   // baroque pastel à attique, 3 étages
  kA4: { src: './d_b_kra.js', scene: 'kA4', w: 9, d: 10, h: 16.4, cell: 180 },   // baroque pastel à attique, 4 étages
  kB2: { src: './d_b_kra.js', scene: 'kB2', w: 9, d: 10, h: 10.0, cell: 180 },   // brique vieillie à pignon à redans, 2 étages
  kB3: { src: './d_b_kra.js', scene: 'kB3', w: 9, d: 10, h: 13.2, cell: 180 },   // brique vieillie à pignon à redans, 3 étages
  kB4: { src: './d_b_kra.js', scene: 'kB4', w: 9, d: 10, h: 16.4, cell: 180 },   // brique vieillie à pignon à redans, 4 étages
  kC2: { src: './d_b_kra.js', scene: 'kC2', w: 9, d: 10, h: 10.0, cell: 180 },   // à pilastres et arcades, 2 étages
  kC3: { src: './d_b_kra.js', scene: 'kC3', w: 9, d: 10, h: 13.2, cell: 180 },   // à pilastres et arcades, 3 étages
  kC4: { src: './d_b_kra.js', scene: 'kC4', w: 9, d: 10, h: 16.4, cell: 180 },   // à pilastres et arcades, 4 étages
  // Vauréal : immeubles modernes sans toit (largeur 10 m, profondeur 10 m ; hauteur d'égout 6,4 / 9,4 / 12,4 m pour 1 / 2 / 3 étages)
  vA1: { src: './d_b_vau.js', scene: 'vA1', w: 10, d: 10, h: 6.4, cell: 180 },   // béton clair à balcons filants, 1 étage
  vA2: { src: './d_b_vau.js', scene: 'vA2', w: 10, d: 10, h: 9.4, cell: 180 },   // béton clair à balcons filants, 2 étages
  vA3: { src: './d_b_vau.js', scene: 'vA3', w: 10, d: 10, h: 12.4, cell: 180 },   // béton clair à balcons filants, 3 étages
  vB1: { src: './d_b_vau.js', scene: 'vB1', w: 10, d: 10, h: 6.4, cell: 180 },   // brique et béton à loggias, 1 étage
  vB2: { src: './d_b_vau.js', scene: 'vB2', w: 10, d: 10, h: 9.4, cell: 180 },   // brique et béton à loggias, 2 étages
  vB3: { src: './d_b_vau.js', scene: 'vB3', w: 10, d: 10, h: 12.4, cell: 180 },   // brique et béton à loggias, 3 étages
  vC1: { src: './d_b_vau.js', scene: 'vC1', w: 10, d: 10, h: 6.4, cell: 180 },   // enduit blanc et bardage bois, 1 étage
  vC2: { src: './d_b_vau.js', scene: 'vC2', w: 10, d: 10, h: 9.4, cell: 180 },   // enduit blanc et bardage bois, 2 étages
  vC3: { src: './d_b_vau.js', scene: 'vC3', w: 10, d: 10, h: 12.4, cell: 180 },   // enduit blanc et bardage bois, 3 étages
  // Adria : modules de façade portuaire par travée (2,65 m) et par étage (rez-de-chaussée 4,4 m, étages 3,7 m)
  aV: { src: './d_b_adr.js', scene: 'aV', w: 2.65, d: .6, h: 3.7, ombre: 0 },   // fenêtre à volets persiennés
  aB: { src: './d_b_adr.js', scene: 'aB', w: 2.65, d: .6, h: 3.7, ombre: 0 },   // porte-fenêtre sur balcon filant
  aP: { src: './d_b_adr.js', scene: 'aP', w: 2.65, d: .6, h: 4.4, ombre: 0 },   // arcade de boutique en pierre
  aD: { src: './d_b_adr.js', scene: 'aD', w: 2.65, d: .6, h: 4.4, ombre: 0 },   // porte d'immeuble
  aS: { src: './d_b_adr.js', scene: 'aS', w: 2.65, d: .6, h: 4.4, ombre: 0 },   // store de toile rayée
  aC: { src: './d_b_adr.js', scene: 'aC', w: 2.65, d: .6, h: 1, ombre: 0 },     // corniche à modillons
  aQ: { src: './d_b_adr.js', scene: 'aQ', w: .75, d: .6, h: 3.7, ombre: 0 },    // chaînage d'angle
  // villes comtoises : deux façades par famille, sans toit (largeur 9 m, profondeur 10 m ; hauteur d'égout 6,4 à 15,4 m)
  B1_1: { src: './d_b_alpB.js', scene: 'B1_1', w: 9, d: 10, h: 6.4, cell: 180 },   // Besançon, pierre bleutée, type 1, 1 étage
  B1_2: { src: './d_b_alpB.js', scene: 'B1_2', w: 9, d: 10, h: 9.4, cell: 180 },   // Besançon, pierre bleutée, type 1, 2 étages
  B1_3: { src: './d_b_alpB.js', scene: 'B1_3', w: 9, d: 10, h: 12.4, cell: 180 },   // Besançon, pierre bleutée, type 1, 3 étages
  B1_4: { src: './d_b_alpB.js', scene: 'B1_4', w: 9, d: 10, h: 15.4, cell: 180 },   // Besançon, pierre bleutée, type 1, 4 étages
  B2_1: { src: './d_b_alpB.js', scene: 'B2_1', w: 9, d: 10, h: 6.4, cell: 180 },   // Besançon, pierre bleutée, type 2, 1 étage
  B2_2: { src: './d_b_alpB.js', scene: 'B2_2', w: 9, d: 10, h: 9.4, cell: 180 },   // Besançon, pierre bleutée, type 2, 2 étages
  B2_3: { src: './d_b_alpB.js', scene: 'B2_3', w: 9, d: 10, h: 12.4, cell: 180 },   // Besançon, pierre bleutée, type 2, 3 étages
  B2_4: { src: './d_b_alpB.js', scene: 'B2_4', w: 9, d: 10, h: 15.4, cell: 180 },   // Besançon, pierre bleutée, type 2, 4 étages
  R1_1: { src: './d_b_alpR.js', scene: 'R1_1', w: 9, d: 10, h: 6.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 1, 1 étage
  R1_2: { src: './d_b_alpR.js', scene: 'R1_2', w: 9, d: 10, h: 9.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 1, 2 étages
  R1_3: { src: './d_b_alpR.js', scene: 'R1_3', w: 9, d: 10, h: 12.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 1, 3 étages
  R1_4: { src: './d_b_alpR.js', scene: 'R1_4', w: 9, d: 10, h: 15.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 1, 4 étages
  R2_1: { src: './d_b_alpR.js', scene: 'R2_1', w: 9, d: 10, h: 6.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 2, 1 étage
  R2_2: { src: './d_b_alpR.js', scene: 'R2_2', w: 9, d: 10, h: 9.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 2, 2 étages
  R2_3: { src: './d_b_alpR.js', scene: 'R2_3', w: 9, d: 10, h: 12.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 2, 3 étages
  R2_4: { src: './d_b_alpR.js', scene: 'R2_4', w: 9, d: 10, h: 15.4, cell: 180 },   // Belfort et Montbéliard, grès rose, type 2, 4 étages
  W1_1: { src: './d_b_alpW.js', scene: 'W1_1', w: 9, d: 10, h: 6.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 1, 1 étage
  W1_2: { src: './d_b_alpW.js', scene: 'W1_2', w: 9, d: 10, h: 9.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 1, 2 étages
  W1_3: { src: './d_b_alpW.js', scene: 'W1_3', w: 9, d: 10, h: 12.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 1, 3 étages
  W1_4: { src: './d_b_alpW.js', scene: 'W1_4', w: 9, d: 10, h: 15.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 1, 4 étages
  W2_1: { src: './d_b_alpW.js', scene: 'W2_1', w: 9, d: 10, h: 6.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 2, 1 étage
  W2_2: { src: './d_b_alpW.js', scene: 'W2_2', w: 9, d: 10, h: 9.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 2, 2 étages
  W2_3: { src: './d_b_alpW.js', scene: 'W2_3', w: 9, d: 10, h: 12.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 2, 3 étages
  W2_4: { src: './d_b_alpW.js', scene: 'W2_4', w: 9, d: 10, h: 15.4, cell: 180 },   // Ornans, Morteau, Mouthier, fermes comtoises, type 2, 4 étages
  BN_1: { src: './d_b_alpB.js', scene: 'BN_1', w: 4.5, d: 10, h: 6.4, cell: 180 },   // Besançon, maison étroite, 1 étage
  BN_2: { src: './d_b_alpB.js', scene: 'BN_2', w: 4.5, d: 10, h: 9.4, cell: 180 },   // Besançon, maison étroite, 2 étages
  BN_3: { src: './d_b_alpB.js', scene: 'BN_3', w: 4.5, d: 10, h: 12.4, cell: 180 },   // Besançon, maison étroite, 3 étages
  BN_4: { src: './d_b_alpB.js', scene: 'BN_4', w: 4.5, d: 10, h: 15.4, cell: 180 },   // Besançon, maison étroite, 4 étages
  RN_1: { src: './d_b_alpR.js', scene: 'RN_1', w: 4.5, d: 10, h: 6.4, cell: 180 },   // Belfort et Montbéliard, maison étroite, 1 étage
  RN_2: { src: './d_b_alpR.js', scene: 'RN_2', w: 4.5, d: 10, h: 9.4, cell: 180 },   // Belfort et Montbéliard, maison étroite, 2 étages
  RN_3: { src: './d_b_alpR.js', scene: 'RN_3', w: 4.5, d: 10, h: 12.4, cell: 180 },   // Belfort et Montbéliard, maison étroite, 3 étages
  RN_4: { src: './d_b_alpR.js', scene: 'RN_4', w: 4.5, d: 10, h: 15.4, cell: 180 },   // Belfort et Montbéliard, maison étroite, 4 étages
  WN_1: { src: './d_b_alpW.js', scene: 'WN_1', w: 4.5, d: 10, h: 6.4, cell: 180 },   // Ornans, Morteau, Mouthier, maison étroite, 1 étage
  WN_2: { src: './d_b_alpW.js', scene: 'WN_2', w: 4.5, d: 10, h: 9.4, cell: 180 },   // Ornans, Morteau, Mouthier, maison étroite, 2 étages
  WN_3: { src: './d_b_alpW.js', scene: 'WN_3', w: 4.5, d: 10, h: 12.4, cell: 180 },   // Ornans, Morteau, Mouthier, maison étroite, 3 étages
  WN_4: { src: './d_b_alpW.js', scene: 'WN_4', w: 4.5, d: 10, h: 15.4, cell: 180 },   // Ornans, Morteau, Mouthier, maison étroite, 4 étages
  // Alger et Tunis (chaux, moucharabiehs, arcades basses) et Valparaíso (tôle ondulée et planches peintes), sans toit (largeur 8 m, profondeur 10 m)
  M1_2: { src: './d_b_magM.js', scene: 'M1_2', w: 8, d: 10, h: 10.0, cell: 180 },   // immeuble d'Alger blanchi à arcades basses, 2 étages
  M1_3: { src: './d_b_magM.js', scene: 'M1_3', w: 8, d: 10, h: 13.2, cell: 180 },   // immeuble d'Alger blanchi à arcades basses, 3 étages
  M1_4: { src: './d_b_magM.js', scene: 'M1_4', w: 8, d: 10, h: 16.4, cell: 180 },   // immeuble d'Alger blanchi à arcades basses, 4 étages
  M1_5: { src: './d_b_magM.js', scene: 'M1_5', w: 8, d: 10, h: 19.6, cell: 180 },   // immeuble d'Alger blanchi à arcades basses, 5 étages
  M1_6: { src: './d_b_magM.js', scene: 'M1_6', w: 8, d: 10, h: 22.8, cell: 180 },   // immeuble d'Alger blanchi à arcades basses, 6 étages
  M2_2: { src: './d_b_magM.js', scene: 'M2_2', w: 8, d: 10, h: 10.0, cell: 180 },   // maison de Tunis à moucharabieh, 2 étages
  M2_3: { src: './d_b_magM.js', scene: 'M2_3', w: 8, d: 10, h: 13.2, cell: 180 },   // maison de Tunis à moucharabieh, 3 étages
  M2_4: { src: './d_b_magM.js', scene: 'M2_4', w: 8, d: 10, h: 16.4, cell: 180 },   // maison de Tunis à moucharabieh, 4 étages
  M2_5: { src: './d_b_magM.js', scene: 'M2_5', w: 8, d: 10, h: 19.6, cell: 180 },   // maison de Tunis à moucharabieh, 5 étages
  M2_6: { src: './d_b_magM.js', scene: 'M2_6', w: 8, d: 10, h: 22.8, cell: 180 },   // maison de Tunis à moucharabieh, 6 étages
  V1_1: { src: './d_b_magV.js', scene: 'V1_1', w: 8, d: 10, h: 6.8, cell: 180 },   // Valparaíso, tôle ondulée et mirador, 1 étage
  V1_2: { src: './d_b_magV.js', scene: 'V1_2', w: 8, d: 10, h: 10.0, cell: 180 },   // Valparaíso, tôle ondulée et mirador, 2 étages
  V1_3: { src: './d_b_magV.js', scene: 'V1_3', w: 8, d: 10, h: 13.2, cell: 180 },   // Valparaíso, tôle ondulée et mirador, 3 étages
  V2_1: { src: './d_b_magV.js', scene: 'V2_1', w: 8, d: 10, h: 6.8, cell: 180 },   // Valparaíso, planches peintes et balcon, 1 étage
  V2_2: { src: './d_b_magV.js', scene: 'V2_2', w: 8, d: 10, h: 10.0, cell: 180 },   // Valparaíso, planches peintes et balcon, 2 étages
  V2_3: { src: './d_b_magV.js', scene: 'V2_3', w: 8, d: 10, h: 13.2, cell: 180 },   // Valparaíso, planches peintes et balcon, 3 étages
  // New York : modules de façade par travée et par étage (empilés sur les façades côté rue), découpés par cellules de 130 m pour que les instances hors champ ne soient pas dessinées
  nyL: { src: './d_b_nyc.js', scene: 'nyL', w: 3, d: .6, h: 3.2, cell: 130, ombre: 0 },   // pierre calcaire claire
  nyB: { src: './d_b_nyc.js', scene: 'nyB', w: 3, d: .6, h: 3.2, cell: 130, ombre: 0 },   // brique rouge, linteaux de pierre
  nyW: { src: './d_b_nyc.js', scene: 'nyW', w: 3, d: .6, h: 3.2, cell: 130, ombre: 0 },   // brownstone
  nyG: { src: './d_b_nyc.js', scene: 'nyG', w: 3, d: .6, h: 3.2, cell: 130, ombre: 0 },   // mur-rideau de verre sombre
  nyS: { src: './d_b_nyc.js', scene: 'nyS', w: 3, d: .6, h: 3.6, cell: 130, ombre: 0 },   // rez-de-chaussée commercial
  nyA: { src: './d_b_nyc.js', scene: 'nyA', w: 3, d: .6, h: 3.6, cell: 130, ombre: 0 },   // auvent
  nyF: { src: './d_b_nyc.js', scene: 'nyF', w: 3, d: .6, h: 3.2, cell: 130, ombre: 0 },   // escalier de secours
  nyC: { src: './d_b_nyc.js', scene: 'nyC', w: 3, d: .6, h: 1.1, cell: 130, ombre: 0 },   // corniche de pierre
  nyK: { src: './d_b_nyc.js', scene: 'nyK', w: 3, d: .6, h: 1.2, cell: 130, ombre: 0 },   // couronnement de tour de verre
  iM1: { src: './d_b_iABC.js', scene: 0, w: 10, d: 8.6, h: 10, cell: 180 },       // Castelrosso : maison à arcades, 2 étages
  iM2: { src: './d_b_iABC.js', scene: 1, w: 10, d: 8.6, h: 13.2, cell: 180 },     // palazzo à bossage, étage noble à balcon filant
  iM3: { src: './d_b_iABC.js', scene: 2, w: 10, d: 8.6, h: 16.4, cell: 180 },     // immeuble haut à arcades et balcons de pierre
  iM4: { src: './d_b_iABC.js', scene: 3, w: 10, d: 8.6, h: 13.2, cell: 180 },     // immeuble d'angle : façades complètes sur deux rues, balcon d'angle
  iM5: { src: './d_b_iABC.js', scene: 4, w: 6.5, d: 8.6, h: 13.2, cell: 180 },    // maison étroite à loggia sous le toit
  iM6: { src: './d_b_iABC.js', scene: 5, w: 10, d: 8.6, h: 13.2, cell: 180 },     // façade de brique rouge à encadrements de pierre
  iM7: { src: './d_b_iABC.js', scene: 6, w: 10, d: 8.6, h: 10, cell: 180 },       // brique rouge, 2 étages
  iM8: { src: './d_b_iABC.js', scene: 7, w: 10, d: 8.6, h: 16.4, cell: 180 },     // immeuble d'angle, 4 étages
};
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


// les matières unies (fer, zinc, verre, métaux sans texture) d'une scène sont fusionnées en une seule géométrie à couleurs de sommets :
// un appel de dessin au lieu de trois par type d'immeuble
const UNIE = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .3, envMapIntensity: .4, name: 'unie' });
// vitres : au lieu d'aplats noirs, un gris-bleu sombre nuancé (plus clair vers le haut), lisse, qui reflète le ciel de la carte
// (environnement déjà calculé), avec un montant intérieur discret tous les ~1,15 m et une traverse en rez-de-chaussée
UNIE.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aVit; varying float vVit; varying vec3 vWPv; varying vec3 vWNv;')
    .replace('#include <project_vertex>', `#include <project_vertex>
    vVit = aVit; vec4 vw = vec4(transformed, 1.); vec3 vn = objectNormal;
    #ifdef USE_INSTANCING
    vw = instanceMatrix * vw; vn = mat3(instanceMatrix) * vn;
    #endif
    vWPv = (modelMatrix * vw).xyz; vWNv = normalize(mat3(modelMatrix) * vn);`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vVit; varying vec3 vWPv; varying vec3 vWNv;')
    .replace('#include <color_fragment>', `#include <color_fragment>
    if (vVit > .5) { float al = abs(vWNv.x) > abs(vWNv.z) ? vWPv.z : vWPv.x, hy = vWPv.y;
      vec3 vg = mix(vec3(.034, .04, .05), vec3(.085, .1, .122), smoothstep(.2, 3.2, fract(hy / 3.05 + .02) * 3.05));
      float mu = 1. - smoothstep(.014, .024, abs(fract(al / 1.15) - .5) * 1.15); mu = max(mu, (hy < 3.6 ? 1. - smoothstep(.02, .035, abs(hy - 2.45)) : 0.));
      diffuseColor.rgb = mix(vg, vec3(.018, .018, .02), mu * .85); }`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .1, vVit);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0., vVit);')
    .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= mix(1., 2.4, vVit);\n#endif');
};
function fusionneUnies(sc) {
  sc.updateMatrixWorld(true); const L = [];
  sc.traverse(o => { if (o.isMesh && !o.material.map && !/brut|enduit/i.test(o.material.name || '')) L.push(o); });
  if (L.length < 2) return;
  const gs = L.map(o => { const g = o.geometry.clone().applyMatrix4(o.matrixWorld), n = g.attributes.position.count, c = new Float32Array(n * 3), col = o.material.color;
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aVit', new THREE.BufferAttribute(new Float32Array(n).fill(/verre|glass/i.test(o.material.name || '') ? 1 : 0), 1)); return g.index ? g.toNonIndexed() : g; });
  const m = new THREE.Mesh(mergeGeometries(gs), UNIE); m.name = 'unie';
  for (const o of L) o.parent.remove(o); sc.add(m); sc.updateMatrixWorld(true);
}

// paquets lointains masqués : au-delà de ~230 m le brouillard les efface de toute façon, autant ne pas les dessiner
const LOINS = [], _c = new THREE.Vector3();
window.__glbCull = cam => { for (const im of LOINS) { const b = im.boundingSphere; if (!im.parent) continue; _c.copy(b.center); im.visible = cam.position.distanceTo(_c) - b.radius < 230; } };

// teinte franche pour les enduits pastel (Cracovie) : la couleur reste lisible au lieu de tirer vers le blanc
function teinteVive(t) { const c = new THREE.Color(t ?? 0xffffff), m = Math.max(c.r, c.g, c.b, .001); return c.multiplyScalar(1 / m).lerp(new THREE.Color(1, 1, 1), .3); }

function charge(src) {
  return cache[src] ||= import(src).then(mod => new Promise((ok, ko) => {
    const t = atob(mod.default), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i);
    const cib = window.createImageBitmap; window.createImageBitmap = undefined; // images décodées par TextureLoader : le décodage ImageBitmap restait parfois bloqué en parallèle d'autres chargements
    try { new GLTFLoader().parse(a.buffer, '', gl => { const vus = new Set(); for (const sc of gl.scenes) sc.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) if (!vus.has(m)) { vus.add(m); gardeFous(m); } }); for (const sc of gl.scenes) fusionneUnies(sc); ok(gl.scenes); }, ko); } finally { window.createImageBitmap = cib; }
  }));
}

// matrice de pose d'un immeuble : échelle sur l'emprise et la corniche, façade principale (+Z du modèle) côté rue
function pose(e, M) {
  const along = e.face === 'e' || e.face === 'w', L = along ? e.z1 - e.z0 : e.x1 - e.x0, P = along ? e.x1 - e.x0 : e.z1 - e.z0;
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[e.face] ?? 0);
  return new THREE.Matrix4().compose(new THREE.Vector3((e.x0 + e.x1) / 2, e.y || 0, (e.z0 + e.z1) / 2), q, new THREE.Vector3(L / M.w, e.h / M.h, P / M.d));
}

// teinte d'enduit propre à chaque immeuble, tirée de la couleur prévue par le plan (douce : la texture est déjà rosée)
function teinte(t) { if (t == null) return new THREE.Color(1, 1, 1); const c = new THREE.Color(t), m = Math.max(c.r, c.g, c.b) || 1; return c.multiplyScalar(1 / m).lerp(new THREE.Color(1, .95, .84), .65); } // teinte adoucie et réchauffée : compense l'enduit rosé, plus de mauve-brun à l'ombre

// place les modèles d'une ville dans son groupe ; liste = [{ k, x0, x1, z0, z1, h, face, tint }]
export async function poseModeles(group, liste) {
  const parType = {}; for (const e of liste) if (MODELES[e.k]) (parType[e.k] ||= []).push(e);
  for (const [k, L] of Object.entries(parType)) {
    const M = MODELES[k];
    try {
      const scs = await charge(M.src), sc = typeof M.scene === 'string' ? scs.find(x => x.name === M.scene) : scs[M.scene]; sc.updateMatrixWorld(true);
      const paquets = {}; for (const e of L) (paquets[M.cell ? Math.floor((e.x0 + e.x1) / 2 / M.cell) + ',' + Math.floor((e.z0 + e.z1) / 2 / M.cell) : 0] ||= []).push(e);
      const tm = new THREE.Matrix4(), poses = new Map(L.map(e => [e, pose(e, M)]));
      sc.traverse(o => {
        if (!o.isMesh) return;
        const tris = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
        /* découpage par cellules seulement pour les maillages lourds (pierre, ferronnerie) : les maillages légers restent en un seul appel de dessin */
        const groupes = M.cell && tris * L.length > 40000 ? Object.values(paquets) : [L];
        for (const P of groupes) {
          const nm = o.material.name || '', im = new THREE.InstancedMesh(o.geometry, o.material, P.length), teint = /enduit/i.test(nm), brut = /brut/i.test(nm);
          P.forEach((e, i) => { im.setMatrixAt(i, tm.multiplyMatrices(poses.get(e), o.matrixWorld)); if (teint) im.setColorAt(i, /pastel/i.test(nm) ? teinteVive(e.tint) : teinte(e.tint)); else if (brut) im.setColorAt(i, new THREE.Color(e.c2 ?? 0xffffff)); });
          im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
          im.castShadow = M.ombre !== 0 && /enduit|tuile/i.test(nm); /* seuls les murs et le toit portent ombre : les détails n'alourdissent pas la passe d'ombre */
          im.receiveShadow = true; im.computeBoundingSphere(); im.userData.glb = k; group.add(im); if (groupes.length > 1) LOINS.push(im);
        }
      });
    } catch (err) { console.error('[kitglb] modèle', k, err); }
  }
}
