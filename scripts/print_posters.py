"""Print-ready FindTrainRealTime tickets. Run after npm run brand and npm run credits."""

from io import BytesIO
import os
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from reportlab.graphics.barcode.qrencoder import QRCode, QRErrorCorrectLevel
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont as PrintFont
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'public' / 'art'
KIT = ROOT / 'docs' / 'brand'
LINK = os.environ.get('FINDTRAINREALTIME_URL')
if not LINK:
    raise RuntimeError('Set FINDTRAINREALTIME_URL to the deployed site URL before generating posters.')
PAGE_W, PAGE_H = A4
OUTPUT = KIT / 'FindTrainRealTime-prints.pdf'
NAVY, BLUE, ORANGE, CREAM = '#0C2442', '#075CD2', '#FF671D', '#FFF9F0'


def register(name, family, weight):
    variable = TTFont(ROOT / 'public' / 'brand' / (family + '.woff2'))
    font = instantiateVariableFont(variable, {'wght': weight})
    font.flavor = None
    binary = BytesIO()
    font.save(binary)
    binary.seek(0)
    pdfmetrics.registerFont(PrintFont(name, binary))


def barcode(pdf, x, y, size):
    # Four clear modules on each side. All blocks are native PDF vectors.
    code = QRCode(None, QRErrorCorrectLevel.Q)
    code.addData(LINK)
    code.make()
    cells = len(code.modules)
    unit = size / (cells + 8)
    pdf.setFillColor(HexColor('#FFFFFF'))
    pdf.roundRect(x, y, size, size, 10, stroke=0, fill=1)
    pdf.setFillColor(HexColor('#07172A'))
    parts = pdf.beginPath()
    for row, modules in enumerate(code.modules):
        for col, active in enumerate(modules):
            if active:
                parts.rect(x + (col + 4) * unit, y + (cells - row + 3) * unit, unit, unit)
    pdf.drawPath(parts, stroke=0, fill=1)
    pdf.linkURL(LINK, (x, y, x + size, y + size), relative=0)


def poster(pdf, night):
    ink = '#F4F8FF' if night else NAVY
    shade = '#C7DCF7' if night else '#3E556E'
    blue = '#7BC1FF' if night else BLUE
    bg = NAVY if night else CREAM
    surface = '#163353' if night else '#FFEAC9'
    cut = '#7190B0' if night else '#B18B60'
    x = 48
    left = 19
    w = PAGE_W - 2 * left

    def text(s, y, font, size, color, weight=0, pos=x, limit=PAGE_W - 2 * x):
        width = pdfmetrics.stringWidth(s, font, size) + (len(s) - 1) * weight
        if width > limit:
            raise ValueError('Line too wide: ' + s)
        pdf.setFillColor(HexColor(color))
        line = pdf.beginText(pos, y)
        line.setFont(font, size)
        line.setCharSpace(weight)
        line.textOut(s)
        pdf.drawText(line)
        return width

    pdf.setFillColor(HexColor(bg))
    pdf.roundRect(left, left, w, PAGE_H - 2 * left, 22, stroke=0, fill=1)
    logo = KIT / ('findtrainrealtime-dark.png' if night else 'findtrainrealtime-light.png')
    pdf.drawImage(str(logo), x - 2, PAGE_H - 85, 218, 218 * 70 / 348, mask='auto')
    text('INDIA BY RAIL', PAGE_H - 69, 'Semi', 11, shade, 1.4, pos=PAGE_W - 154)
    art = ART / ('india-by-rail-night.jpg' if night else 'india-by-rail.jpg')
    pdf.drawImage(str(art), left, 480, w, w / 2.25)
    pdf.setFillColor(HexColor(ORANGE))
    pdf.rect(left, 476, w, 4, stroke=0, fill=1)

    text('Which train', 390, 'Display', 72, ink, -3.5)
    advance = text('just passed', 315, 'Display', 72, ink, -3.5)
    text('?', 315, 'Display', 72, ORANGE, pos=x + advance)
    text('Find it on the map. Follow its route across India', 259, 'Book', 19, shade, -0.4)
    text('or take a scenic ride in 3D.', 231, 'Book', 19, shade, -0.4)

    pdf.setFillColor(HexColor(surface))
    pdf.roundRect(left, left, w, 154, 22, stroke=0, fill=1)
    pdf.rect(left, 149, w, 34, stroke=0, fill=1)
    pdf.setLineWidth(1.25)
    pdf.setDash([3, 5])
    pdf.setStrokeColor(HexColor(cut))
    pdf.line(left, 183, PAGE_W - left, 183)
    pdf.setDash()
    pdf.setFillColor(HexColor('#FFFFFF'))
    for edge in (left, PAGE_W - left):
        pdf.circle(edge, 183, 11, stroke=0, fill=1)

    text('Scan to open the map', 123, 'Semi', 16, ink, -0.3)
    width = text('FindTrainRealTime', 82, 'Display', 32, blue, -1)
    pdf.linkURL(LINK, (x, 76, x + width, 139), relative=0)
    barcode(pdf, PAGE_W - x - 120, 41, 120)
    pdf.showPage()


if __name__ == '__main__':
    register('Display', 'manrope', 800)
    register('Semi', 'inter', 640)
    register('Book', 'inter', 480)
    pdf = canvas.Canvas(str(OUTPUT), pagesize=A4, pageCompression=True)
    pdf.setTitle('FindTrainRealTime · India by rail')
    pdf.setAuthor('FindTrainRealTime')
    pdf.setCreator('FindTrainRealTime')
    pdf.setSubject('A4 posters in daylight and at night')
    for night in (False, True):
        poster(pdf, night)
    pdf.save()
    # Keep the press kit portable. Rebuilding it also removes stale entries.
    with ZipFile(ROOT / 'docs' / 'FindTrainRealTime-brand.zip', 'w', compression=ZIP_DEFLATED) as bundle:
        for item in sorted(KIT.iterdir()):
            if item.is_file() and item.suffix in {'.svg', '.png', '.jpg', '.md', '.pdf'}:
                bundle.write(item, arcname=item.name)
