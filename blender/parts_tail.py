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
    # faces invisibles retirées : face avant noyée dans le volume plein du mur, dessous au ras du sol, facettes minuscules
    big.normal_update(); kill = []
    for f in big.faces:
        c = f.calc_center_median(); q = c + f.normal * .02
        if abs(q.x) < W / 2 - .001 and abs(q.y) < D / 2 - .001 and .001 < q.z < H - .001 and k != 'enduit': kill.append(f)
        elif f.normal.z < -.9 and c.z < .02: kill.append(f)
        elif f.calc_area() < .0025: kill.append(f)
    bmesh.ops.delete(big, geom=kill, context='FACES')
    bmesh.ops.triangulate(big, faces=big.faces)
    tot += len(big.faces)
    me = bpy.data.meshes.new(k); big.to_mesh(me); big.free()
    ob = bpy.data.objects.new(k, me); bpy.context.collection.objects.link(ob); me.materials.append(M[k])
    for p in me.polygons: p.use_smooth = False
print('TRIANGLES', tot)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=86, export_apply=True)
print('EXPORT', OUT, os.path.getsize(OUT))
bpy.ops.wm.save_as_mainfile(filepath='/home/claude/pont1/pont1.blend')
