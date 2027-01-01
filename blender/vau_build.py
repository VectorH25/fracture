# Vauréal : trois immeubles résidentiels modernes d'Île-de-France (Blender, textures CC0 Poly Haven retravaillées ici), en 1, 2 et 3 étages.
# Blender : X = largeur sur rue (10 m), Y = profondeur (10 m, façade vers -Y, devient +Z en glTF), Z = hauteur.
# Pas de toit dans le modèle : le toit du jeu (praticable) reste en place, masqué côté rue par un acrotère.
import bpy, bmesh, os, math

TEX = '/home/claude/vau/tex/'; OUT = os.environ.get('OUT', '/home/claude/vau/vau.glb')
W, D, G, F = 10., 10., 3.4, 3.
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
    'beton': mat('enduit_beton', tex='beton_c.jpg', nor='beton_n.jpg', rough=.93),
    'blanc': mat('enduit_blanc', tex='blanc_c.jpg', nor='blanc_n.jpg', rough=.95),
    'brique': mat('brique', tex='brique_c.jpg', nor='brique_n.jpg', rough=.92),
    'bois': mat('bardage', tex='bois_c.jpg', rough=.85),
    'verre': mat('verre', col=srgb(0x2a343c), rough=.3),
    'metal': mat('metal_anthracite', col=srgb(0x34383c), rough=.55),
    'alu': mat('alu', col=srgb(0xb4b8bc), rough=.5),
}
REP = {'beton': 3., 'blanc': 3., 'brique': 1.4, 'bois': 1.}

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
    m.box('metal', W + .04, D + .04, .3, 0, 0, 0, drop=('bottom', 'top'))   # soubassement

def baie(m, x, z, ww, wh, y=FY, cadre='alu', allege=0):
    m.qf('verre', x - ww / 2, x + ww / 2, z, z + wh, y - .01)
    m.qf(cadre, x - ww / 2 - .06, x - ww / 2, z, z + wh, y - .02); m.qf(cadre, x + ww / 2, x + ww / 2 + .06, z, z + wh, y - .02)
    m.qf(cadre, x - ww / 2 - .06, x + ww / 2 + .06, z + wh, z + wh + .06, y - .02); m.qf(cadre, x - .02, x + .02, z, z + wh, y - .02)
    if allege: m.qf('metal', x - ww / 2, x + ww / 2, z, z + allege, y - .03)

def commerce(m, x0, x1, nom_band=True):
    """rez-de-chaussée commercial contemporain : grande vitrine, bandeau anthracite, porte vitrée"""
    m.qf('verre', x0, x1, .35, 2.75, FY - .02)
    for x in [x0 + (x1 - x0) * t for t in (0, .35, .7, 1)]: m.qf('metal', x - .05, x + .05, .3, 2.8, FY - .03)
    if nom_band: m.box('metal', x1 - x0 + .3, .22, .55, (x0 + x1) / 2, FY - .11, 2.8, drop=('back',))

def acrotere(m, h, mat, hh=1.1, ov=.55):
    """acrotère devant l'égout du toit du jeu : ligne de toit droite vue de la rue"""
    m.box(mat, W + .2, .3, hh + .5, 0, FY - ov, h - .5, drop=('bottom',))
    m.box('alu', W + .3, .4, .08, 0, FY - ov, h + hh, drop=('bottom',))

def arriere_flancs(m, h, nf):
    yb = -FY + .02
    for k in range(nf):
        z = G + k * F + .6
        for x in (-W / 4, W / 4):
            m.qb('verre', x - 1.0, x + 1.0, z, z + 1.6, yb)
        for sx in (-1, 1):
            m.qs('verre', sx, -1.0, 1.0, z, z + 1.5)
    m.qb('verre', -1.5, 1.5, .4, 2.6, yb)

def balcon(m, x0, x1, z, prof=1.2, garde='verre'):
    """balcon droit : dalle de béton en saillie, garde-corps vitré ou barreaudé"""
    m.box('beton', x1 - x0, prof, .2, (x0 + x1) / 2, FY - prof / 2, z - .2, drop=('back',))
    y = FY - prof + .03
    m.qf(garde, x0 + .05, x1 - .05, z + .05, z + 1.0, y)
    m.box('alu', x1 - x0 - .1, .06, .05, (x0 + x1) / 2, y, z + 1.0, drop=())

