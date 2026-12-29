"""Draws the lettering of the name at the gate and of all headings, and writes it as a small web font.

Capitals, figures and the signs that headings need; small letters look like capitals. Each one is laid out as centre lines, which get one even stroke with rounded
turns; stems and bars are kept apart by one gap.
Needs: pip install fonttools brotli skia-pathops
Run:   python scripts/display-font.py src/styles/display.woff2
"""
import math
import sys
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from pathops import LineCap, LineJoin, Path, PathOp, op, simplify

CAP = 700
T = 124 # stroke
H = T / 2
GAP = 38
SIDE = 47 # room left and right of a letter
TOP, MID, LOW = CAP - H, CAP / 2, H


def line(*points, width=T):
    """A stroke along the points; a third number rounds that corner (radius of the centre line)."""
    path = Path()
    pen = path.getPen()
    pen.moveTo(points[0][:2])
    for (ax, ay, *_), (x, y, *r), (bx, by, *_) in zip(points, points[1:], points[2:]):
        if not r:
            pen.lineTo((x, y))
            continue
        a, b = math.atan2(ay - y, ax - x), math.atan2(by - y, bx - x)
        between = abs((a - b + math.pi) % (2 * math.pi) - math.pi)
        reach = r[0] / math.tan(between / 2)
        bend = 4 / 3 * math.tan((math.pi - between) / 4) * r[0]
        at = lambda angle, d: (x + math.cos(angle) * d, y + math.sin(angle) * d)
        pen.lineTo(at(a, reach))
        pen.curveTo(at(a, reach - bend), at(b, reach - bend), at(b, reach))
    pen.lineTo(points[-1][:2])
    pen.endPath()
    path.stroke(width, LineCap.BUTT_CAP, LineJoin.MITER_JOIN, 10)
    return path


def swoop(start, c1, c2, end, width):
    path = Path()
    pen = path.getPen()
    pen.moveTo(start)
    pen.curveTo(c1, c2, end)
    pen.endPath()
    path.stroke(width, LineCap.BUTT_CAP, LineJoin.MITER_JOIN, 10)
    return path


def area(*points):
    path = Path()
    pen = path.getPen()
    pen.moveTo(points[0])
    for p in points[1:]:
        pen.lineTo(p)
    pen.closePath()
    return path


def join(a, b):
    return op(a, b, PathOp.UNION)


def cut(path, width):
    """Level ends: slanted strokes are drawn too long and end at the line."""
    return op(path, area((-200, 0), (width + 200, 0), (width + 200, CAP), (-200, CAP)), PathOp.INTERSECTION)


def S():
    w, r = 640, 118
    return line((w - 14, TOP), (H, TOP, r), (H, MID, r), (w - H, MID, r), (w - H, LOW, r), (14, LOW))


def H_():
    w = 650
    return join(line((H, 0), (H, CAP)), join(line((w - H, 0), (w - H, CAP)), line((T + GAP, MID), (w - H, MID))))


def U():
    w, r = 650, 170
    return line((H, CAP), (H, LOW, r), (w - H, LOW, r), (w - H, CAP))


def B():
    w, r = 650, 118
    upper = w - H - 26 # the upper bowl is a little narrower
    return line((T + GAP, MID), (upper, MID, r), (upper, TOP, r), (H, TOP), (H, LOW), (w - H, LOW, r), (w - H, MID, r), (w - 240, MID))


def A():
    w, peak = 790, 712
    mid = w / 2
    legs = cut(line((mid - (mid - 66) * 1.2, peak - peak * 1.2), (mid, peak), (mid + (mid - 66) * 1.2, peak - peak * 1.2)), w)
    # The bar leaves a gap at the left leg and sweeps up into the right one
    bar = swoop((60, -60), (215, 170), (350, 218), (610, 218), T - 8)
    left = line((mid - (mid - 66) * 1.2, peak - peak * 1.2), (mid, peak), width=T + 2 * GAP)
    return join(legs, op(cut(bar, w), left, PathOp.DIFFERENCE))


def M():
    w, r, y = 850, 66, 858
    return cut(line((H, 0), (H, y, r), (w / 2, 96, 34), (w - H, y, r), (w - H, 0)), w)


def K():
    w = 640
    arms = cut(line((w + 30, CAP + 100), (T + GAP + 40, MID, 60), (w + 30, -100)), w)
    return join(line((H, 0), (H, CAP)), arms)


def L():
    w, r = 570, 118
    return line((H, CAP), (H, LOW, r), (w, LOW))


def dot():
    w = 148
    return line((0, w / 2), (w, w / 2), width=w)


def loop(w, r):
    """A closed ring with four rounded corners."""
    return line((w / 2 - 2, TOP), (H, TOP, r), (H, LOW, r), (w - H, LOW, r), (w - H, TOP, r), (w / 2 - 3, TOP))


