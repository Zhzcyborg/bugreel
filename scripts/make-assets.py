#!/usr/bin/env python3
"""生成 BugReel 图标与 Chrome 商店素材（截图由 Microsoft Edge headless 渲染 report.html?demo=1）。"""
import os
import shutil
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_ICONS = os.path.join(ROOT, "icons")
OUT_SHOTS = os.path.join(ROOT, "store", "screenshots")
OUT_STORE = os.path.join(ROOT, "store")
SCRIPTS = os.path.join(ROOT, "scripts")
EDGE = "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
PROFILE = os.path.join(os.environ.get("TMPDIR", "/tmp"), "codefree-o/ext-test/edge-profile")

FONT_CN = "/System/Library/Fonts/Hiragino Sans GB.ttc"
FONT_BOLD = "/System/Library/Fonts/STHeiti Medium.ttc"


def font(size, bold=False):
    path = FONT_BOLD if bold else FONT_CN
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.truetype(FONT_CN, size)


def os_makedirs(p):
    os.makedirs(p, exist_ok=True)


# ---------------------------------------------------------------- icons
def make_icon(size):
    S = size * 8
    grad = Image.new("RGBA", (S, S))
    px = grad.load()
    top, bot = (99, 102, 241), (67, 56, 202)
    for y in range(S):
        t = y / (S - 1)
        c = tuple(int(top[i] * (1 - t) + bot[i] * t) for i in range(3)) + (255,)
        for x in range(S):
            px[x, y] = c
    mask = Image.new("L", (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * 0.23), fill=255)
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)
    cx = cy = S / 2
    R = S * 0.245
    w = max(int(S * 0.09), 1)
    d.ellipse([cx - R, cy - R, cx + R, cy + R], outline=(255, 255, 255, 255), width=w)
    rr = S * 0.088
    d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(255, 255, 255, 255))
    return img.resize((size, size), Image.LANCZOS)


def build_icons():
    os_makedirs(OUT_ICONS)
    os_makedirs(OUT_STORE)
    for s in (16, 32, 48, 128):
        make_icon(s).save(os.path.join(OUT_ICONS, f"icon{s}.png"))
    make_icon(300).save(os.path.join(OUT_STORE, "logo-300x300.png"))
    print("icons written")


# ---------------------------------------------------------------- popup demo
def popup_demo_html():
    src_path = os.path.join(ROOT, "popup.html")
    src = open(src_path, encoding="utf-8").read()
    style = src[src.index("<style>"): src.index("</style>") + len("</style>")]
    body = """
  <header>
    <div class="title"><span class="dot"></span>BugReel</div>
    <div class="pill rec">录制中</div>
  </header>
  <section class="pane">
    <div class="stats">
      <div class="stat"><div class="num">10</div><div class="lbl">请求</div></div>
      <div class="stat"><div class="num">9</div><div class="lbl">步骤</div></div>
      <div class="stat"><div class="num err">1</div><div class="lbl">异常</div></div>
      <div class="stat"><div class="num">28s</div><div class="lbl">时长</div></div>
    </div>
    <div class="rec-badge"><i></i>正在录屏</div>
    <div class="rec-page">价值运营主屏 · 客户运营平台</div>
    <button class="danger">停止并生成报告</button>
  </section>
"""
    html = f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>BugReel Popup Demo</title>{style}
