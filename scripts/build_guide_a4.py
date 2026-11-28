#!/usr/bin/env python3
"""
Build the 1-page A4 Competition User Guide PDF for AnTin Future Fintech Workspace.

Usage:
    python scripts/build_guide_a4.py --url https://your-live-url.vercel.app --out deliverables/AnTin_HuongDanSuDung_A4.pdf
"""

from __future__ import annotations

import argparse
import html
import sys
from pathlib import Path

import fitz  # PyMuPDF
import qrcode
from playwright.sync_api import sync_playwright

WORKSPACE_ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN_DASHES = ("\u2014", "\u2013")


def build_qr_svg(data: str, fg: str = "#0F172A", bg: str = "#FFFFFF") -> str:
    """Generate a crisp, self-contained inline SVG QR code without external dependencies."""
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
        f'width="100%" height="100%" shape-rendering="crispEdges" role="img" aria-label="QR truy cập AnTín">'
        + "".join(rects)
        + "</svg>"
    )


def assert_no_forbidden_dashes(text: str, label: str) -> None:
    for ch in FORBIDDEN_DASHES:
        if ch in text:
            idx = text.find(ch)
            snippet = text[max(0, idx - 40) : min(len(text), idx + 40)]
            raise AssertionError(
                f"[{label}] Forbidden dash U+{ord(ch):04X} found near: {snippet!r}"
            )


