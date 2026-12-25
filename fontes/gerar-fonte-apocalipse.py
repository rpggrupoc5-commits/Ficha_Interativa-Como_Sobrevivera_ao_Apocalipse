#!/usr/bin/env python3
"""Apocalipse Display — fonte display original do projeto Como Sobreviver ao Apocalipse.

Desenho próprio por coordenadas: maiúsculas condensadas e pesadas, terminais
chanfrados e rachaduras mínimas. Não traça nem copia glifos de imagem alguma.
O efeito metal/enferrujado/fogo é CSS, separado do desenho da fonte.
"""
import math, os
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

CAP, STROKE = 720, 132
GLYPHS, WIDTHS = {}, {}

def quad(p, q, w=STROKE):
    dx, dy = q[0]-p[0], q[1]-p[1]; n = math.hypot(dx, dy) or 1
    nx, ny = -dy/n*w/2, dx/n*w/2
    return [(p[0]+nx,p[1]+ny),(q[0]+nx,q[1]+ny),(q[0]-nx,q[1]-ny),(p[0]-nx,p[1]-ny)]

class Hole(list): pass

def _normal(p, q):
    dx, dy = q[0]-p[0], q[1]-p[1]; n = math.hypot(dx, dy) or 1
    return (-dy/n, dx/n), (dx/n, dy/n)

def path(points, w=STROKE):
    """Contorno único com junções em esquadria: sem serrilha nas curvas."""
    pts = [(float(x), float(y)) for x, y in points]
    closed = math.hypot(pts[0][0]-pts[-1][0], pts[0][1]-pts[-1][1]) < 1
    if closed: pts = pts[:-1]
    def offsets(sign):
        out = []
        rng = range(len(pts)) if closed else range(len(pts))
        for i in rng:
            if closed:
                prev, nxt = pts[i-1], pts[(i+1) % len(pts)]
            elif i == 0:
                prev, nxt = pts[0], pts[1]
            elif i == len(pts)-1:
                prev, nxt = pts[-2], pts[-1]
            else:
                prev, nxt = pts[i-1], pts[i+1]
            n1, _ = _normal(prev, pts[i]); n2, _ = _normal(pts[i], nxt)
            if not closed and i == 0: n1 = n2
            if not closed and i == len(pts)-1: n2 = n1
            mx, my = (n1[0]+n2[0])*sign, (n1[1]+n2[1])*sign
            m = math.hypot(mx, my) or 1
            scale = min(1.45, 1/max(.55, m/2)) * w/2
            out.append((pts[i][0]+mx/m*scale, pts[i][1]+my/m*scale))
        return out
    left, right = offsets(1), offsets(-1)
    if closed:
        return [left, Hole(reversed(right))]
    return [left + list(reversed(right))]

def crack(x, y, dx, dy, w=10):
    # fenda fina totalmente dentro da haste: contorno invertido vira buraco
    return list(reversed(quad((x,y),(x+dx,y+dy),w)))

def orient(contour, positive=True):
    area = sum(x1*y2-x2*y1 for (x1,y1),(x2,y2) in zip(contour, contour[1:]+contour[:1]))
    return contour if (area > 0) == positive else list(reversed(contour))

def add(name, contours, width=None, cracks=()):
    GLYPHS[name] = [orient(c, not isinstance(c, Hole)) for c in contours] + [orient(c, False) for c in cracks]
    if width is None:
        width = max(x for c in contours for x,y in c) + 62
    WIDTHS[name] = int(round(width))

def arc(cx, cy, rx, ry, a0, a1, steps=10):
    return [(cx+rx*math.cos(math.radians(a0+(a1-a0)*i/steps)),
             cy+ry*math.sin(math.radians(a0+(a1-a0)*i/steps))) for i in range(steps+1)]