def all_of(first, *rest):
    for path in rest:
        first = join(first, path)
    return first


def C(w=620, r=118):
    return line((w - 10, TOP), (H, TOP, r), (H, LOW, r), (w - 10, LOW))


def D():
    w, r = 660, 170
    return line((H, MID), (H, TOP), (w - H, TOP, r), (w - H, LOW, r), (H, LOW), (H, MID - 2))


def E():
    w = 600
    return join(C(w), line((T + GAP, MID), (w - 40, MID)))


def F():
    w = 590
    return join(line((w - 10, TOP), (H, TOP, 118), (H, 0)), line((T + GAP, MID - 14), (w - 50, MID - 14)))


def G():
    w, r = 660, 118
    return line((w - 20, TOP), (H, TOP, r), (H, LOW, r), (w - H, LOW, r), (w - H, MID - 6), (w / 2 - 10, MID - 6))


def I():
    return line((H, 0), (H, CAP))


def J():
    w, r = 560, 118
    return line((w - H, CAP), (w - H, LOW, r), (10, LOW))


def N():
    w, r, y = 670, 60, 858
    return cut(line((H, 0), (H, y, r), (w - H, CAP - y, r), (w - H, CAP)), w)


def O():
    return loop(700, 170)


def P():
    w, low = 630, 262
    return line((H, 0), (H, TOP), (w - H, TOP, 118), (w - H, low, 118), (T + GAP, low))


def Q():
    return join(loop(700, 170), cut(line((400, 262), (740, -62)), 740))


def R():
    w = 640
    return join(P(), cut(line((w - 352, 292), (w - 40, -70)), w))


def T_():
    w = 620
    return join(line((0, TOP), (w, TOP)), line((w / 2, 0), (w / 2, CAP - T - GAP)))


def V():
    w, low = 770, -12
    mid = w / 2
    return cut(line((mid - (mid - 66) * 1.2, low + (CAP - low) * 1.2), (mid, low), (mid + (mid - 66) * 1.2, low + (CAP - low) * 1.2)), w)


def W():
    w, r, y = 990, 66, -158
    return cut(line((H, CAP), (H + 60, y, r), (w / 2, CAP - 96, 34), (w - H - 60, y, r), (w - H, CAP)), w)


def X():
    w = 700
    return join(cut(line((16, -70), (w - 16, CAP + 70)), w), cut(line((16, CAP + 70), (w - 16, -70)), w))


def Y():
    w = 700
    mid = w / 2
    return join(cut(line((20, CAP + 60), (mid, 292), (w - 20, CAP + 60)), w), line((mid, 0), (mid, 330)))


def Z():
    w = 620
    return line((14, TOP), (w - 76, TOP, 40), (76, LOW, 40), (w - 14, LOW))


# --- Figures. All but the one are equally wide. ---
FIG, BEND = 600, 118


def one():
    return line((0, TOP), (190, TOP), (190, 0))


def two():
    w, r = FIG, BEND
    return line((14, TOP), (w - H, TOP, r), (w - H, MID, r), (H, MID, r), (H, LOW), (w - 10, LOW))


def three():
    w, r = FIG, BEND
    return join(line((14, TOP), (w - H, TOP, r), (w - H, LOW, r), (14, LOW)), line((90, MID), (w - T - GAP, MID)))


def four():
    w = FIG
    return join(line((H, CAP), (H, 230, 90), (w, 230)), line((w - 150, 0), (w - 150, 470)))


def five():
    w, r = FIG, BEND
    return line((w - 24, TOP), (H, TOP), (H, MID + 20), (w - H, MID + 20, r), (w - H, LOW, r), (14, LOW))


def six():
    w, r = FIG, BEND
    return line((w - 30, TOP), (H, TOP, r), (H, LOW, r), (w - H, LOW, r), (w - H, MID + 20, r), (T + GAP, MID + 20))


def seven():
    w = FIG
    return cut(line((0, TOP), (w - 80, TOP, 40), (190, -60)), w)


def eight():
    return join(loop(FIG, BEND), line((T + GAP, MID), (FIG - T - GAP, MID)))


def nine():
    w, r = FIG, BEND
    return line((30, LOW), (w - H, LOW, r), (w - H, TOP, r), (H, TOP, r), (H, MID - 20, r), (w - T - GAP, MID - 20))


# --- Signs ---
def comma():
    return area((0, 148), (148, 148), (148, 30), (70, -120), (0, -120), (44, 0), (0, 0))


def apostrophe():
    return area((0, CAP), (138, CAP), (138, CAP - 120), (76, CAP - 250), (6, CAP - 250), (44, CAP - 138), (0, CAP - 138))


def hyphen():
    return line((0, MID), (300, MID), width=T - 10)


def slash():
    return cut(line((30, -70), (400, CAP + 70), width=T - 14), 460)


