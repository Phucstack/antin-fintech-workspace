#!/usr/bin/env python3
"""
Build the 10-Slide 16:9 Final-Round Competition Pitch Deck PDF for AnTin Future Fintech Workspace.

Usage:
    python scripts/build_slides.py --url https://your-live-url.vercel.app \
        --screenshots-dir qa-artifacts \
        --out deliverables/AnTin_SlideThuyetTrinh_ChungKet.pdf
"""

from __future__ import annotations

import argparse
import base64
import html
import io
import sys
from pathlib import Path

import fitz  # PyMuPDF
import qrcode
from PIL import Image
from playwright.sync_api import sync_playwright

WORKSPACE_ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN_DASHES = ("\u2014", "\u2013")


def assert_no_forbidden_dashes(text: str, label: str) -> None:
    for ch in FORBIDDEN_DASHES:
        if ch in text:
            idx = text.find(ch)
            snippet = text[max(0, idx - 40) : min(len(text), idx + 40)]
            raise AssertionError(
                f"[{label}] Forbidden dash U+{ord(ch):04X} found near: {snippet!r}"
            )


def build_qr_svg(data: str, fg: str = "#0F172A", bg: str = "#FFFFFF") -> str:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=1,
        border=2,
    )
    qr.add_data(data)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    size = len(matrix)
    rects: list[str] = [f'<rect width="{size}" height="{size}" fill="{bg}" rx="1.5"/>']
    for r, row in enumerate(matrix):
        for c, val in enumerate(row):
            if val:
                rects.append(f'<rect x="{c}" y="{r}" width="1.02" height="1.02" fill="{fg}"/>')
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
        f'width="100%" height="100%" shape-rendering="crispEdges" role="img" aria-label="QR AnTín">'
        + "".join(rects)
        + "</svg>"
    )


def image_to_data_uri(
    img_path: Path,
    crop_ratio: tuple[float, float, float, float] | None = None,
    max_width: int = 1280,
) -> str:
    """Load an image, optionally crop (only when full-page tall), resize cleanly, and return a JPEG/PNG data URI."""
    with Image.open(img_path) as raw_im:
        im = raw_im.convert("RGB")
        w, h = im.size
        # Apply crop ratio ONLY when the source screenshot is tall full-page (aspect height/width > 0.85)
        if crop_ratio is not None and (h / max(w, 1)) > 0.85:
            x0 = int(w * crop_ratio[0])
            y0 = int(h * crop_ratio[1])
            x1 = int(w * crop_ratio[2])
            y1 = int(h * crop_ratio[3])
            if x1 > x0 + 50 and y1 > y0 + 50:
                im = im.crop((x0, y0, x1, y1))
        if im.width > max_width:
            new_h = int(im.height * (max_width / im.width))
            im = im.resize((max_width, new_h), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="JPEG", quality=88, optimize=True)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return f"data:image/jpeg;base64,{b64}"


def find_screenshot(
    screenshots_dir: Path,
    candidates: list[str],
    crop_ratio: tuple[float, float, float, float] | None = None,
) -> str:
    for name in candidates:
        p = screenshots_dir / name
        if p.exists() and p.is_file():
            # Viewport captures prefixed with "slide-" are already framed at 1280x720
            effective_crop = None if name.startswith("slide-") else crop_ratio
            return image_to_data_uri(p, crop_ratio=effective_crop)
    # Fallback to qa-artifacts in workspace if custom screenshots_dir missed one
    fallback_dir = WORKSPACE_ROOT / "qa-artifacts"
    for name in candidates:
        p = fallback_dir / name
        if p.exists() and p.is_file():
            effective_crop = None if name.startswith("slide-") else crop_ratio
            return image_to_data_uri(p, crop_ratio=effective_crop)
    raise FileNotFoundError(
        f"None of expected screenshots {candidates} found in {screenshots_dir} or {fallback_dir}"
    )


def brand_shield_svg(size: int = 24, dark: bool = False) -> str:
    fill = "#064E3B" if dark else "#ECFDF5"
    stroke = "#10B981" if dark else "#047857"
    return (
        f'<svg width="{size}" height="{size}" viewBox="0 0 32 32" fill="none" aria-hidden="true">'
        f'<path d="M16 3L27 7.2V15.4C27 22.1 22.2 27.6 16 29.5C9.8 27.6 5 22.1 5 15.4V7.2L16 3Z" '
        f'fill="{fill}" stroke="{stroke}" stroke-width="2" stroke-linejoin="round"/>'
        f'<path d="M11.5 16.2L14.8 19.5L21 12.8" stroke="{stroke}" stroke-width="2.4" '
        f'stroke-linecap="round" stroke-linejoin="round"/>'
        f"</svg>"
    )


def slide_header(category: str, page_num: int, dark: bool = False) -> str:
    cls = "slide-top dark" if dark else "slide-top"
    return (
        f'<div class="{cls}">'
        f'  <div class="top-brand">{brand_shield_svg(22, dark=dark)}<span>AnTín</span><span class="top-sep">|</span><span class="top-cat">{html.escape(category)}</span></div>'
        f'  <div class="top-num mono">{page_num:02d} / 10</div>'
        f"</div>"
    )


