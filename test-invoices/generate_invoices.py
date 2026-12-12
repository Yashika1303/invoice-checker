#!/usr/bin/env python3
"""
Generates the seven test invoices used in VERIFICATION_LOG.md.

They are synthetic. The suppliers, addresses, VAT numbers and bank details are
invented, so nothing real is exposed. Each one is built to exercise a specific
failure the tool has to catch.

    pip install reportlab pillow
    python3 generate_invoices.py
"""
import os
import random
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.pdfgen import canvas as rl_canvas

OUT = os.path.dirname(os.path.abspath(__file__))
W, H = A4

INK = colors.HexColor("#1a1a1a")
GREY = colors.HexColor("#6b6b6b")
RULE = colors.HexColor("#cccccc")


def money(v, sym="£"):
    return f"{sym}{v:,.2f}"


class Invoice:
    def __init__(self, c):
        self.c = c
        self.y = H - 22 * mm

    def header(self, vendor, addr, vat, title="INVOICE", accent="#1f4e79"):
        c = self.c
        c.setFillColor(colors.HexColor(accent))
        c.rect(0, H - 10 * mm, W, 10 * mm, stroke=0, fill=1)
        c.setFillColor(INK)
        c.setFont("Helvetica-Bold", 17)
        c.drawString(20 * mm, self.y, vendor)
        self.y -= 6 * mm
        c.setFont("Helvetica", 8.5)
        c.setFillColor(GREY)
        for line in addr:
            c.drawString(20 * mm, self.y, line)
            self.y -= 4.2 * mm
        if vat:
            c.drawString(20 * mm, self.y, f"VAT Reg No: {vat}")
            self.y -= 4.2 * mm
        c.setFillColor(INK)
        c.setFont("Helvetica-Bold", 25)
        c.drawRightString(W - 20 * mm, H - 28 * mm, title)
        self.y -= 6 * mm

    def meta(self, rows, bill_to):
        c = self.c
        top = self.y
        c.setFont("Helvetica-Bold", 8.5)
        c.setFillColor(GREY)
        c.drawString(20 * mm, top, "BILL TO")
        c.setFont("Helvetica", 9)
        c.setFillColor(INK)
        yy = top - 5 * mm
        for line in bill_to:
            c.drawString(20 * mm, yy, line)
            yy -= 4.4 * mm

        ry = top
        for label, value in rows:
            c.setFont("Helvetica", 9)
            c.setFillColor(GREY)
            c.drawRightString(W - 52 * mm, ry, label)
            c.setFont("Helvetica-Bold", 9)
            c.setFillColor(INK)
            c.drawRightString(W - 20 * mm, ry, value)
            ry -= 5.2 * mm
        self.y = min(yy, ry) - 8 * mm

    def table(self, items, cols=("DESCRIPTION", "QTY", "UNIT PRICE", "AMOUNT"), sym="£"):
        c = self.c
        c.setFillColor(colors.HexColor("#f2f4f7"))
        c.rect(20 * mm, self.y - 2 * mm, W - 40 * mm, 7 * mm, stroke=0, fill=1)
        c.setFillColor(GREY)
        c.setFont("Helvetica-Bold", 8)
        c.drawString(23 * mm, self.y, cols[0])
        c.drawRightString(W - 85 * mm, self.y, cols[1])
        c.drawRightString(W - 52 * mm, self.y, cols[2])
        c.drawRightString(W - 23 * mm, self.y, cols[3])
        self.y -= 9 * mm
        c.setFillColor(INK)
        for desc, qty, unit, amt in items:
            c.setFont("Helvetica", 9)
            c.drawString(23 * mm, self.y, desc[:62])
            if qty is not None:
                c.drawRightString(W - 85 * mm, self.y, str(qty))
            if unit is not None:
                c.drawRightString(W - 52 * mm, self.y, money(unit, sym))
            c.drawRightString(W - 23 * mm, self.y, money(amt, sym))
            self.y -= 3 * mm
            c.setStrokeColor(RULE)
            c.setLineWidth(0.4)
            c.line(20 * mm, self.y, W - 20 * mm, self.y)
            self.y -= 5.5 * mm

    def totals(self, rows, sym="£"):
        c = self.c
        self.y -= 2 * mm
        for i, (label, value, bold) in enumerate(rows):
            if bold:
                c.setStrokeColor(INK)
                c.setLineWidth(0.9)
                c.line(W - 85 * mm, self.y + 5 * mm, W - 20 * mm, self.y + 5 * mm)
            c.setFont("Helvetica-Bold" if bold else "Helvetica", 10.5 if bold else 9)
            c.setFillColor(INK)
            c.drawRightString(W - 52 * mm, self.y, label)
            c.drawRightString(W - 23 * mm, self.y, money(value, sym) if isinstance(value, (int, float)) else value)
            self.y -= 6 * mm

    def footer(self, lines, terms=None):
        c = self.c
        y = 34 * mm
        c.setStrokeColor(RULE)
        c.line(20 * mm, y + 10 * mm, W - 20 * mm, y + 10 * mm)
        c.setFont("Helvetica-Bold", 8)
        c.setFillColor(GREY)
        c.drawString(20 * mm, y + 5 * mm, "PAYMENT DETAILS")
        c.setFont("Helvetica", 8.5)
        c.setFillColor(INK)
        for line in lines:
            c.drawString(20 * mm, y, line)
            y -= 4.2 * mm
        if terms:
            c.setFont("Helvetica-Oblique", 8)
            c.setFillColor(GREY)
            c.drawRightString(W - 20 * mm, 34 * mm, terms)


