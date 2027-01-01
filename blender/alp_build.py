# Villes comtoises (Besançon, Belfort/Montbéliard, Ornans/Morteau/Mouthier) : deux façades par famille, en 1 à 4 étages
# (Blender, textures CC0 Poly Haven retravaillées ici). FAM = B (pierre bleutée), R (grès rose, façades bourgeoises), W (bois, fermes comtoises).
# Blender : X = largeur sur rue (9 m), Y = profondeur (10 m, façade vers -Y, devient +Z en glTF), Z = hauteur.
# Pas de toit dans le modèle : le toit du jeu (praticable, à la bonne pente) reste en place.
import bpy, bmesh, os, math

FAM = os.environ.get('FAM', 'B'); TEX = '/home/claude/alp/tex/'; OUT = os.environ.get('OUT', f'/home/claude/alp/alp{FAM}.glb')
W, D, G, F = 9., 10., 3.4, 3.
FY = -D / 2

bpy.ops.wm.read_factory_settings(use_empty=True)

def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple((v / 12.92) if v <= .04045 else (((v + .055) / 1.055) ** 2.4) for v in c)

def mat(name, col=None, tex=None, nor=None, rough=.9):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + tex); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif col: b.inputs['Base Color'].default_value = (*col, 1)
    if nor:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + nor); t.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

MATS = {
    'enduit': mat('enduit', tex=FAM + '_enduit_c.jpg', nor=FAM + '_enduit_n.jpg', rough=.95),   # teinte de l'immeuble par instance
    'pierre': mat('pierre', tex=FAM + '_pierre_c.jpg', nor=FAM + '_pierre_n.jpg', rough=.9),
    'bois': mat('bardage', tex='W_bois_c.jpg', rough=.85),
    'volet': mat('volet_brut', tex='volet_c.jpg', rough=.8),                                   # couleur par instance
    'verre': mat('verre', col=srgb(0x2a3038), rough=.3),
    'fer': mat('metal_fer', col=srgb(0x222224), rough=.6),
    'porte': mat('porte_bois', col=srgb(0x4a3020), rough=.8),
}
REP = {'enduit': 3., 'pierre': 2., 'bois': 1.5, 'volet': .8}

def uvize(bm, rep):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for l in f.loops:
            co = l.vert.co
            if not rep: l[uv].uv = (0, 0); continue
            if abs(n.z) > .7: l[uv].uv = (co.x / rep, co.y / rep)
            elif abs(n.x) > .7: l[uv].uv = (co.y / rep, co.z / rep)
            else: l[uv].uv = (co.x / rep, co.z / rep)

DIRS = {'back': (1, 1), 'front': (1, -1), 'right': (0, 1), 'left': (0, -1), 'top': (2, 1), 'bottom': (2, -1)}

class Mod:
    def __init__(s, name): s.name = name; s.parts = {k: [] for k in MATS}
    def box(s, m, sx, sy, sz, x, y, z, drop=('back', 'bottom')):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(x, y, z + sz / 2), verts=bm.verts); bm.normal_update()
        kill = [f for f in bm.faces if any(f.normal[a] * sg > .9 for a, sg in (DIRS[d] for d in drop))]
        bmesh.ops.delete(bm, geom=kill, context='FACES'); s.parts[m].append(bm)
    def poly(s, m, pts):
        bm = bmesh.new(); vs = [bm.verts.new(p) for p in pts]; bm.faces.new(vs); bm.normal_update(); bm.faces.ensure_lookup_table(); s.parts[m].append(bm); return bm
    def qf(s, m, x0, x1, z0, z1, y):    # plan tourné vers la rue
        return s.poly(m, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)])
    def qb(s, m, x0, x1, z0, z1, y):    # plan tourné vers l'arrière
        return s.poly(m, [(x0, y, z0), (x0, y, z1), (x1, y, z1), (x1, y, z0)])
    def qs(s, m, sx, y0, y1, z0, z1, x=None):
        x = sx * (W / 2 + .02) if x is None else x; p = [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)]
        return s.poly(m, p if sx > 0 else p[::-1])
    def arc(s, m, cx, z0, r, t, y, seg=6, dep=.14):
        """archivolte de pierre en saillie (seg voussoirs)"""
        for i in range(seg):
            a0, a1 = math.pi * i / seg, math.pi * (i + 1) / seg
            q = [(cx + r * math.cos(a0), z0 + r * math.sin(a0)), (cx + (r + t) * math.cos(a0), z0 + (r + t) * math.sin(a0)),
                 (cx + (r + t) * math.cos(a1), z0 + (r + t) * math.sin(a1)), (cx + r * math.cos(a1), z0 + r * math.sin(a1))]
            s.poly(m, [(p[0], y - dep, p[1]) for p in q])
            bm = s.poly(m, [(q[1][0], y - dep, q[1][1]), (q[2][0], y - dep, q[2][1]), (q[2][0], y, q[2][1]), (q[1][0], y, q[1][1])])
            c = bm.faces[0].calc_center_median()
            if bm.faces[0].normal.x * (c.x - cx) + bm.faces[0].normal.z * (c.z - z0) < 0: bm.faces[0].normal_flip()
    def fin(s, coll):
        objs = []
        for k, L in s.parts.items():
            if not L: continue
            me = bpy.data.meshes.new(s.name + '_' + k); bm = bmesh.new()
            for b in L:
                t = bpy.data.meshes.new('t'); b.to_mesh(t); bm.from_mesh(t); bpy.data.meshes.remove(t)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); uvize(bm, REP.get(k)); bmesh.ops.triangulate(bm, faces=bm.faces); bm.to_mesh(me)
            o = bpy.data.objects.new(s.name + '_' + k, me); o.data.materials.append(MATS[k]); coll.objects.link(o); objs.append(o)
        return objs

