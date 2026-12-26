from pathlib import Path

from reportlab.lib.colors import HexColor, white
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "output" / "pdf" / "INVOICE-RR-professional.pdf"
QR = ROOT / "tmp" / "pdfs" / "payment-qr.png"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

PAGE_W, PAGE_H = A4
MARGIN = 42
CONTENT_W = PAGE_W - 2 * MARGIN

INK = HexColor("#111318")
INK_2 = HexColor("#252831")
GOLD = HexColor("#C9A227")
GOLD_SOFT = HexColor("#F8F2DE")
PAPER = HexColor("#F7F7F5")
MUTED = HexColor("#6B7280")
LINE = HexColor("#E6E7E9")
GREEN = HexColor("#18794E")
GREEN_SOFT = HexColor("#E8F5EE")


def rounded_card(pdf, x, y, width, height, fill=white, stroke=LINE, radius=10):
    pdf.setFillColor(fill)
    pdf.setStrokeColor(stroke)
    pdf.setLineWidth(0.7)
    pdf.roundRect(x, y, width, height, radius, fill=1, stroke=1)


def label(pdf, text, x, y, color=MUTED, size=8):
    pdf.setFillColor(color)
    pdf.setFont("Helvetica-Bold", size)
    pdf.drawString(x, y, text.upper())


def body(pdf, text, x, y, color=INK_2, size=10, font="Helvetica"):
    pdf.setFillColor(color)
    pdf.setFont(font, size)
    pdf.drawString(x, y, text)


pdf = canvas.Canvas(str(OUTPUT), pagesize=A4, pageCompression=1)
pdf.setTitle("D.A STORE - Invoice #3")
pdf.setAuthor("D.A STORE Clothing & Fashion")
pdf.setSubject("Order #3 - Bank transfer payment")

# Clean page background and dark luxury brand header.
pdf.setFillColor(PAPER)
pdf.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
pdf.setFillColor(INK)
pdf.rect(0, PAGE_H - 142, PAGE_W, 142, fill=1, stroke=0)
pdf.setFillColor(GOLD)
pdf.rect(0, PAGE_H - 145, PAGE_W, 3, fill=1, stroke=0)

# Brand lockup.
pdf.setFillColor(GOLD)
pdf.roundRect(MARGIN, PAGE_H - 92, 36, 36, 8, fill=1, stroke=0)
pdf.setFillColor(INK)
pdf.setFont("Helvetica-Bold", 12)
pdf.drawCentredString(MARGIN + 18, PAGE_H - 78, "DA")
pdf.setFillColor(white)
pdf.setFont("Helvetica-Bold", 19)
pdf.drawString(MARGIN + 48, PAGE_H - 72, "D.A STORE")
pdf.setFillColor(HexColor("#C5C8CE"))
pdf.setFont("Helvetica", 9)
pdf.drawString(MARGIN + 48, PAGE_H - 91, "CLOTHING & FASHION")

pdf.setFillColor(HexColor("#D8D9DC"))
pdf.setFont("Helvetica-Bold", 9)
pdf.drawRightString(PAGE_W - MARGIN, PAGE_H - 59, "CUSTOMER INVOICE")
pdf.setFillColor(white)
pdf.setFont("Helvetica-Bold", 25)
pdf.drawRightString(PAGE_W - MARGIN, PAGE_H - 89, "ORDER #3")

# Three-part order summary strip.
card_y = PAGE_H - 221
card_h = 57
rounded_card(pdf, MARGIN, card_y, CONTENT_W, card_h, white, LINE, 9)
col_w = CONTENT_W / 3
for i in (1, 2):
    x = MARGIN + col_w * i
    pdf.setStrokeColor(LINE)
    pdf.setLineWidth(0.7)
    pdf.line(x, card_y + 11, x, card_y + card_h - 11)

label(pdf, "Order number", MARGIN + 15, card_y + 37)
body(pdf, "#3", MARGIN + 15, card_y + 17, size=12, font="Helvetica-Bold")

label(pdf, "Payment method", MARGIN + col_w + 15, card_y + 37)
body(pdf, "Bank transfer", MARGIN + col_w + 15, card_y + 17, size=12, font="Helvetica-Bold")

label(pdf, "Payment status", MARGIN + col_w * 2 + 15, card_y + 37)
status_x = MARGIN + col_w * 2 + 15
pdf.setFillColor(GREEN_SOFT)
pdf.roundRect(status_x, card_y + 13, 119, 19, 9, fill=1, stroke=0)
pdf.setFillColor(GREEN)
pdf.setFont("Helvetica-Bold", 8)
pdf.drawCentredString(status_x + 59.5, card_y + 19, "AWAITING TRANSFER")

