# Voitures civiles garées de FRACTURE : une berline et une citadine, légères, prêtes pour l'instanciation.
# Blender : X = longueur (avant vers +X), Y = largeur, Z = hauteur, sol à Z = 0, centre de l'emprise à l'origine.
# Matières (le jeu les regroupe) : peinture (teintée par voiture), vitre, jante, et des matières « divers »
# (pneu, plastique noir, phares, feux, plaques) fusionnées en une seule avec couleur par sommet.
import bpy, bmesh, math
from mathutils import Vector, Matrix

OUT = '/home/claude/autos/autos.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, col, rough=.5, metal=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m

M = {
    'peinture': mat('peinture', (.8, .8, .8), .38, .35),
    'vitre': mat('vitre', (.02, .025, .03), .08, .2),
    'jante': mat('jante', (.55, .56, .58), .35, .8),
    'pneu': mat('d_pneu', (.025, .025, .025), .9),
    'noir': mat('d_noir', (.04, .04, .045), .6),
    'phare': mat('d_phare', (.85, .86, .88), .15),
    'feu': mat('d_feu', (.45, .03, .02), .25),
    'orange': mat('d_orange', (.75, .35, .02), .3),
    'plaque': mat('d_plaque', (.9, .9, .88), .5),
    'calandre': mat('d_calandre', (.015, .015, .018), .5),
}

def obj_from_bm(bm, name, m, parent):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    o.data.materials.append(M[m]); o.parent = parent
    return o

def prism(pts, width, name, m, parent, taper=1., taper_z=None):
    """profil (x, z) extrudé en largeur ; taper : rétrécit en haut (greenhouse)"""
    bm = bmesh.new()
    zmin = min(p[1] for p in pts); zmax = max(p[1] for p in pts)
    vs = []
    for s in (-1, 1):
        row = []
        for x, z in pts:
            k = 1.
            if taper != 1.:
                u = (z - zmin) / max(1e-6, zmax - zmin)
                k = 1. + (taper - 1.) * u
            row.append(bm.verts.new((x, s * width / 2 * k, z)))
        vs.append(row)
    n = len(pts)
    bm.faces.new(vs[0][::-1]); bm.faces.new(vs[1])
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((vs[0][i], vs[0][j], vs[1][j], vs[1][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(bm, name, m, parent)

def bevel(o, w, seg=3, ang=35):
    md = o.modifiers.new('bv', 'BEVEL'); md.width = w; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(ang)
    md.harden_normals = False
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='bv'); o.select_set(False)

def boxo(name, m, parent, size, loc, rot=(0, 0, 0), bv=0.):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.)
    for v in bm.verts: v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    R = (Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    bmesh.ops.transform(bm, matrix=Matrix.Translation(loc) @ R, verts=bm.verts)
    o = obj_from_bm(bm, name, m, parent)
    if bv: bevel(o, bv, 2, 40)
    return o

def strut(name, m, parent, a, b, th, wd):
    """barre (montant de pavillon) de a à b, épaisseur th, largeur wd (le long de Y)"""
    a = Vector(a); b = Vector(b); d = b - a; L = d.length
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.)
    for v in bm.verts: v.co = Vector((v.co.x * L, v.co.y * wd, v.co.z * th))
    ang = math.atan2(d.z, d.x); yaw = math.atan2(d.y, math.hypot(d.x, d.z))
    R = Matrix.Rotation(-ang, 4, 'Y') @ Matrix.Rotation(yaw, 4, 'Z')
    bmesh.ops.transform(bm, matrix=Matrix.Translation((a + b) / 2) @ R, verts=bm.verts)
    return obj_from_bm(bm, name, m, parent)

def cyl(name, m, parent, r, w, loc, seg=24, axis='Y', bv=0.):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=w)
    if axis == 'Y': bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, verts=bm.verts, vec=loc)
    o = obj_from_bm(bm, name, m, parent)
    if bv: bevel(o, bv, 2, 30)
    return o

