for k in range(NF):
    z = G + k * F + .7
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True, 1.55); window(x, z, -FY, 1, True, 1.55)
    if k < NF - 1: stone_balcony(0, G + k * F + .55, 1.7)
shop_arch(-W / 2 + 2.0, 2.6); shop_arch(-W / 2 + 5.0, 2.6); door(W / 2 - 1.7, 1.4)
sides()