L = {}
L['A'] = path([(72,0),(232,CAP),(392,0)]) + path([(132,238),(332,238)],104)
L['B'] = path([(82,0),(82,CAP)]) + path([(82,CAP),(272,CAP),(348,612),(322,478),(238,398),(82,398)]) + path([(238,398),(338,330),(356,150),(282,0),(82,0)])
L['C'] = path(arc(238,360,166,360,52,308,12))
L['D'] = path([(82,0),(82,CAP)]) + path([(82,CAP),(238,CAP),(360,540),(360,180),(238,0),(82,0)])
L['E'] = path([(356,CAP),(82,CAP),(82,0),(366,0)]) + path([(82,372),(302,372)],104)
L['F'] = path([(356,CAP),(82,CAP),(82,0)]) + path([(82,372),(292,372)],104)
L['G'] = path(arc(238,360,166,360,52,322,12)) + path([(404,300),(258,300)],104) + path([(404,300),(404,96)],104)
L['H'] = path([(82,0),(82,CAP)]) + path([(382,0),(382,CAP)]) + path([(82,360),(382,360)],104)
L['I'] = path([(232,0),(232,CAP)]) + path([(92,CAP),(372,CAP)],104) + path([(92,0),(372,0)],104)
L['J'] = path([(372,CAP),(372,170),(300,38),(168,0),(82,74)])
L['K'] = path([(82,0),(82,CAP)]) + path([(382,CAP),(118,330)]) + path([(196,398),(392,0)])
L['L'] = path([(82,CAP),(82,0),(366,0)])
L['M'] = path([(72,0),(72,CAP),(232,300),(392,CAP),(392,0)])
L['N'] = path([(72,0),(72,CAP),(392,0),(392,CAP)])
L['O'] = path(arc(232,360,160,360,0,360,16))
L['P'] = path([(82,0),(82,CAP),(282,CAP),(366,590),(338,442),(238,372),(82,372)])
L['Q'] = path(arc(232,360,160,360,0,360,16)) + path([(268,150),(420,-24)],104)
L['R'] = L['P'] + path([(222,372),(392,0)])
L['S'] = path([(378,626),(300,CAP),(158,CAP),(82,596),(104,452),(232,372),(356,306),(382,150),(300,0),(142,0),(70,96)])
L['T'] = path([(42,CAP),(422,CAP)]) + path([(232,CAP),(232,0)])
L['U'] = path([(82,CAP),(82,170),(160,36),(304,36),(382,170),(382,CAP)])
L['V'] = path([(62,CAP),(232,0),(402,CAP)])
L['W'] = path([(42,CAP),(132,0),(232,430),(332,0),(422,CAP)])
L['X'] = path([(72,CAP),(392,0)]) + path([(392,CAP),(72,0)])
L['Y'] = path([(62,CAP),(232,372),(402,CAP)]) + path([(232,372),(232,0)])
L['Z'] = path([(72,CAP),(392,CAP),(92,0),(402,0)])
D = {}
D['zero'] = path(arc(222,360,150,360,0,360,16)) + path([(128,110),(316,610)],54)
D['one'] = path([(128,560),(252,CAP),(252,0)]) + path([(102,0),(382,0)],104)
D['two'] = path([(82,596),(170,CAP),(322,CAP),(382,540),(340,360),(92,0),(392,0)])
D['three'] = path([(82,626),(190,CAP),(326,CAP),(382,540),(306,392),(190,372)]) + path([(190,372),(330,322),(382,150),(300,0),(142,0),(70,96)])
D['four'] = path([(300,CAP),(72,238),(422,238)]) + path([(300,CAP),(300,0)])
D['five'] = path([(382,CAP),(102,CAP),(92,420),(282,452),(382,330),(366,130),(272,0),(122,0),(70,110)])
D['six'] = path([(372,626),(252,CAP),(130,560),(82,300),(118,96),(238,0),(356,66),(392,240),(330,392),(196,420),(96,330)])
D['seven'] = path([(62,CAP),(402,CAP),(232,0)])
D['eight'] = path(arc(232,532,138,188,0,360,14)) + path(arc(232,188,152,188,0,360,14))
D['nine'] = path([(92,96),(212,0),(334,160),(382,420),(346,624),(226,CAP),(108,654),(72,480),(134,328),(268,300),(368,390)])
CRACKS = {'A':[crack(150,470,34,-72)],'C':[crack(96,430,26,-66)],'E':[crack(82,540,30,-70)],
 'M':[crack(72,520,28,-64)],'O':[crack(92,470,24,-62)],'P':[crack(82,210,30,-68)],
 'R':[crack(82,540,28,-64)],'S':[crack(330,250,-24,-58)],'T':[crack(232,470,26,-62)]}