def build_guide_html(live_url: str) -> str:
    clean_url = live_url.strip().rstrip("/")
    display_url = html.escape(clean_url)
    href_url = html.escape(clean_url, quote=True)
    qr_svg = build_qr_svg(clean_url)

    html_doc = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>AnTín - Hướng dẫn Sử dụng &amp; Kiểm thử Nhanh (A4)</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {{
      size: 210mm 297mm;
      margin: 0;
    }}
    * {{
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }}
    html, body {{
      width: 210mm;
      height: 297mm;
      overflow: hidden;
      background: #F8FAFC;
      color: #0F172A;
      font-family: "Be Vietnam Pro", "Segoe UI", Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }}
    .page {{
      width: 210mm;
      height: 297mm;
      padding: 9.5mm 11mm 9mm 11mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      background: #F8FAFC;
      position: relative;
    }}
    .top-stripe {{
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 3.5mm;
      background: #047857;
    }}
    .mono {{
      font-family: "JetBrains Mono", Consolas, monospace;
      font-variant-numeric: tabular-nums;
    }}

    /* Header */
    .header {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid #E2E8F0;
      padding-bottom: 4.5mm;
      margin-top: 1.5mm;
    }}
    .brand-left {{
      display: flex;
      align-items: center;
      gap: 3mm;
      flex: 1;
      min-width: 0;
    }}
    .brand-title {{
      font-size: 16pt;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #0F172A;
      line-height: 1.1;
      white-space: nowrap;
    }}
    .brand-sub {{
      font-size: 8.2pt;
      font-weight: 600;
      color: #047857;
      margin-top: 1mm;
    }}
    .header-right {{
      text-align: right;
      flex-shrink: 0;
      margin-left: 3mm;
    }}
    .doc-pill {{
      display: inline-block;
      background: #ECFDF5;
      color: #047857;
      border: 1px solid #A7F3D0;
      border-radius: 6px;
      padding: 1.1mm 2.6mm;
      font-size: 7.2pt;
      font-weight: 700;
      letter-spacing: 0.01em;
      white-space: nowrap;
    }}
    .themes-row {{
      margin-top: 1.8mm;
      display: flex;
      gap: 1.4mm;
      justify-content: flex-end;
      flex-wrap: nowrap;
    }}
    .theme-tag {{
      font-size: 6.8pt;
      font-weight: 600;
      color: #475569;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 5px;
      padding: 0.7mm 1.8mm;
      white-space: nowrap;
    }}

    /* Live Access Banner + QR */
    .access-banner {{
      display: grid;
      grid-template-columns: 1fr 31mm;
      gap: 4.5mm;
      align-items: center;
      background: #0B1110;
      color: #F1F5F9;
      border-radius: 12px;
      padding: 4.5mm 5mm;
      border: 1px solid #1E2E2A;
    }}
    .access-eyebrow {{
      font-size: 7.5pt;
      font-weight: 700;
      color: #34D399;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }}
    .access-headline {{
      font-size: 11pt;
      font-weight: 700;
      color: #FFFFFF;
      margin-top: 1.2mm;
      line-height: 1.3;
    }}
    .url-box {{
      margin-top: 2.6mm;
      display: inline-flex;
      align-items: center;
      gap: 2mm;
      background: #12211E;
      border: 1px solid #10B981;
      border-radius: 8px;
      padding: 1.8mm 3.2mm;
      max-width: 100%;
    }}
    .url-link {{
      color: #6EE7B7;
      text-decoration: none;
      font-size: 9.2pt;
      font-weight: 700;
      word-break: break-all;
    }}
    .access-note {{
      margin-top: 2mm;
      font-size: 7.4pt;
      color: #CBD5E1;
      line-height: 1.4;
    }}
    .qr-card {{
      background: #FFFFFF;
      border-radius: 9px;
      padding: 2mm;
      text-align: center;
      width: 31mm;
    }}
    .qr-frame {{
      width: 27mm;
      height: 27mm;
      margin: 0 auto;
    }}
    .qr-caption {{
      font-size: 6.4pt;
      font-weight: 700;
      color: #0F172A;
      margin-top: 1mm;
    }}

    /* Section Headings */
    .section-title {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 2.4mm;
    }}
    .section-title h2 {{
      font-size: 10pt;
      font-weight: 800;
      color: #0F172A;
      letter-spacing: -0.01em;
    }}
    .section-title span {{
      font-size: 7.3pt;
      font-weight: 600;
      color: #047857;
    }}

    /* Judge Demo Accounts */
    .accounts-grid {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3.8mm;
    }}
    .acc-card {{
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 3.6mm 4.2mm;
      position: relative;
    }}
    .acc-card.secops {{
      border-left: 3.5px solid #047857;
    }}
    .acc-card.consumer {{
      border-left: 3.5px solid #0F172A;
    }}
    .acc-top {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2mm;
    }}
    .acc-name {{
      font-size: 9.8pt;
      font-weight: 700;
      color: #0F172A;
    }}
    .acc-role {{
      font-size: 6.8pt;
      font-weight: 700;
      border-radius: 6px;
      padding: 0.7mm 2mm;
      background: #ECFDF5;
      color: #047857;
      border: 1px solid #A7F3D0;
      white-space: nowrap;
    }}
    .acc-creds {{
      margin-top: 2.2mm;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 2mm 2.8mm;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2mm;
    }}
    .cred-label {{
      font-size: 6.4pt;
      font-weight: 600;
      color: #64748B;
      text-transform: uppercase;
    }}
    .cred-val {{
      font-size: 8.2pt;
      font-weight: 700;
      color: #0F172A;
      margin-top: 0.4mm;
    }}
    .acc-tip {{
      margin-top: 2mm;
      font-size: 7.2pt;
      color: #475569;
      line-height: 1.38;
    }}

    /* 4-Step Walkthrough */
    .steps-grid {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 3.6mm;
    }}
    .step-card {{
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 3.6mm 4mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }}
    .step-card.climax {{
      background: #FEF2F2;
      border-color: #FECACA;
    }}
    .step-head {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2mm;
      margin-bottom: 1.8mm;
    }}
    .step-num-wrap {{
      display: flex;
      align-items: center;
      gap: 2mm;
    }}
    .step-num {{
      width: 5.5mm;
      height: 5.5mm;
      border-radius: 6px;
      background: #047857;
      color: #FFFFFF;
      font-size: 8pt;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }}
    .step-card.climax .step-num {{
      background: #DC2626;
    }}
    .step-title {{
      font-size: 8.8pt;
      font-weight: 700;
      color: #0F172A;
    }}
    .step-time {{
      font-size: 7pt;
      font-weight: 700;
      color: #475569;
      background: #F1F5F9;
      border-radius: 5px;
      padding: 0.5mm 1.8mm;
      white-space: nowrap;
    }}
    .step-card.climax .step-time {{
      background: #FEE2E2;
      color: #B91C1C;
    }}
    .step-list {{
      list-style: none;
      font-size: 7.5pt;
      color: #334155;
      line-height: 1.42;
    }}
    .step-list li {{
      position: relative;
      padding-left: 3.2mm;
      margin-bottom: 1.1mm;
    }}
    .step-list li:last-child {{
      margin-bottom: 0;
    }}
    .step-list li::before {{
      content: "";
      position: absolute;
      left: 0;
      top: 1.6mm;
      width: 1.5mm;
      height: 1.5mm;
      border-radius: 50%;
      background: #047857;
    }}
    .step-card.climax .step-list li::before {{
      background: #DC2626;
    }}
    .step-result {{
      margin-top: 2mm;
      padding: 1.5mm 2.4mm;
      border-radius: 7px;
      background: #ECFDF5;
      color: #065F46;
      font-size: 7.1pt;
      font-weight: 600;
      line-height: 1.35;
    }}
    .step-card.climax .step-result {{
      background: #FFFFFF;
      border: 1px solid #FCA5A5;
      color: #B91C1C;
    }}

    /* Closed-Loop Strip */
    .loop-strip {{
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 12px;
      padding: 3.2mm 4.2mm;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2mm;
    }}
    .loop-node {{
      flex: 1;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 2mm 2.5mm;
    }}
    .loop-node strong {{
      display: block;
      font-size: 7.4pt;
      font-weight: 700;
      color: #0F172A;
    }}
    .loop-node span {{
      display: block;
      font-size: 6.7pt;
      color: #475569;
      margin-top: 0.5mm;
    }}
    .loop-arrow {{
      font-size: 10pt;
      font-weight: 800;
      color: #047857;
      flex-shrink: 0;
    }}

    /* Footer */
    .footer {{
      border-top: 1px solid #E2E8F0;
      padding-top: 3.2mm;
      display: flex;
      flex-direction: column;
      gap: 2mm;
    }}
    .invariants-row {{
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 2.5mm;
    }}
    .inv-pill {{
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 1.8mm 2.4mm;
    }}
    .inv-pill strong {{
      display: block;
      font-size: 7.1pt;
      font-weight: 700;
      color: #047857;
    }}
    .inv-pill span {{
      display: block;
      font-size: 6.6pt;
      color: #475569;
      margin-top: 0.4mm;
    }}
    .footer-meta {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4mm;
      font-size: 6.7pt;
      color: #64748B;
      white-space: nowrap;
    }}
  </style>
