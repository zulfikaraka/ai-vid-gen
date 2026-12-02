#!/usr/bin/env python3
"""thumbnail_generate.py - 1280x720 YouTube thumbnail compositor for Sains 60 Detik.

Composites a chosen episode still (3D, 8-Bit, or Flow-generated thumbnail_bg.png)
with high-contrast 2-4 word typography, optional badge pill, gradient scrim, and
preset styling, outputting output/thumbnail.jpg (< 2MB YouTube limit).

Usage:
    python thumbnail_generate.py episodes/<id> --bg assets/stills_8bit/scene_14.png --text "BUKAN STUDIO" --style bold_yellow [--badge "FAKTA FISIKA"]
"""
import argparse
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

W, H = 1280, 720

FONT_CANDIDATES = {
    "impact": [
        r"C:\Windows\Fonts\impact.ttf",
        r"C:\Windows\Fonts\ariblk.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
        r"C:\Windows\Fonts\segoeuib.ttf",
    ],
    "mono": [
        r"C:\Windows\Fonts\consolab.ttf",
        r"C:\Windows\Fonts\lucon.ttf",
        r"C:\Windows\Fonts\arialbd.ttf",
    ],
}

STYLES = {
    "bold_yellow": {
        "main": (250, 204, 21),       # #facc15
        "sub": (255, 255, 255),
        "badge_bg": (239, 68, 68),    # #ef4444
        "badge_fg": (255, 255, 255),
        "scrim": (8, 12, 24),
        "accent": (250, 204, 21),
        "font_kind": "impact",
    },
    "red_alert": {
        "main": (255, 255, 255),
        "sub": (254, 202, 202),
        "badge_bg": (250, 204, 21),
        "badge_fg": (15, 23, 42),
        "scrim": (28, 6, 10),
        "accent": (239, 68, 68),
        "ribbon": (220, 38, 38),
        "font_kind": "impact",
    },
    "cyan_tech": {
        "main": (56, 189, 248),       # #38bdf8
        "sub": (241, 245, 249),
        "badge_bg": (14, 165, 233),
        "badge_fg": (255, 255, 255),
        "scrim": (6, 15, 32),
        "accent": (56, 189, 248),
        "font_kind": "impact",
    },
    "8bit_hud": {
        "main": (251, 191, 36),       # #fbbf24
        "sub": (186, 230, 253),       # #bae6fd
        "badge_bg": (239, 68, 68),
        "badge_fg": (255, 255, 255),
        "scrim": (9, 18, 36),
        "accent": (56, 189, 248),
        "scanlines": True,
        "font_kind": "mono",
    },
}


def load_font(kind: str, size: int) -> ImageFont.FreeTypeFont:
    for p in FONT_CANDIDATES.get(kind, FONT_CANDIDATES["impact"]):
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size=size)
            except Exception:
                pass
    return ImageFont.load_default()


def cover_resize(im: Image.Image, target_w: int, target_h: int, pixelated: bool = False) -> Image.Image:
    im = im.convert("RGB")
    iw, ih = im.size
    ar_src = iw / max(1, ih)
    ar_dst = target_w / target_h
    if ar_src > ar_dst:
        new_h = target_h
        new_w = int(round(new_h * ar_src))
    else:
        new_w = target_w
        new_h = int(round(new_w / ar_src))
    resample = Image.Resampling.NEAREST if pixelated else Image.Resampling.LANCZOS
    resized = im.resize((new_w, new_h), resample)
    left = (new_w - target_w) // 2
    top = (new_h - target_h) // 2
    return resized.crop((left, top, left + target_w, top + target_h))


def split_thumbnail_lines(text: str) -> list[str]:
    words = [w for w in text.strip().upper().split() if w]
    if not words:
        return []
    if len(words) <= 2:
        return [" ".join(words)]
    mid = (len(words) + 1) // 2
    return [" ".join(words[:mid]), " ".join(words[mid:])]


def draw_outlined_text(draw: ImageDraw.ImageDraw, pos: tuple[int, int], text: str, font, fill, stroke_w: int = 8):
    x, y = pos
    # Hard drop shadow for feed-size readability
    draw.text((x + 6, y + 8), text, font=font, fill=(0, 0, 0, 220), stroke_width=stroke_w, stroke_fill=(0, 0, 0, 235))
    draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_w, stroke_fill=(8, 12, 22, 255))


