# ---------- fenêtres des étages ----------
NB = 6; bw = W / NB
def window(x, z, fy, s, shutters=True):
    ww, wh = 1.15, 1.75
    box('verre', ww, .04, wh, x, fy + s * .02, z)                               # vitrage sombre
    box('fer', .05, .05, wh, x, fy + s * .045, z)                               # meneau
    box('fer', ww, .05, .05, x, fy + s * .045, z + wh * .62)                    # traverse
    box('pierre', ww + .3, .1, .14, x, fy + s * .06, z - .12)                   # appui
    box('pierre', ww + .34, .1, .18, x, fy + s * .05, z + wh)                   # linteau
    for sx in (-1, 1): box('pierre', .17, .09, wh, x + sx * (ww / 2 + .085), fy + s * .045, z)   # jambages
    if shutters:
        for sx in (-1, 1): box('volet', .5, .05, wh + .05, x + sx * (ww / 2 + .17 + .25), fy + s * .03, z - .02)

for k in range(NF):
    z = G + k * F + .72
    for i in range(NB):
        x = -W / 2 + bw * (i + .5)
        window(x, z, FY, -1, True)
        window(x, z, -FY, 1, k > 0)

# balcon filant en ferronnerie sur la moitié gauche du premier étage
bx0, bx1 = -W / 2 + .8, -.4; blen = bx1 - bx0; bxc = (bx0 + bx1) / 2
box('pierre', blen, .75, .14, bxc, FY - .37, G - .02)
for x in [bx0 + .55, bx1 - .55, bxc]: box('pierre', .16, .5, .32, x, FY - .25, G - .34)   # consoles
box('fer', blen, .05, .05, bxc, FY - .72, G + 1.05)
box('fer', blen, .04, .04, bxc, FY - .72, G + .2)
x = bx0 + .06
while x < bx1:
    box('fer', .025, .025, .88, x, FY - .72, G + .16); x += .13
for sx in (bx0 + .02, bx1 - .02): box('fer', .05, .74, .05, sx, FY - .37, G + 1.05)

# ---------- rez-de-chaussée : 3 arcades de boutique + porte cochère ----------
pier, aw = .75, 3.0
xs = [-W / 2 + 1.0 + aw / 2 + i * (aw + pier) for i in range(3)]
for x in xs:
    r = aw / 2; zs = 3.25 - r * .55
    arch_glass('verre', x, .62, zs, r - .05, FY - .01)
    # archivolte en pierre de taille et claveau
    arc_ring('pierre', x, zs, r, .26, .12, FY)
    for sx in (-1, 1): box('pierre', .26, .12, zs - .62, x + sx * (r + .13), FY - .06, .62)
    box('pierre', .34, .14, .46, x, FY - .07, zs + r - .05)
    box('fer', aw - .2, .05, .05, x, FY - .04, 1.55)                          # traverse de vitrine
    box('pierre', aw - .1, .14, .62, x, FY - .07, 0)                          # allège
# porte cochère (droite)
pcx, pcw = W / 2 - 2.6, 3.4
box('fer', pcw, .06, 3.3, pcx, FY - .03, 0)
box('pierre', pcw + .5, .16, .4, pcx, FY - .08, 3.3)
for sx in (-1, 1): box('pierre', .25, .16, 3.3, pcx + sx * (pcw / 2 + .125), FY - .08, 0)
for i in range(1, 8): box('zinc', .03, .03, 3.0, pcx - pcw / 2 + i * pcw / 8, FY - .07, .15)
# boutique / porte entre arcades et porte cochère
box('verre', 1.3, .04, 2.5, xs[-1] + aw / 2 + 1.55, FY - .02, .3)
box('pierre', 1.7, .12, .3, xs[-1] + aw / 2 + 1.55, FY - .06, 2.8)

