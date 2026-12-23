// Arène en ligne : chacun pour soi ou deux équipes, par la même présence partagée que la coopération.
// Chaque joueur annonce les dégâts qu'il inflige à chacun (cumulés) ; la cible les retire de sa propre santé
// et annonce par qui elle a été éliminée. Les points d'un joueur sont la somme de ces annonces.
import * as THREE from 'three';
export const STAGE = 98, R_MAX = 58, GOAL = 15, TIME = 480, CTF_T = 300, CTF_CAP = 3, CTF_ROUNDS = 3;
const TEAM = ['Verts', 'Bleus'], TCOL = [0x2fbf4a, 0x2f6fe0];
const num = v => Number.isFinite(+v) ? +v : 0;
export function createPvp(ctx) {
  const N = ctx.net, P = { on: false, F: null, B: null, sc: [0, 0], rw: [0, 0], rd: 1, pause: 0, mode: 'dm', map: 'town', mid: 0, t: TIME, h: {}, by: {}, seen: {}, pts: {}, feed: [], out: 0, killer: '', rows: [], safe: 0, over: false };
  const name = p => String(p?.presence?.name || 'Joueur').slice(0, 24), me = () => N.myPeer() || 'moi';
  const mates = () => N.peers.filter(p => !p.isMe && (N.guest ? p.peer === N.host || (p.presence?.role === 'guest' && p.presence?.host === N.host) : p.presence?.role === 'guest' && p.presence?.host === me()));
  const vsOf = p => { const v = p.presence?.vs; return v && typeof v === 'object' && v.id === P.mid ? v : null; };
  P.center = () => { const L = ctx.lim(); return [(L[0] + L[1]) / 2, (L[2] + L[3]) / 2]; };
  // l'arène couvre presque toute la ville (au lieu d'un cercle de 58 m)
  P.R = () => { const L = ctx.lim(); return Math.max(R_MAX, Math.min(170, (L[1] - L[0]) / 2 - 6, (L[3] - L[2]) / 2 - 6)); };
  const teamed = () => P.mode === 'tdm' || P.mode === 'ctf';
  // équipe : tirée de l'ordre des identifiants, donc la même pour tout le monde
  P.team = id => !teamed() ? null : [me(), ...mates().map(p => p.peer)].sort().indexOf(id) % 2;
  P.isFoe = id => !teamed() || P.team(id) !== P.team(me());
  P.begin = () => { P.on = true; P.over = false; P.out = 0; P.h = {}; P.by = {}; P.seen = {}; P.pts = {}; P.feed = []; P.safe = 2.5; if (!N.guest) { P.mid = 1 + (Date.now() % 1e8); P.t = P.mode === 'ctf' ? CTF_T : TIME; } if (P.mode === 'ctf') ctfBegin(); else flagsShow(false); P.spawn(); ctx.box().hidden = false; };
  // ---------- mode drapeau : deux bases au bout de la ville, trois manches de cinq minutes ----------
  const nearFree = (x, z) => { for (let r = 0; r < 30; r += 1.5) for (let a = 0; a < 6.28; a += .5) { const X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; if (ctx.free(X, Z) && !ctx.indoor(X, Z)) return [X, Z]; } return [x, z]; };
  function ctfBegin() { const L = ctx.lim(), [cx, cz] = P.center(), R = P.R() * .56, long = (L[3] - L[2]) > (L[1] - L[0]);
    P.B = long ? [nearFree(cx, cz - R), nearFree(cx, cz + R)] : [nearFree(cx - R, cz), nearFree(cx + R, cz)];
    if (!N.guest) { P.sc = [0, 0]; P.rw = [0, 0]; P.rd = 1; P.pause = 0; P.F = P.B.map(([x, z]) => ({ s: 0, x, z, by: null, dt: 0 })); } flagsShow(true); }
  let flagO = null; function flagsShow(on) { if (!ctx.scene) return; if (!flagO) { flagO = [0, 1].map(t => { const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.6, 8), new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: .6 })); pole.position.y = 1.8; g.add(pole); const cl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .95), new THREE.MeshStandardMaterial({ color: TCOL[t], emissive: TCOL[t], emissiveIntensity: .35, side: THREE.DoubleSide })); cl.position.set(.78, 3.1, 0); g.add(cl); const lt = new THREE.PointLight(TCOL[t], 6, 9); lt.position.y = 2.6; g.add(lt); ctx.scene.add(g); const ring = new THREE.Mesh(new THREE.RingGeometry(2.6, 3.1, 40), new THREE.MeshBasicMaterial({ color: TCOL[t], transparent: true, opacity: .55 })); ring.rotation.x = -Math.PI / 2; ring.position.y = .05; ctx.scene.add(ring); return { g, cl, ring }; }); } for (const q of flagO) { q.g.visible = on; q.ring.visible = on; } }
  function flagsDraw(t) { if (!flagO || !P.F || !P.B) return; for (let i = 0; i < 2; i++) { const f = P.F[i], q = flagO[i]; q.g.position.set(f.x, f.s === 1 ? .9 : 0, f.z); q.cl.rotation.y = Math.sin(t * 3 + i) * .3; q.ring.position.set(P.B[i][0], .05, P.B[i][1]); } }
  const players = () => { const G = ctx.G(), l = [{ id: me(), x: G.p.x, z: G.p.z, ok: !(P.out > 0) && !G.down }]; for (const p of mates()) { const m = p.presence?.me, r = N.remotes.get(p.peer); if (!Array.isArray(m)) continue; l.push({ id: p.peer, x: num(m[0]), z: num(m[2]), ok: !(r?.s?.down) && !(r?.s?.dead) }); } return l; };
  function ctfHost(dt) { if (!P.F) return; if (P.pause > 0) { if ((P.pause -= dt) <= 0) { P.F = P.B.map(([x, z]) => ({ s: 0, x, z, by: null, dt: 0 })); P.sc = [0, 0]; P.t = CTF_T; P.spawn(); } return; }
    const pl = players(), nm = id => id === me() ? 'Vous' : name(N.peers.find(p => p.peer === id));
    for (let t = 0; t < 2; t++) { const f = P.F[t];
      if (f.s === 1) { const q = pl.find(q => q.id === f.by); if (!q || !q.ok) { f.s = 2; f.dt = 20; f.by = null; P.say(TEAM[t], 'drapeau tombé'); } else { f.x = q.x; f.z = q.z; const own = P.team(q.id); if (Math.hypot(q.x - P.B[own][0], q.z - P.B[own][1]) < 3.2 && P.F[own].s === 0) { P.sc[own]++; P.say(nm(q.id), `capture pour les ${TEAM[own]}`); f.s = 0; f.by = null; [f.x, f.z] = P.B[t]; } } continue; }
      if (f.s === 2 && (f.dt -= dt) <= 0) { f.s = 0; [f.x, f.z] = P.B[t]; P.say(TEAM[t], 'drapeau revenu'); continue; }
      for (const q of pl) { if (!q.ok || Math.hypot(q.x - f.x, q.z - f.z) > 2.3) continue; const tq = P.team(q.id); if (tq !== t) { f.s = 1; f.by = q.id; P.say(nm(q.id), `prend le drapeau des ${TEAM[t]}`); break; } if (f.s === 2) { f.s = 0; [f.x, f.z] = P.B[t]; P.say(nm(q.id), 'ramène son drapeau'); break; } } }
    if (P.t <= 0 || Math.max(...P.sc) >= CTF_CAP) { const w = P.sc[0] === P.sc[1] ? -1 : P.sc[0] > P.sc[1] ? 0 : 1; if (w >= 0) P.rw[w]++; P.say(w < 0 ? 'Manche nulle' : `Manche aux ${TEAM[w]}`, `${P.sc[0]} à ${P.sc[1]}`);
      if (Math.max(...P.rw) >= 2 || P.rd >= CTF_ROUNDS) { P.over = true; ctx.finish(P.result().win); return; } P.rd++; P.pause = 4; } }
  P.stop = () => { flagsShow(false); P.on = false; ctx.box().hidden = true; $out.hidden = true; for (const r of N.remotes.values()) tint(r.s, null); };
  P.spot = (away = 24) => { const [cx, cz] = P.center(), O = N.others(); let best = [cx, cz], bd = -1; for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * (P.R() - 8), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, L = ctx.lim(); if (x < L[0] + 2 || x > L[1] - 2 || z < L[2] + 2 || z > L[3] - 2 || !ctx.free(x, z) || ctx.indoor(x, z)) continue; let d = 60; for (const s of O) d = Math.min(d, Math.hypot(s.p.x - x, s.p.z - z)); for (const f of ctx.foes()) if (!f.dead) d = Math.min(d, Math.hypot(f.p.x - x, f.p.z - z) * 1.3); if (d > bd) { bd = d; best = [x, z]; } if (d > away + 14) break; } return best; };
  P.spawn = () => { const G = ctx.G(), [cx, cz] = P.center(); let [x, z] = P.spot(); if (P.mode === 'ctf' && P.B) { const b = P.B[P.team(me()) || 0]; [x, z] = nearFree(b[0] + (Math.random() - .5) * 14, b[1] + (Math.random() - .5) * 14); } G.p.x = x; G.p.z = z; G.p.y = 0; G.vx = G.vy = G.vz = 0; G.yaw = Math.atan2(-(cx - x), -(cz - z)); G.pit = 0; G.hp = 100; G.down = false; P.out = 0; P.safe = 2; ctx.refill(); };
  // ---------- ce que les autres reçoivent ----------
  P.extra = () => { if (!P.on) return { vs: null }; const v = { id: P.mid, h: P.h, by: P.by }; if (!N.guest) { v.m = P.mode; v.l = Math.max(0, Math.round(P.t)); if (P.mode === 'ctf' && P.F) { v.f = P.F.map(f => [f.s, Math.round(f.x * 10) / 10, Math.round(f.z * 10) / 10, f.by]); v.sc = P.sc; v.rw = P.rw; v.rd = P.rd; v.pz = P.pause > 0 ? 1 : 0; } } return { vs: v }; };
  P.hit = (s, dm) => { const id = s.peer; if (!id || !P.isFoe(id) || s.down || dm <= 0) return false; P.h[id] = Math.round(((P.h[id] || 0) + dm * .62) * 10) / 10; s.flinch = 1; return true; };
  P.targets = () => { if (!P.on) return []; const l = []; for (const [id, r] of N.remotes) { r.s.peer = id; if (!r.s.down && P.isFoe(id)) l.push(r.s); } return l; };
  P.die = (from) => { const G = ctx.G(); if (P.out > 0 || P.over) return; const k = from || 'x'; P.by[k] = (P.by[k] || 0) + 1; P.out = 3.5; G.hp = 0; G.down = true; P.killer = from ? name(N.peers.find(p => p.peer === from)) : ''; P.say(P.killer || 'Milice', 'vous'); ctx.inp().fire = false; };
  P.say = (a, b) => { P.feed.push([a, b, 5]); if (P.feed.length > 4) P.feed.shift(); };
  const kills = id => { let n = 0; if (id !== me()) n += num(P.by[id]); for (const p of mates()) if (p.peer !== id) n += num(vsOf(p)?.by?.[id]); return P.pts[id] = Math.max(P.pts[id] || 0, n); };
  const deaths = id => { const b = id === me() ? P.by : vsOf(mates().find(p => p.peer === id) || {})?.by; return b ? Object.values(b).reduce((a, v) => a + num(v), 0) : 0; };
  P.score = () => { P.rows = [{ id: me(), n: ctx.name() + ' (vous)', me: 1 }, ...mates().map(p => ({ id: p.peer, n: name(p) }))].map(r => ({ ...r, k: kills(r.id), d: deaths(r.id), t: P.team(r.id) })).sort((a, b) => b.k - a.k || a.d - b.d); return P.rows; };
  const total = t => P.rows.filter(r => r.t === t).reduce((a, r) => a + r.k, 0);
  P.result = () => { const r = P.score(); if (P.mode === 'ctf') { const t = P.team(me()) || 0, a = P.rw[t], b = P.rw[1 - t]; return { win: a > b, t: a === b ? 'Égalité' : a > b ? `Les ${TEAM[t]} gagnent` : `Les ${TEAM[1 - t]} gagnent`, p: `Manches : ${a} à ${b}`, r }; } if (P.mode === 'tdm') { const a = total(P.team(me())), b = total(1 - P.team(me())); return { win: a > b, t: a === b ? 'Égalité' : a > b ? 'Votre équipe gagne' : 'L’équipe adverse gagne', p: `${a} à ${b}`, r }; } const tie = r[1] && r[1].k === r[0].k && r[1].d === r[0].d; return { win: !!r[0].me && !tie, t: tie ? 'Égalité' : r[0].me ? 'Victoire' : `${r[0].n} gagne`, p: `Premier à ${GOAL} éliminations, ou le meilleur après huit minutes.`, r }; };
  // teinte des adversaires et des équipiers, pour les distinguer au premier regard
  const tints = {}; function tint(s, k) { if (s.tk === k) return; s.tk = k; s.r.traverse(n => { if (!n.isMesh || !n.visible) return; n.m0 ||= n.material; const ar = Array.isArray(n.m0), kk = k + (ar ? s.troupe : ''); if (!k) { n.material = n.m0; return; } if (!tints[kk]) { const f = m => { m = m.clone(); m.color.set(k === 'foe' ? 0xff9a80 : 0x9fe4ff); m.emissive.set(k === 'foe' ? 0x3a0a04 : 0x04222e); return m; }; tints[kk] = ar ? n.m0.map(f) : f(n.m0); } n.material = tints[kk]; }); }
  const $out = document.createElement('div'); $out.id = 'vsout'; $out.hidden = true; $out.innerHTML = '<b></b><span></span>'; document.body.append($out);
  let uiT = 0; const last = {};
  P.tick = (dt) => {
    if (!P.on) return; const G = ctx.G(), id = me();
    if (N.guest) { const H = N.peers.find(p => p.peer === N.host)?.presence?.vs; if (H && typeof H === 'object' && H.id) { if (H.id !== P.mid) { P.mid = H.id; P.mode = H.m === 'tdm' || H.m === 'ctf' ? H.m : 'dm'; P.begin(); } P.t = num(H.l); P.lost = 0; if (P.mode === 'ctf' && Array.isArray(H.f)) { P.F = H.f.map(([s2, x, z, by]) => ({ s: num(s2), x: num(x), z: num(z), by })); P.sc = H.sc || [0, 0]; P.rw = H.rw || [0, 0]; if (num(H.rd) !== P.rd) { P.rd = num(H.rd); P.spawn(); } } } else if ((P.lost = (P.lost || 0) + dt) > 8 && !P.over) { P.over = true; ctx.finish(false); return; } } else if (!(P.mode === 'ctf' && P.pause > 0)) P.t -= dt;
    P.safe = Math.max(0, P.safe - dt);
    for (const p of mates()) { const v = vsOf(p); if (!v) continue; const L = P.seen[p.peer] ||= { h: num(v.h?.[id]), by: { ...(v.by || {}) } }; const tot = num(v.h?.[id]), dm = Math.min(150, tot - L.h); L.h = tot;
      if (dm > 0 && !P.out && !P.safe && P.isFoe(p.peer)) { const s = N.remotes.get(p.peer)?.s; ctx.hurt(dm, s || { p: G.p }, p.peer); }
      for (const [k, n] of Object.entries(v.by || {})) { const c = num(n) - num(L.by[k]); if (c > 0) { L.by[k] = num(n); const s = N.remotes.get(p.peer)?.s; if (s) ctx.boomFx(s.p.x, s.p.y + 1, s.p.z); if (k === id) { ctx.killed(name(p)); P.say('Vous', name(p)); } else if (k !== p.peer) P.say(k === 'x' ? 'Milice' : name(N.peers.find(q => q.peer === k)), name(p)); } } }
    for (const [k, r] of N.remotes) { r.s.peer = k; tint(r.s, P.isFoe(k) ? 'foe' : 'ami'); }
    // limite de l'arène
    const [cx, cz] = P.center(), dx = G.p.x - cx, dz = G.p.z - cz, D = Math.hypot(dx, dz), RR = P.R(); if (D > RR) { G.p.x = cx + dx / D * RR; G.p.z = cz + dz / D * RR; } if (P.mode === 'ctf') { if (!N.guest && !P.over) ctfHost(dt); flagsDraw(performance.now() / 1000); }
    if (P.out > 0) { P.out -= dt; if (P.out <= 0) P.spawn(); }
    if (!N.guest && !P.over) { // l'hôte peuple l'arène de quelques miliciens tant qu'il y a moins de trois joueurs, et siffle la fin
      const n = 1 + mates().length, alive = ctx.foes().filter(f => !f.dead).length; if (n < 3 && alive < (n === 1 ? 5 : 3) && (P.kt = (P.kt || 3) - dt) <= 0) { P.kt = 5; ctx.khar(...P.spot(20)); }
      P.score(); const top = P.mode === 'tdm' ? Math.max(total(0), total(1)) : P.rows[0].k; if (P.mode !== 'ctf' && (P.t <= 0 || top >= GOAL * (P.mode === 'tdm' ? 1.6 : 1))) { P.over = true; ctx.finish(P.result().win); return; } }
    P.feed = P.feed.filter(f => (f[2] -= dt) > 0); if ((uiT -= dt) > 0) return; uiT = .2; ui();
  };
  function ui() {
    const b = ctx.box(), rows = P.score(), s = Math.max(0, Math.ceil(P.t)); b.textContent = ''; const line = (a, c, k) => { const e = document.createElement('div'); e.className = k || ''; const x = document.createElement('span'), y = document.createElement('b'); x.textContent = a; y.textContent = c; e.append(x, y); b.append(e); };
    line(P.mode === 'ctf' ? `Drapeau · manche ${P.rd}/${CTF_ROUNDS}` : P.mode === 'tdm' ? 'Équipes' : 'Chacun pour soi', `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`, 'h'); if (P.mode === 'ctf') { const t = P.team(me()) || 0; line(`Vous : ${TEAM[t]}`, `${P.sc[t]} – ${P.sc[1 - t]}`, 'ami'); line('Manches gagnées', `${P.rw[t]} – ${P.rw[1 - t]}`, 'h'); const mine = P.F?.find(f => f.s === 1 && f.by === me()); if (mine) line('Vous portez le drapeau ! Rentrez à votre base', '', 'me'); else if (P.F?.[t]?.s === 1) line('Votre drapeau est pris !', '', 'foe'); else if (P.F?.[t]?.s === 2) line('Votre drapeau est tombé : allez le ramasser', '', 'foe'); } if (P.mode === 'tdm') { const t = P.team(me()); line('Votre équipe', total(t), 'ami'); line('Adversaires', total(1 - t), 'foe'); }
    for (const r of rows.slice(0, 6)) line(r.n, `${r.k} / ${r.d}`, r.me ? 'me' : P.isFoe(r.id) ? 'foe' : 'ami'); if (rows.length < 2) line('En attente d’adversaires…', '', 'w'); for (const [x, y] of P.feed) line(`${x} › ${y}`, '', 'f');
    $out.hidden = !(P.out > 0); if (P.out > 0) { $out.children[0].textContent = P.killer ? `Éliminé par ${P.killer}` : 'Éliminé'; $out.children[1].textContent = `Retour dans ${Math.ceil(P.out)} s`; }
  }
  // l'invité resté sur l'écran de fin rejoint la revanche dès que l'hôte relance
  setInterval(() => { if (!N.guest || !ctx.ended()) return; const H = N.peers.find(p => p.peer === N.host)?.presence; if (H && H.st === STAGE && !H.end && H.vs?.id && H.vs.id !== P.mid) ctx.rejoin(H); }, 500);
  return P;
}
