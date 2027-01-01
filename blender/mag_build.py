# Alger et Tunis (FAM=M) : façades blanchies à la chaux ; Valparaíso (FAM=V) : maisons de tôle ondulée et de bois peints.
# Blender, textures CC0 Poly Haven retravaillées ici ou faites ici (lattes, tôle, clins).
# Blender : X = largeur sur rue (8 m), Y = profondeur (10 m, façade vers -Y, devient +Z en glTF), Z = hauteur.
# Pas de toit dans le modèle : le toit du jeu (praticable, à la bonne pente) reste en place .
import bpy, bmesh, os, math

FAM = os.environ.get('FAM', 'M'); TEX = '/home/claude/mag/tex/'; OUT = os.environ.get('OUT', f'/home/claude/mag/mag{FAM}.glb')
W, D, G, F = 8., 10., 3.6, 3.2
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
    'enduit': mat('enduit_chaux', tex='chaux_c.jpg', nor='chaux_n.jpg', rough=.95),           # chaux, teinte de l'immeuble par instance
    'tole': mat('enduit_tole_pastel', tex='tole_c.jpg', nor='tole_n.jpg', rough=.7),           # tôle ondulée peinte, couleur par instance
    'clins': mat('enduit_clins_pastel', tex='clins_c.jpg', rough=.85),                         # planches peintes, couleur par instance
    'pierre': mat('pierre', tex='pierre_c.jpg', nor='pierre_n.jpg', rough=.9),
    'bois': mat('bois_brut', tex='lattes_c.jpg', rough=.8),                                    # volets, portes, moucharabiehs : bleu ou vert par instance
    'blanc': mat('boiserie_blanche', col=srgb(0xe8e6e0), rough=.7),
    'verre': mat('verre', col=srgb(0x283038), rough=.3),
    'fer': mat('metal_fer', col=srgb(0x202022), rough=.6),
}
REP = {'enduit': 3., 'tole': 2., 'clins': 2., 'pierre': 2., 'bois': .9}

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
def corps(m, h, mur, socle='pierre', hs=.5):
    m.box(mur, W, D, h, 0, 0, 0, drop=('bottom', 'top'))
    if socle: m.box(socle, W + .04, D + .04, hs, 0, 0, 0, drop=('bottom', 'top'))

def arriere_flancs(m, h, nf, cadre=None):
    yb = -FY + .02
    for k in range(nf):
        z = G + k * F + .7
        for x in (-W / 4, W / 4): m.qb('verre', x - .45, x + .45, z, z + 1.4, yb)
        for sx in (-1, 1): m.qs('verre', sx, -.45, .45, z, z + 1.4)
    m.qb('bois', -.55, .55, .1, 2.2, yb)

def volets(m, x, z, ww, wh, y=FY - .04):
    for sx in (-1, 1): m.qf('bois', min(x + sx * (ww / 2 + .05), x + sx * (ww / 2 + .55)), max(x + sx * (ww / 2 + .05), x + sx * (ww / 2 + .55)), z, z + wh, y)

def fen(m, x, z, ww=1.0, wh=1.9, cadre='pierre', vol=True, grille=False):
    m.qf('verre', x - ww / 2, x + ww / 2, z, z + wh, FY - .01)
    m.qf('fer', x - .02, x + .02, z, z + wh, FY - .015)
    if cadre:
        m.box(cadre, ww + .3, .1, .1, x, FY - .05, z - .1, drop=('back',)); m.box(cadre, ww + .24, .08, .14, x, FY - .04, z + wh, drop=('back', 'bottom'))
    if vol: volets(m, x, z, ww, wh)
    if grille:
        for i in range(5): xx = x - ww / 2 + .1 + i * (ww - .2) / 4; m.qf('fer', xx - .015, xx + .015, z, z + wh, FY - .06)
        m.qf('fer', x - ww / 2, x + ww / 2, z + wh * .5 - .02, z + wh * .5 + .02, FY - .06)

def balcon_filant(m, z, prof=.7):
    m.box('pierre', W - .2, prof, .12, 0, FY - prof / 2, z - .02, drop=('back',))
    y = FY - prof + .03
    m.qf('fer', -W / 2 + .1, W / 2 - .1, z + .9, z + .95, y); m.qf('fer', -W / 2 + .1, W / 2 - .1, z + .1, z + .14, y)
    for i in range(11): xx = -W / 2 + .2 + i * (W - .4) / 10; m.qf('fer', xx - .015, xx + .015, z + .1, z + .93, y)