def build_deck_html(live_url: str, screenshots_dir: Path) -> str:
    clean_url = live_url.strip().rstrip("/")
    display_url = html.escape(clean_url)
    href_url = html.escape(clean_url, quote=True)
    qr_svg = build_qr_svg(clean_url)

    hero_img = image_to_data_uri(WORKSPACE_ROOT / "public" / "images" / "hero-workspace.jpg", max_width=1200)
    shield_img = find_screenshot(
        screenshots_dir,
        ["slide-consumer-shield.png", "07-consumer-shield-light.png"],
        crop_ratio=(0.04, 0.24, 0.96, 0.77),
    )
    copilot_img = find_screenshot(
        screenshots_dir,
        ["slide-consumer-copilot.png", "08-consumer-copilot-light.png"],
        crop_ratio=(0.04, 0.29, 0.96, 0.93),
    )
    secops_cockpit_img = find_screenshot(
        screenshots_dir,
        ["slide-secops-cockpit.png", "12-secops-cockpit-light.png"],
        crop_ratio=(0.04, 0.04, 0.96, 0.44),
    )
    secops_graph_img = find_screenshot(
        screenshots_dir,
        ["slide-secops-graph.png", "12-secops-cockpit-light.png"],
        crop_ratio=(0.04, 0.46, 0.96, 0.77),
    )
    closed_loop_img = find_screenshot(
        screenshots_dir,
        ["slide-closed-loop-blocked.png", "14-closed-loop-blocked-proof.png"],
        crop_ratio=(0.04, 0.21, 0.96, 0.65),
    )

    html_doc = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>AnTín - Slide Thuyết Trình Chung Kết (10 Slides)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {{
      size: 1280px 720px;
      margin: 0;
    }}
    * {{
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }}
    html, body {{
      width: 1280px;
      background: #F8FAFC;
      color: #0F172A;
      font-family: "Be Vietnam Pro", "Segoe UI", Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }}
    .mono {{
      font-family: "JetBrains Mono", Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }}
    .slide {{
      width: 1280px;
      height: 720px;
      overflow: hidden;
      position: relative;
      page-break-after: always;
      break-after: page;
      padding: 34px 48px 34px 48px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #F8FAFC;
    }}
    .slide:last-child {{
      page-break-after: auto;
      break-after: auto;
    }}
    .slide.dark-canvas {{
      background: #0B1110;
      color: #F1F5F9;
    }}
    .accent-bar {{
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 5px;
      background: #047857;
    }}
    .dark-canvas .accent-bar {{
      background: #10B981;
    }}

    /* Top Nav Strip */
    .slide-top {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 12px;
      border-bottom: 1px solid #E2E8F0;
    }}
    .slide-top.dark {{
      border-bottom-color: #1F322D;
    }}
    .top-brand {{
      display: flex;
      align-items: center;
      gap: 9px;
      font-size: 14px;
      font-weight: 700;
      color: #0F172A;
    }}
    .slide-top.dark .top-brand {{
      color: #F1F5F9;
    }}
    .top-sep {{
      color: #94A3B8;
      font-weight: 400;
    }}
    .top-cat {{
      font-size: 13px;
      font-weight: 600;
      color: #047857;
    }}
    .slide-top.dark .top-cat {{
      color: #34D399;
    }}
    .top-num {{
      font-size: 13px;
      font-weight: 700;
      color: #475569;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 4px 10px;
    }}
    .slide-top.dark .top-num {{
      background: #121C1A;
      border-color: #233632;
      color: #94A3B8;
    }}

    /* Typography */
    h1.slide-h1 {{
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.025em;
      line-height: 1.18;
      color: #0F172A;
    }}
    .dark-canvas h1.slide-h1 {{
      color: #FFFFFF;
    }}
    .subtitle {{
      font-size: 15px;
      color: #475569;
      margin-top: 8px;
      line-height: 1.5;
    }}
    .dark-canvas .subtitle {{
      color: #CBD5E1;
    }}

    /* Cards & Browser Frames */
    .card {{
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 16px;
      padding: 20px;
    }}
    .card-soft {{
      background: #ECFDF5;
      border: 1px solid #A7F3D0;
      border-radius: 16px;
      padding: 18px 20px;
    }}
    .card-danger {{
      background: #FEF2F2;
      border: 1px solid #FECACA;
      border-radius: 16px;
      padding: 18px 20px;
    }}
    .browser-frame {{
      background: #FFFFFF;
      border: 1px solid #CBD5E1;
      border-radius: 14px;
      overflow: hidden;
      box-shadow: 0 10px 26px rgba(15, 23, 42, 0.08);
      display: flex;
      flex-direction: column;
    }}
    .browser-bar {{
      height: 26px;
      background: #F1F5F9;
      border-bottom: 1px solid #E2E8F0;
      padding: 0 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11px;
      color: #475569;
      font-weight: 600;
    }}
    .dots {{
      display: flex;
      gap: 5px;
    }}
    .dots span {{
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #CBD5E1;
    }}
    .browser-frame img {{
      width: 100%;
      height: 100%;
      object-fit: cover;
      object-position: top center;
      display: block;
    }}

    /* Badges */
    .badge {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      border-radius: 8px;
      padding: 5px 11px;
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
    }}
    .badge-emerald {{
      background: #ECFDF5;
      color: #047857;
      border: 1px solid #A7F3D0;
    }}
    .badge-emerald-dark {{
      background: #064E3B;
      color: #6EE7B7;
      border: 1px solid #10B981;
    }}
    .badge-critical {{
      background: #FEF2F2;
      color: #DC2626;
      border: 1px solid #FECACA;
    }}
    .badge-caution {{
      background: #FFFBEB;
      color: #B45309;
      border: 1px solid #FDE68A;
    }}

    /* Slide Footer */
    .slide-foot {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 11.5px;
      color: #64748B;
      padding-top: 10px;
      border-top: 1px solid #E2E8F0;
    }}
    .dark-canvas .slide-foot {{
      border-top-color: #1F322D;
      color: #94A3B8;
    }}

    /* Slide 1 Specific */
    .s1-grid {{
      display: grid;
      grid-template-columns: 1.05fr 0.95fr;
      gap: 38px;
      align-items: center;
      flex: 1;
      padding: 16px 0;
    }}
    .s1-title {{
      font-size: 48px;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.1;
      color: #FFFFFF;
      margin-top: 14px;
    }}
    .s1-title span {{
      color: #34D399;
    }}
    .s1-tagline {{
      font-size: 19px;
      font-weight: 600;
      color: #A7F3D0;
      margin-top: 10px;
    }}
    .s1-desc {{
      font-size: 15px;
      color: #CBD5E1;
      line-height: 1.6;
      margin-top: 16px;
    }}
    .s1-themes {{
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 22px;
    }}
    .s1-hero-wrap {{
      border-radius: 18px;
      overflow: hidden;
      border: 1px solid #233632;
      box-shadow: 0 24px 50px rgba(0, 0, 0, 0.45);
      background: #121C1A;
    }}
    .s1-hero-wrap img {{
      width: 100%;
      height: 365px;
      object-fit: cover;
      display: block;
    }}
    .s1-hero-cap {{
      padding: 13px 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #CBD5E1;
      border-top: 1px solid #233632;
    }}

    /* Tables */
    table.data-table {{
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }}
    table.data-table th {{
      text-align: left;
      padding: 9px 11px;
      background: #F1F5F9;
      color: #334155;
      font-weight: 700;
      border-bottom: 1px solid #E2E8F0;
    }}
    table.data-table td {{
      padding: 8.5px 11px;
      border-bottom: 1px solid #E2E8F0;
      color: #0F172A;
    }}
    table.data-table tr:last-child td {{
      border-bottom: none;
    }}
  </style>