# ---------- éléments ----------
def corps(m, h, mur):
    m.box(mur, W, D, h, 0, 0, 0, drop=('bottom', 'top'))
    m.box('pierre', W + .04, D + .04, .5, 0, 0, 0, drop=('bottom', 'top'))

def fenetre(m, x, z, ww=1.1, wh=1.75, volets=False, cadre=True, balconnet=False):
    m.qf('verre', x - ww / 2, x + ww / 2, z, z + wh, FY - .01)
    m.qf('fer', x - .025, x + .025, z, z + wh, FY - .015)
    if cadre:
        m.qf('pierre', x - ww / 2 - .15, x - ww / 2, z - .04, z + wh + .04, FY - .02); m.qf('pierre', x + ww / 2, x + ww / 2 + .15, z - .04, z + wh + .04, FY - .02)
        m.box('pierre', ww + .4, .12, .12, x, FY - .06, z - .13, drop=('back',)); m.box('pierre', ww + .3, .08, .18, x, FY - .04, z + wh + .02, drop=('back', 'bottom'))
    if volets:
        for sx in (-1, 1): m.qf('volet', min(x + sx * (ww / 2 + .18), x + sx * (ww / 2 + .74)), max(x + sx * (ww / 2 + .18), x + sx * (ww / 2 + .74)), z, z + wh, FY - .04)
    if balconnet:
        m.box('pierre', ww + .5, .45, .1, x, FY - .22, z - .02, drop=('back',))
        m.qf('fer', x - ww / 2 - .2, x + ww / 2 + .2, z + .85, z + .9, FY - .43)
        for i in range(5): xx = x - ww / 2 - .15 + i * (ww + .3) / 4; m.qf('fer', xx - .015, xx + .015, z + .06, z + .88, FY - .43)

def arriere_flancs(m, h, nf, volets=False):
    yb = -FY + .02
    for k in range(nf):
        z = G + k * F + .65
        for x in (-W / 3, 0, W / 3): m.qb('verre', x - .5, x + .5, z, z + 1.55, yb)
        for sx in (-1, 1):
            for yy in (-D / 4, D / 4): m.qs('verre', sx, yy - .5, yy + .5, z, z + 1.5)
    m.qb('porte', -.6, .6, .1, 2.3, yb)

def cordon(m, z, mat='pierre', ov=.12):
    m.box(mat, W + .1, ov, .16, 0, FY - ov / 2, z, drop=('back',))

def corniche(m, h, mat='pierre'):
    m.box(mat, W + .2, .3, .2, 0, FY - .15, h - .42, drop=('back',)); m.box(mat, W + .3, .5, .18, 0, FY - .25, h - .22, drop=('back',))

def vitrines(m, n=2):
    for x in ((-W / 4 - .4, W / 4 + .4) if n == 2 else (0,)):
        m.qf('verre', x - 1.2, x + 1.2, .6, 2.6, FY - .01); m.qf('porte', x - 1.2, x + 1.2, .5, .6, FY - .015)
        m.box('pierre', 2.7, .1, .16, x, FY - .05, 2.62, drop=('back',))

def porte(m, x, w=1.2, h0=2.4, arc=False):
    m.qf('porte', x - w / 2, x + w / 2, 0, h0, FY - .01)
    for sx in (-1, 1): m.box('pierre', .22, .14, h0, x + sx * (w / 2 + .11), FY - .07, 0, drop=('back', 'bottom'))
    m.box('pierre', w + .5, .16, .3, x, FY - .08, h0, drop=('back',))