def arcades_basses(m, n=3, r=.95, hp=1.7):
    """arcades basses du rez-de-chaussée : piliers trapus, archivoltes de pierre, boutiques dans l'ombre"""
    step = W / n
    for i in range(n):
        x = -W / 2 + step * (i + .5)
        m.qf('verre', x - r, x + r, .45, hp, FY - .01); m.qf('fer', x - r, x + r, 0, .45, FY - .012)
        pts = [(x + r * math.cos(math.pi * k / 6), FY - .01, hp + r * math.sin(math.pi * k / 6)) for k in range(7)]; m.poly('verre', pts)
        m.arc('pierre', x, hp, r, .22, FY, seg=6, dep=.14)
    for i in range(n + 1):
        x = -W / 2 + step * i; m.box('pierre', .34, .16, hp, x, FY - .08, 0, drop=('back', 'bottom'))

def porte_arc_outrepasse(m, x, w=1.3, h0=2.2):
    """porte cloutée sous arc outrepassé (en fer à cheval), encadrement de pierre"""
    r = w / 2
    m.qf('bois', x - r, x + r, 0, h0, FY - .01)
    pts = [(x + r * 1.08 * math.cos(a), FY - .01, h0 + r * 1.08 * math.sin(a)) for a in [-.35 + (math.pi + .7) * k / 8 for k in range(9)]]
    m.poly('bois', pts)
    for k in range(8):
        a0 = -.35 + (math.pi + .7) * k / 8; a1 = -.35 + (math.pi + .7) * (k + 1) / 8; R0, R1 = r * 1.08, r * 1.08 + .24
        q = [(x + R0 * math.cos(a0), h0 + R0 * math.sin(a0)), (x + R1 * math.cos(a0), h0 + R1 * math.sin(a0)), (x + R1 * math.cos(a1), h0 + R1 * math.sin(a1)), (x + R0 * math.cos(a1), h0 + R0 * math.sin(a1))]
        m.poly('pierre', [(p[0], FY - .1, p[1]) for p in q])
    for sx in (-1, 1): m.box('pierre', .24, .12, h0 - .15, x + sx * (r + .12), FY - .06, 0, drop=('back', 'bottom'))
    for i in range(3):
        for j in range(4): m.box('fer', .06, .04, .06, x - r * .6 + i * r * .6, FY - .03, .4 + j * .45, drop=('back',))   # clous

def moucharabieh(m, x, z, w=1.9, hh=1.9, prof=.6):
    """moucharabieh (kushk) : caisson de bois ajouré en encorbellement, petit toit"""
    y0 = FY - prof
    m.qf('bois', x - w / 2, x + w / 2, z, z + hh, y0)
    for sx in (-1, 1): m.qs('bois', sx, y0, FY, z, z + hh, x=x + sx * w / 2)
    m.box('bois', w + .1, prof + .05, .12, x, FY - prof / 2, z - .12, drop=('back',))
    m.box('blanc', w + .3, prof + .2, .1, x, FY - prof / 2 - .05, z + hh, drop=('back',))
    for k in range(3): m.box('pierre', .14, prof - .05, .18, x - w / 2 + .3 + k * (w - .6) / 2, FY - prof / 2, z - .32, drop=('back', 'top'))   # corbeaux

# ---------- Alger et Tunis ----------
def M1(nf):   # immeuble d'Alger blanchi : arcades basses, portes-fenêtres à volets bleus ou verts, balcons filants en fer, corniche
    m = Mod(f'M1_{nf}'); h = G + nf * F
    corps(m, h, 'enduit'); arcades_basses(m, 3)
    m.box('pierre', W + .1, .14, .16, 0, FY - .07, G - .15, drop=('back',))
    for k in range(nf):
        z = G + k * F
        for x in (-W / 3, 0, W / 3): fen(m, x, z + .2, ww=.95, wh=2.4, cadre='blanc')
        if k == 0 or k == nf - 1: balcon_filant(m, z + .2)
    m.box('blanc', W + .2, .35, .25, 0, FY - .17, h - .35, drop=('back',))
    arriere_flancs(m, h, nf); return m