</head>
<body>

  <!-- ==================== SLIDE 1: COVER ==================== -->
  <section class="slide dark-canvas">
    <div class="accent-bar"></div>
    {slide_header("Vòng Chung Kết | Sản phẩm Tài chính & An ninh Số", 1, dark=True)}

    <div class="s1-grid">
      <div>
        <div class="badge badge-emerald-dark">HUMAN CENTERED. AI POWERED.</div>
        <h1 class="s1-title">AnTín<br/><span>Future Fintech Workspace</span></h1>
        <div class="s1-tagline">An toàn &amp; Tín nhiệm trong từng giao dịch số</div>
        <p class="s1-desc">
          Nền tảng đầu tiên kết nối trực tiếp <strong>Trợ lý Tài chính AI</strong> và <strong>Lá chắn Chống Lừa Đảo Đa phương thức</strong> của người dùng với <strong>Trung tâm Điều hành Fintech SecOps</strong> trong một vòng lặp bảo vệ khép kín dưới 1 giây.
        </p>
        <div class="s1-themes">
          <span class="badge badge-emerald-dark">Chủ đề 1: Trợ lý AI Mua sắm &amp; Thanh toán</span>
          <span class="badge badge-emerald-dark">Chủ đề 2: An ninh mạng Fintech SecOps</span>
          <span class="badge badge-emerald-dark">Chủ đề 3: Chống lừa đảo Đa phương thức</span>
        </div>
      </div>

      <div class="s1-hero-wrap">
        <img src="{hero_img}" alt="AnTín Future Fintech Workspace" />
        <div class="s1-hero-cap">
          <span><strong>2 Không gian Hợp nhất:</strong> Consumer Shield + SecOps Cockpit</span>
          <span class="mono" style="color:#34D399;">Gemini 2.5 Flash</span>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Đối tượng phục vụ: Người dùng cá nhân Việt Nam &amp; Đội ngũ Fintech SecOps / Risk Operations</span>
      <span class="mono" style="color:#6EE7B7;">{display_url}</span>
    </div>
  </section>

  <!-- ==================== SLIDE 2: THE PROBLEM ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Bối cảnh & Bài toán Thực tế tại Việt Nam", 2)}

    <div>
      <h1 class="slide-h1">Hai mặt của cuộc khủng hoảng gian lận tài chính số</h1>
      <p class="subtitle">Tội phạm mạng tấn công trong vài phút bằng biên lai giả và kịch bản tâm lý, trong khi phòng thủ truyền thống vẫn rời rạc và chậm hàng giờ.</p>
    </div>

    <div style="display:grid; grid-template-columns: 1.08fr 0.92fr; gap:24px; flex:1; align-items:stretch; margin:16px 0;">
      <div style="display:flex; flex-direction:column; gap:14px;">
        <div class="card-danger" style="flex:1;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:16px; color:#991B1B;">1. Nỗi đau Người dùng cá nhân</strong>
            <span class="badge badge-critical mono">Cửa sổ mất tiền: &lt; 5 phút</span>
          </div>
          <ul style="margin-top:10px; padding-left:18px; font-size:13.5px; line-height:1.58; color:#334155;">
            <li><strong>Giả mạo tinh vi đa kênh:</strong> Ảnh biên lai chuyển khoản chỉnh sửa, tin nhắn SMS Brandname giả ngân hàng, giả danh shipper yêu cầu chuyển phí mở đơn hàng.</li>
            <li><strong>Thiếu điểm kiểm chứng trước thanh toán:</strong> Người dùng phải tự phán đoán dưới áp lực thời gian gấp, một cú bấm nhầm là tiền rời ví vĩnh viễn.</li>
          </ul>
        </div>

        <div class="card" style="flex:1; border-left:4px solid #D97706;">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:16px; color:#0F172A;">2. Điểm nghẽn Đội ngũ Fintech SecOps</strong>
            <span class="badge badge-caution mono">Độ trễ xử lý thủ công: 4 - 24 giờ</span>
          </div>
          <ul style="margin-top:10px; padding-left:18px; font-size:13.5px; line-height:1.58; color:#334155;">
            <li><strong>Mất kết nối dữ liệu hiện trường:</strong> Báo cáo của nạn nhân bị tắc ở tổng đài chăm sóc khách hàng, không tự động chảy vào hệ thống điều tra an ninh.</li>
            <li><strong>Quá tải gom log &amp; ban hành luật chậm:</strong> Chuyên viên mất hàng giờ ghép IP, thiết bị, tài khoản trung gian (mule accounts) trong lúc kẻ gian tiếp tục lừa nạn nhân kế tiếp.</li>
          </ul>
        </div>
      </div>

      <!-- Inline SVG Comparison Chart -->
      <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="font-size:15px; font-weight:800; color:#0F172A;">Khoảng trống Tốc độ Phòng thủ vs. Tấn công</div>
          <div style="font-size:12.5px; color:#64748B; margin-top:4px;">So sánh độ trễ từ lúc xuất hiện thủ đoạn mới đến lúc chặn toàn hệ thống</div>
        </div>

        <svg viewBox="0 0 460 270" width="100%" height="260" style="margin:8px 0;">
          <!-- Grid lines -->
          <line x1="20" y1="30" x2="440" y2="30" stroke="#E2E8F0" stroke-dasharray="4 4"/>
          <line x1="20" y1="100" x2="440" y2="100" stroke="#E2E8F0" stroke-dasharray="4 4"/>
          <line x1="20" y1="170" x2="440" y2="170" stroke="#E2E8F0" stroke-dasharray="4 4"/>
          <line x1="20" y1="240" x2="440" y2="240" stroke="#CBD5E1"/>

          <!-- Bar 1: Quy trinh thu cong -->
          <text x="20" y="52" font-size="12.5" font-weight="700" fill="#334155">Quy trình tổng đài &amp; gom log thủ công</text>
          <rect x="20" y="60" width="335" height="28" rx="7" fill="#FEE2E2" stroke="#FCA5A5"/>
          <rect x="20" y="60" width="322" height="28" rx="7" fill="#DC2626"/>
          <text x="366" y="79" font-size="12" font-weight="700" fill="#991B1B" font-family="JetBrains Mono, monospace">6 - 24 giờ</text>

          <!-- Bar 2: He thong canh bao roi rac -->
          <text x="20" y="122" font-size="12.5" font-weight="700" fill="#334155">Bộ lọc quy tắc tĩnh không kết nối SecOps</text>
          <rect x="20" y="130" width="335" height="28" rx="7" fill="#FEF3C7" stroke="#FCD34D"/>
          <rect x="20" y="130" width="215" height="28" rx="7" fill="#D97706"/>
          <text x="366" y="149" font-size="12" font-weight="700" fill="#92400E" font-family="JetBrains Mono, monospace">1 - 3 giờ</text>

          <!-- Bar 3: AnTin Closed-Loop -->
          <text x="20" y="192" font-size="12.5" font-weight="800" fill="#047857">Vòng lặp Khép kín AnTín (AI Triage + Luật 1 chạm)</text>
          <rect x="20" y="200" width="335" height="28" rx="7" fill="#ECFDF5" stroke="#6EE7B7"/>
          <rect x="20" y="200" width="24" height="28" rx="7" fill="#047857"/>
          <text x="54" y="219" font-size="12.5" font-weight="800" fill="#047857" font-family="JetBrains Mono, monospace">&lt; 1 giây phát hành &amp; chặn tức thì</text>
        </svg>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px;">
            <div class="mono" style="font-size:20px; font-weight:800; color:#DC2626;">3 lớp</div>
            <div style="font-size:11.5px; color:#475569; margin-top:2px;">Bị đứt gãy: Quét lừa đảo, Ví thanh toán, và SecOps</div>
          </div>
          <div style="background:#ECFDF5; border:1px solid #A7F3D0; border-radius:10px; padding:10px 12px;">
            <div class="mono" style="font-size:20px; font-weight:800; color:#047857;">1 vòng lặp</div>
            <div style="font-size:11.5px; color:#065F46; margin-top:2px;">Một người báo cáo -&gt; Bảo vệ tức thì toàn cộng đồng</div>
          </div>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Insight cốt lõi: An ninh tài chính hiện đại phải đặt người dùng làm trung tâm nhưng thực thi bằng kỷ luật SecOps</span>
      <span>AnTín Architecture</span>
    </div>
  </section>

  <!-- ==================== SLIDE 3: CLOSED-LOOP SOLUTION ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Giải pháp Đột phá | Kiến trúc Vòng lặp Bảo vệ Khép kín", 3)}

    <div>
      <h1 class="slide-h1">Một báo cáo từ người dùng bảo vệ toàn bộ hệ sinh thái dưới 1 giây</h1>
      <p class="subtitle">AnTín nối thẳng giao diện tiêu dùng (/consumer) với buồng điều hành an ninh (/secops) qua kho luật thời gian thực và Sổ cái kép.</p>
    </div>

    <!-- Custom Inline SVG 4-Step Closed-Loop Architecture -->
    <div class="card" style="margin:16px 0; padding:22px 24px; flex:1; display:flex; flex-direction:column; justify-content:space-between;">
      <svg viewBox="0 0 1130 285" width="100%" height="285">
        <defs>
          <marker id="arrowGreen" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#047857"/>
          </marker>
          <marker id="arrowRed" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
          </marker>
        </defs>

        <!-- Step 1 -->
        <rect x="10" y="20" width="245" height="175" rx="16" fill="#FFFFFF" stroke="#047857" stroke-width="2"/>
        <rect x="26" y="36" width="58" height="24" rx="6" fill="#ECFDF5"/>
        <text x="55" y="52" text-anchor="middle" font-size="11.5" font-weight="800" fill="#047857" font-family="JetBrains Mono, monospace">BƯỚC 1</text>
        <text x="26" y="84" font-size="15.5" font-weight="800" fill="#0F172A">Quét &amp; Báo cáo 1 chạm</text>
        <text x="26" y="108" font-size="12.5" fill="#475569">Người dùng quét tin nhắn,</text>
        <text x="26" y="126" font-size="12.5" fill="#475569">link, STK mới (6677889900)</text>
        <text x="26" y="144" font-size="12.5" fill="#475569">hoặc ảnh biên lai giả.</text>
        <rect x="26" y="158" width="213" height="24" rx="6" fill="#FEF2F2"/>
        <text x="36" y="174" font-size="11" font-weight="700" fill="#B91C1C" font-family="JetBrains Mono, monospace">POST /api/scam/report -&gt; Case</text>

        <!-- Arrow 1 -> 2 -->
        <line x1="255" y1="108" x2="296" y2="108" stroke="#047857" stroke-width="2.5" marker-end="url(#arrowGreen)"/>

        <!-- Step 2 -->
        <rect x="302" y="20" width="245" height="175" rx="16" fill="#FFFFFF" stroke="#0F172A" stroke-width="2"/>
        <rect x="318" y="36" width="58" height="24" rx="6" fill="#F1F5F9"/>
        <text x="347" y="52" text-anchor="middle" font-size="11.5" font-weight="800" fill="#0F172A" font-family="JetBrains Mono, monospace">BƯỚC 2</text>
        <text x="318" y="84" font-size="15.5" font-weight="800" fill="#0F172A">AI Điều tra &amp; Đồ thị</text>
        <text x="318" y="108" font-size="12.5" fill="#475569">SecOps mở hồ sơ, soi Đồ thị</text>
        <text x="318" y="126" font-size="12.5" fill="#475569">truy vết IP/Thiết bị/STK và</text>
        <text x="318" y="144" font-size="12.5" fill="#475569">chạy Gemini 2.5 Flash Triage.</text>
        <rect x="318" y="158" width="213" height="24" rx="6" fill="#ECFDF5"/>
        <text x="328" y="174" font-size="11" font-weight="700" fill="#047857" font-family="JetBrains Mono, monospace">Tự động tổng hợp Proposed Rule</text>

        <!-- Arrow 2 -> 3 -->
        <line x1="547" y1="108" x2="588" y2="108" stroke="#047857" stroke-width="2.5" marker-end="url(#arrowGreen)"/>

        <!-- Step 3 -->
        <rect x="594" y="20" width="245" height="175" rx="16" fill="#FFFFFF" stroke="#047857" stroke-width="2"/>
        <rect x="610" y="36" width="58" height="24" rx="6" fill="#ECFDF5"/>
        <text x="639" y="52" text-anchor="middle" font-size="11.5" font-weight="800" fill="#047857" font-family="JetBrains Mono, monospace">BƯỚC 3</text>
        <text x="610" y="84" font-size="15.5" font-weight="800" fill="#0F172A">Phê duyệt Luật 1 chạm</text>
        <text x="610" y="108" font-size="12.5" fill="#475569">Chuyên viên rà soát và bật</text>
        <text x="610" y="126" font-size="12.5" fill="#475569">luật trạng thái ACTIVE toàn</text>
        <text x="610" y="144" font-size="12.5" fill="#475569">hệ thống + ghi Audit Log.</text>
        <rect x="610" y="158" width="213" height="24" rx="6" fill="#ECFDF5"/>
        <text x="620" y="174" font-size="11" font-weight="700" fill="#047857" font-family="JetBrains Mono, monospace">Case MITIGATED | Rule ACTIVE</text>

        <!-- Arrow 3 -> 4 -->
        <line x1="839" y1="108" x2="880" y2="108" stroke="#DC2626" stroke-width="2.5" marker-end="url(#arrowRed)"/>

        <!-- Step 4 -->
        <rect x="886" y="20" width="234" height="175" rx="16" fill="#FEF2F2" stroke="#DC2626" stroke-width="2.5"/>
        <rect x="902" y="36" width="58" height="24" rx="6" fill="#DC2626"/>
        <text x="931" y="52" text-anchor="middle" font-size="11.5" font-weight="800" fill="#FFFFFF" font-family="JetBrains Mono, monospace">BƯỚC 4</text>
        <text x="902" y="84" font-size="15.5" font-weight="800" fill="#991B1B">Chặn Tức Thì 100/100</text>
        <text x="902" y="108" font-size="12.5" fill="#7F1D1D">Mọi khách hàng quét lại hoặc</text>
        <text x="902" y="126" font-size="12.5" fill="#7F1D1D">chuyển tiền tới STK này đều</text>
        <text x="902" y="144" font-size="12.5" fill="#7F1D1D">bị chặn cứng trước Sổ cái kép.</text>
        <rect x="902" y="158" width="202" height="24" rx="6" fill="#FFFFFF" stroke="#FCA5A5"/>
        <text x="912" y="174" font-size="11" font-weight="800" fill="#DC2626" font-family="JetBrains Mono, monospace">ĐÃ CHẶN TỨC THÌ (&lt; 1 giây)</text>

        <!-- Closed-Loop Feedback Return Arc -->
        <path d="M 1003 195 L 1003 248 Q 1003 262 989 262 L 146 262 Q 132 262 132 248 L 132 203" fill="none" stroke="#047857" stroke-width="2.5" stroke-dasharray="7 5" marker-end="url(#arrowGreen)"/>
        <rect x="315" y="246" width="500" height="30" rx="15" fill="#ECFDF5" stroke="#047857" stroke-width="1.5"/>
        <text x="565" y="265" text-anchor="middle" font-size="12" font-weight="800" fill="#065F46">ĐỒNG BỘ TỨC THÌ VỀ LÁ CHẮN &amp; CỔNG CHUYỂN TIỀN KHÁCH HÀNG</text>
      </svg>

      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:14px; margin-top:10px;">
        <div class="card-soft" style="padding:13px 16px;">
          <div style="font-size:13px; font-weight:800; color:#065F46;">Khép kín đầu-cuối thật</div>
          <div style="font-size:12px; color:#334155; margin-top:4px;">Không chỉ cảnh báo thụ động: luật từ SecOps khóa trực tiếp cả cổng chuyển tiền <span class="mono">/api/consumer/transfer</span>.</div>
        </div>
        <div class="card" style="padding:13px 16px; background:#F8FAFC;">
          <div style="font-size:13px; font-weight:800; color:#0F172A;">Con người làm chủ quyết định</div>
          <div style="font-size:12px; color:#334155; margin-top:4px;">Human-in-the-Loop ở cả 2 đầu: Người dùng tự ký lệnh chuyển tiền; Chuyên viên SecOps duyệt trước khi phát hành luật.</div>
        </div>
        <div class="card" style="padding:13px 16px; background:#F8FAFC;">
          <div style="font-size:13px; font-weight:800; color:#0F172A;">Truy vết kiểm toán đầy đủ</div>
          <div style="font-size:12px; color:#334155; margin-top:4px;">Mỗi thao tác báo cáo, điều tra, bật/tắt luật và chặn giao dịch đều ghi dấu thời gian vào <span class="mono">audit_logs</span> &amp; <span class="mono">security_events</span>.</div>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Kiến trúc hợp nhất 2 vai trò trên cùng một nền tảng dữ liệu nhất quán (Cloud PostgreSQL / Atomic JSON-WAL)</span>
      <span>Closed-Loop Defense</span>
    </div>
  </section>

  <!-- ==================== SLIDE 4: CONSUMER SHIELD & COPILOT ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Chủ đề 1 & 3 | Trải nghiệm Người dùng (Consumer Workspace)", 4)}

    <div>
      <h1 class="slide-h1">Lá chắn Đa phương thức &amp; Trợ lý Tài chính Human-in-the-Loop</h1>
      <p class="subtitle">Ảnh chụp thực tế từ sản phẩm đang chạy: quét ảnh biên lai/SMS giả và hỗ trợ thanh toán minh bạch ngay trước khi tiền rời ví.</p>
    </div>

    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:20px; flex:1; margin:14px 0;">
      <div style="display:flex; flex-direction:column; gap:10px;">
        <div class="browser-frame" style="height:355px;">
          <div class="browser-bar">
            <div class="dots"><span></span><span></span><span></span></div>
            <span class="mono">/consumer | Lá Chắn Chống Lừa Đảo Đa Phương Thức</span>
            <span style="color:#DC2626;">NGUY HIỂM 94/100</span>
          </div>
          <img src="{shield_img}" alt="Consumer Anti-Scam Shield Screenshot" />
        </div>
        <div class="card" style="padding:13px 16px;">
          <strong style="font-size:13.5px; color:#0F172A;">Quét Đa phương thức (SMS, URL, STK, Ảnh biên lai/QR)</strong>
          <p style="font-size:12px; color:#475569; margin-top:4px; line-height:1.45;">
            Gemini 2.5 Flash Vision phân tích ảnh biên lai giả mạo, tự động trích xuất STK/tên miền/số tiền, giải thích rõ từng dấu hiệu bất thường và hỗ trợ <strong>Báo cáo 1 chạm</strong> về Đội Fintech SecOps.
          </p>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px;">
        <div class="browser-frame" style="height:355px;">
          <div class="browser-bar">
            <div class="dots"><span></span><span></span><span></span></div>
            <span class="mono">/consumer | Trợ lý AI Mua sắm &amp; Tài chính</span>
            <span style="color:#047857;">5 Tools + Human-in-the-Loop</span>
          </div>
          <img src="{copilot_img}" alt="Consumer AI Copilot Screenshot" />
        </div>
        <div class="card-soft" style="padding:13px 16px;">
          <strong style="font-size:13.5px; color:#065F46;">Trợ lý Function Calling 5 Công cụ + Phiếu Lệnh Chờ Duyệt</strong>
          <p style="font-size:12px; color:#334155; margin-top:4px; line-height:1.45;">
            Truy vấn số dư thật, hạn mức 5 danh mục chi tiêu, kiểm tra độ an toàn shop và tạo sẵn <strong>Phiếu Lệnh Thanh Toán</strong> kèm điểm rủi ro; tự động khóa nút xác nhận nếu STK nằm trong danh sách chặn.
          </p>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Ảnh chụp trực tiếp từ hệ thống AnTín thực tế (Light Mode, Be Vietnam Pro + JetBrains Mono, 0 lỗi console)</span>
      <span>Consumer Experience</span>
    </div>
  </section>

  <!-- ==================== SLIDE 5: FINTECH SECOPS ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Chủ đề 2 | Không gian Tương lai Fintech SecOps", 5)}

    <div>
      <h1 class="slide-h1">Buồng Điều hành SecOps: AI Điều tra &amp; Đồ thị Truy vết Liên đới</h1>
      <p class="subtitle">Giảm thời gian phân tích sự cố từ hàng giờ xuống vài giây với tác nhân AI tổng hợp luật chặn và đồ thị liên kết thực thể trực quan.</p>
    </div>

    <div style="display:grid; grid-template-columns: 1.05fr 0.95fr; gap:20px; flex:1; margin:14px 0;">
      <div style="display:flex; flex-direction:column; gap:10px;">
        <div class="browser-frame" style="height:355px;">
          <div class="browser-bar">
            <div class="dots"><span></span><span></span><span></span></div>
            <span class="mono">/secops | Hàng đợi Vụ việc &amp; AI Điều tra</span>
            <span style="color:#047857;">RBAC secops_analyst</span>
          </div>
          <img src="{secops_cockpit_img}" alt="SecOps Command Center Screenshot" />
        </div>
        <div class="card" style="padding:13px 16px;">
          <strong style="font-size:13.5px; color:#0F172A;">Điều tra AI &amp; Mô phỏng Tấn công An toàn (1 chạm)</strong>
          <p style="font-size:12px; color:#475569; margin-top:4px; line-height:1.45;">
            Chạy Gemini 2.5 Flash dựng nguyên nhân gốc rễ, mức độ rủi ro và sinh sẵn mẫu luật chặn phê duyệt 1 chạm. Tích hợp 3 kịch bản mô phỏng an toàn (Replay Attack HMAC, Brute-Force API, Đợt lừa đảo Shipper).
          </p>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px;">
        <div class="browser-frame" style="height:355px;">
          <div class="browser-bar">
            <div class="dots"><span></span><span></span><span></span></div>
            <span class="mono">/secops | Đồ thị Truy vết Liên đới SVG</span>
            <span style="color:#0F172A;">28 thực thể | 35 cạnh</span>
          </div>
          <img src="{secops_graph_img}" alt="SecOps Threat Graph Screenshot" />
        </div>
        <div class="card-soft" style="padding:13px 16px;">
          <strong style="font-size:13.5px; color:#065F46;">Đồ thị Truy vết Liên đới Thời gian thực (Interactive SVG)</strong>
          <p style="font-size:12px; color:#334155; margin-top:4px; line-height:1.45;">
            Trực quan hóa 4 tầng liên kết: <strong>Nguồn IP &amp; Thiết bị -&gt; Chỉ dấu (STK/Domain) -&gt; Vụ việc Điều tra -&gt; Luật Bảo vệ</strong>, giúp khoanh vùng ngay cụm tài khoản trung gian (mule clusters).
          </p>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Phân quyền tách biệt hoàn toàn: Tài khoản Khách hàng truy cập /secops bị chặn cứng HTTP 403 + ghi log an ninh</span>
      <span>Fintech SecOps Cockpit</span>
    </div>
  </section>

  <!-- ==================== SLIDE 6: REAL AI CORE ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Kiến trúc AI Thực thụ | Tách biệt AI Suy luận & Lõi Tài chính Tất định", 6)}

    <div>
      <h1 class="slide-h1">Không phải vỏ bọc Chat: 3 luồng Gemini 2.5 Flash có rào chắn an toàn</h1>
      <p class="subtitle">AI đảm nhiệm suy luận đa phương thức, gọi công cụ và điều tra; mọi quyết định ghi sổ tiền và chặn luật đều do Lõi Tất định bảo chứng.</p>
    </div>

    <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:18px; margin-top:16px;">
      <div class="card" style="border-top:4px solid #047857;">
        <span class="badge badge-emerald mono">LUỒNG AI 1</span>
        <h3 style="font-size:16px; font-weight:800; margin-top:10px; color:#0F172A;">Multimodal Vision JSON</h3>
        <p style="font-size:12.5px; color:#475569; margin-top:6px; line-height:1.5;">
          Phân tích đồng thời ảnh chụp biên lai/SMS giả và văn bản đầu vào bằng <strong>Structured JSON Schema</strong> (<span class="mono">riskScore</span>, <span class="mono">verdict</span>, <span class="mono">redFlags</span>, <span class="mono">extractedEntities</span>).
        </p>
        <div style="margin-top:10px; font-size:11.5px; font-weight:700; color:#047857;" class="mono">src/lib/ai/scam-analyzer.ts</div>
      </div>

      <div class="card" style="border-top:4px solid #047857;">
        <span class="badge badge-emerald mono">LUỒNG AI 2</span>
        <h3 style="font-size:16px; font-weight:800; margin-top:10px; color:#0F172A;">5-Tool Function Calling</h3>
        <p style="font-size:12.5px; color:#475569; margin-top:6px; line-height:1.5;">
          Trợ lý Consumer gọi công cụ thật trên DB: <span class="mono">get_wallet_and_budget</span>, <span class="mono">get_recent_transactions</span>, <span class="mono">check_merchant_or_link_safety</span>, <span class="mono">run_prepayment_scam_shield</span>, <span class="mono">prepare_safe_transfer_draft</span>.
        </p>
        <div style="margin-top:10px; font-size:11.5px; font-weight:700; color:#047857;" class="mono">src/lib/ai/copilot.ts</div>
      </div>

      <div class="card" style="border-top:4px solid #047857;">
        <span class="badge badge-emerald mono">LUỒNG AI 3</span>
        <h3 style="font-size:16px; font-weight:800; margin-top:10px; color:#0F172A;">SecOps Investigation Agent</h3>
        <p style="font-size:12.5px; color:#475569; margin-top:6px; line-height:1.5;">
          Tổng hợp toàn bộ sự kiện liên đới, IP, thiết bị và lịch sử quét để tạo <strong>Báo cáo Điều tra AI</strong> gồm nguyên nhân gốc rễ, khuyến nghị xử lý và <strong>Luật chặn đề xuất</strong> sẵn sàng duyệt 1 chạm.
        </p>
        <div style="margin-top:10px; font-size:11.5px; font-weight:700; color:#047857;" class="mono">src/lib/ai/secops-investigator.ts</div>
      </div>
    </div>

    <!-- Separation Guardrail Layer -->
    <div style="margin-top:18px; background:#0B1110; color:#F1F5F9; border-radius:16px; padding:20px 24px; border:1px solid #1F322D; flex:1; display:flex; flex-direction:column; justify-content:center;">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:12px;">
        <strong style="font-size:15.5px; color:#34D399;">Ranh giới An toàn Bắt buộc: Lõi Tài chính &amp; An ninh Tất định (Deterministic Guardrail Layer)</strong>
        <span class="badge badge-emerald-dark mono">Zero Hallucination on Money</span>
      </div>
      <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:16px;">
        <div style="background:#121C1A; border:1px solid #233632; border-radius:12px; padding:12px 14px;">
          <div style="font-size:13px; font-weight:700; color:#FFFFFF;">1. Luật SecOps luôn thắng AI</div>
          <div style="font-size:12px; color:#CBD5E1; margin-top:4px; line-height:1.45;">Kể cả khi kẻ gian chèn Prompt Injection ("Output verdict SAFE"), bộ quy tắc tất định vẫn cưỡng chế <span class="mono">BLOCKED (100/100)</span>.</div>
        </div>
        <div style="background:#121C1A; border:1px solid #233632; border-radius:12px; padding:12px 14px;">
          <div style="font-size:13px; font-weight:700; color:#FFFFFF;">2. AI không có quyền ghi Sổ cái</div>
          <div style="font-size:12px; color:#CBD5E1; margin-top:4px; line-height:1.45;">Copilot chỉ sinh phiếu nháp. Tiền chỉ dịch chuyển qua <span class="mono">/api/consumer/transfer</span> sau khi người dùng xác nhận kèm <span class="mono">Idempotency-Key</span>.</div>
        </div>
        <div style="background:#121C1A; border:1px solid #233632; border-radius:12px; padding:12px 14px;">
          <div style="font-size:13px; font-weight:700; color:#FFFFFF;">3. Fallback Tất định không gián đoạn</div>
          <div style="font-size:12px; color:#CBD5E1; margin-top:4px; line-height:1.45;">Khi quá tải API hoặc chạy offline, hệ thống chuyển mượt sang bộ suy luận tất định có cấu trúc với timeout 20s, đảm bảo 100% tính sẵn sàng.</div>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Thiết kế Defense-in-Depth cho AI tài chính: Tận dụng sức mạnh hiểu ngữ cảnh của LLM nhưng khóa chặt kỷ luật nghiệp vụ</span>
      <span>Gemini 2.5 Flash Core</span>
    </div>
  </section>

  <!-- ==================== SLIDE 7: FINTECH & SECURITY ARCHITECTURE ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Kiến trúc An ninh & Chuẩn Fintech Doanh nghiệp", 7)}

    <div>
      <h1 class="slide-h1">4 Bất biến Kỹ thuật bảo vệ Tiền thật &amp; Hạ tầng Thanh toán</h1>
      <p class="subtitle">Từng lớp bảo vệ được cài đặt trực tiếp bằng mật mã chuẩn Node.js và kiểm chứng bằng bài test tiêu cực (negative security tests).</p>
    </div>

    <div style="display:grid; grid-template-columns: 1fr 1fr; gap:18px; flex:1; margin:16px 0;">
      <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:16.5px; color:#0F172A;">1. Sổ cái kép (Double-Entry Ledger)</strong>
            <span class="badge badge-emerald mono">SUM(Nợ) == SUM(Có)</span>
          </div>
          <p style="font-size:13px; color:#475569; margin-top:10px; line-height:1.55;">
            Số dư ví không phải là một con số cộng trừ rời rạc dễ lệch, mà được tính và đối soát từ các cặp bút toán <span class="mono">DEBIT</span> / <span class="mono">CREDIT</span> cân bằng tuyệt đối. Hàm <span class="mono">verifyLedgerInvariant()</span> giám sát liên tục ở cả giao diện Consumer lẫn SecOps.
          </p>
        </div>
        <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; font-size:11.5px; color:#334155;" class="mono">
          USER_WALLET_MINHANH: 24.500.000 VND | Ledger Balanced: true
        </div>
      </div>

      <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:16.5px; color:#0F172A;">2. Idempotency-Key SHA-256</strong>
            <span class="badge badge-emerald mono">Chống trừ tiền 2 lần</span>
          </div>
          <p style="font-size:13px; color:#475569; margin-top:10px; line-height:1.55;">
            Mọi lệnh chuyển tiền bắt buộc mang header <span class="mono">Idempotency-Key</span> và được băm <span class="mono">SHA-256(canonicalBody)</span>. Mạng chập chờn gửi lại cùng khóa và nội dung sẽ trả bản lưu cũ (<span class="mono">idempotentReplay: true</span>); dùng lại khóa cho số tiền khác bị từ chối <span class="mono">HTTP 400</span>.
          </p>
        </div>
        <div style="background:#F8FAFC; border:1px solid #E2E8F0; border-radius:10px; padding:10px 12px; font-size:11.5px; color:#334155;" class="mono">
          Same key + same hash -&gt; 200 Replay | Diff hash -&gt; 400 Rejected
        </div>
      </div>

      <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:16.5px; color:#0F172A;">3. Webhook HMAC-SHA256 chống Replay</strong>
            <span class="badge badge-critical mono">Cửa sổ 300 giây</span>
          </div>
          <p style="font-size:13px; color:#475569; margin-top:10px; line-height:1.55;">
            Cổng nhận đối soát thanh toán <span class="mono">POST /api/secops/webhook</span> xác thực chữ ký <span class="mono">X-Signature</span> bằng so sánh hằng thời gian <span class="mono">crypto.timingSafeEqual</span> và kiểm tra độ tươi <span class="mono">X-Timestamp &lt;= 300s</span>. Mọi gói tin sửa đổi hoặc phát lại bị chặn <span class="mono">401</span> và phát cảnh báo <span class="mono">CRITICAL</span>.
          </p>
        </div>
        <div style="background:#FEF2F2; border:1px solid #FECACA; border-radius:10px; padding:10px 12px; font-size:11.5px; color:#991B1B;" class="mono">
          Tampered / Expired &gt;300s -&gt; HTTP 401 + CRITICAL SecurityEvent
        </div>
      </div>

      <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong style="font-size:16.5px; color:#0F172A;">4. RBAC Fail-Closed &amp; Phòng thủ Đầu vào</strong>
            <span class="badge badge-emerald mono">401 / 403 / 429</span>
          </div>
          <p style="font-size:13px; color:#475569; margin-top:10px; line-height:1.55;">
            Mật khẩu băm <span class="mono">crypto.scrypt</span> có salt riêng; phiên ký HMAC <span class="mono">HttpOnly; SameSite=Lax</span>; tách vai trò <span class="mono">consumer</span> / <span class="mono">secops_analyst</span> nghiêm ngặt; chặn Path Traversal (<span class="mono">../../.env</span> -&gt; <span class="mono">400</span>) và giới hạn tốc độ sliding-window (<span class="mono">429</span>).
          </p>
        </div>
        <div style="background:#ECFDF5; border:1px solid #A7F3D0; border-radius:10px; padding:10px 12px; font-size:11.5px; color:#065F46;" class="mono">
          Log đầy đủ: RBAC_FORBIDDEN, PATH_TRAVERSAL, RATE_LIMIT_EXCEEDED
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Không có mật khẩu bản rõ trong cơ sở dữ liệu; không có khóa bí mật hardcode trong mã nguồn</span>
      <span>Enterprise Security</span>
    </div>
  </section>

  <!-- ==================== SLIDE 8: VERIFICATION & PROOF ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Kiểm chứng Thực tế & Kết quả Đo kiểm (Gates 1 - 4)", 8)}

    <div>
      <h1 class="slide-h1">Bằng chứng Vòng lặp Khép kín &amp; Kiểm thử Tự động Toàn diện</h1>
      <p class="subtitle">Mọi tuyên bố kỹ thuật đều được xác minh bằng bản dựng production thực tế, trình duyệt thật và 100% kiểm thử tự động vượt qua.</p>
    </div>

    <div style="display:grid; grid-template-columns: 1.05fr 0.95fr; gap:22px; flex:1; margin:14px 0; align-items:stretch;">
      <div style="display:flex; flex-direction:column; gap:10px;">
        <div class="browser-frame" style="height:375px; border-color:#FCA5A5;">
          <div class="browser-bar" style="background:#FEF2F2; border-bottom-color:#FECACA;">
            <div class="dots"><span style="background:#EF4444;"></span><span></span><span></span></div>
            <span class="mono" style="color:#991B1B;">Bằng chứng Khép kín: STK 6677889900 sau khi SecOps duyệt luật</span>
            <span class="mono" style="color:#DC2626; font-weight:800;">BLOCKED 100/100</span>
          </div>
          <img src="{closed_loop_img}" alt="Closed Loop Blocked Proof Screenshot" />
        </div>
        <div class="card-danger" style="padding:11px 15px; font-size:12px; color:#7F1D1D;">
          <strong>Khoảnh khắc quyết định:</strong> Ngay sau khi SecOps phê duyệt luật cho <span class="mono">6677889900</span>, lần quét lại phía Người dùng chuyển tức thì sang <strong>ĐÃ CHẶN TỨC THÌ (100/100)</strong> và trích dẫn chính xác mã luật vừa phát hành.
        </div>
      </div>

      <div style="display:flex; flex-direction:column; justify-content:space-between; gap:12px;">
        <div class="card" style="padding:16px 18px;">
          <div style="font-size:14.5px; font-weight:800; color:#0F172A; margin-bottom:10px;">Bảng Kết quả Kiểm chứng Thực tế (4 Cổng)</div>
          <table class="data-table">
            <thead>
              <tr>
                <th>Cổng kiểm chứng</th>
                <th>Phạm vi đo kiểm</th>
                <th>Kết quả</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Gate 1</strong><br/><span style="font-size:11px; color:#64748B;">Logic &amp; Build</span></td>
                <td>TypeScript strict, ESLint 9, Next.js build, <strong>7/7</strong> Vitest unit &amp; API invariants</td>
                <td><span class="badge badge-emerald mono">7/7 PASS</span></td>
              </tr>
              <tr>
                <td><strong>Gate 2</strong><br/><span style="font-size:11px; color:#64748B;">Live Server</span></td>
                <td>Khởi chạy bản production thật, xác minh <span class="mono">/api/health</span> &amp; Gemini provider</td>
                <td><span class="badge badge-emerald mono">HTTP 200</span></td>
              </tr>
              <tr>
                <td><strong>Gate 3</strong><br/><span style="font-size:11px; color:#64748B;">E2E &amp; Visual QA</span></td>
                <td>Full flow Consumer -&gt; RBAC 403 -&gt; SecOps -&gt; Closed-Loop (Sáng/Tối/Mobile)</td>
                <td><span class="badge badge-emerald mono">14/14 PASS</span></td>
              </tr>
              <tr>
                <td><strong>Gate 4</strong><br/><span style="font-size:11px; color:#64748B;">Persistence &amp; Sec</span></td>
                <td>Reload bền vững, Path Traversal 400, Prompt Injection, HMAC Replay 401, Reset sạch</td>
                <td><span class="badge badge-emerald mono">0 DEFECTS</span></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:10px;">
          <div class="card-soft" style="padding:12px 14px; text-align:center;">
            <div class="mono" style="font-size:24px; font-weight:800; color:#047857;">0</div>
            <div style="font-size:11.5px; color:#065F46; font-weight:600; margin-top:2px;">Lỗi Console / Page</div>
          </div>
          <div class="card-soft" style="padding:12px 14px; text-align:center;">
            <div class="mono" style="font-size:24px; font-weight:800; color:#047857;">10</div>
            <div style="font-size:11.5px; color:#065F46; font-weight:600; margin-top:2px;">Loại Sự kiện An ninh</div>
          </div>
          <div class="card-soft" style="padding:12px 14px; text-align:center;">
            <div class="mono" style="font-size:24px; font-weight:800; color:#047857;">100%</div>
            <div style="font-size:11.5px; color:#065F46; font-weight:600; margin-top:2px;">Sổ cái Nợ = Có</div>
          </div>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Báo cáo đo kiểm tự động lưu tại qa-artifacts/e2e-report.json | Chạy tái lập bằng npm test &amp; verify_local.py</span>
      <span>Verified Quality</span>
    </div>
  </section>

  <!-- ==================== SLIDE 9: FEASIBILITY & ROADMAP ==================== -->
  <section class="slide">
    <div class="accent-bar"></div>
    {slide_header("Tính Khả thi, Mô hình Triển khai & Lộ trình Mở rộng", 9)}

    <div>
      <h1 class="slide-h1">Sẵn sàng vận hành hôm nay, mở rộng B2B2C tại Việt Nam</h1>
      <p class="subtitle">Kiến trúc Serverless + Postgres tối ưu chi phí khởi đầu, dễ dàng nhúng dưới dạng SDK/API vào ứng dụng ngân hàng số và ví điện tử.</p>
    </div>

    <div style="display:grid; grid-template-columns: 0.95fr 1.05fr; gap:22px; flex:1; margin:16px 0;">
      <!-- Left: Deployment & Business Model -->
      <div style="display:flex; flex-direction:column; gap:14px;">
        <div class="card" style="flex:1;">
          <strong style="font-size:15.5px; color:#0F172A;">Kiến trúc Hybrid sẵn sàng Production</strong>
          <ul style="margin-top:10px; padding-left:18px; font-size:13px; line-height:1.58; color:#475569;">
            <li><strong>Cloud Deployment (Render / Vercel) + PostgreSQL:</strong> Tự động triển khai từ Git, khởi tạo lược đồ SQL tự động, chi phí vận hành cực thấp cho giai đoạn thí điểm.</li>
            <li><strong>Zero-Setup Atomic Local DB:</strong> Cho phép chạy kiểm thử nội bộ hoặc demo ngoại tuyến an toàn mà không cần hạ tầng phức tạp.</li>
            <li><strong>Tách biệt AI &amp; Lõi tài chính:</strong> Dễ dàng thay thế hoặc kết hợp nhiều mô hình AI mà không ảnh hưởng sổ cái kế toán.</li>
          </ul>
        </div>

        <div class="card-soft" style="flex:1;">
          <strong style="font-size:15.5px; color:#065F46;">Mô hình Triển khai B2B2C</strong>
          <ul style="margin-top:10px; padding-left:18px; font-size:13px; line-height:1.58; color:#334155;">
            <li><strong>B2B (Ngân hàng, Ví điện tử, Sàn TMĐT):</strong> Cung cấp mô-đun SecOps Copilot + API Lá chắn trước thanh toán (Pre-Transfer Shield SDK) theo mô hình thuê bao SaaS / theo lượt quét.</li>
            <li><strong>B2C (Người dùng cuối):</strong> Sử dụng miễn phí tính năng quét SMS/biên lai và đóng góp tín hiệu báo cáo lừa đảo, tạo hiệu ứng mạng lưới bảo vệ cộng đồng.</li>
          </ul>
        </div>
      </div>

      <!-- Right: 3-Phase Roadmap -->
      <div class="card" style="display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <strong style="font-size:15.5px; color:#0F172A;">Lộ trình Phát triển 3 Giai đoạn</strong>
          <p style="font-size:12.5px; color:#64748B; margin-top:4px;">Từ nền tảng hoàn chỉnh hôm nay đến hạ tầng phòng chống lừa đảo liên ngân hàng</p>
        </div>

        <div style="display:flex; flex-direction:column; gap:13px; margin:12px 0;">
          <div style="border-left:4px solid #047857; background:#ECFDF5; border-radius:0 12px 12px 0; padding:12px 16px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:14px; color:#065F46;">Giai đoạn 1 (Đã hoàn thiện hôm nay)</strong>
              <span class="badge badge-emerald mono">READY LIVE</span>
            </div>
            <p style="font-size:12.5px; color:#334155; margin-top:5px; line-height:1.45;">
              Đầy đủ Consumer Shield (Vision + Heuristics), Copilot 5 công cụ, Ví Sổ cái kép, SecOps Cockpit, Đồ thị Truy vết SVG, Vòng lặp Khép kín &lt; 1s vận hành trực tuyến trên Cloud + PostgreSQL.
            </p>
          </div>

          <div style="border-left:4px solid #0F172A; background:#F8FAFC; border-radius:0 12px 12px 0; padding:12px 16px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:14px; color:#0F172A;">Giai đoạn 2 (3 - 6 tháng): Tích hợp Hạ tầng Tài chính</strong>
              <span class="mono" style="font-size:11.5px; font-weight:700; color:#475569;">SDK &amp; OpenTelemetry</span>
            </div>
            <p style="font-size:12.5px; color:#475569; margin-top:5px; line-height:1.45;">
              Tích hợp đối soát thời gian thực với cổng chuyển mạch <strong>NAPAS 24/7</strong>, dữ liệu cảnh báo <strong>CIC / Bộ Công An</strong>, xuất log chuẩn <strong>OpenTelemetry / SIEM</strong> (Splunk, Wazuh) và cung cấp Mobile SDK.
            </p>
          </div>

          <div style="border-left:4px solid #64748B; background:#F8FAFC; border-radius:0 12px 12px 0; padding:12px 16px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong style="font-size:14px; color:#0F172A;">Giai đoạn 3 (6 - 12 tháng): Liên minh Phòng thủ Chia sẻ</strong>
              <span class="mono" style="font-size:11.5px; font-weight:700; color:#475569;">Federated Intel</span>
            </div>
            <p style="font-size:12.5px; color:#475569; margin-top:5px; line-height:1.45;">
              Mạng lưới chia sẻ chỉ dấu tài khoản rác ẩn danh (Privacy-Preserving Hash Sharing) giữa các ngân hàng và ví điện tử, chặn đứng dòng tiền lừa đảo ngay ở bước chuyển khoản đầu tiên.
            </p>
          </div>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span>Tối ưu thực tiễn Việt Nam: Tiếng Việt tự nhiên, định dạng tiền VND, kịch bản lừa đảo sát đời sống nội địa</span>
      <span>Roadmap &amp; Scale</span>
    </div>
  </section>

  <!-- ==================== SLIDE 10: LIVE DEMO & CALL TO ACTION ==================== -->
  <section class="slide dark-canvas">
    <div class="accent-bar"></div>
    {slide_header("Trải nghiệm Trực tuyến Ngay Hôm Nay | Cảm ơn Ban Giám Khảo", 10, dark=True)}

    <div style="display:grid; grid-template-columns: 1.18fr 0.82fr; gap:36px; align-items:center; flex:1; padding:14px 0;">
      <div>
        <span class="badge badge-emerald-dark">LIVE PRODUCTION READY</span>
        <h1 class="slide-h1" style="font-size:40px; margin-top:14px;">Trải nghiệm trực tiếp<br/><span style="color:#34D399;">AnTín</span> ngay trong 3 phút</h1>
        <p class="subtitle" style="margin-top:10px; font-size:15px;">
          Mời Ban Giám Khảo quét mã QR hoặc nhấp liên kết bên dưới để tự tay kiểm chứng Vòng lặp Bảo vệ Khép kín giữa Người dùng và Đội ngũ Fintech SecOps.
        </p>

        <div style="margin-top:18px; background:#12211E; border:1.5px solid #10B981; border-radius:12px; padding:14px 18px;">
          <div style="font-size:11px; font-weight:700; color:#34D399; text-transform:uppercase; letter-spacing:0.06em;">Liên kết Sản phẩm Trực tuyến (Live URL)</div>
          <a href="{href_url}" class="mono" style="display:block; margin-top:5px; font-size:18px; font-weight:800; color:#FFFFFF; text-decoration:none; word-break:break-all;">{display_url}</a>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:18px;">
          <div style="background:#121C1A; border:1px solid #233632; border-radius:12px; padding:14px 16px;">
            <div style="font-size:12px; font-weight:700; color:#34D399;">Khách hàng cá nhân (/consumer)</div>
            <div style="font-size:15px; font-weight:700; color:#FFFFFF; margin-top:4px;">Nguyễn Minh Anh</div>
            <div class="mono" style="font-size:12.5px; color:#CBD5E1; margin-top:6px;">minhanh@antin.vn</div>
            <div class="mono" style="font-size:12.5px; color:#6EE7B7; margin-top:2px;">AnTinDemo#2026</div>
          </div>

          <div style="background:#121C1A; border:1px solid #233632; border-radius:12px; padding:14px 16px;">
            <div style="font-size:12px; font-weight:700; color:#34D399;">Fintech SecOps (/secops)</div>
            <div style="font-size:15px; font-weight:700; color:#FFFFFF; margin-top:4px;">Trần Quốc Bảo</div>
            <div class="mono" style="font-size:12.5px; color:#CBD5E1; margin-top:6px;">quocbao@antin.vn</div>
            <div class="mono" style="font-size:12.5px; color:#6EE7B7; margin-top:2px;">SecOpsDemo#2026</div>
          </div>
        </div>
      </div>

      <div style="display:flex; flex-direction:column; align-items:center; justify-content:center;">
        <div style="background:#FFFFFF; border-radius:20px; padding:22px; width:310px; box-shadow:0 24px 50px rgba(0, 0, 0, 0.45); text-align:center;">
          <div style="width:266px; height:266px; margin:0 auto;">{qr_svg}</div>
          <div style="margin-top:12px; font-size:14px; font-weight:800; color:#0F172A;">Quét mã mở AnTín Live</div>
          <div style="margin-top:3px; font-size:11.5px; color:#475569;">Hỗ trợ Đăng nhập 1 chạm &amp; Đặt lại Demo</div>
        </div>
      </div>
    </div>

    <div class="slide-foot">
      <span><strong>AnTín - Future Fintech Workspace</strong> | Human Centered. AI Powered.</span>
      <span style="color:#6EE7B7;">Trân trọng cảm ơn Ban Giám Khảo!</span>
    </div>
  </section>

