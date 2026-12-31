# rez-de-chaussée en bossage de pierre, portail cintré au centre, deux boutiques
for z0 in [k * .55 for k in range(int(G / .55))]:
    for sx in (-1, 1): box('pierre', (W - 1.3) / 2 - 1.7, .06, .5, sx * (1.7 + ((W - 1.3) / 2 - 1.7) / 2), FY - .03, z0)
shop_arch(0, 2.6)
for x in (-W / 2 + 2.0, W / 2 - 2.0): box('verre', 1.9, .04, 2.3, x, FY - .07, .5); box('pierre', 2.3, .14, .3, x, FY - .09, 2.8)
# étage noble : balcon filant sur consoles, fenêtres à fronton
box('pierre', W - .8, .7, .16, 0, FY - .35, G - .02)
box('fer', W - .8, .04, .05, 0, FY - .68, G + 1.05); xx = -W / 2 + .5
while xx < W / 2 - .4: box('fer', .025, .025, .9, xx, FY - .68, G + .14); xx += (.24 if LITE else .12)
for k in range(NF):
    z = G + k * F + .7
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, k > 0, 1.7 if k == 0 else 1.55); window(x, z, -FY, 1, True, 1.55)
        if k == 0: pediment(x, z + 1.9)
sides()
