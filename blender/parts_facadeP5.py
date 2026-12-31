# maison étroite de Pontarlier : deux travées, petite vitrine, porte, balconnet au 1er
for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True); window(x, z, -FY, 1, True)
box('pierre', W - 1.6, .45, .12, 0, FY - .22, G + .55)
box('fer', W - 1.6, .04, .04, 0, FY - .43, G + 1.5); x = -W / 2 + .85
while x <= W / 2 - .8: box('fer', .025, .025, .85, x, FY - .43, G + .67); x += .12
box('verre', 2.2, .04, 2.3, -W / 2 + 1.8, FY - .02, .5); box('pierre', 2.6, .12, .3, -W / 2 + 1.8, FY - .06, 2.8)
door(W / 2 - 1.4, 1.1)
