# Immeuble de test de Pontarlier, d'après les planches photo : enduit rosé, grès jaune, volets mauves,
# arcades de boutique, porte cochère, balcon filant, toit de tuiles, lucarnes en zinc, cheminées rouges.
# Blender : X = largeur (22,8 m), Y = profondeur (11,4 m), Z = hauteur. Façade principale vers -Y (devient +Z en glTF).
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

OUT = '/home/claude/pont1/pont1.glb'
TEX = '/home/claude/pont1/tex/'
W, D, G, F, NF = 22.8, 11.4, 3.9, 3.05, 3
H = G + NF * F                      # 13,05 : corniche
RISE = min(5.2, D * .36)            # 4,1 : pente identique au toit praticable du jeu
OV = .45                            # débord d'avant-toit
FY = -D / 2                         # plan de la façade principale

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- matières ----------
def img(n):
    return bpy.data.images.load(TEX + n)

def mat(name, col=None, tex=None, nor=None, rough=.92, metal=0., uvs=1.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if tex:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(tex); nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    elif col:
        b.inputs['Base Color'].default_value = (*col, 1)
    if nor:
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img(nor); t.image.colorspace_settings.name = 'Non-Color'
        nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.0
        nt.links.new(t.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m

def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple((v / 12.92) if v <= .04045 else (((v + .055) / 1.055) ** 2.4) for v in c)

M = {
    'enduit': mat('enduit', tex='enduit_c.jpg', nor='enduit_n.jpg', rough=.93),
    'pierre': mat('pierre', tex='pierre_c.jpg', nor='pierre_n.jpg', rough=.9),
    'tuile': mat('tuile', tex='tuile_c.jpg', nor='tuile_n.jpg', rough=.86),
    'volet': mat('volet', tex='volet_c.jpg', rough=.8),
    'brique': mat('brique', tex='brique_c.jpg', rough=.9),
    'zinc': mat('metal_zinc', col=srgb(0x9aa1a6), rough=.55, metal=.6),
    'fer': mat('metal_fer', col=srgb(0x1c1c1e), rough=.6, metal=.5),
    'verre': mat('verre', col=srgb(0x1d2328), rough=.25, metal=0.),
}
# densité de texture (mètres par répétition)
REP = {'enduit': 3., 'pierre': 2., 'tuile': 2.4, 'brique': 1.2, 'volet': None}

parts = {k: [] for k in M}

def box(m, sx, sy, sz, x, y, z, rz=0.):
    """boîte de taille sx,sy,sz posée : centre x,y ; base z"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0, 0, sz / 2), verts=bm.verts)
    if rz: bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(rz, 3, 'Z'), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(x, y, z), verts=bm.verts)
    parts[m].append(bm); return bm

def poly_prism(m, pts, depth, y0):
    """prisme : polygone pts (x,z) dans le plan de façade, épaisseur depth vers -Y à partir de y0"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y0, z)) for x, z in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, -depth, 0), verts=nv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts[m].append(bm); return bm

def arc_ring(m, cx, z0, r, t, depth, y0, seg=12):
    """archivolte : demi-anneau de rayon intérieur r, épaisseur t"""
    pts = [(cx + (r + t) * math.cos(math.pi * i / seg), z0 + (r + t) * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
    pts += [(cx + r * math.cos(math.pi * i / seg), z0 + r * math.sin(math.pi * i / seg)) for i in range(seg, -1, -1)]
    # découpe en quadrilatères pour éviter un polygone concave
    for i in range(seg):
        a0, a1 = math.pi * i / seg, math.pi * (i + 1) / seg
        q = [(cx + r * math.cos(a0), z0 + r * math.sin(a0)), (cx + (r + t) * math.cos(a0), z0 + (r + t) * math.sin(a0)),
             (cx + (r + t) * math.cos(a1), z0 + (r + t) * math.sin(a1)), (cx + r * math.cos(a1), z0 + r * math.sin(a1))]
        poly_prism(m, q, depth, y0)

def arch_glass(m, cx, z0, zs, r, y0, seg=12):
    """vitrine cintrée : rectangle + demi-disque"""
    pts = [(cx - r, z0), (cx + r, z0)] + [(cx + r * math.cos(math.pi * i / seg), zs + r * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
    poly_prism(m, pts, .04, y0)

# ---------- corps du bâtiment ----------
box('enduit', W, D, H, 0, 0, 0)
# pignons (triangles sous le toit)
for sx in (-1, 1):
    poly = [(-D / 2, H), (D / 2, H), (0, H + RISE)]
    bm = bmesh.new(); vs = [bm.verts.new((sx * W / 2, y, z)) for y, z in poly]; bm.faces.new(vs if sx > 0 else vs[::-1])
    r = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces)); nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(-sx * .3, 0, 0), verts=nv); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); parts['enduit'].append(bm)

# soubassement, bandeau, corniche (façade principale et arrière)
for fy, s in ((FY, -1), (-FY, 1)):
    box('pierre', W + .04, .08, .62, 0, fy + s * .04, 0)
    box('pierre', W + .04, .14, .2, 0, fy + s * .07, G - .12)
    box('pierre', W + .1, .32, .28, 0, fy + s * .16, H - .28)
    box('pierre', W + .2, .5, .16, 0, fy + s * .25, H - .44)

# chaînages d'angle en grès : blocs alternés long / court, sur les 4 arêtes
for sx in (-1, 1):
    for sy in (-1, 1):
        z, k = .62, 0
        while z < H - .5:
            lw = .62 if k % 2 == 0 else .36
            box('pierre', lw, .07, .52, sx * (W / 2 - lw / 2), sy * (D / 2 + .035), z)
            box('pierre', .07, lw, .52, sx * (W / 2 + .035), sy * (D / 2 - lw / 2), z)
            z += .58; k += 1

# ---------- fenêtres des étages ----------
NB = 6; bw = W / NB
def window(x, z, fy, s, shutters=True):
    ww, wh = 1.15, 1.75
    box('verre', ww, .04, wh, x, fy + s * .02, z)                               # vitrage sombre
    box('fer', .05, .05, wh, x, fy + s * .045, z)                               # meneau
    box('fer', ww, .05, .05, x, fy + s * .045, z + wh * .62)                    # traverse
    box('pierre', ww + .3, .1, .14, x, fy + s * .06, z - .12)                   # appui
    box('pierre', ww + .34, .1, .18, x, fy + s * .05, z + wh)                   # linteau
    for sx in (-1, 1): box('pierre', .17, .09, wh, x + sx * (ww / 2 + .085), fy + s * .045, z)   # jambages
    if shutters:
        for sx in (-1, 1): box('volet', .5, .05, wh + .05, x + sx * (ww / 2 + .17 + .25), fy + s * .03, z - .02)

for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5)
        window(x, z, FY, -1, True)
        window(x, z, -FY, 1, k > 0)

# balcon filant en ferronnerie sur la moitié gauche du premier étage
bx0, bx1 = -W / 2 + .8, -.4; blen = bx1 - bx0; bxc = (bx0 + bx1) / 2
box('pierre', blen, .75, .14, bxc, FY - .37, G - .02)
for x in [bx0 + .55, bx1 - .55, bxc]: box('pierre', .16, .5, .32, x, FY - .25, G - .34)   # consoles
box('fer', blen, .05, .05, bxc, FY - .72, G + 1.05)
box('fer', blen, .04, .04, bxc, FY - .72, G + .2)
x = bx0 + .06
while x < bx1:
    box('fer', .025, .025, .88, x, FY - .72, G + .16); x += .13
for sx in (bx0 + .02, bx1 - .02): box('fer', .05, .74, .05, sx, FY - .37, G + 1.05)

# ---------- rez-de-chaussée : 3 arcades de boutique + porte cochère ----------
pier, aw = .75, 3.0
xs = [-W / 2 + 1.0 + aw / 2 + i * (aw + pier) for i in range(3)]
for x in xs:
    r = aw / 2; zs = 3.25 - r * .55
    arch_glass('verre', x, .62, zs, r - .05, FY - .01)
    # archivolte en pierre de taille et claveau
    arc_ring('pierre', x, zs, r, .26, .12, FY)
    for sx in (-1, 1): box('pierre', .26, .12, zs - .62, x + sx * (r + .13), FY - .06, .62)
    box('pierre', .34, .14, .46, x, FY - .07, zs + r - .05)
    box('fer', aw - .2, .05, .05, x, FY - .04, 1.55)                          # traverse de vitrine
    box('pierre', aw - .1, .14, .62, x, FY - .07, 0)                          # allège
# porte cochère (droite)
pcx, pcw = W / 2 - 2.6, 3.4
box('fer', pcw, .06, 3.3, pcx, FY - .03, 0)
box('pierre', pcw + .5, .16, .4, pcx, FY - .08, 3.3)
for sx in (-1, 1): box('pierre', .25, .16, 3.3, pcx + sx * (pcw / 2 + .125), FY - .08, 0)
for i in range(1, 8): box('zinc', .03, .03, 3.0, pcx - pcw / 2 + i * pcw / 8, FY - .07, .15)
# boutique / porte entre arcades et porte cochère
box('verre', 1.3, .04, 2.5, xs[-1] + aw / 2 + 1.55, FY - .02, .3)
box('pierre', 1.7, .12, .3, xs[-1] + aw / 2 + 1.55, FY - .06, 2.8)

# ---------- toit de tuiles ----------
def slope(sy):
    """pan de toit : du faîtage (y=0, H+RISE) jusqu'au débord (|y| = D/2+OV)"""
    run = D / 2 + OV; drop = RISE * run / (D / 2)
    bm = bmesh.new()
    v = [bm.verts.new(p) for p in [(-W / 2 - .3, 0, H + RISE), (W / 2 + .3, 0, H + RISE), (W / 2 + .3, sy * run, H + RISE - drop), (-W / 2 - .3, sy * run, H + RISE - drop)]]
    bm.faces.new(v if sy < 0 else v[::-1])
    r = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces)); nv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, -.14), verts=nv); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts['tuile'].append(bm)
    # gouttière et planche de rive
    box('zinc', W + .6, .16, .14, 0, sy * (run + .02), H + RISE - drop - .2)