</head>
<body>
  <div class="page">
    <div class="top-stripe"></div>

    <!-- Header -->
    <header class="header">
      <div class="brand-left">
        <svg width="34" height="34" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M16 3L27 7.2V15.4C27 22.1 22.2 27.6 16 29.5C9.8 27.6 5 22.1 5 15.4V7.2L16 3Z" fill="#ECFDF5" stroke="#047857" stroke-width="2" stroke-linejoin="round"/>
          <path d="M11.5 16.2L14.8 19.5L21 12.8" stroke="#047857" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <div>
          <div class="brand-title">AnTín - Future Fintech Workspace</div>
          <div class="brand-sub">Human Centered. AI Powered. Vòng lặp Bảo vệ Tài chính Khép kín dưới 1 giây</div>
        </div>
      </div>
      <div class="header-right">
        <div class="doc-pill">HƯỚNG DẪN SỬ DỤNG &amp; KIỂM THỬ (1 TRANG A4)</div>
        <div class="themes-row">
          <span class="theme-tag">Trợ lý AI</span>
          <span class="theme-tag">An ninh mạng Fintech</span>
          <span class="theme-tag">Chống lừa đảo</span>
        </div>
      </div>
    </header>

    <!-- Live URL & QR Banner -->
    <section class="access-banner">
      <div>
        <div class="access-eyebrow">Trải nghiệm Trực tuyến Dành cho Ban Giám Khảo</div>
        <div class="access-headline">Hợp nhất Lá chắn Chống Lừa Đảo Đa phương thức, Trợ lý Mua sắm AI và Trung tâm Fintech SecOps.</div>
        <div class="url-box">
          <a class="url-link mono" href="{href_url}">{display_url}</a>
        </div>
        <p class="access-note">
          Nhấp trực tiếp vào liên kết phía trên hoặc quét mã QR bên phải để mở sản phẩm trực tiếp. Mọi tài khoản đều có nút <strong>Vào nhanh 1 chạm</strong> tại trang <span class="mono">/login</span> và nút <strong>Đặt lại Demo</strong> để khôi phục dữ liệu sạch bất cứ lúc nào.
        </p>
      </div>
      <div class="qr-card">
        <div class="qr-frame">{qr_svg}</div>
        <div class="qr-caption">Quét mở bản Live</div>
      </div>
    </section>

    <!-- Demo Accounts -->
    <section>
      <div class="section-title">
        <h2>1. Tài khoản Dùng thử Ban Giám Khảo (1 chạm tại /login)</h2>
        <span>scrypt + Cookie HMAC-SHA256 + RBAC</span>
      </div>
      <div class="accounts-grid">
        <div class="acc-card consumer">
          <div class="acc-top">
            <div class="acc-name">Nguyễn Minh Anh</div>
            <div class="acc-role">Khách hàng cá nhân (consumer)</div>
          </div>
          <div class="acc-creds">
            <div>
              <div class="cred-label">Email đăng nhập</div>
              <div class="cred-val mono">minhanh@antin.vn</div>
            </div>
            <div>
              <div class="cred-label">Mật khẩu</div>
              <div class="cred-val mono">AnTinDemo#2026</div>
            </div>
          </div>
          <p class="acc-tip">
            <strong>Không gian <span class="mono">/consumer</span>:</strong> Số dư Sổ cái kép <span class="mono">24.500.000 VND</span>, 6 giao dịch mẫu, 4 luật bảo vệ đang hoạt động. Dùng nút <em>Vào nhanh với tài khoản Nguyễn Minh Anh</em> trên trang đăng nhập.
          </p>
        </div>

        <div class="acc-card secops">
          <div class="acc-top">
            <div class="acc-name">Trần Quốc Bảo</div>
            <div class="acc-role">Fintech SecOps (secops_analyst)</div>
          </div>
          <div class="acc-creds">
            <div>
              <div class="cred-label">Email đăng nhập</div>
              <div class="cred-val mono">quocbao@antin.vn</div>
            </div>
            <div>
              <div class="cred-label">Mật khẩu</div>
              <div class="cred-val mono">SecOpsDemo#2026</div>
            </div>
          </div>
          <p class="acc-tip">
            <strong>Không gian <span class="mono">/secops</span>:</strong> Buồng điều hành điều tra thời gian thực, Tác nhân AI Gemini 2.5 Flash, Đồ thị Truy vết Liên đới, phát hành luật chặn toàn hệ thống và Mô phỏng tấn công an toàn.
          </p>
        </div>
      </div>
    </section>

    <!-- 4-Step Walkthrough -->
    <section>
      <div class="section-title">
        <h2>2. Lộ trình Trải nghiệm Thực tế 4 Bước (Tổng thời gian: 3 phút)</h2>
        <span>Kiểm chứng đầy đủ 3 chủ đề &amp; Vòng lặp Khép kín</span>
      </div>
      <div class="steps-grid">
        <div class="step-card">
          <div>
            <div class="step-head">
              <div class="step-num-wrap">
                <span class="step-num">1</span>
                <span class="step-title">Lá chắn Chống Lừa Đảo Đa phương thức</span>
              </div>
              <span class="step-time mono">0:00 - 0:45</span>
            </div>
            <ul class="step-list">
              <li>Đăng nhập 1 chạm <strong>Nguyễn Minh Anh</strong> vào <span class="mono">/consumer</span>.</li>
              <li>Bấm <strong>Ảnh mẫu: Biên lai giả mạo</strong> và chọn <strong>Phân tích mức độ an toàn ngay</strong> để xem Gemini 2.5 Flash Vision đọc ảnh biên lai giả.</li>
              <li>Bấm <strong>Kịch bản: STK lừa đảo mới (Test vòng lặp)</strong> (STK <span class="mono">6677889900</span>) -&gt; Quét -&gt; Bấm <strong>Báo cáo ngay cho Đội Fintech SecOps</strong>.</li>
            </ul>
          </div>
          <div class="step-result">Kết quả: Hệ thống đánh giá NGUY HIỂM và tạo ngay Case ID đẩy sang hàng đợi SecOps.</div>
        </div>

        <div class="step-card">
          <div>
            <div class="step-head">
              <div class="step-num-wrap">
                <span class="step-num">2</span>
                <span class="step-title">Trợ lý AI &amp; Ví Sổ Cái Kép</span>
              </div>
              <span class="step-time mono">0:45 - 1:30</span>
            </div>
            <ul class="step-list">
              <li>Mở tab <strong>Trợ lý AI Mua sắm &amp; Tài chính</strong>, chạm câu lệnh <em>Lập lệnh chuyển 500.000đ thanh toán tiền điện cho EVN Hà Nội</em>.</li>
              <li>Quan sát <strong>Lịch sử gọi công cụ thật</strong> (5 tools) và <strong>Phiếu Lệnh Chờ Xác Nhận</strong> (Human-in-the-Loop không tự trừ tiền).</li>
              <li>Tại tab <strong>Ví Sổ Cái Kép</strong>, thử chuyển vào STK bị chặn <span class="mono">9988776655</span> và bấm <strong>Thử gửi lại cùng Idempotency-Key</strong>.</li>
            </ul>
          </div>
          <div class="step-result">Kết quả: Sổ cái kép luôn Cân bằng (Nợ = Có), chặn cứng STK rác và chống trừ tiền 2 lần.</div>
        </div>

        <div class="step-card">
          <div>
            <div class="step-head">
              <div class="step-num-wrap">
                <span class="step-num">3</span>
                <span class="step-title">Điều tra AI &amp; Phát hành Luật SecOps</span>
              </div>
              <span class="step-time mono">1:30 - 2:20</span>
            </div>
            <ul class="step-list">
              <li>Mở <span class="mono">/secops</span> khi đang là Khách hàng để kiểm chứng chặn <strong>HTTP 403 FORBIDDEN</strong>, rồi bấm chuyển nhanh sang <strong>Trần Quốc Bảo</strong>.</li>
              <li>Chọn vụ việc chứa STK <span class="mono">6677889900</span> -&gt; Bấm <strong>Chạy AI Điều tra</strong> -&gt; Rà soát nguyên nhân gốc rễ và mẫu luật đề xuất.</li>
              <li>Bấm <strong>Phê duyệt &amp; Phát hành Luật toàn hệ thống</strong>, chạy <strong>Mô phỏng Replay Attack HMAC</strong> và xem <strong>Đồ thị Truy vết Liên đới</strong>.</li>
            </ul>
          </div>
          <div class="step-result">Kết quả: Luật mới chuyển ĐANG BẬT, vụ việc chuyển Đã xử lý và ghi Nhật ký Kiểm toán.</div>
        </div>

        <div class="step-card climax">
          <div>
            <div class="step-head">
              <div class="step-num-wrap">
                <span class="step-num">4</span>
                <span class="step-title">Kiểm chứng Vòng lặp Bảo vệ Khép kín</span>
              </div>
              <span class="step-time mono">2:20 - 3:00</span>
            </div>
            <ul class="step-list">
              <li>Bấm nút chuyển sang <span class="mono">/consumer</span> (hoặc đăng nhập nhanh lại tài khoản <strong>Nguyễn Minh Anh</strong> tại <span class="mono">/login</span>).</li>
              <li>Chọn lại đúng kịch bản <strong>STK lừa đảo mới (Test vòng lặp)</strong> chứa <span class="mono">6677889900</span> và bấm <strong>Phân tích mức độ an toàn ngay</strong>.</li>
              <li>Kiểm tra thẻ cảnh báo mới và thử chuyển khoản tới <span class="mono">6677889900</span> để xác nhận số dư được bảo vệ tuyệt đối.</li>
            </ul>
          </div>
          <div class="step-result">CHỨNG MINH THÀNH CÔNG: Nâng tức thì lên ĐÃ CHẶN TỨC THÌ (100/100), trích dẫn đúng mã luật vừa phát hành.</div>
        </div>
      </div>
    </section>

    <!-- Compact Closed-Loop Strip -->
    <section class="loop-strip" aria-label="Tóm tắt vòng lặp bảo vệ">
      <div class="loop-node">
        <strong>B1. Quét &amp; Báo cáo</strong>
        <span>Gemini Vision + Heuristics</span>
      </div>
      <div class="loop-arrow">-&gt;</div>
      <div class="loop-node">
        <strong>B2. AI Điều tra SecOps</strong>
        <span>Đồ thị liên đới &amp; Đề xuất luật</span>
      </div>
      <div class="loop-arrow">-&gt;</div>
      <div class="loop-node">
        <strong>B3. Phê duyệt 1 chạm</strong>
        <span>ACTIVE Rule + Audit Log</span>
      </div>
      <div class="loop-arrow">-&gt;</div>
      <div class="loop-node">
        <strong>B4. Chặn toàn hệ thống</strong>
        <span>100/100 trước khi ghi Sổ cái</span>
      </div>
    </section>

    <!-- Architecture & Verification Footer -->
    <footer class="footer">
      <div class="invariants-row">
        <div class="inv-pill">
          <strong>Sổ cái kép (Nợ = Có)</strong>
          <span>Bút toán cân bằng, Idempotency SHA-256</span>
        </div>
        <div class="inv-pill">
          <strong>An ninh Giao thức</strong>
          <span>HMAC-SHA256 Webhook 300s, RBAC 401/403</span>
        </div>
        <div class="inv-pill">
          <strong>Lõi AI Gemini 2.5 Flash</strong>
          <span>Vision JSON, 5 Tools &amp; Fallback cục bộ</span>
        </div>
        <div class="inv-pill">
          <strong>Đã Kiểm chứng Đầy đủ</strong>
          <span>7/7 Unit/API tests &amp; 14/14 E2E PASS</span>
        </div>
      </div>
      <div class="footer-meta">
        <span><strong>AnTín - Future Fintech Workspace</strong> | Dual DB: Cloud PostgreSQL / Atomic JSON-WAL</span>
        <span class="mono">Chạy lại từ đầu: bấm "Đặt lại Demo" trên thanh tiêu đề</span>
      </div>
    </footer>
  </div>
