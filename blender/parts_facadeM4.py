# immeuble d'angle : façades complètes sur les deux côtés (volets, boutiques), balcon d'angle au 1er étage
for k in range(NF):
    z = G + k * F + .7
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True, 1.55); window(x, z, -FY, 1, True, 1.55)
    for y in (-D * .22, D * .22):
        for sx in (-1, 1): side_window_sh(y, z, sx)
for x in (-W / 2 + 2.0, W / 2 - 2.0): box('verre', 2.2, .04, 2.3, x, FY - .02, .5); box('pierre', 2.6, .14, .3, x, FY - .07, 2.8)
for sx in (-1, 1): side_shop(0, sx)
door(0, 1.3)
stone_balcony(W / 2 - 2.0, G + .55, 2.2)