def boolean_cut(o, cutters):
    for c in cutters:
        md = o.modifiers.new('b', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = c; md.solver = 'EXACT'
        md.material_mode = 'TRANSFER'
        bpy.context.view_layer.objects.active = o; o.select_set(True)
        bpy.ops.object.modifier_apply(modifier='b'); o.select_set(False)
    for c in cutters: bpy.data.objects.remove(c)

def wheel(root, x, s, tag):
    y = s * .755
    cyl(f'{tag}_pneu{x:.1f}{s}', 'pneu', root, .32, .2, (x, y, .32), 28, bv=.045)
    # jante en creux, cinq branches
    cyl(f'{tag}_jante{x:.1f}{s}', 'jante', root, .205, .03, (x, y + s * .09, .32), 20)
    cyl(f'{tag}_moyeu{x:.1f}{s}', 'noir', root, .07, .035, (x, y + s * .1, .32), 10)
    for i in range(5):
        a = i * 2 * math.pi / 5 + .3
        boxo(f'{tag}_br{x:.1f}{s}{i}', 'jante', root, (.045, .025, .16), (x + math.cos(a) * .1, y + s * .108, .32 + math.sin(a) * .1), (0, -a + math.pi / 2, 0))

def voiture(tag, L, hatch):
    root = bpy.data.objects.new(tag, None); bpy.context.collection.objects.link(root)
    xf, xr = L / 2, -L / 2
    wf, wr = (1.36, -1.32) if not hatch else (1.24, -1.2)
    # --- caisse : profil latéral, arêtes arrondies, passages de roue découpés (intérieur noir)
    if not hatch:
        prof = [(xr + .04, .26), (xf - .03, .26), (xf, .42), (xf - .02, .6), (xf - .16, .74), (.98, .9), (-1.35, .93), (xr + .55, .97), (xr + .1, .92), (xr, .78), (xr - .01, .48)]
    else:
        prof = [(xr + .04, .26), (xf - .03, .26), (xf, .42), (xf - .02, .6), (xf - .16, .74), (.86, .9), (xr + .2, .95), (xr + .02, .88), (xr, .7), (xr - .01, .46)]
    body = prism(prof, 1.76, f'{tag}_caisse', 'peinture', root)
    bevel(body, .07, 3, 30)
    cuts = [cyl('c', 'noir', None, .385, 2.2, (x, 0, .32), 28) for x in (wf, wr)]
    boolean_cut(body, cuts)
    # --- habitacle vitré, rétréci vers le haut
    if not hatch:
        gh = [(1.0, .9), (.16, 1.42), (-.86, 1.43), (-1.52, .95)]
    else:
        gh = [(.88, .9), (.05, 1.43), (xr + .42, 1.42), (xr + .14, .96)]
    g = prism(gh, 1.62, f'{tag}_vitres', 'vitre', root, taper=.82)
    bevel(g, .035, 2, 30)
    # pavillon et montants dans la teinte de la caisse
    top = gh[1][0], gh[2][0]
    boxo(f'{tag}_pavillon', 'peinture', root, (top[0] - top[1] + .06, 1.36, .05), ((top[0] + top[1]) / 2, 0, 1.44), bv=.02)
    yb, yt = .81, .81 * .82 + .005
    for s in (-1, 1):
        strut(f'{tag}_A{s}', 'peinture', root, (gh[0][0], s * yb, gh[0][1] + .01), (gh[1][0], s * yt, gh[1][1]), .06, .07)
        strut(f'{tag}_C{s}', 'peinture', root, (gh[3][0] + .05, s * yb, gh[3][1] + .01), (gh[2][0] + .02, s * yt, gh[2][1]), .06, .16 if not hatch else .1)
        bx = -.3 if not hatch else -.42
        strut(f'{tag}_B{s}', 'noir', root, (bx, s * (yb + .006), .93), (bx + .08, s * (yt + .006), 1.42), .09, .02)
        # seuil vitré et joint de porte
        boxo(f'{tag}_joint{s}', 'noir', root, (.012, .02, .5), (bx + .02, s * .884, .62))
        boxo(f'{tag}_poignee{s}a', 'noir', root, (.14, .03, .03), (bx + .45, s * .89, .84), bv=.008)
        boxo(f'{tag}_poignee{s}b', 'noir', root, (.14, .03, .03), (bx - .5, s * .89, .84), bv=.008)
        # rétroviseur
        boxo(f'{tag}_retro{s}', 'peinture', root, (.13, .2, .12), (gh[0][0] - .2, s * .96, .98), bv=.03)
        boxo(f'{tag}_retrop{s}', 'noir', root, (.06, .1, .04), (gh[0][0] - .16, s * .86, .95))
        boxo(f'{tag}_miroir{s}', 'vitre', root, (.01, .16, .09), (gh[0][0] - .27, s * .97, .98))
        # bas de caisse noir
        boxo(f'{tag}_bdc{s}', 'noir', root, (wf - wr - .85, .04, .09), ((wf + wr) / 2, s * .875, .33), bv=.015)
        # phares, feux, clignotants
        boxo(f'{tag}_phare{s}', 'phare', root, (.06, .36, .11), (xf - .1, s * .6, .67), (0, .5, 0), bv=.02)
        boxo(f'{tag}_cli{s}', 'orange', root, (.05, .08, .05), (xf - .07, s * .82, .6), bv=.01)
        boxo(f'{tag}_feu{s}', 'feu', root, (.05, .34, .13), (xr + .03, s * .6, .78), (0, -.15, 0), bv=.02)
        for x in (wf, wr): wheel(root, x, s, tag)
    # pare-chocs, calandre, plaques, dessous
    boxo(f'{tag}_pcav', 'noir', root, (.14, 1.74, .16), (xf - .02, 0, .36), bv=.05)
    boxo(f'{tag}_pcar', 'noir', root, (.14, 1.74, .16), (xr + .03, 0, .36), bv=.05)
    boxo(f'{tag}_calandre', 'calandre', root, (.04, .78, .14), (xf - .03, 0, .56), bv=.02)
    boxo(f'{tag}_prise', 'calandre', root, (.03, 1.0, .07), (xf + .05, 0, .34))
    boxo(f'{tag}_plav', 'plaque', root, (.015, .5, .11), (xf + .06, 0, .43))
    boxo(f'{tag}_plar', 'plaque', root, (.015, .5, .11), (xr - .03, 0, .6))
    boxo(f'{tag}_dessous', 'noir', root, (L - .5, 1.5, .1), (0, 0, .24))
    # becquet de coffre / essuie-glace
    boxo(f'{tag}_essuie', 'noir', root, (.03, .9, .015), (gh[0][0] - .06, 0, .915), (0, 0, 0))
    return root

voiture('berline', 4.36, False)
voiture('citadine', 3.92, True)

import os; os.makedirs('/home/claude/autos', exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT', export_normals=True, export_texcoords=False)
tot = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == 'MESH')
print('OK', OUT, 'faces', tot)