# ---------- Besançon : pierre bleutée de Chailluz ----------
def B1(nf):   # immeuble de la Boucle : façade entière en pierre bleutée, rez-de-chaussée à arcades, balconnets en fonte au 1er, corniche
    m = Mod(f'B1_{nf}'); h = G + nf * F
    corps(m, h, 'pierre')
    for x in (-W / 3, 0, W / 3):
        m.qf('verre', x - .9, x + .9, .5, 2.3, FY - .01); m.arc('pierre', x, 2.3, .9, .22, FY, seg=6, dep=.12)
        pts = [(x + .9 * math.cos(math.pi * i / 6), FY - .01, 2.3 + .9 * math.sin(math.pi * i / 6)) for i in range(7)]; m.poly('verre', pts)
    cordon(m, G - .15)
    for k in range(nf):
        for x in (-W / 3, 0, W / 3): fenetre(m, x, G + k * F + .55, ww=1.15, wh=1.95, balconnet=(k == 0))
        if k: cordon(m, G + k * F + .2, ov=.08)
    corniche(m, h); arriere_flancs(m, h, nf); return m

def B2(nf):   # immeuble enduit clair à encadrements, chaînages et soubassement en pierre bleutée, volets gris
    m = Mod(f'B2_{nf}'); h = G + nf * F
    corps(m, h, 'enduit'); vitrines(m, 1); porte(m, -W / 2 + 1.3); porte(m, W / 2 - 1.3, w=1.0)
    for sx in (-1, 1):
        z = .5
        while z < h - .6: m.box('pierre', .5, .08, .45, sx * (W / 2 - .25), FY - .04, z, drop=('back',)); z += .9
    cordon(m, G - .15)
    for k in range(nf):
        for x in (-W / 4 - .3, W / 4 + .3): fenetre(m, x, G + k * F + .6, ww=1.1, wh=1.8, volets=True)
    corniche(m, h); arriere_flancs(m, h, nf); return m

# ---------- Belfort / Montbéliard : grès rose, façades bourgeoises strictes ----------
def R1(nf):   # immeuble en grès rose : bossage au rez-de-chaussée, fenêtres régulières à frontons plats, corniche forte
    m = Mod(f'R1_{nf}'); h = G + nf * F
    corps(m, h, 'pierre')
    for z in (.9, 1.8, 2.7): m.box('pierre', W + .04, .06, .06, 0, FY - .03, z, drop=('back',))   # refends du bossage
    porte(m, 0, w=1.4, h0=2.6)
    for x in (-W / 3, W / 3): m.qf('verre', x - .8, x + .8, .8, 2.6, FY - .01)
    cordon(m, G - .15, ov=.16)
    for k in range(nf):
        for x in (-W / 3, 0, W / 3):
            fenetre(m, x, G + k * F + .6, ww=1.05, wh=1.85)
            m.box('pierre', 1.6, .16, .12, x, FY - .08, G + k * F + 2.6, drop=('back',))
    corniche(m, h); m.box('pierre', W + .4, .62, .16, 0, FY - .31, h - .06, drop=('back',)); arriere_flancs(m, h, nf); return m

def R2(nf):   # façade bourgeoise ocre : encadrements et chaînages de grès rose, balcon central en fer forgé, volets verts
    m = Mod(f'R2_{nf}'); h = G + nf * F
    corps(m, h, 'enduit'); vitrines(m, 2); porte(m, 0, w=1.2)
    for sx in (-1, 1): m.box('pierre', .45, .08, h - .5, sx * (W / 2 - .22), FY - .04, .5, drop=('back', 'bottom'))
    cordon(m, G - .15)
    for k in range(nf):
        for i, x in enumerate((-W / 3, 0, W / 3)): fenetre(m, x, G + k * F + .6, ww=1.05, wh=1.85, volets=True, balconnet=(k == 0 and i == 1))
    corniche(m, h); arriere_flancs(m, h, nf); return m

