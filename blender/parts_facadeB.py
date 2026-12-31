for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True); window(x, z, -FY, 1, False)
# devanture droite : grande vitrine encadrée de pierre, bandeau d'enseigne, porte
vw = W - 4.2; vx = -W / 2 + .9 + vw / 2
box('verre', vw, .04, 2.4, vx, FY - .02, .65); box('pierre', vw + .4, .14, .65, vx, FY - .07, 0)
box('volet', vw + .4, .1, .5, vx, FY - .06, 3.15)
for sx in (-1, 1): box('pierre', .22, .14, 3.1, vx + sx * (vw / 2 + .11), FY - .07, 0)
door(W / 2 - 1.6, 1.2)
