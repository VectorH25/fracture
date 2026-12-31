# immeuble d'angle de Pontarlier : vraies façades à volets sur les deux flancs, boutiques en rez-de-chaussée
for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True); window(x, z, -FY, 1, k > 0)
    for y in (-D * .3, 0, D * .3):
        for sx in (-1, 1): side_window_sh(y, z, sx, 1.7)
box('pierre', 1.9, .55, .14, 0, FY - .27, G + .55)
box('fer', 1.9, .04, .04, 0, FY - .53, G + 1.6); x = -.9
while x <= .9: box('fer', .025, .025, .9, x, FY - .53, G + .69); x += .12
shop_arch(-W / 2 + 2.3, 3.0); door(W / 2 - 1.9)
for sx in (-1, 1): side_shop(-D * .2, sx, 2.6); side_shop(D * .22, sx, 2.0)
