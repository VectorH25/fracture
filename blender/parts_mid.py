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