for ch, contours in L.items(): add(ch, contours, cracks=CRACKS.get(ch,()))
for name, contours in D.items(): add(name, contours)

def accent(kind, cx=232):
    y = 812
    if kind=='acute': return [quad((cx-58,y),(cx+62,y+118),54)]
    if kind=='grave': return [quad((cx+58,y),(cx-62,y+118),54)]
    if kind=='circumflex': return path([(cx-86,y),(cx,y+118),(cx+86,y)],54)
    if kind=='tilde': return path([(cx-92,y+42),(cx-34,y+104),(cx+34,y+8),(cx+92,y+70)],48)
    if kind=='diaeresis': return [[(cx-92,y),(cx-34,y),(cx-34,y+62),(cx-92,y+62)],[(cx+34,y),(cx+92,y),(cx+92,y+62),(cx+34,y+62)]]
    return []
ACC = {'Á':('A','acute'),'À':('A','grave'),'Â':('A','circumflex'),'Ã':('A','tilde'),'Ä':('A','diaeresis'),
 'É':('E','acute'),'Ê':('E','circumflex'),'Í':('I','acute'),'Ó':('O','acute'),'Ô':('O','circumflex'),
 'Õ':('O','tilde'),'Ú':('U','acute'),'Ü':('U','diaeresis'),'Ñ':('N','tilde')}
NAMES = {'Á':'Aacute','À':'Agrave','Â':'Acircumflex','Ã':'Atilde','Ä':'Adieresis','É':'Eacute','Ê':'Ecircumflex',
 'Í':'Iacute','Ó':'Oacute','Ô':'Ocircumflex','Õ':'Otilde','Ú':'Uacute','Ü':'Udieresis','Ñ':'Ntilde','Ç':'Ccedilla'}
for ch,(base,kind) in ACC.items():
    cx = WIDTHS[base]/2 - 20
    add(NAMES[ch], GLYPHS[base] + accent(kind,cx), WIDTHS[base])
add('Ccedilla', GLYPHS['C'] + path([(282,-42),(282,-128),(196,-190),(112,-142)],48), WIDTHS['C'])

P = {
 'space':([],300),'period':([[(70,0),(176,0),(176,106),(70,106)]],246),
 'comma':([[(150,110),(238,110),(150,-92),(66,-92),(112,8),(66,8)]],280),
 'colon':([[(70,470),(176,470),(176,576),(70,576)],[(70,0),(176,0),(176,106),(70,106)]],246),
 'semicolon':([[(70,470),(176,470),(176,576),(70,576)],[(150,110),(238,110),(150,-92),(66,-92),(112,8),(66,8)]],280),
 'exclam':(path([(123,250),(123,CAP)],106)+[[(70,0),(176,0),(176,106),(70,106)]],246),
 'question':(path([(82,596),(170,CAP),(322,CAP),(382,540),(330,390),(232,318),(232,238)])+[[(179,0),(285,0),(285,106),(179,106)]],460),
 'hyphen':(path([(62,300),(322,300)],92),384),'endash':(path([(42,300),(382,300)],92),424),
 'emdash':(path([(22,300),(502,300)],92),544),
 'quotesingle':([quad((150,560),(96,CAP),62)],246),'quotedbl':([quad((96,560),(52,CAP),58),quad((226,560),(182,CAP),58)],300),
 'parenleft':(path(arc(300,360,190,470,105,255,10),92),330),'parenright':(path(arc(30,360,190,470,-75,75,10),92),330),
 'slash':(path([(92,-40),(372,760)],92),460),'backslash':(path([(92,760),(372,-40)],92),460),
 'ampersand':(path([(360,110),(150,430),(110,610),(210,CAP),(330,620),(250,430),(420,80)])+path([(250,250),(420,0)],92),500),
 'percent':(path(arc(140,560,92,150,0,360,12),72)+path([(380,-20),(110,740)],72)+path(arc(360,160,92,150,0,360,12),72),540),
 'plus':(path([(232,110),(232,610)],96)+path([(62,360),(402,360)],96),464),
 'equal':(path([(62,470),(402,470)],92)+path([(62,250),(402,250)],92),464),
 'degree':(path(arc(150,610,96,110,0,360,12),62),320),
 'ordmasculine':(path(arc(180,560,120,160,0,360,12),72)+path([(62,300),(298,300)],72),360),
 'ordfeminine':(path(arc(180,500,120,220,0,360,12),72)+path([(62,180),(298,180)],72),360),
 'at':(path(arc(262,330,210,330,0,360,16),76)+path(arc(262,330,104,180,0,360,12),66)+path([(366,150),(366,470)],66),560),
 'numbersign':(path([(170,-20),(230,740)],76)+path([(350,-20),(410,740)],76)+path([(42,470),(522,470)],76)+path([(42,250),(522,250)],76),564),
 'asterisk':(path([(232,250),(232,670)],76)+path([(72,350),(392,570)],76)+path([(392,350),(72,570)],76),464),
 'underscore':(path([(42,-90),(422,-90)],76),464),
 'bullet':(path(arc(150,320,92,92,0,360,12),92),300),
 'guilsinglleft':(path([(320,560),(110,360),(320,160)],92),400),
 'guilsinglright':(path([(110,560),(320,360),(110,160)],92),400),
}
for name,(contours,width) in P.items(): add(name, contours, width)
add('.notdef', [[(60,-20),(404,-20),(404,740),(60,740)]], 464, cracks=[[(150,80),(314,80),(314,640),(150,640)]])

