# galerie couverte au 1er étage : plancher, colonnettes blanches, garde-corps en ferronnerie, portes-fenêtres au fond
for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5)
        if k == 0: box('verre', 1.2, .04, 2.3, x, FY - .02, G + .2); box('fer', .05, .05, 2.3, x, FY - .045, G + .2)
        else: window(x, z, FY, -1, True)
        window(x, z, -FY, 1, False)
box('pierre', W - .2, .78, .16, 0, FY - .39, G - .02)
box('pierre', W - .2, .8, .22, 0, FY - .4, G + F - .32)
for i in range(NB + 1):
    x = -W / 2 + .3 + (W - .6) * i / NB
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=.1, radius2=.09, depth=F - .48)
    bmesh.ops.translate(bm, vec=(x, FY - .7, G + .14 + (F - .48) / 2), verts=bm.verts); parts['zinc'].append(bm)
box('fer', W - .6, .04, .05, 0, FY - .74, G + 1.1); box('fer', W - .6, .04, .04, 0, FY - .74, G + .25); x = -W / 2 + .4
while x < W / 2 - .3: box('fer', .025, .025, .85, x, FY - .74, G + .25); x += .14
# rez-de-chaussée : deux arcades et une porte cochère
shop_arch(-W / 2 + 2.0, 2.7); shop_arch(-W / 2 + 5.1, 2.7); door(W / 2 - 1.7, 1.8)
