// Castelrosso : ville toscane inventée, dans l'esprit de Sienne. Plan généré une fois pour toutes (graine fixe) :
// le Campo au centre avec le palais communal et sa tour, le dôme rayé sur sa place, des ruelles étroites,
// des maisons-tours à la San Gimignano, l'enceinte et sa porte au sud.
const seeded = s => () => { s = Math.imul(s ^ s >>> 15, 2246822507) + 0x9e3779b9 | 0; const t = Math.imul(s ^ s >>> 13, 3266489909); return ((t ^ t >>> 16) >>> 0) / 4294967296; };

export function castelrosso() {
  const R = seeded(1260), L = 172, houses = [];
  // espaces laissés libres : le Campo et le palais, la place du dôme, la place de la porte, la loggia
  const RES = [[-46, 46, -36, 52], [-142, -62, -128, -32], [-14, 14, 150, 176], [70, 112, -96, -64]];
  const free = (x0, x1, z0, z1) => !RES.some(([a, b, c, d]) => x0 < b && x1 > a && z0 < d && z1 > c);
  const clip = (x0, x1, z0, z1) => { for (const [a, b, c, d] of RES) { if (!(x0 < b && x1 > a && z0 < d && z1 > c)) continue; // rogne le bloc du côté où il déborde le moins
      const o = [[b - x0, 'x0', b], [x1 - a, 'x1', a], [d - z0, 'z0', d], [z1 - c, 'z1', c]].sort((p, q) => p[0] - q[0])[0]; if (o[1] === 'x0') x0 = o[2] + 4; else if (o[1] === 'x1') x1 = o[2] - 4; else if (o[1] === 'z0') z0 = o[2] + 4; else z1 = o[2] - 4; }
    return [x0, x1, z0, z1]; };
  // un îlot : deux rangées de maisons dos à dos, chacune tournée vers sa rue ; les maisons du bout donnent aussi sur la rue transversale
  const ilot = (x0, x1, z0, z1) => { [x0, x1, z0, z1] = clip(x0, x1, z0, z1); const W = x1 - x0, D = z1 - z0; if (W < 7 || D < 7 || !free(x0, x1, z0, z1)) return;
    const along = W >= D, len = along ? W : D, dep = along ? D : W, rows = dep > 15 ? 2 : 1;
    for (let r = 0; r < rows; r++) { let u = 0; while (u < len - .5) { let w = Math.min(len - u, 6 + R() * 7); if (len - u - w < 5) w = len - u; const first = u === 0, last = u + w >= len - .5;
        let f = along ? (rows === 1 ? 'ns' : r ? 's' : 'n') : (rows === 1 ? 'ew' : r ? 'e' : 'w'); if (first) f += along ? 'w' : 'n'; if (last) f += along ? 'e' : 's';
        const a = along ? [x0 + u, x0 + u + w, z0 + (rows === 2 ? r * dep / 2 : 0), z0 + (rows === 2 ? (r + 1) * dep / 2 : dep)] : [x0 + (rows === 2 ? r * dep / 2 : 0), x0 + (rows === 2 ? (r + 1) * dep / 2 : dep), z0 + u, z0 + u + w];
        const tour = w < 9 && R() < .07 ? 7 + (R() * 4 | 0) : 0; houses.push([+a[0].toFixed(1), +a[1].toFixed(1), +a[2].toFixed(1), +a[3].toFixed(1), f, tour]); u += w; } } };
  // découpe récursive : les premières coupes donnent les rues principales, les suivantes les ruelles
  const cut = (x0, x1, z0, z1, d) => { const W = x1 - x0, D = z1 - z0; if (W < 34 && D < 34 || d > 7) { ilot(x0, x1, z0, z1); return; }
    const gap = d < 2 ? 8 : d < 4 ? 5.5 : 4.2, t = .38 + R() * .24;
    if (W > D) { const m = x0 + W * t; cut(x0, m - gap / 2, z0, z1, d + 1); cut(m + gap / 2, x1, z0, z1, d + 1); } else { const m = z0 + D * t; cut(x0, x1, z0, m - gap / 2, d + 1); cut(x0, x1, m + gap / 2, z1, d + 1); } };
  // deux grands axes qui mènent au Campo : la via di Città (nord-sud) et le Banchi (est-ouest)
  const q = 6; cut(-L, -q, -L, -q, 1); cut(q, L, -L, -q, 1); cut(-L, -q, q, L, 1); cut(q, L, q, L, 1);
  return {
    lim: [-L - 8, L + 8, -L - 8, L + 8], houses, water: [], lm: { campo: [0, 0], duomo: [-102, -80], porta: [0, 172] },
    pts: { start: [0, 158], hold: [0, -6], reach: [-102, -34],
      rush: [[0, -20, 'le Campo'], [-102, -36, 'le pied du grand escalier du dôme'], [91, -80, 'la loggia des marchands']],
      crates: [[-30, -24], [24, -26], [-96, -36], [88, -78], [0, 140]], boss: [[-150, 150], [150, 150], [150, -150], [-150, -150]], ride: [],
      med: [[-34, 20], [34, 20], [-112, -36], [92, -70], [6, 120]], node: [[0, -8], [-102, -36], [91, -80]] }
  };
}