# ---------- Ornans / Morteau / Mouthier : bois, fermes comtoises, enduits chauds ----------
def W1(nf):   # ferme comtoise : rez-de-chaussée en enduit chaud et pierre, grande porte de grange cintrée, étages en bardage de planches
    m = Mod(f'W1_{nf}'); h = G + nf * F
    corps(m, h, 'enduit')
    m.qf('porte', -W / 2 + .8, -W / 2 + 3.8, 0, 2.6, FY - .01)
    pts = [(-W / 2 + 2.3 + 1.5 * math.cos(math.pi * i / 6), FY - .01, 2.6 + 1.5 * math.sin(math.pi * i / 6) * .55) for i in range(7)]; m.poly('porte', pts)
    m.arc('pierre', -W / 2 + 2.3, 2.6, 1.5, .25, FY, seg=6, dep=.12)
    fenetre(m, 1.4, .9, ww=.9, wh=1.2, volets=True); porte(m, W / 2 - 1.2, w=1.0, h0=2.2)
    if nf >= 1:
        m.qf('bois', -W / 2 - .02, W / 2 + .02, G - .1, h, FY - .05)       # bardage sur les étages
        for sx in (-1, 1): m.qs('bois', sx, -D / 2, D / 2, G - .1, h, x=sx * (W / 2 + .05))
        for k in range(nf):
            for x in (-W / 4, W / 4): fenetre(m, x, G + k * F + .7, ww=.9, wh=1.3, volets=True, cadre=False)
        if nf >= 2:   # galerie de bois (tuyé ouvert) au dernier étage
            z = G + (nf - 1) * F + .05
            m.box('porte', W - .4, .9, .1, 0, FY - .5, z, drop=('back',)); m.qf('porte', -W / 2 + .2, W / 2 - .2, z + .85, z + .95, FY - .93)
            for i in range(9): xx = -W / 2 + .3 + i * (W - .6) / 8; m.qf('porte', xx - .04, xx + .04, z + .1, z + .9, FY - .93)
    arriere_flancs(m, h, nf); return m

def W2(nf):   # maison de bourg à enduit chaud : volets de bois brun, balcon de bois, pignon habillé de planches au dernier niveau
    m = Mod(f'W2_{nf}'); h = G + nf * F
    corps(m, h, 'enduit'); vitrines(m, 1); porte(m, -W / 2 + 1.2, w=1.0); porte(m, W / 2 - 1.2, w=1.0)
    for sx in (-1, 1): m.box('pierre', .4, .08, h - .5, sx * (W / 2 - .2), FY - .04, .5, drop=('back', 'bottom'))
    for k in range(nf):
        for x in (-W / 3, 0, W / 3): fenetre(m, x, G + k * F + .65, ww=1.0, wh=1.6, volets=True)
    if nf >= 2:
        z = G + .05; m.box('porte', W * .5, .85, .1, 0, FY - .45, z, drop=('back',))
        m.qf('porte', -W * .25, W * .25, z + .85, z + .95, FY - .88)
        for i in range(7): xx = -W * .25 + .1 + i * (W * .5 - .2) / 6; m.qf('porte', xx - .04, xx + .04, z + .1, z + .9, FY - .88)
    m.qf('bois', -W / 2, W / 2, h - 1.0, h, FY - .05)
    arriere_flancs(m, h, nf); return m

# ---------- maison étroite (parcelles de 4 à 5 m des rues principales), une par famille ----------
def N(nf):
    global W
    W0 = W; W = 4.5
    m = Mod(f'{FAM}N_{nf}'); h = G + nf * F; mur = 'pierre' if FAM == 'B' else 'enduit'
    corps(m, h, mur); porte(m, -W / 2 + .9, w=.9, h0=2.3)
    m.qf('verre', .0, W / 2 - .35, .6, 2.6, FY - .01); m.box('pierre', W / 2 - .1, .1, .16, W / 4 - .17, FY - .05, 2.62, drop=('back',))
    cordon(m, G - .15)
    for sx in (-1, 1): m.box('pierre', .32, .08, h - .5, sx * (W / 2 - .16), FY - .04, .5, drop=('back', 'bottom'))
    for k in range(nf):
        for x in (-W / 4, W / 4): fenetre(m, x, G + k * F + .6, ww=.95, wh=1.75, volets=(FAM != 'B'), balconnet=(FAM == 'B' and k == 0))
    if FAM == 'W' and nf >= 2: m.qf('bois', -W / 2 - .02, W / 2 + .02, G + (nf - 1) * F - .05, h, FY - .05)
    corniche(m, h)
    yb = -FY + .02
    for k in range(nf):
        z = G + k * F + .65; m.qb('verre', -.5, .5, z, z + 1.55, yb)
    W = W0; return m

FNS = {'B': (B1, B2, N), 'R': (R1, R2, N), 'W': (W1, W2, N)}[FAM]
scene0 = bpy.context.scene; tot = 0; first = True
for fn in FNS:
    for nf in (1, 2, 3, 4):
        m = fn(nf); sc = scene0 if first else bpy.data.scenes.new(m.name); sc.name = m.name; first = False
        objs = m.fin(sc.collection); t = sum(len(o.data.polygons) for o in objs); tot += t; print('MOD', m.name, t)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=False, export_apply=True, export_yup=True, export_image_format='JPEG')
print('EXPORT', OUT, os.path.getsize(OUT), 'TRI', tot)