def main():
    parser = argparse.ArgumentParser(description="Generate 1280x720 YouTube thumbnail")
    parser.add_argument("episode_dir", help="Episode directory path (e.g. episodes/ep08_...)")
    parser.add_argument("--bg", required=True, help="Relative path inside episode dir to background image")
    parser.add_argument("--text", default="", help="2-4 punchy thumbnail words (complementary to title)")
    parser.add_argument("--badge", default="", help="Optional small kicker badge (e.g. BUKTI FISIKA)")
    parser.add_argument("--style", choices=list(STYLES.keys()), default="bold_yellow")
    parser.add_argument("--out", default="output/thumbnail.jpg", help="Output relative path")
    args = parser.parse_args()

    ep_dir = Path(args.episode_dir).resolve()
    bg_path = (ep_dir / args.bg).resolve()
    if not bg_path.exists():
        sys.exit(f"Background image not found: {bg_path}")

    st = STYLES[args.style]
    is_8bit = args.style == "8bit_hud"

    # 1. Resize + punch contrast/saturation slightly so it pops at feed size
    base = cover_resize(Image.open(bg_path), W, H, pixelated=is_8bit)
    base = ImageEnhance.Contrast(base).enhance(1.12)
    base = ImageEnhance.Color(base).enhance(1.12)
    canvas = base.convert("RGBA")

    # 2. Left-to-right gradient scrim so text pops while right-side subject stays bright
    scrim = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(scrim)
    sr, sg, sb = st["scrim"]
    for x in range(W):
        ratio = x / float(W)
        if ratio < 0.42:
            alpha = int(218 - ratio * 65)
        elif ratio < 0.78:
            t = (ratio - 0.42) / 0.36
            alpha = int(190 * (1 - t) + 30 * t)
        else:
            alpha = 30
        sd.line([(x, 0), (x, H)], fill=(sr, sg, sb, max(0, min(230, alpha))))
    canvas = Image.alpha_composite(canvas, scrim)

    # 3. Optional 8-bit CRT scanlines & retro border
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)
    if st.get("scanlines"):
        for sy in range(0, H, 6):
            od.rectangle([(0, sy), (W, sy + 1)], fill=(0, 0, 0, 42))
        od.rectangle([(18, 18), (W - 19, H - 19)], outline=(*st["accent"], 210), width=6)

    # Left vertical accent bar
    od.rectangle([(52, 130), (66, H - 130)], fill=(*st["accent"], 245))

    # 4. Optional kicker badge pill
    text_top = 175
    badge_txt = (args.badge or "").strip().upper()
    if badge_txt:
        bfont = load_font("mono" if is_8bit else "impact", 34)
        bbox = od.textbbox((0, 0), badge_txt, font=bfont)
        bw = (bbox[2] - bbox[0]) + 40
        bh = (bbox[3] - bbox[1]) + 22
        bx, by = 92, 130
        od.rounded_rectangle([(bx, by), (bx + bw, by + bh)], radius=8, fill=(*st["badge_bg"], 250))
        od.text((bx + 20, by + 8), badge_txt, font=bfont, fill=(*st["badge_fg"], 255))
        text_top = by + bh + 34

    # 5. Giant punchy 2-4 word headline (auto-fit width <= 720px)
    lines = split_thumbnail_lines(args.text)
    if lines:
        max_text_w = 720
        size = 136 if len(lines) == 1 else 118
        font = load_font(st["font_kind"], size)
        while size > 58:
            font = load_font(st["font_kind"], size)
            widest = max((od.textbbox((0, 0), ln, font=font)[2] - od.textbbox((0, 0), ln, font=font)[0]) for ln in lines)
            if widest <= max_text_w:
                break
            size -= 6

        cur_y = text_top
        for li, ln in enumerate(lines):
            bb = od.textbbox((0, 0), ln, font=font)
            lw = bb[2] - bb[0]
            lh = bb[3] - bb[1]
            if st.get("ribbon") and li == 1:
                od.rectangle([(84, cur_y - 6), (84 + lw + 32, cur_y + lh + 22)], fill=(*st["ribbon"], 245))
            color = st["main"] if li == 0 else st["sub"]
            draw_outlined_text(od, (92, cur_y), ln, font, (*color, 255), stroke_w=8)
            cur_y += lh + 28

    canvas = Image.alpha_composite(canvas, overlay).convert("RGB")
    out_path = ep_dir / args.out
    out_path.parent.mkdir(parents=True, exist_ok=True)
    canvas.save(out_path, format="JPEG", quality=92, optimize=True)
    size_kb = out_path.stat().st_size / 1024
    print(f"✅ Thumbnail saved -> {args.out} (1280x720, {size_kb:.0f} KB, style={args.style})")


if __name__ == "__main__":
    main()
