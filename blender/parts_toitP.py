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