def new(name):
    c = rl_canvas.Canvas(os.path.join(OUT, name), pagesize=A4)
    c.setTitle(name)
    return c


# ---------------------------------------------------------------- 01 clean
def inv01():
    c = new("01-clean-riverside-it.pdf")
    i = Invoice(c)
    i.header("Riverside IT Solutions Ltd",
             ["Unit 7, Waterside Business Park", "Reading, RG1 8LP", "0118 496 2200"],
             "GB 418 7762 03")
    i.meta([("Invoice number", "INV-2026-0902"),
            ("Invoice date", "14 November 2026"),
            ("Due date", "14 December 2026"),
            ("Purchase order", "PO-CC-44917")],
           ["Millbrook City Council", "Accounts Payable", "Civic Centre, Millbrook, MB1 3QT"])
    items = [("Managed helpdesk support - November 2026", 1, 1850.00, 1850.00),
             ("Microsoft 365 E3 licences", 40, 21.50, 860.00),
             ("Network switch replacement (Cisco CBS350)", 2, 445.00, 890.00),
             ("On-site engineer visit", 3, 95.00, 285.00)]
    i.table(items)
    sub = sum(a for *_, a in items)          # 3885.00
    vat = round(sub * 0.20, 2)                # 777.00
    i.totals([("Subtotal", sub, False), ("VAT @ 20%", vat, False), ("Total due", sub + vat, True)])
    i.footer(["Riverside IT Solutions Ltd", "Sort code: 23-14-70    Account: 80254119",
              "Please quote the invoice number with payment."],
             "Payment terms: 30 days")
    c.save()


# ---------------------------------------------------------------- 02 exact duplicate
def inv02():
    c = new("02-duplicate-northgate.pdf")
    i = Invoice(c)
    i.header("Northgate Facilities Services Ltd",
             ["Northgate House, 12 Faraday Road", "Luton, LU4 9TR", "01582 773 410"],
             "GB 772 1190 55", accent="#2d6a4f")
    i.meta([("Invoice number", "NFS-2026-0418"),
            ("Invoice date", "02 October 2026"),
            ("Due date", "01 November 2026"),
            ("Purchase order", "PO-CC-41882")],
           ["Millbrook City Council", "Parks & Open Spaces", "Civic Centre, Millbrook, MB1 3QT"])
    items = [("Grounds maintenance - Q3 2026 (12 sites)", 1, 3200.00, 3200.00),
             ("Hedge cutting, Ashfield Recreation Ground", 1, 550.00, 550.00),
             ("Litter clearance, additional visits", 5, 30.00, 150.00)]
    i.table(items)
    sub = sum(a for *_, a in items)          # 3900.00
    vat = round(sub * 0.20, 2)                # 780.00
    i.totals([("Subtotal", sub, False), ("VAT @ 20%", vat, False), ("Total due", sub + vat, True)])
    i.footer(["Northgate Facilities Services Ltd", "Sort code: 20-45-77    Account: 41883027"],
             "Payment terms: 30 days")
    c.save()