def M2(nf):   # maison de Tunis : mur de chaux presque aveugle, porte cloutée sous arc outrepassé, moucharabieh, fenêtres grillagées
    m = Mod(f'M2_{nf}'); h = G + nf * F
    corps(m, h, 'enduit', hs=.9)
    porte_arc_outrepasse(m, -W / 4); fen(m, W / 4 + .3, 1.1, ww=.8, wh=1.2, cadre='pierre', vol=False, grille=True)
    for k in range(nf):
        z = G + k * F
        if k == 0: moucharabieh(m, W / 6, z + .6)
        else:
            for x in (-W / 4, W / 4): fen(m, x, z + .7, ww=.8, wh=1.4, cadre='pierre', vol=(k % 2 == 1), grille=(k % 2 == 0))
    m.box('blanc', W + .06, .12, .3, 0, FY - .06, h - .3, drop=('back',))
    arriere_flancs(m, h, nf); return m

# ---------- Valparaíso ----------
def V1(nf):   # maison de tôle ondulée peinte sur palier de pierre, fenêtres à guillotine blanches, bow-window (mirador) en tôle
    m = Mod(f'V1_{nf}'); h = G + nf * F
    corps(m, h, 'tole', socle='pierre', hs=1.0)
    m.qf('bois', -W / 2 + .8, -W / 2 + 2.0, 1.0, 3.2, FY - .01); fen(m, W / 4, 1.5, ww=1.2, wh=1.6, cadre='blanc', vol=False)
    for k in range(nf):
        z = G + k * F
        if k == 0 and nf >= 2:
            y0 = FY - .7; m.qf('tole', -1.4, 1.4, z + .1, z + F - .1, y0)
            for sx in (-1, 1): m.qs('tole', sx, y0, FY, z + .1, z + F - .1, x=sx * 1.4)
            for x in (-.7, .7): m.qf('verre', x - .5, x + .5, z + .8, z + 2.5, y0 - .01); m.qf('blanc', x - .58, x + .58, z + .7, z + .8, y0 - .02)
            m.box('blanc', 3.0, .9, .12, 0, FY - .4, z + F - .1, drop=('back',))
        else:
            for x in (-W / 3, W / 3) if k else (-W / 3, 0, W / 3): fen(m, x, z + .6, ww=.9, wh=1.8, cadre='blanc', vol=False)
    m.box('blanc', W + .1, .25, .2, 0, FY - .12, h - .25, drop=('back',))
    arriere_flancs(m, h, nf); return m

def V2(nf):   # maison de planches peintes : balcon de bois blanc, hautes fenêtres encadrées, escalier d'accès sur le palier
    m = Mod(f'V2_{nf}'); h = G + nf * F
    corps(m, h, 'clins', socle='pierre', hs=.8)
    m.qf('bois', W / 4 - .55, W / 4 + .55, .8, 3.0, FY - .01)
    for i in range(4): m.box('pierre', 1.4, .35, .2, W / 4, FY - .2 - .35 * (3 - i), .2 * i, drop=('back',))   # marches vers la porte
    fen(m, -W / 4, 1.2, ww=1.4, wh=1.8, cadre='blanc', vol=False)
    for k in range(nf):
        z = G + k * F
        for x in (-W / 3, 0, W / 3): fen(m, x, z + .3, ww=.85, wh=2.2, cadre='blanc', vol=False)
        if k == 0:
            m.box('blanc', W - .4, .9, .1, 0, FY - .45, z + .25, drop=('back',)); m.qf('blanc', -W / 2 + .2, W / 2 - .2, z + 1.2, z + 1.28, FY - .88)
            for i in range(13): xx = -W / 2 + .3 + i * (W - .6) / 12; m.qf('blanc', xx - .03, xx + .03, z + .35, z + 1.25, FY - .88)
    m.box('blanc', W + .1, .3, .18, 0, FY - .15, h - .22, drop=('back',))
    arriere_flancs(m, h, nf); return m

FNS, NFS = {'M': ((M1, M2), (2, 3, 4, 5, 6)), 'V': ((V1, V2), (1, 2, 3))}[FAM]
scene0 = bpy.context.scene; tot = 0; first = True
for fn in FNS:
    for nf in NFS:
        m = fn(nf); sc = scene0 if first else bpy.data.scenes.new(m.name); sc.name = m.name; first = False
        objs = m.fin(sc.collection); t = sum(len(o.data.polygons) for o in objs); tot += t; print('MOD', m.name, t)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=False, export_apply=True, export_yup=True, export_image_format='JPEG')
print('EXPORT', OUT, os.path.getsize(OUT), 'TRI', tot)
