"""Cuts the two typefaces into whole pixels and writes them out as real fonts, so the lettering matches the drawing.
Sources: IM Fell English (SIL OFL 1.1) and Homemade Apple (Apache 2.0). The results carry new names, as the OFL asks."""
import io, sys
from fontTools.ttLib import TTFont
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from PIL import Image, ImageDraw, ImageFont

CHARS = [chr(c) for c in range(32, 127)] + list(" ’‘“”…×éèüöäçñáíóú·")
PX = 100


def cut(src, out, name, size, threshold, track=0, bold=0.0, stretch=1.0, subst=None):
    f = TTFont(src); f.flavor = None; b = io.BytesIO(); f.save(b); cmap = f.getBestCmap()
    SS = 8; big = ImageFont.truetype(io.BytesIO(b.getvalue()), size * SS); asc, desc = round(size * 0.95), round(size * 0.42)
    glyphs, metrics, cm, order = {}, {}, {}, [".notdef"]; p = TTGlyphPen(None); glyphs[".notdef"] = p.glyph(); metrics[".notdef"] = (size // 2 * PX, 0)
    for ch in CHARS:
        s = (subst or {}).get(ch, ch)
        if ord(s) not in cmap and ch not in " ×": continue
        if ch == " ": s = " "
        if ch == "×": s = "x"
        gn = f"u{ord(ch):04X}"; order.append(gn); cm[ord(ch)] = gn; pad = 4
        adv = big.getlength(s) * stretch / SS; im = Image.new("L", (int((adv + pad * 2 + size) * SS), (asc + desc) * SS), 0); d = ImageDraw.Draw(im); d.text((pad * SS, asc * SS), s, font=big, fill=255, anchor="ls", stroke_width=0)
        im = im.resize((int(im.width * stretch / SS), asc + desc), Image.BOX); px = im.load(); pen = TTGlyphPen(None); minx = 0
        for y in range(im.height):
            x = 0
            while x < im.width:                                               # merge runs, so there are no hairline seams
                if px[x, y] / 255 + bold >= threshold:
                    a = x
                    while x < im.width and px[x, y] / 255 + bold >= threshold: x += 1
                    X0, X1, Y0 = (a - pad) * PX, (x - pad) * PX, (asc - y - 1) * PX; minx = min(minx, X0)
                    pen.moveTo((X0, Y0)); pen.lineTo((X0, Y0 + PX)); pen.lineTo((X1, Y0 + PX)); pen.lineTo((X1, Y0)); pen.closePath()
                else: x += 1
        glyphs[gn] = pen.glyph(); metrics[gn] = (max(2, round(adv) + track) * PX, 0)
    fb = FontBuilder(size * PX, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cm); fb.setupGlyf(glyphs)
    fb.setupHorizontalMetrics({g: (metrics[g][0], glyphs[g].xMin if glyphs[g].numberOfContours else 0) for g in order}); fb.setupHorizontalHeader(ascent=asc * PX, descent=-desc * PX)
    fb.setupNameTable({"familyName": name, "styleName": "Regular"}); fb.setupOS2(sTypoAscender=asc * PX, sTypoDescender=-desc * PX, usWinAscent=asc * PX, usWinDescent=desc * PX); fb.setupPost(); fb.font.flavor = "woff2"; fb.save(out)
    print(name, size, len(order), "glyphs")


def drawn(txt, out, name, em=10, asc=8):
    """A face drawn by hand in a text file: one glyph a line, '#' is ink, rows from cap height down."""
    G = {}
    for l in open(txt, encoding="utf-8"):
        l = l.rstrip("\n")
        if len(l) > 2 and l[1] == "|": G[l[0]] = l[2:].split("/")
    if "'" in G:
        G["’"] = G["‘"] = G["'"]; G["“"] = G["”"] = G['"']; G["…"] = [".....", ".....", ".....", ".....", ".....", ".....", "#.#.#"]
        for c, base in {"é": "e", "è": "e", "ü": "u", "ö": "o", "ä": "a", "á": "a", "ó": "o", "í": "i", "ú": "u", "ñ": "n", "ç": "c"}.items(): r = list(G[base]); r[0] = (".#.#" if c in "üöä" else ".##." if c == "ñ" else "..#." if c != "è" else ".#..")[: len(r[0])].ljust(len(r[0]), "."); G[c] = r
    glyphs, metrics, cm, order = {}, {}, {}, [".notdef", "space"]; e = TTGlyphPen(None).glyph(); glyphs[".notdef"] = e; metrics[".notdef"] = (4 * PX, 0); glyphs["space"] = TTGlyphPen(None).glyph(); metrics["space"] = (3 * PX, 0); cm[32] = cm[160] = "space"
    for ch, rows in G.items():
        gn = f"u{ord(ch):04X}"; order.append(gn); cm[ord(ch)] = gn; pen = TTGlyphPen(None); W = max(map(len, rows))
        for y, r in enumerate(rows):
            x = 0
            while x < len(r):
                if r[x] == "#":
                    a = x
                    while x < len(r) and r[x] == "#": x += 1
                    Y = (asc - 2 - y) * PX + PX; pen.moveTo((a * PX, Y - PX)); pen.lineTo((a * PX, Y)); pen.lineTo((x * PX, Y)); pen.lineTo((x * PX, Y - PX)); pen.closePath()
                else: x += 1
        glyphs[gn] = pen.glyph(); metrics[gn] = ((W + 1) * PX, 0)
    fb = FontBuilder(em * PX, isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cm); fb.setupGlyf(glyphs); fb.setupHorizontalMetrics({g: (metrics[g][0], glyphs[g].xMin if glyphs[g].numberOfContours else 0) for g in order}); fb.setupHorizontalHeader(ascent=asc * PX, descent=-(em - asc) * PX)
    fb.setupNameTable({"familyName": name, "styleName": "Regular"}); fb.setupOS2(sTypoAscender=asc * PX, sTypoDescender=-(em - asc) * PX, usWinAscent=asc * PX, usWinDescent=(em - asc) * PX); fb.setupPost(); fb.font.flavor = "woff2"; fb.save(out); print(name, len(order), "glyphs")



if __name__ == "__main__":                                                    # pip install fonttools brotli pillow; then: python3 tools/make_fonts.py
    import pathlib
    root = pathlib.Path(__file__).parent.parent; N = root / "node_modules/@fontsource"; out = root / "src/fonts"
    drawn(root / "tools/lamplight.txt", out / "lamplight.woff2", "Lamplight")
    drawn(root / "tools/small-digits.txt", out / "small-digits.woff2", "Lamplight Small Digits", em=8, asc=6)
    cut(N / "im-fell-english/files/im-fell-english-latin-400-normal.woff2", out / "sign.woff2", "Fell Cut", 14, 0.4)
    cut(N / "homemade-apple/files/homemade-apple-latin-400-normal.woff2", out / "hand.woff2", "Hand Cut", 12, 0.34)