def colon():
    return join(dot(), line((0, 430), (148, 430), width=148))


def plus():
    return join(line((0, MID), (460, MID)), line((230, MID - 230), (230, MID + 230)))


def ampersand():
    # An E whose middle bar runs through a stem, as in quick handwriting
    w = 640
    return all_of(line((w - 90, TOP), (H, TOP, BEND), (H, MID, 90), (w, MID)), line((H + 60, MID), (H, MID, 60), (H, LOW, BEND), (w - 150, LOW, BEND), (w - 150, 470)))


def question():
    w = 560
    return join(line((14, TOP), (w - H, TOP, BEND), (w - H, MID - 20, BEND), (w / 2, MID - 20, 60), (w / 2, 186)), line((w / 2 - 74, 74), (w / 2 + 74, 74), width=148))


def exclamation():
    return join(dot(), line((74, 186), (74, CAP), width=T))


def bracket(turn):
    return line((230, CAP + 20), (H, CAP + 20 - 130, 110), (H, -20 + 130, 110), (230, -20)) if turn else line((0, CAP + 20), (230 - H, CAP + 20 - 130, 110), (230 - H, -20 + 130, 110), (0, -20))


KERN = '''feature kern {
  @round = [O Q C G D];
  pos A period -30; pos L A -54; pos H A -20; pos A M -20;
  pos A T -90; pos T A -90; pos A V -110; pos V A -110; pos A Y -100; pos Y A -100; pos A W -60; pos W A -60;
  pos L T -90; pos L Y -90; pos L V -90; pos P A -80; pos F A -70; pos T period -90; pos V period -90; pos Y period -90; pos P period -110; pos F period -100;
  pos R T -20; pos T O -20; pos K O -30; pos A G -24; pos G A -14; pos D A -24; pos R A -10; pos A I -14; pos I A -14;
  pos L apostrophe -110; pos T apostrophe -10; pos apostrophe S -30;
} kern;'''

FIGURES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
SIGNS = {
    'period': ('.', dot()), 'comma': (',', comma()), 'apostrophe': ("'\u2019", apostrophe()), 'hyphen': ('-\u2010\u2011\u2013', hyphen()),
    'slash': ('/', slash()), 'colon': (':', colon()), 'plus': ('+', plus()), 'ampersand': ('&', ampersand()), 'question': ('?', question()),
    'exclam': ('!', exclamation()), 'parenleft': ('(', bracket(True)), 'parenright': (')', bracket(False)),
}


def build(out):
    letters = {
        'A': A(), 'B': B(), 'C': C(), 'D': D(), 'E': E(), 'F': F(), 'G': G(), 'H': H_(), 'I': I(), 'J': J(), 'K': K(), 'L': L(), 'M': M(),
        'N': N(), 'O': O(), 'P': P(), 'Q': Q(), 'R': R(), 'S': S(), 'T': T_(), 'U': U(), 'V': V(), 'W': W(), 'X': X(), 'Y': Y(), 'Z': Z(),
        'zero': loop(FIG, BEND), 'one': one(), 'two': two(), 'three': three(), 'four': four(), 'five': five(), 'six': six(), 'seven': seven(), 'eight': eight(), 'nine': nine(),
        **{name: draw for name, (_, draw) in SIGNS.items()},
    }
    glyphs, metrics = {'.notdef': TTGlyphPen(None).glyph(), 'space': TTGlyphPen(None).glyph()}, {'.notdef': (500, 0), 'space': (310, 0)}
    for name, path in letters.items():
        path = simplify(path, fix_winding=True, clockwise=True)
        path.convertConicsToQuads()
        pen = TTGlyphPen(None)
        x0, _, x1, _ = path.bounds
        moved = Path()
        path.draw(TransformPen(moved.getPen(), (1, 0, 0, 1, SIDE - x0, 0)))
        moved.draw(pen)
        glyphs[name] = pen.glyph()
        metrics[name] = (round(x1 - x0 + 2 * SIDE), SIDE)
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(list(glyphs))
    # Small letters look the same, so that the name keeps its usual spelling in the page
    fb.setupCharacterMap({ord(' '): 'space', 0xA0: 'space', **{ord(c): name for name, (which, _) in SIGNS.items() for c in which}, **{ord('0') + i: n for i, n in enumerate(FIGURES)}, **{ord(c): n for n in letters if len(n) == 1 for c in (n, n.lower())}})
    fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=850, descent=-150)
    fb.setupNameTable({'familyName': 'Campus Display', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=850, sTypoDescender=-150, usWinAscent=850, usWinDescent=150, sCapHeight=CAP)
    fb.setupPost(keepGlyphNames=False)
    addOpenTypeFeaturesFromString(fb.font, KERN)
    fb.font.flavor = 'woff2'
    fb.save(out)


build(sys.argv[1])
