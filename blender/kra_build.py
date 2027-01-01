# Cracovie : trois kamienice d'Europe centrale (Blender, textures CC0 Poly Haven retravaillées ici), en 2, 3 et 4 étages.
# Blender : X = largeur sur rue (9 m), Y = profondeur (10 m, façade vers -Y, devient +Z en glTF), Z = hauteur.
# Pas de toit dans le modèle : le toit du jeu (praticable, à la bonne pente) reste en place ; l'attique est posé devant l'égout.
import bpy, bmesh, os, math

TEX = '/home/claude/kra/tex/'; OUT = os.environ.get('OUT', '/home/claude/kra/kra.glb')
W, D, G, F = 9., 10., 3.6, 3.2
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
    'enduit': mat('enduit_pastel', tex='enduit_c.jpg', nor='enduit_n.jpg', rough=.95),   # teinte pastel donnée par instance
    'brique': mat('brique', tex='brique_c.jpg', nor='brique_n.jpg', rough=.92),
    'pierre': mat('pierre', tex='pierre_c.jpg', nor='pierre_n.jpg', rough=.9),
    'verre': mat('verre', col=srgb(0x262e36), rough=.3),
    'fer': mat('metal_fer', col=srgb(0x1e1e20), rough=.6),
    'bois': mat('porte_bois', col=srgb(0x4a2e1e), rough=.8),
    'cuivre': mat('cuivre_vert', col=srgb(0x5f8f78), rough=.7),
}
REP = {'enduit': 3., 'brique': 1.4, 'pierre': 2.}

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
    m.box('pierre', W + .04, D + .04, .6, 0, 0, 0, drop=('bottom', 'top'))                  # socle
    m.box('pierre', W + .1, .26, .22, 0, FY - .1, G - .2, drop=('back', 'bottom'))         # bandeau du rez-de-chaussée

def fenetre(m, x, z, ww=1.15, wh=1.9, fronton=0, mur='enduit'):
    """fenêtre : vitre en léger retrait, encadrement de pierre (appui, linteau, montants plats), fronton optionnel"""
    y = FY - .02
    m.qf('verre', x - ww / 2, x + ww / 2, z, z + wh, FY - .01)
    m.qf('fer', x - .03, x + .03, z, z + wh, FY - .015); m.qf('fer', x - ww / 2, x + ww / 2, z + wh * .66 - .03, z + wh * .66 + .03, FY - .015)
    m.qf('pierre', x - ww / 2 - .16, x - ww / 2, z - .05, z + wh + .05, y); m.qf('pierre', x + ww / 2, x + ww / 2 + .16, z - .05, z + wh + .05, y)
    m.box('pierre', ww + .5, .14, .12, x, FY - .07, z - .14, drop=('back',))
    m.box('pierre', ww + .44, .1, .2, x, FY - .05, z + wh + .02, drop=('back', 'bottom'))
    if fronton == 1:   # fronton triangulaire
        m.poly('pierre', [(x - ww / 2 - .3, FY - .1, z + wh + .22), (x + ww / 2 + .3, FY - .1, z + wh + .22), (x, FY - .1, z + wh + .62)])
    elif fronton == 2:  # fronton cintré (segment)
        m.arc('pierre', x, z + wh + .1, ww / 2 + .15, .14, FY, seg=4, dep=.1)

def arriere_flancs(m, h, nf, mur):
    """arrière et flancs : fenêtres simples en plans (verre et appui), pas de mur nu"""
    yb = -FY + .02
    for k in range(nf):
        z = G + k * F + .7
        for x in (-W / 3, 0, W / 3):
            m.qb('verre', x - .55, x + .55, z, z + 1.75, yb); m.qb('pierre', x - .7, x + .7, z - .16, z - .02, yb + .005)
        for sx in (-1, 1):
            for yy in (-D / 4, D / 4):
                m.qs('verre', sx, yy - .5, yy + .5, z, z + 1.7); m.qs('pierre', sx, yy - .65, yy + .65, z - .16, z - .02, x=sx * (W / 2 + .03))
    for x in (-W / 3, W / 3): m.qb('bois', x - .7, x + .7, .1, 2.6, yb)

def portail(m, x, r=1.05, h0=2.1):
    """portail cintré en pierre : porte de bois, archivolte, piédroits, clé"""
    m.qf('bois', x - r, x + r, 0, h0, FY - .01)
    pts = [(x + r * math.cos(math.pi * i / 6), FY - .01, h0 + r * math.sin(math.pi * i / 6)) for i in range(7)]
    m.poly('bois', pts)
    m.arc('pierre', x, h0, r, .3, FY, seg=6, dep=.18)
    for sx in (-1, 1): m.box('pierre', .32, .18, h0, x + sx * (r + .16), FY - .09, 0, drop=('back', 'bottom'))
    m.box('pierre', .32, .22, .45, x, FY - .11, h0 + r + .05, drop=('back',))

def vitrine(m, x, w=2.2):
    m.qf('verre', x - w / 2, x + w / 2, .7, 2.9, FY - .01); m.qf('bois', x - w / 2, x + w / 2, .6, .7, FY - .015)
    m.box('pierre', w + .3, .12, .18, x, FY - .06, 2.9, drop=('back',))

def corniche(m, h, mur='pierre'):
    m.box(mur, W + .2, .34, .22, 0, FY - .17, h - .5, drop=('back',))
    m.box(mur, W + .36, .6, .2, 0, FY - .3, h - .28, drop=('back',))

