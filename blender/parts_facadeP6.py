# façade à pans de pierre de taille : bandeaux, fenêtres à encadrements, porche cintré
for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True); window(x, z, -FY, 1, k > 0)
    box('pierre', W + .1, .2, .16, 0, FY - .1, z - .4)
shop_arch(0, 2.8); door(-W / 2 + 1.7); door(W / 2 - 1.7)
