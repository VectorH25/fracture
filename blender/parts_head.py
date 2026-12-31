# Immeuble de test de Pontarlier, d'après les planches photo : enduit rosé, grès jaune, volets mauves,
# arcades de boutique, porte cochère, balcon filant, toit de tuiles, lucarnes en zinc, cheminées rouges.
# Blender : X = largeur (22,8 m), Y = profondeur (11,4 m), Z = hauteur. Façade principale vers -Y (devient +Z en glTF).
import bpy, bmesh, math, os
LITE = __import__('os').environ.get('LITE') == '1'
from mathutils import Vector, Matrix

import os as _o
OUT = _o.environ.get('OUT', '/home/claude/pont1/pont1.glb'); STYLE = _o.environ.get('STYLE', 'P')
TEX = '/home/claude/pont1/tex/'
W, D, G, F, NF = float(_o.environ.get('W', 22.8)), float(_o.environ.get('D', 11.4)), float(_o.environ.get('G', 3.9)), float(_o.environ.get('F', 3.05)), int(_o.environ.get('NF', 3))
SUF = _o.environ.get('SUF', '')
H = G + NF * F                      # corniche
RISE = float(_o.environ['RISE']) if 'RISE' in _o.environ else min(5.2, D * .36)  # pente identique au toit praticable du jeu
OV = .45                            # débord d'avant-toit
ROOFUP, SP = float(_o.environ.get('ROOFUP', 0)), D / 2 + float(_o.environ.get('ROOFPAD', 0))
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
    'enduit': mat('enduit', tex='enduit'+SUF+'_c.jpg', nor='enduit'+SUF+'_n.jpg', rough=.93),
    'pierre': mat('pierre', tex='pierre'+SUF+'_c.jpg', nor='pierre'+SUF+'_n.jpg', rough=.9),
    'tuile': mat('tuile', tex='tuile_c.jpg', nor='tuile_n.jpg', rough=.86),
    'volet': mat('volet', tex='volet'+SUF+'_c.jpg', rough=.8),
    'brique': mat('brique', tex='brique_c.jpg', rough=.9),
    'zinc': mat('metal_zinc', col=srgb(0x9aa1a6), rough=.55, metal=.6),
    'fer': mat('metal_fer', col=srgb(0x1c1c1e), rough=.6, metal=.5),
    'verre': mat('verre', col=srgb(0x1d2328), rough=.25, metal=0.),
}
if LITE:   # version allégée : volets en couleur unie (fusionnés avec le fer et le verre), cheminées en pierre : deux appels de dessin de moins par type
    M['volet'] = mat('volet_uni', col=srgb(0x3e5c42), rough=.8)   # teinte moyenne de la texture des volets verts
# densité de texture (mètres par répétition)
REP = {'enduit': 3., 'pierre': 2., 'tuile': 2.4, 'brique': 1.2, 'volet': None}

parts = {k: [] for k in M}

def box(m, sx, sy, sz, x, y, z, rz=0.):
    """boîte de taille sx,sy,sz posée : centre x,y ; base z"""
    if LITE and m == 'brique': m = 'pierre'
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
    if LITE: seg = min(seg, 6)   # version allégée : archivolte à 6 voussoirs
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
    if LITE: seg = min(seg, 6)
    """vitrine cintrée : rectangle + demi-disque"""
    pts = [(cx - r, z0), (cx + r, z0)] + [(cx + r * math.cos(math.pi * i / seg), zs + r * math.sin(math.pi * i / seg)) for i in range(seg + 1)]
    poly_prism(m, pts, .04, y0)

# ---------- corps du bâtiment ----------
box('enduit', W, D, H, 0, 0, 0)
# pignons (triangles sous le toit)
for sx in (-1, 1):
    poly = [(-D / 2, H), (D / 2, H), (0, H + ROOFUP + RISE)]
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
        if LITE and sy > 0:   # version allégée : arêtes arrière en bande continue
            box('pierre', .5, .07, H - 1.1, sx * (W / 2 - .25), sy * (D / 2 + .035), .62); box('pierre', .07, .5, H - 1.1, sx * (W / 2 + .035), sy * (D / 2 - .25), .62); continue
        while z < H - .5:
            lw = .62 if k % 2 == 0 else .36
            if not LITE or k % 2 == 0:   # version allégée : seulement les blocs longs, un sur deux
                box('pierre', lw, .07, .52, sx * (W / 2 - lw / 2), sy * (D / 2 + .035), z)
                box('pierre', .07, lw, .52, sx * (W / 2 + .035), sy * (D / 2 - lw / 2), z)
            z += .58; k += 1