CMAP = {ord(c):c for c in L}
CMAP.update({ord(c.lower()):c for c in L})
CMAP.update({ord(str(i)):n for i,n in enumerate(['zero','one','two','three','four','five','six','seven','eight','nine'])})
CMAP.update({ord(ch):NAMES[ch] for ch in NAMES})
CMAP.update({ord(ch.lower()):NAMES[ch] for ch in NAMES})
for ch,name in {' ': 'space','.':'period',',':'comma',':':'colon',';':'semicolon','!':'exclam','?':'question',
 '-':'hyphen','–':'endash','—':'emdash',"'":'quotesingle','"':'quotedbl','(':'parenleft',')':'parenright',
 '/':'slash','\\':'backslash','&':'ampersand','%':'percent','+':'plus','=':'equal','°':'degree',
 'º':'ordmasculine','ª':'ordfeminine','@':'at','#':'numbersign','*':'asterisk','_':'underscore',
 '•':'bullet','‹':'guilsinglleft','›':'guilsinglright','¡':'exclam','¿':'question'}.items():
    CMAP[ord(ch)] = name

def build(path, flavor=None):
    order = ['.notdef'] + [n for n in GLYPHS if n != '.notdef']
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(CMAP)
    glyphs = {}
    for name in order:
        pen = TTGlyphPen(None)
        for contour in GLYPHS[name]:
            pen.moveTo(contour[0])
            for pt in contour[1:]: pen.lineTo(pt)
            pen.closePath()
        glyphs[name] = pen.glyph()
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({n:(WIDTHS[n], 40) for n in order})
    fb.setupHorizontalHeader(ascent=960, descent=-240)
    fb.setupNameTable({'familyName':'Apocalipse Display','styleName':'Regular',
        'uniqueFontIdentifier':'Apocalipse Display 1.0 - Como Sobreviver ao Apocalipse',
        'fullName':'Apocalipse Display Regular','psName':'ApocalipseDisplay-Regular',
        'version':'Version 1.0','copyright':'Copyright 2026 Campos - Como Sobreviver ao Apocalipse',
        'licenseDescription':'Fonte original do projeto Como Sobreviver ao Apocalipse. Uso interno e nos produtos do projeto; redistribuicao isolada nao autorizada.'})
    fb.setupOS2(sTypoAscender=960, sTypoDescender=-240, sTypoLineGap=60,
                usWinAscent=960, usWinDescent=240, sCapHeight=CAP, sxHeight=520,
                fsSelection=0x40, usWeightClass=800, usWidthClass=3)
    fb.setupPost()
    fb.font['head'].unitsPerEm = 1000
    if flavor: fb.font.flavor = flavor
    fb.save(path)

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    build(os.path.join(here,'ApocalipseDisplay-Regular.ttf'))
    build(os.path.join(here,'ApocalipseDisplay-Regular.woff2'), 'woff2')
    print('glifos', len(GLYPHS), 'cmap', len(CMAP))