</body>
</html>
"""
    assert_no_forbidden_dashes(html_doc, "guide-a4-html")
    return html_doc


def render_guide_pdf(live_url: str, out_pdf: Path, preview_png: Path) -> None:
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    preview_png.parent.mkdir(parents=True, exist_ok=True)

    html_doc = build_guide_html(live_url)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 794, "height": 1123})
        page.set_content(html_doc, wait_until="load")
        try:
            page.wait_for_load_state("networkidle", timeout=6000)
        except Exception:
            pass
        try:
            page.evaluate("() => document.fonts ? document.fonts.ready : Promise.resolve()")
        except Exception:
            pass
        page.wait_for_timeout(250)

        # Verify rendered text contains zero em/en dashes
        body_text = page.locator("body").inner_text()
        assert_no_forbidden_dashes(body_text, "guide-a4-rendered")

        page.pdf(
            path=str(out_pdf),
            format="A4",
            print_background=True,
            margin={"top": "0", "right": "0", "bottom": "0", "left": "0"},
            prefer_css_page_size=True,
        )
        browser.close()

    # Self-check with PyMuPDF (fitz)
    doc = fitz.open(str(out_pdf))
    try:
        if doc.page_count != 1:
            raise AssertionError(
                f"Guide PDF must be EXACTLY 1 page A4, got {doc.page_count} pages!"
            )
        rect = doc[0].rect
        # A4 in PDF points is 595.28 x 841.89
        if abs(rect.width - 595.28) > 5.0 or abs(rect.height - 841.89) > 5.0:
            raise AssertionError(
                f"Guide PDF page size is not A4: {rect.width:.2f} x {rect.height:.2f} pt"
            )
        pdf_text = doc[0].get_text("text")
        assert_no_forbidden_dashes(pdf_text, "guide-a4-pdf-text")

        pix = doc[0].get_pixmap(dpi=150)
        pix.save(str(preview_png))
        print(
            f"[OK] A4 Guide PDF generated: {out_pdf} "
            f"(pages={doc.page_count}, size={rect.width:.1f}x{rect.height:.1f}pt, "
            f"bytes={out_pdf.stat().st_size:,})",
            flush=True,
        )
        print(f"[OK] 150 DPI preview saved: {preview_png}", flush=True)
    finally:
        doc.close()


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build the 1-page A4 Competition User Guide PDF for AnTin."
    )
    parser.add_argument(
        "--url",
        required=True,
        help="Live deployed URL (or local URL) embedded as clickable link + QR code.",
    )
    parser.add_argument(
        "--out",
        default=str(WORKSPACE_ROOT / "deliverables" / "AnTin_HuongDanSuDung_A4.pdf"),
        help="Output PDF file path.",
    )
    parser.add_argument(
        "--preview-out",
        default=str(WORKSPACE_ROOT / "qa-artifacts" / "deliverable-guide-a4.png"),
        help="Output 150 DPI PNG preview path for visual QA.",
    )
    args = parser.parse_args()
    render_guide_pdf(args.url, Path(args.out), Path(args.preview_out))
    return 0


if __name__ == "__main__":
    sys.exit(main())
