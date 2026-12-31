# façade de brique rouge : encadrements de pierre claire, portail cintré, balcon filant
for k in range(NF):
    z = G + k * F + .7
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, k > 0, 1.6); window(x, z, -FY, 1, True, 1.55)
        if k == 0: pediment(x, z + 1.8)
box('pierre', W - .8, .7, .16, 0, FY - .35, G - .02)
box('fer', W - .8, .04, .05, 0, FY - .68, G + 1.05); xx = -W / 2 + .5
while xx < W / 2 - .4: box('fer', .025, .025, .9, xx, FY - .68, G + .14); xx += (.24 if LITE else .12)
box('pierre', W + .04, .1, G, 0, FY - .05, 0) if False else None
shop_arch(0, 2.6)
for x in (-W / 2 + 2.0, W / 2 - 2.0): box('verre', 1.9, .04, 2.3, x, FY - .03, .5); box('pierre', 2.3, .14, .3, x, FY - .08, 2.8)
sides()