def cordons(m, nf):
    for k in range(1, nf):
        m.box('pierre', W + .06, .12, .14, 0, FY - .06, G + k * F - .02, drop=('back',))

# ---------- les trois kamienice ----------
def kA(nf):   # kamienica baroque pastel : portail cintré, étage noble à frontons alternés, attique à arcatures et pinacles
    m = Mod(f'kA{nf}'); h = G + nf * F
    corps(m, h, 'enduit'); portail(m, -W / 2 + 1.9); vitrine(m, 1.2); vitrine(m, W / 2 - 1.2, 1.3)
    for k in range(nf):
        for i, x in enumerate((-W / 3, 0, W / 3)):
            fenetre(m, x, G + k * F + .7, fronton=(1 if i != 1 else 2) if k == 0 else 0)
    cordons(m, nf); corniche(m, h)
    ya = FY - .55   # attique devant l'égout du toit du jeu
    m.box('enduit', W + .3, .26, 1.75, 0, ya, h - .45, drop=('bottom',))
    for i in range(4):
        x = -W / 2 + 1.1 + i * (W - 2.2) / 3; m.qf('pierre', x - .45, x + .45, h + .05, h + .95, ya - .14)
        m.arc('pierre', x, h + .95, .45, .1, ya - .13, seg=4, dep=.06)
    for x in (-W / 2 - .05, -W / 6, W / 6, W / 2 + .05):
        m.box('pierre', .3, .34, .3, x, ya, h + 1.3, drop=('bottom',)); m.box('pierre', .14, .14, .55, x, ya, h + 1.6, drop=('bottom',))
    arriere_flancs(m, h, nf, 'enduit'); return m

def kB(nf):   # brique vieillie : encadrements de pierre claire, portail cintré, pignon à redans devant l'égout
    m = Mod(f'kB{nf}'); h = G + nf * F
    corps(m, h, 'brique'); portail(m, 0., r=1.2); vitrine(m, -W / 2 + 1.5, 1.8); vitrine(m, W / 2 - 1.5, 1.8)
    for k in range(nf):
        for x in (-W / 3, 0, W / 3): fenetre(m, x, G + k * F + .65, ww=1.0, wh=2.0)
        m.box('pierre', W + .06, .1, .1, 0, FY - .05, G + k * F + .3, drop=('back',))
    ya = FY - .5
    steps = [(W + .2, 0, .9), (W * .72, .9, 1.0), (W * .44, 1.9, 1.0), (W * .18, 2.9, .9)]   # redans
    for (ww, z0, hh) in steps:
        m.box('brique', ww, .3, hh, 0, ya, h - .4 + z0, drop=('bottom',)); m.box('pierre', ww + .12, .38, .1, 0, ya, h - .4 + z0 + hh, drop=('bottom',))
    for x in (-W * .22, 0, W * .22): m.qf('pierre', x - .25, x + .25, h + .9, h + 1.7, ya - .16)   # niches aveugles
    m.box('cuivre', .2, .2, .8, 0, ya, h + 2.6, drop=('bottom',))
    arriere_flancs(m, h, nf, 'brique'); return m

def kC(nf):   # kamienica à pilastres : arcades de boutique, pilastres de pierre, corniche denticulée, petit fronton central
    m = Mod(f'kC{nf}'); h = G + nf * F
    corps(m, h, 'enduit')
    for x in (-W / 3, W / 3):
        m.qf('verre', x - .95, x + .95, .7, 2.4, FY - .01); m.arc('pierre', x, 2.4, .95, .22, FY, seg=6, dep=.14)
        pts = [(x + .95 * math.cos(math.pi * i / 6), FY - .01, 2.4 + .95 * math.sin(math.pi * i / 6)) for i in range(7)]
        m.poly('verre', pts)
    portail(m, 0., r=.8, h0=2.2)
    for x in (-W / 2 + .2, -W / 6, W / 6, W / 2 - .2):
        m.box('pierre', .36, .14, h - G - .5, x, FY - .07, G, drop=('back', 'bottom'))
    for k in range(nf):
        for x in (-W / 3, 0, W / 3): fenetre(m, x, G + k * F + .7, ww=1.1, wh=1.8, fronton=2 if (k == nf - 1 and x == 0) else 0)
    corniche(m, h)
    for i in range(18): m.box('pierre', .14, .12, .14, -W / 2 + .3 + i * (W - .6) / 17, FY - .1, h - .66, drop=('back', 'top'))   # denticules
    ya = FY - .45
    m.box('enduit', W * .4, .24, .9, 0, ya, h - .1, drop=('bottom',))
    m.poly('pierre', [(-W * .24, ya - .13, h + .8), (W * .24, ya - .13, h + .8), (0, ya - .13, h + 1.9)])
    m.poly('enduit', [(-W * .22, ya - .12, h + .8), (W * .22, ya - .12, h + .8), (0, ya - .12, h + 1.8)])
    arriere_flancs(m, h, nf, 'enduit'); return m

scene0 = bpy.context.scene; tot = 0; first = True
for fn in (kA, kB, kC):
    for nf in (2, 3, 4):
        m = fn(nf); sc = scene0 if first else bpy.data.scenes.new(m.name); sc.name = m.name; first = False
        objs = m.fin(sc.collection); t = sum(len(o.data.polygons) for o in objs); tot += t; print('MOD', m.name, t)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=False, export_apply=True, export_yup=True, export_image_format='JPEG')
print('EXPORT', OUT, os.path.getsize(OUT), 'TRI', tot)
