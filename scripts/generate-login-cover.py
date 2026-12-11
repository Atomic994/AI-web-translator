"""Draw the translator's local login cover. Requires Pillow with WebP support."""

from argparse import ArgumentParser
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw, ImageFilter, ImageFont


WIDTH, HEIGHT = 1920, 2400
INK = "#273e34"


def paper(canvas, size, position, angle, color, draw_content):
    sheet = Image.new("RGBA", size, color)
    draw_content(ImageDraw.Draw(sheet))
    sheet = sheet.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
    offset = tuple(center - edge // 2 for center, edge in zip(position, sheet.size))
    shadow = Image.new("L", canvas.size)
    shadow.paste(sheet.getchannel("A").point(lambda value: value * 42 // 100),
                 (offset[0] + 26, offset[1] + 48))
    canvas.paste("#101b17", mask=shadow.filter(ImageFilter.GaussianBlur(32)))
    canvas.paste(sheet, offset, sheet)


def draw_cover(serif_path, sans_path):
    # A low-frequency light gradient and fine grain keep the dark paper textured
    # at its full resolution without hiding the printed lettering.
    color_grid = Image.new("RGB", (48, 60))
    pixels = color_grid.load()
    for y in range(60):
        for x in range(48):
            light = max(0, 1 - ((x - 12) / 51) ** 2 - ((y - 15) / 60) ** 2)
            pixels[x, y] = (int(27 + 38 * light), int(47 + 46 * light), int(40 + 38 * light))
    cover = color_grid.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)

    def ruled(draw):
        draw.rectangle((84, 85, 875, 1305), outline="#809989", width=2)
        for y in range(202, 1240, 44):
            draw.line((119, y, 838, y), fill="#879f90", width=2)

    def grid(draw):
        for x in range(70, 789, 43):
            draw.line((x, 80, x, 1206), fill="#c49784")
        for y in range(80, 1207, 43):
            draw.line((70, y, 800, y), fill="#c49784")

    def title(draw):
        sans = ImageFont.truetype(sans_path, 28)
        display = ImageFont.truetype(serif_path, 118)
        body = ImageFont.truetype(serif_path, 34)
        draw.line((115, 187, 910, 187), fill="#b1a98f", width=2)
        draw.text((118, 216), "N O T E S   O N   T R A N S L A T I O N", font=sans, fill="#5f6c5c")
        draw.text((114, 338), "Across", font=display, fill=INK)
        draw.text((114, 466), "languages", font=display, fill=INK)
        draw.line((116, 672, 910, 672), fill="#b1a98f", width=2)
        for y, line in zip((712, 770, 828), (
            "Words travel from one voice to another.",
            "Their meaning lives in the details.",
            "Lire, comprendre, traduire.",
        )):
            draw.text((118, y), line, font=body, fill="#4c5849")
        draw.text((168, 1153), "R E A D   /   T R A N S L A T E", font=sans, fill="#5f6c5c")

    paper(cover, (960, 1390), (1100, 1350), 13, "#8ba797", ruled)
    paper(cover, (860, 1290), (1260, 1530), -15, "#d4aa98", grid)
    paper(cover, (1020, 1340), (940, 1230), -6, "#efe6ce", title)
    random = Random(7410)
    grain = Image.frombytes("L", cover.size, bytes(random.choices((119, 124, 128, 132, 137),
                            weights=(1, 3, 6, 3, 1), k=WIDTH * HEIGHT)))
    return Image.blend(cover, Image.merge("RGB", (grain, grain, grain)), 0.10)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--serif", required=True, help="Path to a regular serif font, such as Georgia")
    parser.add_argument("--sans", required=True, help="Path to a regular sans serif font, such as Segoe UI")
    parser.add_argument("--output", type=Path, default=Path("public/login-cover"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    master = draw_cover(args.serif, args.sans)
    for width in (960, 1440, 1920):
        output = args.output / f"between-languages-{width}.webp"
        master.resize((width, width * 5 // 4), Image.Resampling.LANCZOS).save(output, quality=88, method=6)
        print(f"{output}: {width} × {width * 5 // 4}, {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