slope(-1); slope(1)
box('tuile', W + .7, .34, .2, 0, 0, H + RISE - .08)                           # faîtage
for x in (-W / 2 + .35, W / 2 - .35):                                         # descentes d'eau
    for sy in (-1, 1): box('zinc', .1, .1, H, x if sy < 0 else -x, sy * (D / 2 + .12), 0)

def roof_z(y):  # hauteur du pan au point y
    return H + RISE * (1 - abs(y) / (D / 2))

# lucarnes en zinc (deux droites, une cintrée)
for i, (x, arched) in enumerate([(-6.5, False), (0, True), (6.5, False)]):
    yf = FY + 1.0; zb = roof_z(yf) - .1; ww, wh = (1.4, 1.9) if arched else (1.1, 1.5)
    dep = 2.0
    box('zinc', ww + .3, dep, wh, x, yf + dep / 2, zb)                        # corps
    box('verre', ww - .2, .04, wh - .35, x, yf - .02, zb + .12)
    box('zinc', ww + .4, .12, .1, x, yf - .04, zb)                            # appui
    if arched:
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=(ww + .3) / 2, radius2=(ww + .3) / 2, depth=dep)
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(x, yf + dep / 2, zb + wh), verts=bm.verts)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, zb + wh), plane_no=(0, 0, 1), clear_inner=True)
        parts['zinc'].append(bm)
        arc_ring('zinc', x, zb + wh - .02, (ww - .2) / 2, .12, .06, yf - .02, 10)
    else:
        for sx in (-1, 1):  # petit toit à deux pans
            bm = bmesh.new(); h2 = .55
            v = [bm.verts.new(p) for p in [(x, yf - .12, zb + wh + h2), (x, yf + dep, zb + wh + h2), (x + sx * (ww / 2 + .25), yf + dep, zb + wh - .05), (x + sx * (ww / 2 + .25), yf - .12, zb + wh - .05)]]
            bm.faces.new(v if sx > 0 else v[::-1]); parts['zinc'].append(bm)
        poly_prism('zinc', [(x - ww / 2 - .15, zb + wh), (x + ww / 2 + .15, zb + wh), (x, zb + wh + .55)], .05, yf)