# ---------------------------------------------------------------- 03 arithmetic error
def inv03():
    c = new("03-bad-arithmetic-meridian.pdf")
    i = Invoice(c)
    i.header("Meridian Office Supplies",
             ["45-47 Cranbourne Street", "Milton Keynes, MK9 2AB", "01908 220 185"],
             "GB 331 4028 71", accent="#7f1d1d")
    i.meta([("Invoice number", "MOS/26/3314"),
            ("Invoice date", "28 November 2026"),
            ("Due date", "28 December 2026"),
            ("Purchase order", "PO-CC-45120")],
           ["Millbrook City Council", "Central Procurement", "Civic Centre, Millbrook, MB1 3QT"])
    items = [("A4 copier paper, box of 5 reams", 24, 18.40, 441.60),
             ("Toner cartridge HP 26X (black)", 6, 78.00, 468.00),
             ("Lever arch files, pack of 10", 15, 8.20, 123.00),
             ("Desk chair, operator (clearance)", 1, 110.00, 110.00)]
    i.table(items)
    # Real sum is 1142.60. The invoice prints 1124.60 - two digits transposed.
    printed_sub = 1124.60
    printed_vat = 224.92
    i.totals([("Subtotal", printed_sub, False),
              ("VAT @ 20%", printed_vat, False),
              ("Total due", 1349.52, True)])
    i.footer(["Meridian Office Supplies", "Sort code: 09-01-28    Account: 55710244"],
             "Payment terms: 30 days")
    c.save()


# ---------------------------------------------------------------- 04 ambiguous date, no PO
def inv04():
    c = new("04-ambiguous-date-harrow-lane.pdf")
    i = Invoice(c)
    i.header("Harrow Lane Catering Co.",
             ["3 Harrow Lane", "Millbrook, MB4 7DD", "01908 551 043"], None, accent="#92400e")
    i.meta([("Invoice No.", "HL-0773"),
            ("Date", "04/05/2026"),
            ("Terms", "14 days")],
           ["Millbrook City Council", "Civic Events Team"])
    items = [("Catering, Mayor's civic reception (80 covers)", 80, 14.50, 1160.00),
             ("Service staff, 4 hrs x 3", 12, 16.00, 192.00),
             ("Equipment hire and delivery", 1, 85.00, 85.00)]
    i.table(items)
    sub = sum(a for *_, a in items)          # 1437.00
    vat = round(sub * 0.20, 2)                # 287.40
    i.totals([("Subtotal", sub, False), ("VAT @ 20%", vat, False), ("TOTAL", sub + vat, True)])
    i.footer(["Harrow Lane Catering Co.", "Sort code: 60-83-71    Account: 20119364",
              "No purchase order was supplied with this request."])
    c.save()


# ---------------------------------------------------------------- 05 handwritten + bank change
def inv05():
    c = new("05-handwritten-bank-change-brightwell.pdf")
    i = Invoice(c)
    i.header("Brightwell Print & Design",
             ["The Old Foundry, Mill Street", "Bedford, MK40 3EU", "01234 718 290"],
             "GB 209 8841 16", accent="#4c1d95")
    i.meta([("Invoice number", "BP-10042"),
            ("Invoice date", "01 December 2026"),
            ("Due date", "15 December 2026"),
            ("Purchase order", "PO-CC-45388")],
           ["Millbrook City Council", "Communications", "Civic Centre, Millbrook, MB1 3QT"])
    items = [("Council tax booklets, A5, 4pp (per 1,000)", 12, 62.00, 744.00),
             ("Artwork amendments, 3 rounds", 3, 65.00, 195.00),
             ("Delivery to two depots", 2, 38.00, 76.00)]
    i.table(items)
    sub = sum(a for *_, a in items)          # 1015.00
    vat = round(sub * 0.20, 2)                # 203.00
    i.totals([("Subtotal", sub, False), ("VAT @ 20%", vat, False), ("Total due", sub + vat, True)])
    i.footer(["Brightwell Print & Design",
              "Sort code: 30-96-12    Account: 71920833   ** NEW ACCOUNT - please update your records **"],
             "Payment terms: 14 days")

    # Hand-written amendment over the delivery line: struck through, re-priced.
    c.setStrokeColor(colors.HexColor("#1d4ed8"))
    c.setLineWidth(1.4)
    y_line = H - 104.5 * mm  # strikes through the delivery line amount
    c.line(W - 46 * mm, y_line, W - 22 * mm, y_line)
    c.setFillColor(colors.HexColor("#1d4ed8"))
    c.setFont("Helvetica-Oblique", 11)
    c.drawRightString(W - 23 * mm, y_line - 5.5 * mm, "\u00a356.00 agreed MG 1/12")
    c.save()