# Itemized order summary.
section_y = card_y - 37
label(pdf, "Order summary", MARGIN, section_y, color=INK, size=10)
table_top = section_y - 14
table_h = 79
pdf.setFillColor(HexColor("#F0F1F2"))
pdf.roundRect(MARGIN, table_top - 31, CONTENT_W, 31, 7, fill=1, stroke=0)
label(pdf, "Item", MARGIN + 14, table_top - 20, size=7)
pdf.drawRightString(PAGE_W - MARGIN - 129, table_top - 20, "QTY")
pdf.drawRightString(PAGE_W - MARGIN - 68, table_top - 20, "UNIT PRICE")
pdf.drawRightString(PAGE_W - MARGIN - 14, table_top - 20, "TOTAL")

row_y = table_top - 56
body(pdf, "Designer Hoodie", MARGIN + 14, row_y, size=10, font="Helvetica-Bold")
body(pdf, "Apparel", MARGIN + 14, row_y - 15, color=MUTED, size=8)
pdf.setFillColor(INK_2)
pdf.setFont("Helvetica", 10)
pdf.drawRightString(PAGE_W - MARGIN - 129, row_y, "1")
pdf.drawRightString(PAGE_W - MARGIN - 68, row_y, "Rs. 1,600")
pdf.setFont("Helvetica-Bold", 10)
pdf.drawRightString(PAGE_W - MARGIN - 14, row_y, "Rs. 1,600")
pdf.setStrokeColor(LINE)
pdf.line(MARGIN + 12, table_top - table_h + 4, PAGE_W - MARGIN - 12, table_top - table_h + 4)

# Total due card.
total_y = table_top - table_h - 63
rounded_card(pdf, MARGIN, total_y, CONTENT_W, 51, GOLD_SOFT, HexColor("#E8D9A8"), 9)
label(pdf, "Exact amount to pay", MARGIN + 15, total_y + 31, color=HexColor("#6B5720"), size=8)
body(pdf, "Pay this exact amount using the QR code below.", MARGIN + 15, total_y + 14, color=HexColor("#6B5720"), size=8)
pdf.setFillColor(INK)
pdf.setFont("Helvetica-Bold", 19)
pdf.drawRightString(PAGE_W - MARGIN - 15, total_y + 18, "Rs. 1,600")

# Payment instructions and QR code.
pay_title_y = total_y - 32
label(pdf, "Complete your bank transfer", MARGIN, pay_title_y, color=INK, size=10)
panel_y = 132
panel_h = pay_title_y - panel_y - 15
instructions_w = 310
qr_gap = 12
qr_w = CONTENT_W - instructions_w - qr_gap
rounded_card(pdf, MARGIN, panel_y, instructions_w, panel_h, white, LINE, 9)
rounded_card(pdf, MARGIN + instructions_w + qr_gap, panel_y, qr_w, panel_h, white, LINE, 9)

body(pdf, "Pay with Raast or your bank app", MARGIN + 15, panel_y + panel_h - 24, size=10, font="Helvetica-Bold")
steps = [
    "1. Open Raast or QR payment in your bank app.",
    "2. Scan the payment QR and confirm the recipient.",
    "3. Pay exactly Rs. 1,600.",
]
for i, line in enumerate(steps):
    body(pdf, line, MARGIN + 15, panel_y + panel_h - 48 - (i * 20), color=INK_2, size=8.5)

pdf.setStrokeColor(LINE)
pdf.line(MARGIN + 15, panel_y + 47, MARGIN + instructions_w - 15, panel_y + 47)
body(pdf, "After paying, submit your transfer reference", MARGIN + 15, panel_y + 31, color=MUTED, size=8)
body(pdf, "and receipt in your order page for manual verification.", MARGIN + 15, panel_y + 18, color=MUTED, size=8)

qr_x = MARGIN + instructions_w + qr_gap
qr_center_x = qr_x + qr_w / 2
qr_size = min(111, qr_w - 28, panel_h - 58)
qr_img_x = qr_center_x - qr_size / 2
qr_img_y = panel_y + (panel_h - qr_size) / 2
label(pdf, "Scan to pay", qr_center_x - 31, qr_img_y + qr_size + 13, color=INK_2, size=8)
pdf.drawImage(ImageReader(str(QR)), qr_img_x, qr_img_y, width=qr_size, height=qr_size, preserveAspectRatio=True, mask="auto")
pdf.setFillColor(MUTED)
pdf.setFont("Helvetica", 7)
pdf.drawCentredString(qr_center_x, qr_img_y - 15, "QR expires in 7 days")

# Footer and clear status note.
pdf.setStrokeColor(LINE)
pdf.line(MARGIN, 91, PAGE_W - MARGIN, 91)
pdf.setFillColor(MUTED)
pdf.setFont("Helvetica", 8)
pdf.drawString(MARGIN, 73, "D.A STORE  |  CLOTHING & FASHION")
pdf.drawRightString(PAGE_W - MARGIN, 73, "Payment is confirmed after manual review.")
pdf.setFillColor(HexColor("#9AA0A8"))
pdf.setFont("Helvetica", 7)
pdf.drawCentredString(PAGE_W / 2, 48, "Thank you for shopping with D.A STORE.")

pdf.showPage()
pdf.save()
print(OUTPUT)
