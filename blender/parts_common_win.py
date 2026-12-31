NB = max(2, round(W / 3.3)); bw = W / NB
def window(x, z, fy, s, shutters=True, wh=1.75):
    ww = 1.1
    box('verre', ww, .04, wh, x, fy + s * .02, z)
    box('fer', .05, .05, wh, x, fy + s * .045, z)
    box('fer', ww, .05, .05, x, fy + s * .045, z + wh * .62)
    box('pierre', ww + .3, .1, .14, x, fy + s * .06, z - .12)
    box('pierre', ww + .34, .1, .18, x, fy + s * .05, z + wh)
    if not LITE:
        for sx in (-1, 1): box('pierre', .17, .09, wh, x + sx * (ww / 2 + .085), fy + s * .045, z)
    if shutters:
        for sx in (-1, 1): box('volet', .5, .05, wh + .05, x + sx * (ww / 2 + .17 + .25), fy + s * .03, z - .02)
def shop_arch(x, aw):
    r = aw / 2; zs = 3.25 - r * .55
    arch_glass('verre', x, .62, zs, r - .05, FY - .01)
    arc_ring('pierre', x, zs, r, .26, .12, FY)
    for sx in (-1, 1): box('pierre', .26, .12, zs - .62, x + sx * (r + .13), FY - .06, .62)
    box('pierre', .34, .14, .46, x, FY - .07, zs + r - .05)
    box('fer', aw - .2, .05, .05, x, FY - .04, 1.55)
    box('pierre', aw - .1, .14, .62, x, FY - .07, 0)
def door(x, w=1.3):
    box('fer', w, .05, 2.6, x, FY - .03, 0)
    box('verre', w - .4, .04, 1.0, x, FY - .06, 1.3)
    box('pierre', w + .5, .14, .32, x, FY - .07, 2.6)
    for sx in (-1, 1): box('pierre', .22, .14, 2.6, x + sx * (w / 2 + .11), FY - .07, 0)
def dormer(x, arched=False):
    yf = FY + 1.0; zb = roof_z(yf) - .1; ww, wh = (1.4, 1.9) if arched else (1.1, 1.5); dep = 2.0
    box('zinc', ww + .3, dep, wh, x, yf + dep / 2, zb)
    box('verre', ww - .2, .04, wh - .35, x, yf - .02, zb + .12)
    box('zinc', ww + .4, .12, .1, x, yf - .04, zb)
    if arched:
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=(ww + .3) / 2, radius2=(ww + .3) / 2, depth=dep)
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(x, yf + dep / 2, zb + wh), verts=bm.verts)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, zb + wh), plane_no=(0, 0, 1), clear_inner=True)
        parts['zinc'].append(bm); arc_ring('zinc', x, zb + wh - .02, (ww - .2) / 2, .12, .06, yf - .02, 10)
    else:
        for sx in (-1, 1):
            bm = bmesh.new(); h2 = .55
            v = [bm.verts.new(p) for p in [(x, yf - .12, zb + wh + h2), (x, yf + dep, zb + wh + h2), (x + sx * (ww / 2 + .25), yf + dep, zb + wh - .05), (x + sx * (ww / 2 + .25), yf - .12, zb + wh - .05)]]
            bm.faces.new(v if sx > 0 else v[::-1]); parts['zinc'].append(bm)
        poly_prism('zinc', [(x - ww / 2 - .15, zb + wh), (x + ww / 2 + .15, zb + wh), (x, zb + wh + .55)], .05, yf)
def chimney(x, zinc=False):
    if zinc: box('zinc', .7, .8, 2.2, x, .35, H + ROOFUP + RISE - 1.0); box('zinc', .9, 1.0, .1, x, .35, H + ROOFUP + RISE + 1.2)
    else:
        box('brique', .8, .95, 2.4, x, .4, H + ROOFUP + RISE - 1.0); box('pierre', 1.0, 1.15, .14, x, .4, H + ROOFUP + RISE + 1.4)
        for dx in (-.18, .18): box('brique', .2, .2, .3, x + dx, .4, H + ROOFUP + RISE + 1.54)