# ---------- les trois immeubles ----------
def vA(nf):   # béton clair à balcons filants, grandes baies, commerce au rez-de-chaussée
    m = Mod(f'vA{nf}'); h = G + nf * F
    corps(m, h, 'beton'); commerce(m, -W / 2 + .3, W / 2 - 2.4); baie(m, W / 2 - 1.3, 0, 1.2, 2.4, cadre='metal')
    for k in range(nf):
        z = G + k * F
        for x in (-W / 2 + 1.7, 0, W / 2 - 1.7): baie(m, x, z + .15, 2.2, 2.35)
        balcon(m, -W / 2 + .2, W / 2 - .2, z + .02, 1.3)
    acrotere(m, h, 'beton'); arriere_flancs(m, h, nf); return m

def vB(nf):   # brique et béton : loggias en retrait encadrées de béton, entrée d'immeuble au rez-de-chaussée
    m = Mod(f'vB{nf}'); h = G + nf * F
    corps(m, h, 'brique'); commerce(m, .6, W / 2 - .3)
    m.qf('verre', -W / 2 + 1.0, -W / 2 + 2.8, 0, 2.5, FY - .02); m.box('beton', 2.6, 1.2, .2, -W / 2 + 1.9, FY - .6, 2.6, drop=('back',))   # entrée et auvent
    for k in range(nf):
        z = G + k * F
        m.box('beton', 4.2, .25, F, -W / 4 + .1, FY - .12, z, drop=('back', 'bottom', 'top'))      # cadre de loggia
        m.qf('metal', -W / 4 - 1.7, -W / 4 + 1.9, z + .3, z + F - .3, FY - .26)
        baie(m, -W / 4 + .1, z + .35, 3.0, 2.2, y=FY - .26)
        m.qf('alu', -W / 4 - 1.8, -W / 4 + 2.0, z + .05, z + 1.05, FY - .27)
        baie(m, W / 4 + .3, z + .7, 1.4, 1.6, cadre='metal')
        m.box('beton', W, .1, .25, 0, FY - .05, z - .05, drop=('back',))
    acrotere(m, h, 'beton', hh=.9); arriere_flancs(m, h, nf); return m

def vC(nf):   # enduit blanc et bardage de bois : fenêtres carrées, garde-corps à barreaux, commerce vitré
    m = Mod(f'vC{nf}'); h = G + nf * F
    corps(m, h, 'blanc'); commerce(m, -W / 2 + .3, W / 2 - .3)
    m.qf('bois', W / 2 - 3.6, W / 2 - .2, G, h + .6, FY - .03)     # bande de bardage verticale
    for k in range(nf):
        z = G + k * F
        for x in (-W / 2 + 1.5, -W / 2 + 4.0):
            baie(m, x, z + .4, 1.5, 1.9, cadre='metal')
            m.box('metal', 1.6, .3, .05, x, FY - .15, z + 1.2, drop=())          # garde-corps à barreaux (barre haute)
            m.qf('metal', x - .8, x + .8, z + .4, z + 1.2, FY - .3)
        baie(m, W / 2 - 1.9, z + .5, 1.2, 1.8, cadre='metal')
    acrotere(m, h, 'blanc', hh=1.0, ov=.5); arriere_flancs(m, h, nf); return m

scene0 = bpy.context.scene; tot = 0; first = True
for fn in (vA, vB, vC):
    for nf in (1, 2, 3):
        m = fn(nf); sc = scene0 if first else bpy.data.scenes.new(m.name); sc.name = m.name; first = False
        objs = m.fin(sc.collection); t = sum(len(o.data.polygons) for o in objs); tot += t; print('MOD', m.name, t)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=False, export_apply=True, export_yup=True, export_image_format='JPEG')
print('EXPORT', OUT, os.path.getsize(OUT), 'TRI', tot)