<style>body{{width:380px}}</style></head>
<body>{body}</body></html>"""
    out = os.path.join(SCRIPTS, "popup-demo.html")
    with open(out, "w", encoding="utf-8") as f:
        f.write(html)
    return out


def edge_shot(url, out_path, size, scale=1):
    os_makedirs(os.path.dirname(out_path))
    cmd = [
        EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
        f"--user-data-dir={PROFILE}", f"--window-size={size[0]},{size[1]}",
        f"--force-device-scale-factor={scale}", "--virtual-time-budget=4000",
        f"--screenshot={out_path}", url,
    ]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return out_path


def crop_bottom_white(path, pad=14, thresh=250):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    last = h - 1
    for y in range(h - 1, -1, -1):
        row_has = False
        for x in range(w):
            r, g, b = px[x, y]
            if r < thresh or g < thresh or b < thresh:
                row_has = True
                break
        if row_has:
            last = y
            break
    return im.crop((0, 0, w, min(h, last + pad)))


def rounded(im, radius=16):
    im = im.convert("RGBA")
    mask = Image.new("L", im.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, im.width - 1, im.height - 1], radius=radius, fill=255)
    out = Image.new("RGBA", im.size, (0, 0, 0, 0))
    out.paste(im, (0, 0), mask)
    return out


def with_shadow(card, offset=(0, 22), blur=36, alpha=90):
    pad = blur * 2
    W, H = card.width + pad * 2, card.height + pad * 2
    base = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    ImageDraw.Draw(sh).rounded_rectangle(
        [pad + offset[0], pad + offset[1], pad + card.width + offset[0], pad + card.height + offset[1]],
        radius=18, fill=(15, 23, 42, alpha),
    )
    sh = sh.filter(ImageFilter.GaussianBlur(blur))
    base.alpha_composite(sh)
    base.alpha_composite(card, (pad, pad))
    return base


def vgradient(size, top, bot):
    w, h = size
    img = Image.new("RGB", size)
    px = img.load()
    for y in range(h):
        t = y / max(h - 1, 1)
        c = tuple(int(top[i] * (1 - t) + bot[i] * t) for i in range(3))
        for x in range(w):
            px[x, y] = c
    return img


def paste_logo(img, x, y, size):
    icon = make_icon(size)
    img.alpha_composite(icon, (x, y))


# ---------------------------------------------------------------- screenshots
def build_screenshots():
    os_makedirs(OUT_SHOTS)
    report = os.path.join(ROOT, "report.html")
    demo = "file://" + report.replace(" ", "%20")

    raws = {}
    for tab, name in (("timeline", "01-timeline"), ("network", "02-network"),
                      ("ai", "03-ai-analysis"), ("perf", "05-performance"), ("issues", "06-issues")):
        raw = os.path.join(SCRIPTS, f"raw-{tab}.png")
        edge_shot(f"{demo}?demo=1&tab={tab}", raw, (1280, 800))
        im = Image.open(raw)
        if im.size != (1280, 800):
            im = im.resize((1280, 800), Image.LANCZOS)
        im.convert("RGB").save(os.path.join(OUT_SHOTS, f"{name}.png"))
        raws[tab] = raw

    popup_html = popup_demo_html()
    raw_popup = os.path.join(SCRIPTS, "raw-popup.png")
    edge_shot("file://" + popup_html.replace(" ", "%20"), raw_popup, (380, 600), scale=2)
    pop = crop_bottom_white(raw_popup, pad=36)
    pop = rounded(pop, 36)
    pop = pop.resize((420, int(pop.height * 420 / pop.width)), Image.LANCZOS)

    # 04-popup.png —— 1280x800 组合宣传图
    W, H = 1280, 800
    bg = vgradient((W, H), (238, 242, 255), (255, 255, 255)).convert("RGBA")
    d = ImageDraw.Draw(bg)
    d.ellipse([-180, -220, 420, 360], fill=(224, 231, 255, 255))
    d.ellipse([980, 560, 1500, 1000], fill=(238, 242, 255, 255))
    d.ellipse([60, 560, 260, 760], fill=(245, 243, 255, 255))

    card = with_shadow(pop, offset=(0, 24), blur=34, alpha=80)
    bg.alpha_composite(card, (128 - 68, (H - pop.height) // 2 - 68 + 14))

    paste_logo(bg, 640, 138, 60)
    d = ImageDraw.Draw(bg)
    d.text((716, 148), "BugReel", font=font(36, True), fill=(30, 27, 75, 255))
    d.text((886, 164), "前端测试录制器", font=font(20), fill=(107, 114, 128, 255))

    d.text((640, 268), "一键录制", font=font(60, True), fill=(17, 24, 39, 255))
    d.text((640, 352), "自动生成测试报告", font=font(54, True), fill=(79, 70, 229, 255))

    items = [
        "录屏 + 操作步骤截图",
        "网络 · 控制台 · 异常 · 性能",
        "一键导出给 AI",
    ]
    y = 480
    for it in items:
        d.ellipse([646, y + 10, 662, y + 26], fill=(79, 70, 229, 255))
        d.text((682, y), it, font=font(26), fill=(55, 65, 81, 255))
        y += 58

    d.rounded_rectangle([640, 676, 872, 720], radius=22, fill=(224, 231, 255, 255))
    d.text((664, 687), "本地处理 · 无需注册", font=font(20), fill=(55, 48, 163, 255))
    bg.convert("RGB").save(os.path.join(OUT_SHOTS, "04-popup-and-features.png"))

    # 删除中间 raw
    for p in list(raws.values()) + [raw_popup, popup_html]:
        try:
            os.remove(p)
        except OSError:
            pass
    print("screenshots written")


def build_promo():
    # 440x280 小宣传图
    W, H = 440, 280
    im = vgradient((W, H), (79, 70, 229), (30, 27, 75)).convert("RGBA")
    d = ImageDraw.Draw(im)
    d.ellipse([250, -80, 520, 190], fill=(99, 102, 241, 255))
    d.ellipse([-90, 170, 180, 400], fill=(67, 56, 202, 255))
    paste_logo(im, 34, 32, 58)
    d = ImageDraw.Draw(im)
    d.text((104, 38), "BugReel", font=font(36, True), fill=(255, 255, 255, 255))
    d.text((36, 122), "前端测试录制器", font=font(30, True), fill=(255, 255, 255, 255))
    d.text((36, 178), "一键录制 · 一键交给 AI", font=font(19), fill=(224, 231, 255, 255))
    im.convert("RGB").save(os.path.join(OUT_STORE, "promo-440x280.png"))

    # 1400x560 顶部大图
    W, H = 1400, 560
    im = vgradient((W, H), (79, 70, 229), (30, 27, 75)).convert("RGBA")
    d = ImageDraw.Draw(im)
    d.ellipse([900, -220, 1700, 580], fill=(99, 102, 241, 255))
    d.ellipse([-160, 320, 420, 900], fill=(67, 56, 202, 255))
    paste_logo(im, 110, 150, 96)
    d = ImageDraw.Draw(im)
    d.text((232, 150), "BugReel", font=font(80, True), fill=(255, 255, 255, 255))
    d.text((236, 262), "前端测试录制器", font=font(44, True), fill=(224, 231, 255, 255))
    d.text((110, 370), "录屏 · 步骤 · 网络 · 异常 · 性能 · 一键交给 AI", font=font(26), fill=(199, 210, 254, 255))
    im.convert("RGB").save(os.path.join(OUT_STORE, "marquee-1400x560.png"))
    print("promo written")


if __name__ == "__main__":
    build_icons()
    if "--icons-only" not in sys.argv:
        build_screenshots()
        build_promo()