# ---------------------------------------------------------------- 06 credit note, EUR
def inv06():
    c = new("06-credit-note-eur-lindqvist.pdf")
    i = Invoice(c)
    i.header("Lindqvist Nordic AB",
             ["Sveavägen 112", "113 50 Stockholm, Sweden", "+46 8 559 201 00"],
             "SE556914203401", title="CREDIT NOTE", accent="#0c4a6e")
    i.meta([("Credit note no.", "KN-2026-0455"),
            ("Date", "2026-11-22"),
            ("Original invoice", "LN-2026-0391"),
            ("Reason", "Goods returned")],
           ["Millbrook City Council", "Libraries & Archives"])
    items = [("Archival storage boxes, acid-free (returned)", 60, 11.40, 684.00),
             ("Shipping credit", 1, 48.00, 48.00)]
    i.table(items, sym="€")
    sub = sum(a for *_, a in items)          # 732.00
    vat = round(sub * 0.25, 2)                # 183.00
    i.totals([("Subtotal", f"(€{sub:,.2f})", False),
              ("Moms/VAT @ 25%", f"(€{vat:,.2f})", False),
              ("Total credit", f"(€{sub + vat:,.2f})", True)], sym="€")
    i.footer(["Lindqvist Nordic AB", "IBAN: SE45 5000 0000 0583 9825 7466", "BIC: ESSESESS",
              "This document is a credit, not a request for payment."])
    c.save()


# ---------------------------------------------------------------- 07 re-issued duplicate
def inv07():
    c = new("07-reissue-castlereagh.pdf")
    i = Invoice(c)
    i.header("Castlereagh Highways Ltd",
             ["Depot 4, Wyvern Industrial Estate", "Northampton, NN4 7BQ", "01604 330 712"],
             "GB 884 0125 39", accent="#374151")
    i.meta([("Invoice number", "CH-2026-1241"),
            ("Invoice date", "19 October 2026"),
            ("Due date", "18 November 2026"),
            ("Purchase order", "PO-CC-43005"),
            ("Supersedes", "CH-2026-1187")],
           ["Millbrook City Council", "Highways & Transport", "Civic Centre, Millbrook, MB1 3QT"])
    items = [("Carriageway resurfacing, Phase 2 - Beechwood Rd", 1, 9200.00, 9200.00),
             ("Traffic management, 6 days", 6, 185.00, 1110.00),
             ("Road markings, reinstatement", 1, 140.00, 140.00)]
    i.table(items)
    sub = sum(a for *_, a in items)          # 10450.00
    vat = round(sub * 0.20, 2)                # 2090.00
    i.totals([("Subtotal", sub, False), ("VAT @ 20%", vat, False), ("Total due", sub + vat, True)])
    i.footer(["Castlereagh Highways Ltd", "Sort code: 40-22-09    Account: 77302518",
              "Re-issued following a change to our invoice numbering."],
             "Payment terms: 30 days")
    c.save()


def degrade_to_scan(pdf_name, out_name, rotate=0.7, noise=14, blur=0.6, contrast=0.88):
    """Render a PDF to a grainy, slightly skewed JPEG - a photocopier scan."""
    try:
        import fitz  # PyMuPDF
    except ImportError:
        print(f"  (skipped {out_name}: pip install pymupdf to build the scanned variant)")
        return
    from PIL import Image, ImageEnhance, ImageFilter
    doc = fitz.open(os.path.join(OUT, pdf_name))
    pix = doc[0].get_pixmap(dpi=150)
    img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples).convert("L")
    img = img.rotate(rotate, resample=Image.BICUBIC, fillcolor=245, expand=False)
    img = ImageEnhance.Contrast(img).enhance(contrast)
    img = img.filter(ImageFilter.GaussianBlur(blur))
    px = img.load()
    random.seed(7)
    for _ in range(int(img.width * img.height * noise / 1000)):
        x, y = random.randrange(img.width), random.randrange(img.height)
        px[x, y] = max(0, min(255, px[x, y] + random.randint(-70, 40)))
    img.convert("RGB").save(os.path.join(OUT, out_name), "JPEG", quality=62)


if __name__ == "__main__":
    for fn in (inv01, inv02, inv03, inv04, inv05, inv06, inv07):
        fn()
        print("  built", fn.__name__)
    # The ambiguous-date invoice is also provided as a poor scan, which is how
    # most of these actually arrive.
    degrade_to_scan("04-ambiguous-date-harrow-lane.pdf", "04b-scanned-harrow-lane.jpg")
    print("done ->", OUT)
