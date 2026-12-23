#!/usr/bin/env python3
"""Generate VaultPack AI Pro Gumroad cover (1280x720), thumbnail (600x600) and quick-start PDF."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
ASSETS.mkdir(parents=True, exist_ok=True)
FONTS = Path("/workspace/.fonts")

EXTRA = str(FONTS / "Pretendard-ExtraBold.ttf")
BOLD = str(FONTS / "Pretendard-Bold.ttf")
SEMI = str(FONTS / "Pretendard-SemiBold.ttf")
MED = str(FONTS / "Pretendard-Medium.ttf")
REG = str(FONTS / "Pretendard-Regular.ttf")


def font(path, size):
    return ImageFont.truetype(path, size)


def vertical_gradient(w, h, top=(8, 20, 28), bottom=(17, 44, 66)):
    img = Image.new("RGB", (w, h), top)
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        r = int(top[0] + (bottom[0] - top[0]) * t)
        g = int(top[1] + (bottom[1] - top[1]) * t)
        b = int(top[2] + (bottom[2] - top[2]) * t)
        for x in range(w):
            px[x, y] = (r, g, b)
    return img


def glow(base, center, radius, color=(16, 185, 129), alpha=110):
    layer = Image.new("RGBA", base.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx, cy = center
    d.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=(*color, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(radius // 2))
    base.alpha_composite(layer)


def draw_bundle_icon(draw, x, y, size):
    """Stacked note cards with a shield/lock badge (bundle + mask)."""
    accent = (52, 211, 153)
    accent2 = (56, 189, 248)
    # Back cards (stacked bundle)
    draw.rounded_rectangle((x + size * 0.14, y, x + size * 1.0, y + size * 0.86), radius=int(size * 0.10), fill=(203, 213, 225, 255))
    draw.rounded_rectangle((x + size * 0.07, y + size * 0.08, x + size * 0.93, y + size * 0.94), radius=int(size * 0.10), fill=(226, 232, 240, 255))
    # Front note card
    draw.rounded_rectangle((x, y + size * 0.16, x + size * 0.86, y + size * 1.02), radius=int(size * 0.10), fill=(248, 250, 252, 255))
    # Text lines
    line_x = x + size * 0.13
    line_y = y + size * 0.44
    widths = [0.56, 0.46, 0.52, 0.34]
    for i, wfrac in enumerate(widths):
        yy = line_y + i * size * 0.125
        color = (*accent2, 255) if i == 0 else (100, 116, 139, 255)
        draw.rounded_rectangle((line_x, yy, line_x + size * wfrac, yy + max(5, int(size * 0.045))), radius=3, fill=color)
    # Mask / shield badge
    bx, by = x + size * 0.66, y + size * 0.62
    r = size * 0.30
    draw.ellipse((bx - r, by - r, bx + r, by + r), fill=(16, 185, 129, 255), outline=(6, 78, 59, 255), width=max(3, int(size * 0.02)))
    # Lock body + shackle inside the badge
    lw, lh = r * 0.62, r * 0.50
    draw.rounded_rectangle((bx - lw / 2, by - lh * 0.10, bx + lw / 2, by + lh * 0.75), radius=int(r * 0.12), fill=(255, 255, 255, 255))
    draw.arc((bx - lw * 0.34, by - lh * 0.78, bx + lw * 0.34, by + lh * 0.10), 180, 360, fill=(255, 255, 255, 255), width=max(4, int(size * 0.03)))
    draw.ellipse((bx - r * 0.09, by + lh * 0.16, bx + r * 0.09, by + lh * 0.34), fill=(6, 78, 59, 255))


def make_cover():
    W, H = 1280, 720
    base = vertical_gradient(W, H).convert("RGBA")
    glow(base, (1120, 70), 380, (16, 185, 129), 105)
    glow(base, (110, 660), 320, (56, 189, 248), 70)
    glow(base, (960, 620), 230, (99, 102, 241), 55)

    dots = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    dd = ImageDraw.Draw(dots)
    for gx in range(40, W, 40):
        for gy in range(40, H, 40):
            dd.ellipse((gx - 1, gy - 1, gx + 1, gy + 1), fill=(148, 163, 184, 35))
    base.alpha_composite(dots)

    draw = ImageDraw.Draw(base)
    draw.rounded_rectangle((76, 112, 402, 606), radius=36, fill=(6, 20, 32, 160), outline=(148, 163, 184, 70), width=2)
    draw_bundle_icon(draw, 128, 176, 220)

    draw.text((466, 96), "O B S I D I A N   P L U G I N", font=font(SEMI, 24), fill=(110, 231, 183, 255))
    draw.text((466, 144), "VaultPack AI", font=font(EXTRA, 100), fill=(255, 255, 255, 255))
    draw.text((470, 268), "Context Bundler &", font=font(BOLD, 52), fill=(226, 232, 240, 255))
    draw.text((470, 330), "Secret Masker", font=font(BOLD, 52), fill=(226, 232, 240, 255))

    draw.text((470, 414), "Bundle a note + its linked notes for ChatGPT or Claude,", font=font(REG, 27), fill=(203, 213, 225, 255))
    draw.text((470, 450), "estimate tokens, and mask secrets with [EMAIL_1] tokens.", font=font(REG, 27), fill=(203, 213, 225, 255))

    pills = ["Mask secrets", "Unmask replies", "Claude XML / JSON", "Folder & tag batch"]
    px = 470
    for text in pills:
        f = font(SEMI, 22)
        tw = draw.textlength(text, font=f)
        w = int(tw + 38)
        if px + w > 1232:
            break
        draw.rounded_rectangle((px, 512, px + w, 558), radius=23, fill=(16, 185, 129, 70), outline=(110, 231, 183, 160), width=2)
        draw.text((px + 19, 523), text, font=f, fill=(236, 254, 255, 255))
        px += w + 12

    badge = "$19 one-time lifetime license"
    f = font(BOLD, 24)
    tw = draw.textlength(badge, font=f)
    bx = W - tw - 78
    draw.rounded_rectangle((bx - 20, 628, W - 48, 680), radius=26, fill=(16, 185, 129, 225))
    draw.text((bx, 640), badge, font=f, fill=(6, 40, 28, 255))

    out = ASSETS / "vaultpack-pro-cover-1280x720.png"
    base.convert("RGB").save(out, "PNG", optimize=True)
    print("wrote", out)
    return base.convert("RGB")


def make_thumbnail():
    W = H = 600
    img = vertical_gradient(W, H, (8, 20, 28), (6, 78, 59)).convert("RGBA")
    glow(img, (480, 80), 260, (16, 185, 129), 115)
    glow(img, (100, 540), 240, (56, 189, 248), 75)
    draw = ImageDraw.Draw(img)
    draw_bundle_icon(draw, 142, 96, 290)
    title = "VaultPack AI Pro"
    f = font(EXTRA, 62)
    tw = draw.textlength(title, font=f)
    draw.text(((W - tw) / 2, 426), title, font=f, fill=(255, 255, 255, 255))
    sub = "Context Bundler & Secret Masker"
    f2 = font(MED, 27)
    tw2 = draw.textlength(sub, font=f2)
    draw.text(((W - tw2) / 2, 512), sub, font=f2, fill=(203, 213, 225, 255))
    out = ASSETS / "vaultpack-pro-thumbnail-600x600.png"
    img.convert("RGB").save(out, "PNG", optimize=True)
    print("wrote", out)


def make_quickstart_pdf():
    out = ASSETS / "VaultPack-AI-Pro-Quickstart.pdf"
    doc = SimpleDocTemplate(
        str(out),
        pagesize=A4,
        leftMargin=20 * mm,
        rightMargin=20 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title="VaultPack AI Pro — Quick Start & License Activation",
        author="Ohtoson",
    )
    styles = getSampleStyleSheet()
    title = ParagraphStyle("TitleX", parent=styles["Title"], fontName="Helvetica-Bold", fontSize=24, leading=28, textColor=HexColor("#111827"), spaceAfter=4)
    sub = ParagraphStyle("SubX", parent=styles["Normal"], fontName="Helvetica", fontSize=11, leading=15, textColor=HexColor("#4b5563"), spaceAfter=14)
    h2 = ParagraphStyle("H2X", parent=styles["Heading2"], fontName="Helvetica-Bold", fontSize=14, leading=18, textColor=HexColor("#047857"), spaceBefore=12, spaceAfter=6)
    body = ParagraphStyle("BodyX", parent=styles["Normal"], fontName="Helvetica", fontSize=10.5, leading=15, textColor=HexColor("#111827"), spaceAfter=6)
    small = ParagraphStyle("SmallX", parent=styles["Normal"], fontName="Helvetica", fontSize=9, leading=12.5, textColor=HexColor("#6b7280"))

    story = []
    story.append(Paragraph("VaultPack AI Pro", title))
    story.append(Paragraph("Context Bundler &amp; Secret Masker for Obsidian — Quick Start &amp; License Activation", sub))

    story.append(Paragraph("1. Install the plugin", h2))
    story.append(Paragraph(
        "Download <b>main.js</b>, <b>manifest.json</b> and <b>styles.css</b> from the latest GitHub release "
        "(github.com/gaiceson/vaultpack-obsidian/releases), then copy them into "
        "<font face='Courier'>&lt;your-vault&gt;/.obsidian/plugins/vaultpack-ai-context/</font>. "
        "In Obsidian open <b>Settings → Community plugins</b> and enable <b>VaultPack AI - Context Bundler and Secret Masker</b>. "
        "On mobile, use the GitHub release or BRAT (add <font face='Courier'>gaiceson/vaultpack-obsidian</font>).", body))

    story.append(Paragraph("2. Activate VaultPack AI Pro", h2))
    story.append(Paragraph(
        "Your Gumroad receipt includes a unique license key. In Obsidian open <b>Settings → VaultPack AI</b>, paste the key into "
        "<b>License key</b> and select <b>Verify</b>. The status changes to <b>Pro active</b> and all Pro features unlock immediately.", body))
    story.append(Paragraph(
        "VaultPack verifies the key with Gumroad's License API (api.gumroad.com) at most once every 24 hours with "
        "<font face='Courier'>increment_uses_count=false</font>. A verified license is cached for <b>7 days offline</b>: if Gumroad "
        "cannot be reached, Pro stays active during that grace period. Refunded, disputed or charged-back purchases lock immediately.", body))

    story.append(Paragraph("3. Bundle a note for AI", h2))
    story.append(Paragraph(
        "Open a note and run <b>VaultPack AI: Bundle current note for AI</b> (or select the package ribbon icon). "
        "The dialog shows the note count, a token estimate, missing links and any sensitive-data warning. "
        "Choose the link depth (0–5), the note limit (up to 200) and the output preset (ChatGPT Markdown, Claude XML or JSON), "
        "then select <b>Copy bundle</b> and paste it into your AI chat.", body))

    story.append(Paragraph("4. Mask secrets and unmask the reply", h2))
    story.append(Paragraph(
        "Turn on <b>Mask sensitive data</b> in the bundle dialog (or set it as the default in settings). Emails, API keys, JWTs, "
        "Bearer tokens, private key blocks, URL credentials, secret assignments, Korean ID numbers, card numbers and phone numbers are "
        "replaced with stable tokens such as <font face='Courier'>[EMAIL_1]</font> or <font face='Courier'>[API_KEY_1]</font>. "
        "The masking map is stored locally when you copy the bundle. After the AI replies, run "
        "<b>VaultPack AI: Unmask AI reply</b>, paste the reply and select <b>Unmask</b> to restore the original values.", body))

    story.append(Paragraph("Pro features included with your license", h2))
    features = [
        ["Feature", "What it does"],
        ["Automatic masking", "One-click [EMAIL_1], [API_KEY_1], [PHONE_1], [CARD_1] ... replacement (10 detector types)"],
        ["Unmask AI replies", "Reverse the placeholders in the AI's answer back to the real values"],
        ["Unlimited depth & notes", "Follow wiki links up to 5 levels and bundle up to 200 notes"],
        ["Folder & tag batch bundles", "Bundle every note in a folder or every note with a tag"],
        ["Output presets", "Claude XML, ChatGPT Markdown and JSON"],
        ["Custom privacy filter", "Add your own excluded tags and frontmatter keys (#private is always on)"],
        ["Custom instructions", "Your own instructions header for the AI model"],
    ]
    table = Table([[Paragraph(f"<b>{a}</b>" if i == 0 else a, body), Paragraph(f"<b>{b}</b>" if i == 0 else b, body)] for i, (a, b) in enumerate(features)], colWidths=[48 * mm, 120 * mm])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), HexColor("#d1fae5")),
        ("TEXTCOLOR", (0, 0), (-1, 0), HexColor("#065f46")),
        ("GRID", (0, 0), (-1, -1), 0.4, HexColor("#d1d5db")),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(table)
    story.append(Spacer(1, 8))

    story.append(Paragraph("Privacy filter", h2))
    story.append(Paragraph(
        "Notes tagged <font face='Courier'>#private</font> or marked with <font face='Courier'>private: true</font>, "
        "<font face='Courier'>ai_exclude: true</font>, <font face='Courier'>exclude_from_ai: true</font>, "
        "<font face='Courier'>ai: false</font> or <font face='Courier'>exclude: true</font> in frontmatter are never bundled, on Free and Pro. "
        "On Pro you can add your own exclusion tags and frontmatter keys in <b>Settings → VaultPack AI → Privacy filter</b>.", body))

    story.append(Paragraph("Troubleshooting", h2))
    story.append(Paragraph(
        "<b>&quot;That license key was not recognized&quot;</b> — copy the full key from your Gumroad receipt and check for extra spaces. "
        "License keys are usually formatted like <font face='Courier'>XXXXXXXX-XXXXXXXX-XXXXXXXX-XXXXXXXX</font>.", body))
    story.append(Paragraph(
        "<b>Offline for more than 7 days</b> — connect to the internet and select <b>Verify now</b> in Settings → VaultPack AI to refresh the cache.", body))
    story.append(Paragraph(
        "<b>A linked note is missing from the bundle</b> — it may be tagged <font face='Courier'>#private</font> or exceed the note limit. "
        "Increase <b>Max notes per bundle</b> or the <b>Link depth</b> in the bundle dialog.", body))

    story.append(Spacer(1, 10))
    story.append(Paragraph(
        "VaultPack AI is MIT-licensed open source. Pro unlocks the features above. Not affiliated with Obsidian. "
        "Product page: gaiceson.gumroad.com/l/vaultpack-pro · Repository: github.com/gaiceson/vaultpack-obsidian", small))

    doc.build(story)
    print("wrote", out)


if __name__ == "__main__":
    cover = make_cover()
    make_thumbnail()
    make_quickstart_pdf()
