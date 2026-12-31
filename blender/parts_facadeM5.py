# maison étroite : arcade de boutique, deux étages à volets, loggia ouverte sous le toit
for k in range(NF - 1):
    z = G + k * F + .7
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True, 1.55); window(x, z, -FY, 1, True, 1.55)
zl = G + (NF - 1) * F
box('fer', W - 1.2, .04, F - .6, 0, FY - .02, zl + .15)                                   # fond sombre de la loggia
box('pierre', W - 1.0, .7, .14, 0, FY - .35, zl)                                           # sol de loggia en saillie
na = 3; aw = (W - 1.4) / na
for i in range(na + 1):
    x = -W / 2 + .7 + aw * i
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=.11, radius2=.09, depth=1.75)
    bmesh.ops.translate(bm, vec=(x, FY - .55, zl + .14 + .875), verts=bm.verts); parts['pierre'].append(bm)
for i in range(na):
    arc_ring('pierre', -W / 2 + .7 + aw * (i + .5), zl + 1.9, aw / 2 - .1, .16, .12, FY - .48, 8)
box('pierre', W - 1.0, .3, .5, 0, FY - .5, zl + 1.9 + aw / 2)
box('fer', W - 1.4, .04, .04, 0, FY - .62, zl + 1.0); xx = -W / 2 + .8
while xx < W / 2 - .7: box('fer', .025, .025, .85, xx, FY - .62, zl + .15); xx += (.24 if LITE else .12)
shop_arch(-W / 2 + 2.0, 2.4); door(W / 2 - 1.3, 1.1)
sides()