# cheminées en brique rouge avec couronnement
for x in (-7.8, 7.4):
    box('brique', .8, .95, 2.4, x, .4, H + RISE - 1.0)
    box('pierre', 1.0, 1.15, .14, x, .4, H + RISE + 1.4)
    for dx in (-.18, .18): box('brique', .2, .2, .3, x + dx, .4, H + RISE + 1.54)

# ---------- assemblage : un objet par matière, UV en projection cubique (mètres) ----------
def box_uv(bm, rep):
    uv = bm.loops.layers.uv.verify(); bm.normal_update()
    for f in bm.faces:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = l.vert.co
            u, v = ((p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y))
            l[uv].uv = (u / rep, v / rep)

def shutter_uv(bm):
    uv = bm.loops.layers.uv.verify(); bm.normal_update()
    # chaque volet : UV 0-1 sur sa face avant (boîtes de .6 × hauteur)
    for f in bm.faces:
        xs_ = [l.vert.co.x for l in f.loops]; zs_ = [l.vert.co.z for l in f.loops]
        x0, x1, z0, z1 = min(xs_), max(xs_), min(zs_), max(zs_)
        for l in f.loops:
            p = l.vert.co
            l[uv].uv = ((p.x - x0) / max(x1 - x0, 1e-4), (p.z - z0) / max(z1 - z0, 1e-4))

tot = 0
for k, lst in parts.items():
    if not lst: continue
    big = bmesh.new()
    for bm in lst:
        me = bpy.data.meshes.new('tmp'); bm.to_mesh(me); big.from_mesh(me); bpy.data.meshes.remove(me); bm.free()
    if k == 'volet': shutter_uv(big)
    else: box_uv(big, REP.get(k) or 2.)
    bmesh.ops.triangulate(big, faces=big.faces)
    tot += len(big.faces)
    me = bpy.data.meshes.new(k); big.to_mesh(me); big.free()
    ob = bpy.data.objects.new(k, me); bpy.context.collection.objects.link(ob); me.materials.append(M[k])
    for p in me.polygons: p.use_smooth = False
print('TRIANGLES', tot)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86, export_apply=True)
print('EXPORT', OUT, os.path.getsize(OUT))
bpy.ops.wm.save_as_mainfile(filepath='/home/claude/pont1/pont1.blend')
