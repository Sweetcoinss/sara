"""Generate procedural SARA wall pictures (gallery) replacing assets/gallery/*.webp.

10 variants, 1250x1000 (aspect 1.25 exactly, no crop in game), each with
big SARA lettering + Arabic سارة, different theme per image.
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
import arabic_reshaper
from bidi.algorithm import get_display

OUT_DIR = Path(r"C:\Users\RDP.runnervmadfh8\Downloads\sara\assets\gallery")
W, H = 1250, 1000

FONT_BOLD = r"C:\Windows\Fonts\arialbd.ttf"
FONT_REG = r"C:\Windows\Fonts\arial.ttf"
FONT_TAHOMA = r"C:\Windows\Fonts\tahoma.ttf"
FONT_MONO = r"C:\Windows\Fonts\courbd.ttf"

FILES = [
    "sarah-birthday-1.webp",
    "sarah-birthday-2.webp",
    "elegant-birthday-1.webp",
    "elegant-birthday-2.webp",
    "elegant-birthday-3.webp",
    "elegant-birthday-4.webp",
    "elegant-birthday-5.webp",
    "elegant-birthday-6.webp",
    "elegant-birthday-7.webp",
    "elegant-birthday-8.webp",
]


def ar(text):
    return get_display(arabic_reshaper.reshape(text))


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def vgradient(size, stops):
    """stops: list of (pos0..1, (r,g,b))"""
    w, h = size
    img = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        for i in range(len(stops) - 1):
            p0, c0 = stops[i]
            p1, c1 = stops[i + 1]
            if p0 <= t <= p1:
                f = 0 if p1 == p0 else (t - p0) / (p1 - p0)
                img.putpixel((0, y), lerp(c0, c1, f))
                break
    return img.resize((w, h))


def bokeh(d, rnd, n, colors, rmin=18, rmax=90, alpha=60):
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    for _ in range(n):
        x = rnd.uniform(-40, W + 40)
        y = rnd.uniform(-40, H + 40)
        r = rnd.uniform(rmin, rmax)
        c = rnd.choice(colors) + (rnd.randint(alpha // 2, alpha),)
        od.ellipse([x - r, y - r, x + r, y + r], fill=c)
    return overlay


def sparkle(d, cx, cy, s, color, width=7):
    pts = [(cx, cy - s), (cx + s * 0.22, cy - s * 0.22), (cx + s, cy),
           (cx + s * 0.22, cy + s * 0.22), (cx, cy + s),
           (cx - s * 0.22, cy + s * 0.22), (cx - s, cy),
           (cx - s * 0.22, cy - s * 0.22)]
    d.polygon(pts, fill=color)


def heart(d, cx, cy, s, color):
    # parametric heart curve (classic): x=16sin^3 t, y=13cos t-5cos2t-2cos3t-cos4t
    pts = []
    for i in range(61):
        t = 2 * math.pi * i / 60
        x = 16 * (math.sin(t) ** 3)
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x * s / 17.0, cy - y * s / 17.0))
    d.polygon(pts, fill=color)


def balloon(d, cx, cy, w, h, color):
    d.ellipse([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2], fill=color)
    d.polygon([(cx - w * 0.09, cy + h / 2 - 4), (cx + w * 0.09, cy + h / 2 - 4), (cx, cy + h / 2 + h * 0.09)], fill=color)
    # string
    pts = []
    for i in range(21):
        t = i / 20
        pts.append((cx + math.sin(t * 5.0) * w * 0.16 * t,
                    cy + h / 2 + h * 0.09 + t * h * 0.55))
    d.line(pts, fill=(255, 255, 255, 200), width=4)
    # highlight
    d.ellipse([cx - w * 0.28, cy - h * 0.32, cx - w * 0.08, cy - h * 0.08],
              fill=(255, 255, 255, 110))


def confetti(d, rnd, n, colors):
    for _ in range(n):
        x = rnd.uniform(0, W); y = rnd.uniform(0, H)
        s = rnd.uniform(10, 26); a = rnd.uniform(0, math.pi)
        col = rnd.choice(colors)
        dx = math.cos(a) * s; dy = math.sin(a) * s
        px = -math.sin(a) * s * 0.4; py = math.cos(a) * s * 0.4
        d.polygon([(x - dx + px, y - dy + py), (x + dx + px, y + dy + py),
                   (x + dx - px, y + dy - py), (x - dx - px, y - dy - py)], fill=col)


def draw_frame(d, color):
    if len(color) == 3:
        color = color + (255,)
    d.rounded_rectangle([26, 26, W - 26, H - 26], radius=42, outline=color, width=10)
    d.rounded_rectangle([52, 52, W - 52, H - 52], radius=32, outline=color[:3] + (150,), width=4)


def text_center(d, y, text, font, fill, stroke_width=0, stroke_fill=None, spacing=0):
    if spacing == 0:
        box = d.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
        tw = box[2] - box[0]
        d.text(((W - tw) / 2 - box[0], y), text, font=font, fill=fill,
               stroke_width=stroke_width, stroke_fill=stroke_fill)
        return box[3] - box[1]
    # manual letter spacing (latin)
    widths = []
    total = 0
    for ch in text:
        b = d.textbbox((0, 0), ch, font=font)
        widths.append(b[2] - b[0])
        total += (b[2] - b[0]) + spacing
    total -= spacing
    x = (W - total) / 2
    h = 0
    for ch, tw in zip(text, widths):
        b = d.textbbox((0, 0), ch, font=font, stroke_width=stroke_width)
        h = max(h, b[3] - b[1])
        d.text((x - b[0], y), ch, font=font, fill=fill,
               stroke_width=stroke_width, stroke_fill=stroke_fill)
        x += tw + spacing
    return h


def big_sara(d, y, color, stroke=(30, 10, 50), font_size=210, spacing=26):
    font = ImageFont.truetype(FONT_BOLD, font_size)
    return text_center(d, y, "SARA", font, color, stroke_width=10,
                       stroke_fill=stroke, spacing=spacing)


def sub_texts(d, y, line_color=(255, 255, 255)):
    font_ar = ImageFont.truetype(FONT_TAHOMA, 92)
    text_center(d, y, ar("سارة"), font_ar, line_color, stroke_width=3, stroke_fill=(40, 10, 50))
    font_sm = ImageFont.truetype(FONT_TAHOMA, 46)
    text_center(d, y + 118, ar("عيد ميلاد سعيد"), font_sm, (255, 240, 200), stroke_width=2, stroke_fill=(40, 10, 50))


def cake(d, cx, base_y, scale=1.0):
    # plate
    d.ellipse([cx - 260 * scale, base_y - 26 * scale, cx + 260 * scale, base_y + 26 * scale], fill=(235, 220, 200))
    tiers = [((242, 150, 190), 380, 130), ((248, 170, 205), 300, 115), ((252, 195, 220), 220, 100)]
    y = base_y - 20 * scale
    for col, tw, th in tiers:
        tw *= scale; th *= scale
        d.rounded_rectangle([cx - tw / 2, y - th, cx + tw / 2, y], radius=18 * scale, fill=col)
        # icing drips
        for i in range(int(tw // (46 * scale))):
            dx = cx - tw / 2 + (i + 0.5) * (tw / max(1, int(tw // (46 * scale))))
            d.ellipse([dx - 20 * scale, y - th - 12 * scale, dx + 20 * scale, y - th + 30 * scale], fill=(255, 255, 255))
        y -= th
    # candles
    for dx in (-70, 0, 70):
        cx2 = cx + dx * scale
        d.rectangle([cx2 - 7 * scale, y - 62 * scale, cx2 + 7 * scale, y], fill=(255, 215, 120))
        sparkle(d, cx2, y - 84 * scale, 20 * scale, (255, 190, 60))


def crown(d, cx, cy, s, color=(232, 192, 106)):
    pts = [(cx - s, cy + s * 0.6), (cx - s, cy - s * 0.5), (cx - s * 0.45, cy + s * 0.05),
           (cx, cy - s * 0.85), (cx + s * 0.45, cy + s * 0.05), (cx + s, cy - s * 0.5),
           (cx + s, cy + s * 0.6)]
    d.polygon(pts, fill=color)
    d.rectangle([cx - s, cy + s * 0.45, cx + s, cy + s * 0.68], fill=color)
    for dx, dy in [(-s, -s * 0.62), (0, -s * 0.98), (s, -s * 0.62)]:
        d.ellipse([cx + dx - s * 0.13, cy + dy - s * 0.13, cx + dx + s * 0.13, cy + dy + s * 0.13], fill=(255, 80, 160))
    d.ellipse([cx - s * 0.18, cy + s * 0.05, cx + s * 0.18, cy + s * 0.41], fill=(90, 200, 255))


def finish(img, overlay, draw_fn):
    if overlay is not None:
        img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
    d = ImageDraw.Draw(img, "RGBA")
    draw_fn(d)
    return img


def make_variant(idx):
    rnd = random.Random(1000 + idx)
    if idx == 0:  # pink purple balloons
        img = vgradient((W, H), [(0, (123, 60, 190)), (0.55, (200, 90, 180)), (1, (248, 150, 190))])
        ov = bokeh(None, rnd, 26, [(255, 220, 240), (255, 190, 230), (200, 220, 255)], alpha=70)
        def draw(d):
            balloon(d, 180, 300, 150, 200, (255, 110, 170))
            balloon(d, 1080, 270, 170, 220, (120, 210, 255))
            balloon(d, 1020, 640, 130, 170, (255, 205, 90))
            balloon(d, 210, 660, 120, 160, (170, 255, 190))
            for (x, y, s) in [(330, 170, 22), (930, 150, 18), (620, 120, 15)]:
                sparkle(d, x, y, s, (255, 255, 255, 230))
            big_sara(d, 330, (255, 255, 255))
            sub_texts(d, 590)
            draw_frame(d, (255, 255, 255, 220))
        return finish(img, ov, draw)
    if idx == 1:  # night stars + moon
        img = vgradient((W, H), [(0, (12, 12, 48)), (0.6, (30, 24, 84)), (1, (64, 40, 120))])
        ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        for _ in range(160):
            x, y = rnd.uniform(0, W), rnd.uniform(0, H)
            r = rnd.uniform(1.5, 4)
            od.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, rnd.randint(120, 235)))
        def draw(d):
            # moon
            d.ellipse([880, 110, 1070, 300], fill=(255, 240, 190))
            d.ellipse([950, 95, 1120, 285], fill=(24, 18, 66))
            for (x, y, s) in [(180, 180, 26), (360, 120, 16), (700, 200, 20)]:
                sparkle(d, x, y, s, (255, 240, 180, 240))
            big_sara(d, 340, (255, 214, 110), stroke=(20, 10, 40))
            sub_texts(d, 600)
            draw_frame(d, (255, 214, 110, 220))
        return finish(img, ov, draw)
    if idx == 2:  # code theme
        img = vgradient((W, H), [(0, (10, 30, 64)), (0.6, (14, 58, 104)), (1, (10, 90, 120))])
        def draw(d):
            font = ImageFont.truetype(FONT_MONO, 64)
            syms = ["{ }", "</>", ";", "=>", "( )", "#", "[ ]", "&&"]
            cols = [(110, 230, 255, 200), (255, 140, 220, 200), (140, 255, 190, 190), (255, 220, 120, 190)]
            pos = [(90, 110), (980, 100), (120, 760), (960, 790), (90, 430), (1020, 450), (480, 80), (520, 860)]
            for (x, y), s_, c in zip(pos, syms, cols * 2):
                d.text((x, y), s_, font=font, fill=c)
            big_sara(d, 350, (140, 240, 255), stroke=(6, 20, 44))
            sub_texts(d, 610)
            draw_frame(d, (140, 240, 255, 200))
        return finish(img, None, draw)
    if idx == 3:  # cake
        img = vgradient((W, H), [(0, (90, 40, 140)), (0.6, (160, 70, 160)), (1, (230, 120, 170))])
        ov = bokeh(None, rnd, 22, [(255, 230, 250), (255, 200, 220)], alpha=60)
        def draw(d):
            cake(d, 625, 455, 1.0)
            for (x, y, s) in [(200, 180, 20), (1050, 170, 24), (300, 760, 16)]:
                sparkle(d, x, y, s, (255, 255, 255, 235))
            big_sara(d, 545, (255, 255, 255))
            font_ar = ImageFont.truetype(FONT_TAHOMA, 84)
            text_center(d, 775, ar("سارة"), font_ar, (255, 255, 255), stroke_width=3, stroke_fill=(40, 10, 50))
            draw_frame(d, (255, 255, 255, 220))
        return finish(img, ov, draw)
    if idx == 4:  # hearts
        img = vgradient((W, H), [(0, (190, 40, 110)), (0.6, (230, 80, 140)), (1, (250, 140, 180))])
        def draw(d):
            hs = [(180, 220, 60), (1070, 200, 75), (160, 740, 70), (1080, 760, 55), (350, 120, 34), (900, 850, 40)]
            for (x, y, s) in hs:
                heart(d, x, y, s, (255, 255, 255, 110))
            big_sara(d, 350, (255, 255, 255), stroke=(120, 10, 60))
            sub_texts(d, 610)
            draw_frame(d, (255, 255, 255, 220))
        return finish(img, None, draw)
    if idx == 5:  # gold elegant dark
        img = vgradient((W, H), [(0, (18, 14, 28)), (0.55, (38, 28, 52)), (1, (24, 18, 40))])
        ov = bokeh(None, rnd, 30, [(232, 192, 106), (255, 230, 170)], alpha=46, rmin=8, rmax=42)
        def draw(d):
            crown(d, 625, 250, 130)
            big_sara(d, 400, (232, 192, 106), stroke=(10, 8, 20))
            sub_texts(d, 660)
            draw_frame(d, (232, 192, 106, 230))
        return finish(img, ov, draw)
    if idx == 6:  # rainbow balloons arch
        img = vgradient((W, H), [(0, (120, 190, 255)), (0.6, (170, 215, 255)), (1, (220, 240, 255))])
        def draw(d):
            cols = [(255, 90, 110), (255, 160, 60), (255, 215, 80), (120, 220, 130), (90, 170, 255), (190, 120, 255), (255, 130, 200)]
            for i, c in enumerate(cols):
                a = math.pi * (0.08 + 0.84 * i / (len(cols) - 1))
                x = 625 + math.cos(a) * 430
                y = 560 - math.sin(a) * 400
                balloon(d, x, y, 120, 155, c)
            big_sara(d, 560, (255, 255, 255), stroke=(60, 90, 140))
            font_ar = ImageFont.truetype(FONT_TAHOMA, 84)
            text_center(d, 810, ar("سارة"), font_ar, (255, 255, 255), stroke_width=3, stroke_fill=(60, 90, 140))
            draw_frame(d, (255, 255, 255, 230))
        return finish(img, None, draw)
    if idx == 7:  # confetti + multicolor letters
        img = vgradient((W, H), [(0, (250, 244, 255)), (0.6, (240, 220, 255)), (1, (255, 220, 240))])
        def draw(d):
            confetti(d, rnd, 110, [(255, 90, 140), (90, 180, 255), (255, 200, 70), (130, 230, 150), (200, 120, 255)])
            font = ImageFont.truetype(FONT_BOLD, 230)
            cols = [(255, 70, 130), (255, 160, 40), (70, 190, 255), (170, 90, 255)]
            text = "SARA"
            widths = []
            total = 0
            for ch in text:
                b = d.textbbox((0, 0), ch, font=font)
                widths.append(b[2] - b[0]); total += (b[2] - b[0]) + 26
            x = (W - (total - 26)) / 2
            for ch, tw, c in zip(text, widths, cols):
                b = d.textbbox((0, 0), ch, font=font, stroke_width=8)
                d.text((x - b[0], 340), ch, font=font, fill=c, stroke_width=8, stroke_fill=(255, 255, 255))
                x += tw + 26
            font_ar = ImageFont.truetype(FONT_TAHOMA, 90)
            text_center(d, 610, ar("سارة"), font_ar, (150, 60, 180), stroke_width=2, stroke_fill=(255, 255, 255))
            draw_frame(d, (200, 120, 220, 220))
        return finish(img, None, draw)
    if idx == 8:  # galaxy
        img = vgradient((W, H), [(0, (8, 8, 40)), (0.5, (40, 20, 90)), (1, (90, 30, 110))])
        ov = bokeh(None, rnd, 34, [(255, 140, 220), (140, 180, 255), (255, 200, 120)], alpha=52)
        def draw(d):
            for _ in range(90):
                x, y = rnd.uniform(0, W), rnd.uniform(0, H)
                r = rnd.uniform(1.5, 3.5)
                d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, 200))
            for (x, y, s) in [(200, 200, 22), (1050, 820, 26), (350, 820, 16)]:
                sparkle(d, x, y, s, (255, 220, 255, 240))
            big_sara(d, 360, (255, 255, 255), stroke=(30, 10, 60))
            sub_texts(d, 620)
            draw_frame(d, (255, 170, 230, 220))
        return finish(img, ov, draw)
    # idx == 9: teal party
    img = vgradient((W, H), [(0, (8, 90, 110)), (0.6, (20, 140, 150)), (1, (60, 200, 180))])
    ov = bokeh(None, rnd, 24, [(255, 255, 255), (180, 255, 240)], alpha=56)
    def draw(d):
        for (x, y, s) in [(170, 240, 58), (1080, 260, 66), (180, 780, 48), (1070, 800, 42)]:
            heart(d, x, y, s, (255, 255, 255, 120))
        crown(d, 625, 210, 95)
        big_sara(d, 360, (255, 255, 255), stroke=(5, 60, 70))
        sub_texts(d, 620)
        draw_frame(d, (255, 255, 255, 220))
    return finish(img, ov, draw)


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for idx, fname in enumerate(FILES):
        img = make_variant(idx)
        out = OUT_DIR / fname
        img.save(out, format="WEBP", quality=84, method=6)
        print(idx, fname, out.stat().st_size)


if __name__ == "__main__":
    main()
