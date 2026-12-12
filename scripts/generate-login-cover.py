"""Draw the translator's local login covers. Requires Pillow with WebP support."""

from argparse import ArgumentParser
from pathlib import Path
from random import Random

from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont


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
    return add_grain(cover, 7410)


def add_grain(cover, seed):
    random = Random(seed)
    grain = Image.frombytes("L", cover.size, bytes(random.choices((119, 124, 128, 132, 137),
                            weights=(1, 3, 6, 3, 1), k=WIDTH * HEIGHT)))
    return Image.blend(cover, Image.merge("RGB", (grain, grain, grain)), 0.10)


def draw_reading_desk(serif_path, sans_path):
    light = Image.new("RGB", (48, 60))
    pixels = light.load()
    for y in range(60):
        for x in range(48):
            glow = max(0, 1 - ((x - 10) / 39) ** 2 - ((y - 13) / 54) ** 2)
            pixels[x, y] = (int(75 + 67 * glow), int(53 + 62 * glow), int(43 + 54 * glow))
    cover = light.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)

    def folio(draw):
        draw.rectangle((56, 60, 1050, 1410), outline="#c2b48e", width=2)
        for y in range(100, 1400, 40):
            draw.line((94, y, 1018, y), fill="#989977", width=2)

    def notebook(draw):
        serif = ImageFont.truetype(serif_path, 128)
        sans = ImageFont.truetype(sans_path, 36)
        body = ImageFont.truetype(serif_path, 48)
        draw.line((104, 162, 894, 162), fill="#aa8d63", width=3)
        draw.text((113, 213), "T H E   R E A D I N G   D E S K", font=sans, fill="#705f4b")
        draw.text((108, 345), "Read slowly.", font=serif, fill="#47392f")
        draw.text((113, 543), "There is more than one way", font=body, fill="#705f4b")
        draw.text((113, 612), "to carry a sentence across.", font=body, fill="#705f4b")
        for y in range(801, 1180, 52):
            draw.line((109, y, 894, y), fill="#c5b18f", width=2)
        draw.line((185, 775, 185, 1180), fill="#b77d6d", width=2)

    def pencil(draw):
        draw.rounded_rectangle((8, 0, 26, 358), radius=4, fill="#485959")
        draw.polygon([(8, 355), (26, 355), (17, 392)], fill="#d2b48b")
        draw.polygon([(14, 379), (20, 379), (17, 392)], fill="#282c2b")

    paper(cover, (1110, 1470), (1105, 1215), -12, "#777955", folio)
    paper(cover, (1020, 1280), (922, 1150), 6, "#f4e8cd", notebook)
    paper(cover, (34, 400), (1285, 1470), -40, "#00000000", pencil)
    return add_grain(cover, 6217)


def coast(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=main)
    draw.ellipse((625, 122, 765, 262), fill=accent)
    draw.polygon([(0, 760), (280, 342), (528, 745), (689, 460), (900, 714), (900, 830), (0, 830)], fill=ink)
    draw.polygon([(0, 830), (421, 597), (900, 775), (900, 830)], fill=accent)


def railway(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=ink)
    for column in range(3):
        x = 82 + column * 256
        draw.rounded_rectangle((x, 111, x + 222, 493), radius=36, fill=main)
        draw.ellipse((x + 28, 181 + column * 62, x + 94, 247 + column * 62), fill=accent)
        draw.polygon([(x, 451), (x + 222, 378), (x + 222, 463), (x, 463)], fill=ink)
    for y in (580, 666, 742):
        draw.line((82, y, 814, y - 62), fill=main, width=4)


def field(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=main)
    draw.line((439, 747, 506, 103), fill=ink, width=12)
    for y in range(238, 702, 116):
        draw.ellipse((200, y - 69, 458, y + 42), fill=accent)
        draw.ellipse((476, y - 106, 718, y - 5), fill=ink)
    draw.ellipse((472, 82, 572, 210), fill=accent)


def bridges(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=main)
    for x, y, color in ((30, 204, ink), (294, 123, accent), (526, 283, ink)):
        draw.rounded_rectangle((x, y, x + 345, y + 552), radius=143, outline=color, width=54)


def city(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=main)
    draw.ellipse((536, 91, 732, 287), fill=accent)
    for x, top, width in ((47, 314, 143), (217, 451, 112), (354, 207, 180), (563, 402, 103), (692, 304, 169)):
        draw.rectangle((x, top, x + width, 768), fill=ink)
        for y in range(top + 38, 735, 64):
            draw.rectangle((x + 19, y, x + width - 19, y + 8), fill=accent)


