def side_window(y, z, sx, wh=1.6, shutters=False):
    xw = sx * W / 2; ww = 1.0
    box('verre', .04, ww, wh, xw + sx * .02, y, z)
    box('pierre', .1, ww + .3, .14, xw + sx * .06, y, z - .12)
    box('pierre', .1, ww + .34, .18, xw + sx * .05, y, z + wh)
    if not LITE:
        for sy in (-1, 1): box('pierre', .09, .17, wh, xw + sx * .045, y + sy * (ww / 2 + .085), z)
def sides():
    for k in range(NF):
        z = G + k * F + .7
        for y in (-D * .22, D * .22):
            for sx in (-1, 1): side_window(y, z, sx)
def stone_balcony(x, z, w=1.9):
    box('pierre', w, .62, .14, x, FY - .31, z)
    for dx in (-w / 2 + .2, w / 2 - .2): box('pierre', .16, .45, .3, x + dx, FY - .22, z - .3)
    box('fer', w, .04, .04, x, FY - .6, z + 1.05); xx = x - w / 2 + .06
    while xx <= x + w / 2: box('fer', .025, .025, .92, xx, FY - .6, z + .14); xx += (.24 if LITE else .12)
def pediment(x, z):
    poly_prism('pierre', [(x - .78, z), (x + .78, z), (x, z + .42)], .1, FY)
def side_window_sh(y, z, sx, wh=1.55):
    side_window(y, z, sx, wh)
    xw = sx * W / 2
    for sy in (-1, 1): box('volet', .05, .46, wh + .05, xw + sx * .03, y + sy * (.5 + .17 + .23), z - .02)
def side_shop(y, sx, w=2.2):
    xw = sx * W / 2
    box('verre', .04, w, 2.3, xw + sx * .02, y, .5); box('pierre', .14, w + .4, .3, xw + sx * .07, y, 2.8)
    for sy in (-1, 1): box('pierre', .14, .22, 2.8, xw + sx * .07, y + sy * (w / 2 + .11), 0)