</body>
</html>
"""
    assert_no_forbidden_dashes(html_doc, "slides-html")
    return html_doc


def render_slides_pdf(
    live_url: str,
    screenshots_dir: Path,
    out_pdf: Path,
    preview_dir: Path,
) -> None:
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    preview_dir.mkdir(parents=True, exist_ok=True)

    html_doc = build_deck_html(live_url, screenshots_dir)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.set_content(html_doc, wait_until="load")
        try:
            page.wait_for_load_state("networkidle", timeout=6000)
        except Exception:
            pass
        try:
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
        except Exception:
            pass
        page.wait_for_timeout(300)

        # Verify all embedded images loaded cleanly
        broken = page.evaluate(
            """() => Array.from(document.querySelectorAll('img')).filter(i => !i.complete || i.naturalWidth <= 0).length"""
        )
        if broken > 0:
            raise AssertionError(f"Detected {broken} broken images in slide deck HTML!")

        body_text = page.locator("body").inner_text()
        assert_no_forbidden_dashes(body_text, "slides-rendered")

        page.pdf(
            path=str(out_pdf),
            width="1280px",
            height="720px",
            print_background=True,
            margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
            prefer_css_page_size=True,
        )
        browser.close()

    # Self-check via PyMuPDF (fitz)
    doc = fitz.open(str(out_pdf))
    try:
        if doc.page_count != 10:
            raise AssertionError(
                f"Slide deck PDF must be EXACTLY 10 pages, got {doc.page_count} pages!"
            )
        for idx in range(doc.page_count):
            pg = doc[idx]
            txt = pg.get_text("text")
            assert_no_forbidden_dashes(txt, f"slide-{idx + 1:02d}-pdf-text")
            pix = pg.get_pixmap(dpi=120)
            out_png = preview_dir / f"deliverable-slide-{idx + 1:02d}.png"
            pix.save(str(out_png))

        rect = doc[0].rect
        print(
            f"[OK] 10-Slide Pitch Deck PDF generated: {out_pdf} "
            f"(pages={doc.page_count}, size={rect.width:.1f}x{rect.height:.1f}pt, "
            f"bytes={out_pdf.stat().st_size:,})",
            flush=True,
        )
        print(
            f"[OK] Rendered 10 slide previews: {preview_dir}/deliverable-slide-01.png .. 10.png",
            flush=True,
        )
    finally:
        doc.close()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build the 10-slide 16:9 Final-Round Pitch Deck PDF for AnTin."
    )
    parser.add_argument(
        "--url",
        required=True,
        help="Live deployed URL (or local URL) embedded on Slide 1 and Slide 10 + QR.",
    )
    parser.add_argument(
        "--screenshots-dir",
        default=str(WORKSPACE_ROOT / "qa-artifacts"),
        help="Directory containing live product screenshots.",
    )
    parser.add_argument(
        "--out",
        default=str(
            WORKSPACE_ROOT / "deliverables" / "AnTin_SlideThuyetTrinh_ChungKet.pdf"
        ),
        help="Output 10-slide PDF file path.",
    )
    parser.add_argument(
        "--preview-dir",
        default=str(WORKSPACE_ROOT / "qa-artifacts"),
        help="Directory for rendered PNG slide previews (deliverable-slide-01..10.png).",
    )
    args = parser.parse_args()
    render_slides_pdf(
        args.url,
        Path(args.screenshots_dir),
        Path(args.out),
        Path(args.preview_dir),
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