def tide(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=ink)
    for i in range(5):
        y = 141 + i * 120
        draw.arc((-285, y - 262, 599, y + 289), 9, 157, fill=main, width=19)
        draw.arc((458, y - 43, 1204, y + 418), 193, 333, fill=accent, width=19)


def thread(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=main)
    draw.arc((58, 114, 725, 520), 58, 333, fill=ink, width=20)
    draw.arc((253, 330, 827, 741), 232, 521, fill=ink, width=20)
    for x, y in ((98, 303), (716, 356), (746, 672)):
        draw.ellipse((x - 25, y - 25, x + 25, y + 25), fill=accent)


def index_cards(draw, main, accent, ink):
    draw.rectangle((0, 0, 900, 830), fill=main)
    for x, y, color in ((118, 283, ink), (191, 196, accent), (267, 108, ink)):
        draw.rounded_rectangle((x, y, x + 510, y + 411), radius=24, fill=color, outline=main, width=6)
        for dy in (122, 190, 258):
            draw.line((x + 63, y + dy, x + 425, y + dy), fill=main, width=6)


PLATES = (
    ("coastal-lines", "Coastal lines", "Words mark the edge of familiar shores.", "#253a51", "#85a7ab", "#deb17a", coast),
    ("night-train", "Night train", "Every arrival begins with departure.", "#20253d", "#6875aa", "#e6b679", railway),
    ("field-notes", "Field notes", "Collect the words that grow close at hand.", "#414e32", "#a0ac76", "#cfae6b", field),
    ("paper-bridges", "Paper bridges", "A page can carry the weight of a crossing.", "#683f35", "#ce8f73", "#e5bc85", bridges),
    ("city-letters", "City letters", "There is a different sentence on every street.", "#443759", "#aa95bb", "#e3b885", city),
    ("slow-tide", "Slow tide", "Meaning shifts with the pace of the reader.", "#174750", "#72adae", "#bae2d5", tide),
    ("red-thread", "Red thread", "Follow the small detail that holds it together.", "#762f3b", "#d9958b", "#edbf75", thread),
    ("morning-index", "Morning index", "A place for the things worth coming back to.", "#605032", "#d3b77f", "#8da48a", index_cards),
)


def draw_plate(title, subtitle, ink, main, accent, motif, serif_path, sans_path):
    color_grid = Image.new("RGB", (48, 60))
    pixels = color_grid.load()
    dark, light = ImageColor.getrgb(ink), ImageColor.getrgb(main)
    for y in range(60):
        for x in range(48):
            glow = max(0, 1 - ((x - 11) / 47) ** 2 - ((y - 8) / 52) ** 2) * 0.44
            pixels[x, y] = tuple(round(low + (high - low) * glow) for low, high in zip(dark, light))
    cover = color_grid.resize((WIDTH, HEIGHT), Image.Resampling.BICUBIC)

    def illustration(draw):
        draw.line((76, 1058, 978, 1058), fill=main, width=2)
        draw.text((77, 1110), title, font=ImageFont.truetype(serif_path, 112), fill=ink)
        draw.text((80, 1269), subtitle, font=ImageFont.truetype(sans_path, 32), fill=ink)

    paper(cover, (1040, 1400), (1010, 1260), -13, accent, lambda draw: None)
    paper(cover, (1054, 1390), (936, 1170), 5, "#f0e8d5", illustration)
    paper(cover, (900, 830), (902, 1005), 5, main, lambda draw: motif(draw, main, accent, ink))
    return add_grain(cover, 6433)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--serif", required=True, help="Path to a regular serif font, such as Georgia")
    parser.add_argument("--sans", required=True, help="Path to a regular sans serif font, such as Segoe UI")
    parser.add_argument("--output", type=Path, default=Path("public/login-cover"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    def export(name, master):
        for width in (320, 960, 1440, 1920):
            output = args.output / f"{name}-{width}.webp"
            master.resize((width, width * 5 // 4), Image.Resampling.LANCZOS).save(output, quality=88, method=6)
            print(f"{output}: {width} × {width * 5 // 4}, {output.stat().st_size:,} bytes")

    export("between-languages", draw_cover(args.serif, args.sans))
    export("reading-desk", draw_reading_desk(args.serif, args.sans))
    for name, *design in PLATES:
        export(name, draw_plate(*design, args.serif, args.sans))


if __name__ == "__main__":
    main()
