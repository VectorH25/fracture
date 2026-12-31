for k in range(NF):
    z = G + k * F + .7
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True, 1.6); window(x, z, -FY, 1, True, 1.6)
stone_balcony(0, G + .55)
for x in (-W / 2 + 1.9, 0, W / 2 - 1.9): shop_arch(x, 2.4)
sides()
