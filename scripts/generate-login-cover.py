"""Render the ten original TransStack login covers as self-contained SVG files."""

from argparse import ArgumentParser
from html import escape
from pathlib import Path


def cover(ink, light, artwork):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="2400" viewBox="0 0 1920 2400">
  <defs>
    <radialGradient id="light" cx="20%" cy="16%" r="83%">
      <stop stop-color="{light}"/>
      <stop offset="1" stop-color="{ink}"/>
    </radialGradient>
    <filter id="shadow" x="-20%" y="-20%" width="150%" height="160%" color-interpolation-filters="sRGB">
      <feDropShadow dx="21" dy="37" stdDeviation="26" flood-color="#101b17" flood-opacity=".35"/>
    </filter>
  </defs>
  <rect width="1920" height="2400" fill="url(#light)"/>
{artwork}
</svg>
'''


def rect(x, y, width, height, fill, radius=0):
    return f'<rect x="{x}" y="{y}" width="{width}" height="{height}" rx="{radius}" fill="{fill}"/>'


def path(points, fill, stroke="none", width=0):
    return f'<path d="{points}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def text(x, y, size, color, label, serif=False):
    font = "Georgia, serif" if serif else "system-ui, sans-serif"
    return f'<text x="{x}" y="{y}" font-family="{font}" font-size="{size}" fill="{color}">{escape(label)}</text>'


def paper(x, y, width, height, angle, color, content=""):
    art = f"    {content}\n" if content else ""
    return (f'  <g transform="translate({x} {y}) rotate({angle} {width // 2} {height // 2})">\n'
            f'    <rect width="{width}" height="{height}" fill="{color}" filter="url(#shadow)"/>\n'
            f'{art}  </g>\n')


def rules(x, right, top, bottom, spacing, color):
    return path(" ".join(f"M{x} {y}H{right}" for y in range(top, bottom, spacing)), "none", color, 2)


def across_languages():
    ink = "#273e34"
    ruled = rules(110, 838, 202, 1286, 44, "#688578")
    grid = rules(70, 800, 80, 1220, 43, "#c49784")
    grid += path(" ".join(f"M{x} 80V1205" for x in range(70, 801, 43)), "none", "#c49784", 2)
    title = path("M115 187H910 M116 672H910", "none", "#b1a98f", 2)
    title += text(118, 245, 28, "#5f6c5c", "N O T E S   O N   T R A N S L A T I O N")
    title += text(114, 440, 118, ink, "Across", True) + text(114, 568, 118, ink, "languages", True)
    for y, line in zip((755, 813, 871), ("Words travel from one voice to another.",
                                       "Their meaning lives in the details.", "Lire, comprendre, traduire.")):
        title += text(118, y, 34, "#4c5849", line, True)
    title += text(168, 1190, 28, "#5f6c5c", "R E A D   /   T R A N S L A T E")
    pages = paper(620, 655, 960, 1390, -13, "#8ba797", ruled)
    pages += paper(830, 885, 860, 1290, 15, "#d4aa98", grid)
    pages += paper(430, 560, 1020, 1340, 6, "#efe6ce", title)
    return cover("#1b2f28", "#41614f", pages)


def reading_desk():
    folio = rules(94, 1018, 100, 1400, 40, "#989977")
    notebook = path("M104 162H894 M185 775V1180", "none", "#b77d6d", 3)
    notebook += text(113, 251, 36, "#705f4b", "T H E   R E A D I N G   D E S K")
    notebook += text(108, 470, 128, "#47392f", "Read slowly.", True)
    notebook += text(113, 595, 48, "#705f4b", "There is more than one way", True)
    notebook += text(113, 664, 48, "#705f4b", "to carry a sentence across.", True)
    notebook += rules(109, 894, 801, 1180, 52, "#c5b18f")
    pencil = ('  <g transform="translate(1260 1270) rotate(40 17 200)">'
              + rect(8, 0, 18, 358, "#485959", 4)
              + path("M8 355H26L17 392Z", "#d2b48b")
              + path("M14 379H20L17 392Z", "#282c2b") + "</g>\n")
    return cover("#4b352b", "#8e7361", paper(550, 480, 1110, 1470, 12, "#777955", folio)
                 + paper(412, 510, 1020, 1280, -6, "#f4e8cd", notebook) + pencil)


def coast(main, accent, ink):
    return (rect(0, 0, 900, 830, main) + f'<circle cx="695" cy="192" r="70" fill="{accent}"/>'
            + path("M0 760L280 342 528 745 689 460 900 714V830H0Z", ink)
            + path("M0 830L421 597 900 775V830Z", accent))


def railway(main, accent, ink):
    windows = "".join(rect(x, 111, 222, 382, main, 36)
                      + f'<circle cx="{x + 61}" cy="{214 + i * 62}" r="33" fill="{accent}"/>'
                      + path(f"M{x} 451l222 -73v85h-222Z", ink) for i, x in enumerate((82, 338, 594)))
    return rect(0, 0, 900, 830, ink) + windows + path("M82 580L814 518 M82 666L814 604 M82 742L814 680", "none", main, 4)


def field(main, accent, ink):
    leaves = "".join(f'<ellipse cx="329" cy="{y - 14}" rx="129" ry="55" fill="{accent}"/>'
                     f'<ellipse cx="597" cy="{y - 56}" rx="121" ry="50" fill="{ink}"/>' for y in range(238, 702, 116))
    return (rect(0, 0, 900, 830, main) + path("M439 747L506 103", "none", ink, 12)
            + leaves + f'<ellipse cx="522" cy="146" rx="50" ry="64" fill="{accent}"/>')


def bridges(main, accent, ink):
    arches = "".join(f'<rect x="{x + 27}" y="{y + 27}" width="291" height="498" rx="116" fill="none" stroke="{color}" stroke-width="54"/>'
                     for x, y, color in ((30, 204, ink), (294, 123, accent), (526, 269, ink)))
    return rect(0, 0, 900, 830, main) + arches


def city(main, accent, ink):
    buildings = "".join(rect(x, top, width, 768 - top, ink)
                        + "".join(rect(x + 19, y, width - 38, 8, accent) for y in range(top + 38, 735, 64))
                        for x, top, width in ((47, 314, 143), (217, 451, 112), (354, 207, 180), (563, 402, 103), (692, 304, 169)))
    return rect(0, 0, 900, 830, main) + f'<circle cx="634" cy="189" r="98" fill="{accent}"/>' + buildings


def tide(main, accent, ink):
    waves = "".join(path(f"M0 {y + 71}C145 {y + 190} 392 {y + 187} 595 {y + 32}", "none", main, 19)
                    + path(f"M460 {y + 111}C615 {y - 20} 762 {y + 2} 900 {y + 95}", "none", accent, 19)
                    for y in range(115, 676, 120))
    return rect(0, 0, 900, 830, ink) + waves


def thread(main, accent, ink):
    points = "".join(f'<circle cx="{x}" cy="{y}" r="25" fill="{accent}"/>' for x, y in ((98, 303), (716, 356), (746, 672)))
    return (rect(0, 0, 900, 830, main)
            + path("M98 303C88 80 798 40 716 356C672 545 246 468 304 640C353 783 670 770 746 672", "none", ink, 20)
            + points)


def index_cards(main, accent, ink):
    cards = "".join(rect(x, y, 510, 411, color, 24) + rules(x + 63, x + 425, y + 122, y + 270, 68, main)
                    for x, y, color in ((118, 283, ink), (191, 196, accent), (267, 108, ink)))
    return rect(0, 0, 900, 830, main) + cards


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


def plate(title, subtitle, ink, main, accent, motif):
    illustration = ('<g transform="translate(76 121)">' + motif(main, accent, ink) + "</g>"
                    + path("M76 1058H978", "none", main, 2)
                    + text(77, 1210, 112, ink, title, True) + text(80, 1310, 32, ink, subtitle))
    artwork = paper(490, 560, 1040, 1400, 13, accent)
    artwork += paper(409, 475, 1054, 1390, -5, "#f0e8d5", illustration)
    return cover(ink, main, artwork)


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("public/login-cover"))
    output = parser.parse_args().output
    output.mkdir(parents=True, exist_ok=True)
    covers = [("between-languages", across_languages()), ("reading-desk", reading_desk())]
    covers.extend((name, plate(*design)) for name, *design in PLATES)
    for name, svg in covers:
        (output / f"{name}.svg").write_text(svg, encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
