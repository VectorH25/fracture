for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5); window(x, z, FY, -1, True); window(x, z, -FY, 1, k > 0)
# petit balcon en ferronnerie au 1er étage, travée centrale
box('pierre', 1.9, .55, .14, 0, FY - .27, G + .55)
box('fer', 1.9, .04, .04, 0, FY - .53, G + 1.6); x = -.9
while x <= .9: box('fer', .025, .025, .9, x, FY - .53, G + .69); x += .12
shop_arch(-W / 2 + 2.3, 3.0); door(W / 2 - 1.9)
box('verre', 1.6, .04, 2.2, .6, FY - .02, .5); box('pierre', 2.0, .12, .3, .6, FY - .06, 2.7)
