#!/usr/bin/env python3
"""
Record the Real Live Product Demo Video (<= 175s, 1280x720 H.264 + Vietnamese Neural TTS + Subtitles)
for AnTin Future Fintech Workspace, with optional simultaneous live screenshot capture for slides.

Usage:
    python scripts/record_demo_video.py --url https://your-live-url.vercel.app \
        --out deliverables/AnTin_VideoGioiThieu_Demo.mp4 \
        --capture-screenshots-dir qa-artifacts/live-screenshots
"""

from __future__ import annotations

import argparse
import asyncio
import html
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import av
import edge_tts
import imageio_ffmpeg
import qrcode
from playwright.sync_api import Browser, BrowserContext, Page, sync_playwright

WORKSPACE_ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN_DASHES = ("\u2014", "\u2013")
VIEWPORT = {"width": 1280, "height": 720}
MAX_FINAL_DURATION_SEC = 178.0
TARGET_MAX_AUDIO_SUM_SEC = 166.0


@dataclass
class ActSpec:
    index: int
    slug: str
    narration: str
    subtitle_lines: list[str]


ACTS: list[ActSpec] = [
    ActSpec(
        index=1,
        slug="act1_landing_login",
        narration=(
            "Xin chào Ban Giám Khảo. Đây là AnTín, Không gian Tài chính Tương lai lấy con người làm trung tâm và vận hành bằng AI. "
            "AnTín hợp nhất Trợ lý AI, Fintech SecOps và Chống lừa đảo trong vòng lặp bảo vệ khép kín dưới một giây. "
            "Hãy đăng nhập một chạm vào tài khoản khách hàng Nguyễn Minh Anh."
        ),
        subtitle_lines=[
            "AnTín: Future Fintech Workspace (Human Centered. AI Powered)",
            "Hợp nhất Trợ lý AI, Fintech SecOps & Chống lừa đảo trong Vòng lặp Khép kín < 1 giây",
            "Đăng nhập 1 chạm với tài khoản khách hàng Nguyễn Minh Anh (/consumer)",
        ],
    ),
    ActSpec(
        index=2,
        slug="act2_consumer_shield",
        narration=(
            "Tại Không gian Người dùng, ví hai mươi bốn triệu năm trăm nghìn đồng luôn cân bằng Sổ cái kép Nợ bằng Có. "
            "Thử Lá chắn Đa phương thức với ảnh biên lai giả mạo, Gemini 3.5 Flash Vision đọc trực tiếp ảnh và lập tức cảnh báo nguy hiểm. "
            "Tiếp theo, với số tài khoản lừa đảo mới 6677889900 chưa có trong danh sách chặn, "
            "AnTín phát hiện hàng loạt dấu hiệu bất thường và cho phép bấm báo cáo một chạm gửi hồ sơ về Đội ngũ Fintech SecOps."
        ),
        subtitle_lines=[
            "Ví Sổ Cái Kép cân bằng (Nợ = Có) với số dư khởi tạo 24.500.000 VND",
            "Gemini 3.5 Flash Vision quét trực tiếp ảnh chụp biên lai chuyển khoản giả mạo",
            "Phát hiện kịch bản STK lừa đảo mới 6677889900 và gửi Báo cáo 1 chạm về Fintech SecOps",
        ],
    ),
    ActSpec(
        index=3,
        slug="act3_copilot_wallet",
        narration=(
            "Sang Trợ lý AI Mua sắm và Tài chính. Khi yêu cầu lập lệnh chuyển năm trăm nghìn đồng tiền điện EVN Hà Nội, "
            "trợ lý gọi công cụ dữ liệu ví thật và tạo Phiếu Lệnh Chờ Xác Nhận theo nguyên tắc Human-in-the-Loop, không tự trừ tiền. "
            "Người dùng bấm xác nhận, Sổ cái kép cập nhật ngay số dư. "
            "Tại tab Ví Chuyển Tiền, số tài khoản lừa đảo 9988776655 bị chặn cứng, còn khóa Idempotency-Key bảo đảm không trừ tiền hai lần."
        ),
        subtitle_lines=[
            "Trợ lý AI Function Calling 5 công cụ thật + Phiếu Lệnh Human-in-the-Loop",
            "Người dùng tự tay xác nhận thanh toán EVN Hà Nội -> Sổ cái kép cân bằng tức thì",
            "Ví Chuyển Tiền: Chặn cứng STK rác 9988776655 & chống trừ tiền 2 lần bằng Idempotency-Key",
        ],
    ),
    ActSpec(
        index=4,
        slug="act4_secops_cockpit",
        narration=(
            "Kiểm chứng phân quyền RBAC: khi tài khoản khách hàng mở trang SecOps, máy chủ lập tức chặn bằng mã 403 Forbidden và ghi nhật ký vượt quyền. "
            "Chuyển một chạm sang chuyên viên Trần Quốc Bảo, hồ sơ 6677889900 đã hiện ngay đầu hàng đợi. "
            "Bấm Chạy AI Điều tra, Gemini 3.5 Flash phân tích nguyên nhân gốc rễ và đề xuất sẵn mẫu luật chặn. "
            "Một cú bấm Phê duyệt và Phát hành Luật toàn hệ thống, luật mới bật ngay lập tức kèm Nhật ký Kiểm toán. "
            "Chuyên viên đồng thời mô phỏng tấn công Replay Attack HMAC và soi cụm liên kết IP, thiết bị, tài khoản trên Đồ thị Truy vết tương tác."
        ),
        subtitle_lines=[
            "Bảo vệ phân quyền RBAC Fail-Closed: Khách hàng truy cập /secops bị chặn HTTP 403",
            "SecOps Trần Quốc Bảo mở hồ sơ 6677889900 -> Chạy AI Điều tra (Gemini 3.5 Flash)",
            "Phê duyệt & Phát hành Luật 1 chạm toàn hệ thống + Ghi Nhật ký Kiểm toán bất biến",
            "Mô phỏng Replay Attack HMAC & Soi Đồ thị Truy vết Liên đới SVG trực quan",
        ],
    ),
    ActSpec(
        index=5,
        slug="act5_closed_loop_climax",
        narration=(
            "Và đây là khoảnh khắc khép kín vòng lặp bảo vệ. "
            "Quay lại tài khoản khách hàng Nguyễn Minh Anh, quét lại đúng số tài khoản 6677889900 vừa báo cáo. "
            "Kết quả lập tức nâng lên ĐÃ CHẶN TỨC THÌ với điểm rủi ro một trăm trên một trăm, trích dẫn chính xác mã luật SecOps vừa ban hành. "
            "Một người cảnh giác báo cáo, cả cộng đồng được bảo vệ dưới một giây. "
            "Mời Ban Giám Khảo quét mã QR để trải nghiệm AnTín ngay hôm nay. Xin cảm ơn."
        ),
        subtitle_lines=[
            "KIỂM CHỨNG VÒNG LẶP KHÉP KÍN: Quét lại STK 6677889900 tại Không gian Người dùng",
            "ĐÃ CHẶN TỨC THÌ (100/100) - Khớp trực tiếp luật vừa phát hành từ Fintech SecOps!",
            "AnTín - Future Fintech Workspace | Human Centered. AI Powered. Trải nghiệm ngay hôm nay!",
        ],
    ),
]


CURSOR_INJECT_JS = """
(() => {
  if (window.__antinCursorInjected) return;
  window.__antinCursorInjected = true;
  const setup = () => {
    if (!document.body || document.getElementById('antin-demo-cursor')) return;
    const cursor = document.createElement('div');
    cursor.id = 'antin-demo-cursor';
    cursor.style.cssText = [
      'position:fixed',
      'left:-40px',
      'top:-40px',
      'width:20px',
      'height:20px',
      'border-radius:9999px',
      'background:rgba(4,120,87,0.28)',
      'border:2.5px solid #047857',
      'pointer-events:none',
      'z-index:2147483647',
      'transform:translate(-50%,-50%)',
      'transition:transform 120ms ease, background 120ms ease',
      'box-shadow:0 2px 10px rgba(4,120,87,0.35)'
    ].join(';');
    document.body.appendChild(cursor);
    window.addEventListener('mousemove', (e) => {
      cursor.style.left = e.clientX + 'px';
      cursor.style.top = e.clientY + 'px';
    }, { passive: true });
    window.addEventListener('mousedown', () => {
      cursor.style.transform = 'translate(-50%,-50%) scale(0.72)';
      cursor.style.background = 'rgba(4,120,87,0.55)';
    }, { passive: true });
    window.addEventListener('mouseup', () => {
      cursor.style.transform = 'translate(-50%,-50%) scale(1)';
      cursor.style.background = 'rgba(4,120,87,0.28)';
    }, { passive: true });
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setup);
  } else {
    setup();
  }
})();
"""


def log(msg: str) -> None:
    print(f"[VIDEO] {msg}", flush=True)


def build_qr_svg(data: str) -> str:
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
    rects = [f'<rect width="{size}" height="{size}" fill="#FFFFFF" rx="1.5"/>']
    for r, row in enumerate(matrix):
        for c, val in enumerate(row):
            if val:
                rects.append(f'<rect x="{c}" y="{r}" width="1.02" height="1.02" fill="#0F172A"/>')
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
        f'width="100%" height="100%" shape-rendering="crispEdges">'
        + "".join(rects)
        + "</svg>"
    )


def build_outro_html(live_url: str) -> str:
    clean_url = live_url.strip().rstrip("/")
    disp = html.escape(clean_url)
    qr_svg = build_qr_svg(clean_url)
    return f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <style>
    * {{ box-sizing: border-box; margin: 0; padding: 0; }}
    body {{
      width: 1280px;
      height: 720px;
      overflow: hidden;
      background: #0B1110;
      color: #F1F5F9;
      font-family: "Be Vietnam Pro", "Segoe UI", Arial, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 56px 72px;
      position: relative;
    }}
    .stripe {{ position: absolute; top: 0; left: 0; right: 0; height: 6px; background: #10B981; }}
    .wrap {{
      width: 100%;
      display: grid;
      grid-template-columns: 1.2fr 0.8fr;
      gap: 48px;
      align-items: center;
    }}
    .pill {{
      display: inline-block;
      background: #064E3B;
      color: #6EE7B7;
      border: 1px solid #10B981;
      border-radius: 10px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.05em;
    }}
    h1 {{
      font-size: 46px;
      font-weight: 800;
      line-height: 1.12;
      margin-top: 18px;
      color: #FFFFFF;
    }}
    h1 span {{ color: #34D399; }}
    p {{
      font-size: 17px;
      color: #CBD5E1;
      line-height: 1.55;
      margin-top: 14px;
    }}
    .url-box {{
      margin-top: 24px;
      background: #12211E;
      border: 1.5px solid #10B981;
      border-radius: 14px;
      padding: 16px 20px;
    }}
    .url-label {{ font-size: 12px; font-weight: 700; color: #34D399; text-transform: uppercase; }}
    .url-val {{ font-family: "JetBrains Mono", Consolas, monospace; font-size: 20px; font-weight: 700; color: #FFFFFF; margin-top: 6px; word-break: break-all; }}
    .creds {{
      margin-top: 18px;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      font-size: 13px;
      color: #CBD5E1;
    }}
    .cred-box {{
      background: #121C1A;
      border: 1px solid #233632;
      border-radius: 12px;
      padding: 12px 14px;
    }}
    .cred-box strong {{ display: block; color: #FFFFFF; font-size: 14px; margin-bottom: 4px; }}
    .cred-box code {{ font-family: "JetBrains Mono", Consolas, monospace; color: #6EE7B7; }}
    .qr-card {{
      background: #FFFFFF;
      border-radius: 22px;
      padding: 24px;
      width: 320px;
      margin: 0 auto;
      text-align: center;
      box-shadow: 0 28px 60px rgba(0,0,0,0.5);
    }}
    .qr-inner {{ width: 272px; height: 272px; margin: 0 auto; }}
    .qr-title {{ font-size: 16px; font-weight: 800; color: #0F172A; margin-top: 12px; }}
    .qr-sub {{ font-size: 12.5px; color: #475569; margin-top: 4px; }}
  </style>
</head>
<body>
  <div class="stripe"></div>
  <div class="wrap">
    <div>
      <span class="pill">HUMAN CENTERED. AI POWERED.</span>
      <h1>AnTín<br/><span>Future Fintech Workspace</span></h1>
      <p>Vòng lặp Bảo vệ Khép kín dưới 1 giây giữa Người dùng cá nhân và Đội ngũ Fintech SecOps.</p>
      <div class="url-box">
        <div class="url-label">Trải nghiệm trực tuyến ngay tại</div>
        <div class="url-val">{disp}</div>
      </div>
      <div class="creds">
        <div class="cred-box">
          <strong>Khách hàng cá nhân</strong>
          <code>minhanh@antin.vn</code><br/>
          <code>AnTinDemo#2026</code>
        </div>
        <div class="cred-box">
          <strong>Fintech SecOps</strong>
          <code>quocbao@antin.vn</code><br/>
          <code>SecOpsDemo#2026</code>
        </div>
      </div>
    </div>
    <div class="qr-card">
      <div class="qr-inner">{qr_svg}</div>
      <div class="qr-title">Quét mã mở AnTín Live</div>
      <div class="qr-sub">Hỗ trợ Đăng nhập 1 chạm cho Ban Giám Khảo</div>
    </div>
  </div>
</body>
</html>"""


def get_media_duration(path: Path) -> float:
    with av.open(str(path)) as container:
        if container.duration is not None:
            return float(container.duration) / 1_000_000.0
        for stream in container.streams:
            if stream.duration is not None and stream.time_base is not None:
                return float(stream.duration * stream.time_base)
    raise RuntimeError(f"Could not read media duration for {path}")


def split_vietnamese_chunks(text: str, max_chars: int = 165) -> list[str]:
    """Split Vietnamese narration cleanly at punctuation boundaries for fallback TTS."""
    sentences = [s.strip() for s in re.split(r"(?<=[.!?;,])\s+", text.strip()) if s.strip()]
    chunks: list[str] = []
    buf = ""
    for sent in sentences:
        if len(sent) > max_chars:
            words = sent.split()
            for w in words:
                if len(buf) + len(w) + 1 <= max_chars:
                    buf = f"{buf} {w}".strip()
                else:
                    if buf:
                        chunks.append(buf)
                    buf = w
        elif len(buf) + len(sent) + 1 <= max_chars:
            buf = f"{buf} {sent}".strip()
        else:
            if buf:
                chunks.append(buf)
            buf = sent
    if buf:
        chunks.append(buf)
    return chunks


def synthesize_google_tts_fallback(text: str, out_mp3: Path, speed: float = 1.08) -> None:
    """Fallback Vietnamese TTS via Google Translate TTS endpoint + ffmpeg tempo tuning."""
    chunks = split_vietnamese_chunks(text)
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    part_dir = out_mp3.parent / f"gtts_{out_mp3.stem}"
    part_dir.mkdir(parents=True, exist_ok=True)
    part_files: list[Path] = []
    for idx, chunk in enumerate(chunks):
        q = urllib.parse.quote(chunk)
        url = f"https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q={q}"
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            part_path = part_dir / f"p{idx:02d}.mp3"
            part_path.write_bytes(resp.read())
            part_files.append(part_path)
    concat_file = part_dir / "parts.txt"
    concat_file.write_text(
        "\n".join([f"file '{p.name}'" for p in part_files]) + "\n",
        encoding="utf-8",
    )
    run_ffmpeg(
        ffmpeg,
        [
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            concat_file.name,
            "-af",
            f"atempo={speed:.3f}",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "160k",
            str(out_mp3.resolve()),
        ],
        cwd=part_dir,
    )


async def synthesize_voiceover(acts: list[ActSpec], tmp_dir: Path, voice: str, rate: str) -> list[tuple[Path, float]]:
    edge_voices: list[str] = [voice]
    for alt in ("vi-VN-NamMinhNeural", "vi-VN-HoaiMyNeural"):
        if alt not in edge_voices:
            edge_voices.append(alt)

    speed_num = 1.08
    m_rate = re.match(r"^\+(\d+)%$", rate.strip())
    if m_rate:
        speed_num = 1.0 + (int(m_rate.group(1)) / 100.0)

    for act in acts:
        for ch in FORBIDDEN_DASHES:
            if ch in act.narration or any(ch in s for s in act.subtitle_lines):
                raise AssertionError(f"Forbidden dash in {act.slug} narration/subtitles!")

    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()

    # Try each Edge Neural voice consistently for ALL 5 acts (with gentle retry & pacing to avoid mid-video voice switches)
    for cand in edge_voices:
        results: list[tuple[Path, float]] = []
        all_ok = True
        for act in acts:
            mp3_path = tmp_dir / f"{act.slug}.mp3"
            raw_edge = tmp_dir / f"{act.slug}_raw_edge.mp3"
            act_ok = False
            for attempt in range(1, 4):
                try:
                    if raw_edge.exists():
                        raw_edge.unlink()
                    # Use native +0% with Edge Neural (avoids Bing SSML rate rejections) and apply clean ffmpeg atempo
                    comm = edge_tts.Communicate(act.narration, voice=cand, rate="+0%")
                    await comm.save(str(raw_edge))
                    if raw_edge.exists() and raw_edge.stat().st_size > 1000:
                        if speed_num > 1.01:
                            run_ffmpeg(
                                ffmpeg,
                                [
                                    "-i",
                                    str(raw_edge),
                                    "-af",
                                    f"atempo={min(1.22, speed_num):.3f}",
                                    "-c:a",
                                    "libmp3lame",
                                    "-b:a",
                                    "160k",
                                    str(mp3_path),
                                ],
                            )
                        else:
                            shutil.copy2(raw_edge, mp3_path)
                        dur = get_media_duration(mp3_path)
                        log(f"Synthesized {act.slug}.mp3 ({dur:.2f}s, engine=edge_tts:{cand}, atempo={speed_num:.2f})")
                        results.append((mp3_path, dur))
                        act_ok = True
                        await asyncio.sleep(0.45)
                        break
                except Exception as exc:
                    log(f"edge_tts {cand} attempt {attempt}/3 failed on {act.slug}: {type(exc).__name__}")
                    await asyncio.sleep(1.1 * attempt)
            if not act_ok:
                all_ok = False
                break
        if all_ok:
            return results
        log(f"Voice {cand} did not complete all 5 acts; trying next consistent voice...")

    # Consistent fallback across ALL 5 acts if Microsoft Edge TTS is completely unreachable
    log("Falling back consistently to Google Vietnamese TTS for all 5 acts")
    fallback_results: list[tuple[Path, float]] = []
    for act in acts:
        mp3_path = tmp_dir / f"{act.slug}.mp3"
        synthesize_google_tts_fallback(act.narration, mp3_path, speed=min(1.22, speed_num))
        dur = get_media_duration(mp3_path)
        log(f"Synthesized {act.slug}.mp3 ({dur:.2f}s, engine=google_vi_tts:{speed_num:.2f}x)")
        fallback_results.append((mp3_path, dur))
    return fallback_results


def smooth_click(page: Page, locator: Any, pause_before_ms: int = 350, pause_after_ms: int = 450) -> None:
    locator.scroll_into_view_if_needed(timeout=10000)
    page.wait_for_timeout(180)
    box = locator.bounding_box()
    if box:
        tx = box["x"] + box["width"] * 0.5
        ty = box["y"] + box["height"] * 0.5
        page.mouse.move(tx, ty, steps=14)
        page.wait_for_timeout(pause_before_ms)
    locator.click()
    page.wait_for_timeout(pause_after_ms)


def smooth_scroll(page: Page, target_y: int, steps: int = 12, step_ms: int = 45) -> None:
    start_y = page.evaluate("() => window.scrollY")
    for i in range(1, steps + 1):
        y = int(start_y + (target_y - start_y) * (i / steps))
        page.evaluate(f"window.scrollTo({{ top: {y}, behavior: 'instant' }})")
        page.wait_for_timeout(step_ms)


def maybe_capture(page: Page, screenshots_dir: Path | None, filename: str) -> None:
    if screenshots_dir is None:
        return
    screenshots_dir.mkdir(parents=True, exist_ok=True)
    out = screenshots_dir / filename
    page.screenshot(path=str(out), full_page=False)
    log(f"Captured live screenshot: {out}")


def open_recorded_context(
    browser: Browser,
    video_dir: Path,
    storage_state: Path | None = None,
) -> tuple[BrowserContext, Page]:
    kwargs: dict[str, Any] = {
        "viewport": VIEWPORT,
        "color_scheme": "light",
        "locale": "vi-VN",
        "record_video_dir": str(video_dir),
        "record_video_size": VIEWPORT,
    }
    if storage_state is not None and storage_state.exists():
        kwargs["storage_state"] = str(storage_state)
    ctx = browser.new_context(**kwargs)
    ctx.add_init_script(CURSOR_INJECT_JS)
    page = ctx.new_page()
    return ctx, page


def finish_recorded_context(ctx: BrowserContext, page: Page, target_webm: Path, save_state: Path | None = None) -> Path:
    if save_state is not None:
        ctx.storage_state(path=str(save_state))
    vid = page.video
    ctx.close()
    if vid is None:
        raise RuntimeError("Playwright did not record video for context")
    raw_path = Path(vid.path())
    shutil.copy2(raw_path, target_webm)
    return target_webm


def pre_reset_demo_state(browser: Browser, base_url: str) -> None:
    """Authenticate cleanly in an unrecorded context and call POST /api/demo/reset so recording starts pristine."""
    ctx = browser.new_context(viewport=VIEWPORT, locale="vi-VN")
    page = ctx.new_page()
    login_res = page.request.post(
        f"{base_url}/api/auth/login",
        data={"email": "minhanh@antin.vn", "password": "AnTinDemo#2026"},
    )
    if login_res.status != 200:
        raise RuntimeError(f"Pre-reset login failed: HTTP {login_res.status} {login_res.text()}")
    reset_res = page.request.post(f"{base_url}/api/demo/reset")
    if reset_res.status != 200:
        raise RuntimeError(f"Pre-reset /api/demo/reset failed: HTTP {reset_res.status} {reset_res.text()}")
    ctx.close()
    log("Pre-demo clean state initialized via POST /api/demo/reset")


def record_all_acts(
    base_url: str,
    tmp_dir: Path,
    audio_durations: list[float],
    screenshots_dir: Path | None,
) -> list[Path]:
    act_webms: list[Path] = []
    state_consumer = tmp_dir / "state_consumer.json"

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            pre_reset_demo_state(browser, base_url)

            # ---------------- ACT 1: Landing -> Login -> 1-click Consumer ----------------
            log("Recording Act 1: Landing Page & 1-click Login")
            t0 = time.monotonic()
            vdir1 = tmp_dir / "v1"
            vdir1.mkdir(exist_ok=True)
            ctx1, page1 = open_recorded_context(browser, vdir1)
            page1.goto(f"{base_url}/", wait_until="networkidle")
            page1.wait_for_timeout(1800)
            maybe_capture(page1, screenshots_dir, "slide-landing.png")
            smooth_scroll(page1, 680, steps=16, step_ms=55)
            page1.wait_for_timeout(2000)
            smooth_scroll(page1, 0, steps=10, step_ms=40)
            page1.wait_for_timeout(700)
            page1.goto(f"{base_url}/login", wait_until="networkidle")
            page1.wait_for_timeout(1200)
            smooth_click(
                page1,
                page1.get_by_role("button", name="Vào nhanh với tài khoản Nguyễn Minh Anh"),
                pause_before_ms=450,
                pause_after_ms=300,
            )
            page1.wait_for_url("**/consumer", timeout=20000)
            page1.get_by_text("Xin chào, Nguyễn Minh Anh").wait_for(state="visible", timeout=20000)
            page1.wait_for_timeout(1500)
            rem = max(0.5, (audio_durations[0] + 0.4) - (time.monotonic() - t0))
            page1.wait_for_timeout(int(min(rem, 4.0) * 1000))
            act_webms.append(
                finish_recorded_context(ctx1, page1, tmp_dir / "act1.webm", save_state=state_consumer)
            )

            # ---------------- ACT 2: Consumer Anti-Scam Shield (Fake Bill + Novel 6677889900 + Report) ----------------
            log("Recording Act 2: Consumer Multimodal Anti-Scam Shield")
            t0 = time.monotonic()
            vdir2 = tmp_dir / "v2"
            vdir2.mkdir(exist_ok=True)
            ctx2, page2 = open_recorded_context(browser, vdir2, storage_state=state_consumer)
            page2.goto(f"{base_url}/consumer", wait_until="networkidle")
            page2.get_by_text("Xin chào, Nguyễn Minh Anh").wait_for(state="visible", timeout=20000)
            page2.wait_for_timeout(1400)
            smooth_scroll(page2, 340, steps=12, step_ms=45)
            page2.wait_for_timeout(600)

            # Scan 1: Fake Bill Image
            smooth_click(page2, page2.get_by_role("button", name="Ảnh mẫu: Biên lai giả mạo"))
            page2.locator("img[src='/samples/sample-fake-bill.jpg']").wait_for(state="visible", timeout=8000)
            page2.wait_for_timeout(700)
            with page2.expect_response(
                lambda r: "/api/scam/analyze" in r.url and r.request.method == "POST",
                timeout=40000,
            ):
                smooth_click(page2, page2.get_by_role("button", name="Phân tích mức độ an toàn ngay"))
            page2.wait_for_timeout(2400)

            # Scan 2: Novel 6677889900 + Report to SecOps
            smooth_click(page2, page2.get_by_role("button", name="Kịch bản: STK lừa đảo mới (Test vòng lặp)"))
            page2.wait_for_timeout(600)
            with page2.expect_response(
                lambda r: "/api/scam/analyze" in r.url and r.request.method == "POST",
                timeout=40000,
            ):
                smooth_click(page2, page2.get_by_role("button", name="Phân tích mức độ an toàn ngay"))
            page2.wait_for_timeout(1800)
            smooth_scroll(page2, 360, steps=8, step_ms=40)
            maybe_capture(page2, screenshots_dir, "slide-consumer-shield.png")

            report_btn = page2.get_by_role("button", name="Báo cáo ngay cho Đội Fintech SecOps")
            report_btn.wait_for(state="visible", timeout=10000)
            with page2.expect_response(
                lambda r: "/api/scam/report" in r.url and r.request.method == "POST",
                timeout=20000,
            ):
                smooth_click(page2, report_btn)
            page2.get_by_text("Case ID:").wait_for(state="visible", timeout=10000)
            page2.wait_for_timeout(2200)
            rem = max(0.5, (audio_durations[1] + 0.4) - (time.monotonic() - t0))
            page2.wait_for_timeout(int(min(rem, 4.0) * 1000))
            act_webms.append(
                finish_recorded_context(ctx2, page2, tmp_dir / "act2.webm", save_state=state_consumer)
            )

            # ---------------- ACT 3: Consumer AI Copilot + Human-in-the-Loop + Wallet Shield ----------------
            log("Recording Act 3: Consumer AI Copilot & Double-Entry Wallet")
            t0 = time.monotonic()
            vdir3 = tmp_dir / "v3"
            vdir3.mkdir(exist_ok=True)
            ctx3, page3 = open_recorded_context(browser, vdir3, storage_state=state_consumer)
            page3.goto(f"{base_url}/consumer", wait_until="networkidle")
            page3.get_by_text("Xin chào, Nguyễn Minh Anh").wait_for(state="visible", timeout=20000)
            page3.wait_for_timeout(700)

            smooth_click(page3, page3.get_by_role("tab", name="Trợ lý AI Mua sắm & Tài chính"))
            page3.get_by_text("Gợi ý câu lệnh thực tế").wait_for(state="visible", timeout=8000)
            smooth_scroll(page3, 330, steps=10, step_ms=40)
            page3.wait_for_timeout(500)

            with page3.expect_response(
                lambda r: "/api/assistant/chat" in r.url and r.request.method == "POST",
                timeout=40000,
            ):
                smooth_click(
                    page3,
                    page3.get_by_role(
                        "button",
                        name="Lập lệnh chuyển 500.000đ thanh toán tiền điện cho EVN Hà Nội",
                    ),
                )
            page3.get_by_text("Phiếu Lệnh Thanh Toán Chờ Xác Nhận", exact=True).first.wait_for(state="visible", timeout=15000)
            page3.wait_for_timeout(1600)
            smooth_scroll(page3, 480, steps=10, step_ms=40)
            maybe_capture(page3, screenshots_dir, "slide-consumer-copilot.png")
            page3.wait_for_timeout(1000)

            # Confirm Human-in-the-Loop transfer draft
            confirm_btn = page3.get_by_role("button", name="Xác nhận thanh toán an toàn")
            with page3.expect_response(
                lambda r: "/api/consumer/transfer" in r.url and r.request.method == "POST",
                timeout=20000,
            ):
                smooth_click(page3, confirm_btn)
            page3.wait_for_timeout(1600)

            # Switch to Wallet tab -> verify updated balance & hard block 9988776655
            smooth_scroll(page3, 0, steps=10, step_ms=35)
            smooth_click(page3, page3.get_by_role("tab", name="Ví Sổ Cái Kép & Chuyển Tiền An Toàn"))
            page3.get_by_text("Chuyển Tiền & Thanh Toán Sổ Cái Kép").wait_for(state="visible", timeout=8000)
            smooth_scroll(page3, 320, steps=10, step_ms=40)
            smooth_click(page3, page3.get_by_role("button", name="Thử chuyển vào STK bị chặn: 9988776655"))
            with page3.expect_response(
                lambda r: "/api/consumer/transfer" in r.url and r.request.method == "POST",
                timeout=20000,
            ):
                smooth_click(page3, page3.get_by_role("button", name="Thực hiện chuyển tiền an toàn"))
            page3.get_by_text("GIAO DỊCH BỊ CHẶN CỨNG").first.wait_for(state="visible", timeout=10000)
            page3.wait_for_timeout(2000)
            rem = max(0.5, (audio_durations[2] + 0.4) - (time.monotonic() - t0))
            page3.wait_for_timeout(int(min(rem, 4.0) * 1000))
            act_webms.append(
                finish_recorded_context(ctx3, page3, tmp_dir / "act3.webm", save_state=state_consumer)
            )

            # ---------------- ACT 4: RBAC 403 -> SecOps AI Triage -> Publish Rule -> Replay Sim -> Threat Graph ----------------
            log("Recording Act 4: SecOps RBAC 403, AI Triage, Rule Publish & Threat Graph")
            t0 = time.monotonic()
            vdir4 = tmp_dir / "v4"
            vdir4.mkdir(exist_ok=True)
            ctx4, page4 = open_recorded_context(browser, vdir4, storage_state=state_consumer)
            page4.goto(f"{base_url}/secops", wait_until="networkidle")
            page4.get_by_text("HTTP 403 FORBIDDEN").wait_for(state="visible", timeout=15000)
            page4.wait_for_timeout(2600)

            smooth_click(
                page4,
                page4.get_by_role("button", name="Chuyển nhanh 1 chạm sang Trần Quốc Bảo (SecOps)"),
            )
            page4.get_by_text("Trung tâm Điều tra & Phòng thủ Thời gian thực").wait_for(state="visible", timeout=20000)
            page4.wait_for_timeout(1400)

            # Open the newly reported 6677889900 case
            case_btn = page4.locator("section[aria-label='Hàng đợi vụ việc và bảng điều tra'] button", has_text="6677889900").first
            case_btn.wait_for(state="visible", timeout=15000)
            smooth_click(page4, case_btn)
            page4.wait_for_timeout(800)

            # Run AI Investigation
            with page4.expect_response(
                lambda r: "/investigate" in r.url and r.request.method == "POST",
                timeout=40000,
            ):
                smooth_click(page4, page4.locator("button", has_text="Chạy AI Điều tra").first)
            page4.get_by_text("Báo cáo Điều tra AI", exact=True).first.wait_for(state="visible", timeout=15000)
            page4.wait_for_timeout(1600)
            smooth_scroll(page4, 240, steps=10, step_ms=40)
            maybe_capture(page4, screenshots_dir, "slide-secops-cockpit.png")
            page4.wait_for_timeout(1200)

            # Approve & Publish Global Rule
            with page4.expect_response(
                lambda r: r.url.endswith("/api/secops/rules") and r.request.method == "POST",
                timeout=20000,
            ):
                smooth_click(
                    page4,
                    page4.get_by_role("button", name="Phê duyệt & Phát hành Luật toàn hệ thống"),
                )
            page4.get_by_text("Đã phát hành luật").first.wait_for(state="visible", timeout=10000)
            page4.wait_for_timeout(1600)

            # Trigger HMAC Replay Attack simulation
            smooth_scroll(page4, 120, steps=10, step_ms=35)
            with page4.expect_response(
                lambda r: "/api/secops/simulate-attack" in r.url and r.request.method == "POST",
                timeout=20000,
            ):
                smooth_click(page4, page4.get_by_role("button", name="Mô phỏng Replay Attack HMAC"))
            page4.get_by_text("Đã ghi nhận sự cố từ kịch bản Mô phỏng Tấn công An toàn").wait_for(state="visible", timeout=10000)
            page4.wait_for_timeout(1400)

            # Scroll smoothly to Interactive SVG Threat Graph
            graph_svg = page4.locator('svg[aria-label="Đồ thị truy vết liên đới thực thể an ninh Fintech"]')
            graph_svg.scroll_into_view_if_needed(timeout=10000)
            page4.wait_for_timeout(1000)
            maybe_capture(page4, screenshots_dir, "slide-secops-graph.png")
            # Gently hover a node in the Threat Graph
            first_circle = graph_svg.locator("circle").first
            cbox = first_circle.bounding_box()
            if cbox:
                page4.mouse.move(cbox["x"] + cbox["width"] / 2, cbox["y"] + cbox["height"] / 2, steps=12)
                page4.wait_for_timeout(900)
            page4.wait_for_timeout(1600)
            rem = max(0.5, (audio_durations[3] + 0.4) - (time.monotonic() - t0))
            page4.wait_for_timeout(int(min(rem, 4.0) * 1000))
            act_webms.append(finish_recorded_context(ctx4, page4, tmp_dir / "act4.webm"))

            # ---------------- ACT 5: THE CLIMAX (Closed-Loop Instant Block Proof + Outro Card) ----------------
            log("Recording Act 5: Closed-Loop Instant Block Climax + Outro Card")
            t0 = time.monotonic()
            vdir5 = tmp_dir / "v5"
            vdir5.mkdir(exist_ok=True)
            ctx5, page5 = open_recorded_context(browser, vdir5)
            page5.goto(f"{base_url}/login", wait_until="networkidle")
            page5.wait_for_timeout(900)
            smooth_click(
                page5,
                page5.get_by_role("button", name="Vào nhanh với tài khoản Nguyễn Minh Anh"),
            )
            page5.wait_for_url("**/consumer", timeout=20000)
            page5.get_by_text("Xin chào, Nguyễn Minh Anh").wait_for(state="visible", timeout=20000)
            page5.wait_for_timeout(800)

            smooth_scroll(page5, 340, steps=10, step_ms=40)
            smooth_click(page5, page5.get_by_role("button", name="Kịch bản: STK lừa đảo mới (Test vòng lặp)"))
            page5.wait_for_timeout(500)
            with page5.expect_response(
                lambda r: "/api/scam/analyze" in r.url and r.request.method == "POST",
                timeout=40000,
            ):
                smooth_click(page5, page5.get_by_role("button", name="Phân tích mức độ an toàn ngay"))
            page5.get_by_text("ĐÃ CHẶN TỨC THÌ").first.wait_for(state="visible", timeout=15000)
            page5.get_by_text("Khớp trực tiếp").first.wait_for(state="visible", timeout=15000)
            smooth_scroll(page5, 340, steps=6, step_ms=35)
            page5.wait_for_timeout(1200)
            maybe_capture(page5, screenshots_dir, "slide-closed-loop-blocked.png")
            page5.wait_for_timeout(4500)

            # Crisp closing wrap-up card with Live URL + QR code
            page5.set_content(build_outro_html(base_url), wait_until="load")
            page5.wait_for_timeout(5200)
            rem = max(0.5, (audio_durations[4] + 0.4) - (time.monotonic() - t0))
            page5.wait_for_timeout(int(min(rem, 4.0) * 1000))
            act_webms.append(finish_recorded_context(ctx5, page5, tmp_dir / "act5.webm"))

        finally:
            # Leave the live instance clean after demo recording!
            try:
                pre_reset_demo_state(browser, base_url)
            except Exception as exc:
                log(f"Warning: post-recording reset skipped: {exc}")
            browser.close()

    return act_webms


def format_srt_ts(seconds: float) -> str:
    ms_total = max(0, int(round(seconds * 1000)))
    hrs = ms_total // 3_600_000
    mins = (ms_total % 3_600_000) // 60_000
    secs = (ms_total % 60_000) // 1000
    ms = ms_total % 1000
    return f"{hrs:02d}:{mins:02d}:{secs:02d},{ms:03d}"


def build_srt_file(acts: list[ActSpec], slot_durations: list[float], srt_path: Path) -> None:
    lines: list[str] = []
    idx = 1
    cursor = 0.0
    for act, dur in zip(acts, slot_durations):
        n = len(act.subtitle_lines)
        usable = max(1.0, dur - 0.5)
        slice_dur = usable / n
        for j, text in enumerate(act.subtitle_lines):
            start = cursor + 0.25 + j * slice_dur
            end = min(cursor + dur - 0.15, start + slice_dur - 0.12)
            lines.append(str(idx))
            lines.append(f"{format_srt_ts(start)} --> {format_srt_ts(end)}")
            lines.append(text)
            lines.append("")
            idx += 1
        cursor += dur
    srt_path.write_text("\n".join(lines), encoding="utf-8")


def run_ffmpeg(ffmpeg_exe: str, args: list[str], cwd: Path | None = None) -> None:
    cmd = [ffmpeg_exe, "-y", "-hide_banner", "-loglevel", "error", *args]
    res = subprocess.run(
        cmd,
        cwd=str(cwd) if cwd else None,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg failed ({res.returncode}):\nCMD: {' '.join(cmd)}\nSTDERR:\n{res.stderr}")


def compose_final_video(
    act_webms: list[Path],
    audio_pairs: list[tuple[Path, float]],
    tmp_dir: Path,
    out_mp4: Path,
) -> list[float]:
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    normalized_clips: list[Path] = []
    slot_durations: list[float] = []

    for i, (webm_path, (mp3_path, audio_dur)) in enumerate(zip(act_webms, audio_pairs), start=1):
        vid_dur = get_media_duration(webm_path)
        target_dur = round(audio_dur + 0.65, 3)
        slot_durations.append(target_dur)
        clip_out = tmp_dir / f"clip_{i}.mp4"

        # Match video duration smoothly to exact narration duration (either gentle speed scale or freeze-pad tail)
        if vid_dur >= target_dur:
            speed_factor = target_dur / max(vid_dur, 0.1)
            vf = f"setpts={speed_factor:.6f}*PTS,scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p"
        else:
            pad_sec = max(0.05, target_dur - vid_dur)
            vf = f"tpad=stop_mode=clone:stop_duration={pad_sec:.3f},scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=30,format=yuv420p"

        run_ffmpeg(
            ffmpeg,
            [
                "-i",
                str(webm_path),
                "-i",
                str(mp3_path),
                "-map",
                "0:v:0",
                "-map",
                "1:a:0",
                "-vf",
                vf,
                "-af",
                "apad",
                "-t",
                f"{target_dur:.3f}",
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "20",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-ar",
                "44100",
                "-ac",
                "2",
                "-b:a",
                "160k",
                str(clip_out),
            ],
        )
        log(f"Muxed clip_{i}.mp4: raw_vid={vid_dur:.2f}s, audio={audio_dur:.2f}s -> synced={target_dur:.2f}s")
        normalized_clips.append(clip_out)

    # Write concat list + Vietnamese subtitles in tmp_dir (relative filenames avoid Windows drive-letter colon escaping!)
    concat_txt = tmp_dir / "concat.txt"
    concat_txt.write_text(
        "\n".join([f"file '{p.name}'" for p in normalized_clips]) + "\n",
        encoding="utf-8",
    )
    merged_raw = tmp_dir / "merged_raw.mp4"
    run_ffmpeg(
        ffmpeg,
        [
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            concat_txt.name,
            "-c",
            "copy",
            str(merged_raw),
        ],
        cwd=tmp_dir,
    )

    srt_path = tmp_dir / "subtitles.srt"
    build_srt_file(ACTS, slot_durations, srt_path)

    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    # Try clean subtitle burn-in first using relative path inside tmp_dir; fallback to clean faststart copy if libass font missing
    try:
        sub_filter = (
            "subtitles=subtitles.srt:charenc=UTF-8:"
            "force_style='FontName=Arial,FontSize=15,Bold=1,"
            "PrimaryColour=&H00FFFFFF,OutlineColour=&H990F172A,BackColour=&HB00F172A,"
            "BorderStyle=4,Outline=1,Shadow=0,MarginV=16'"
        )
        run_ffmpeg(
            ffmpeg,
            [
                "-i",
                merged_raw.name,
                "-vf",
                sub_filter,
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "21",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                str(out_mp4.resolve()),
            ],
            cwd=tmp_dir,
        )
        log("Burned clean Vietnamese subtitles into final H.264 MP4")
    except Exception as sub_err:
        log(f"Subtitle burn-in fallback triggered ({sub_err}); finalizing clean H.264 MP4 without burn-in")
        run_ffmpeg(
            ffmpeg,
            [
                "-i",
                merged_raw.name,
                "-c:v",
                "libx264",
                "-preset",
                "medium",
                "-crf",
                "21",
                "-pix_fmt",
                "yuv420p",
                "-c:a",
                "aac",
                "-b:a",
                "160k",
                "-movflags",
                "+faststart",
                str(out_mp4.resolve()),
            ],
            cwd=tmp_dir,
        )

    return slot_durations


def verify_and_extract_keyframes(
    out_mp4: Path,
    slot_durations: list[float],
    keyframes_dir: Path,
) -> None:
    keyframes_dir.mkdir(parents=True, exist_ok=True)
    with av.open(str(out_mp4)) as container:
        video_streams = [s for s in container.streams if s.type == "video"]
        audio_streams = [s for s in container.streams if s.type == "audio"]
        if not video_streams or not audio_streams:
            raise AssertionError(
                f"Expected both video and audio streams in {out_mp4}, "
                f"got video={len(video_streams)}, audio={len(audio_streams)}"
            )
        duration = float(container.duration) / 1_000_000.0 if container.duration else 0.0
        if duration <= 0 or duration > MAX_FINAL_DURATION_SEC:
            raise AssertionError(
                f"Final video duration {duration:.2f}s violates cap (0 < dur <= {MAX_FINAL_DURATION_SEC}s)!"
            )

        # Pick 1 representative timestamp inside each of the 5 acts
        timestamps: list[float] = []
        cursor = 0.0
        for i, dur in enumerate(slot_durations):
            frac = 0.55 if i < 4 else 0.48
            timestamps.append(min(duration - 0.5, cursor + dur * frac))
            cursor += dur

        vstream = video_streams[0]
        for idx, ts in enumerate(timestamps, start=1):
            seek_pts = int(ts / float(vstream.time_base))
            container.seek(seek_pts, stream=vstream, any_frame=False, backward=True)
            saved = False
            for frame in container.decode(video=0):
                if frame.time is None or frame.time >= ts - 0.25:
                    kf_path = keyframes_dir / f"video-keyframe-{idx}.png"
                    frame.to_image().save(str(kf_path))
                    saved = True
                    break
            if not saved:
                raise RuntimeError(f"Failed to extract keyframe {idx} at {ts:.2f}s")

        log(
            f"[OK] Verified final demo video: {out_mp4} "
            f"(duration={duration:.2f}s <= {MAX_FINAL_DURATION_SEC:.0f}s, "
            f"res={vstream.width}x{vstream.height}, bytes={out_mp4.stat().st_size:,})"
        )
        log(f"[OK] Saved 5 representative keyframes to {keyframes_dir}/video-keyframe-1..5.png")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Record real live demo video for AnTin with Vietnamese neural voiceover."
    )
    parser.add_argument(
        "--url",
        required=True,
        help="Live deployed URL (or local URL) of AnTin workspace.",
    )
    parser.add_argument(
        "--out",
        default=str(WORKSPACE_ROOT / "deliverables" / "AnTin_VideoGioiThieu_Demo.mp4"),
        help="Output MP4 file path.",
    )
    parser.add_argument(
        "--capture-screenshots-dir",
        default=None,
        help="Optional directory to save fresh 1280x720 live screenshots for build_slides.py.",
    )
    parser.add_argument(
        "--keyframes-dir",
        default=str(WORKSPACE_ROOT / "qa-artifacts"),
        help="Directory to write video-keyframe-1..5.png.",
    )
    parser.add_argument(
        "--voice",
        default="vi-VN-HoaiMyNeural",
        help="Microsoft Edge Neural TTS voice name.",
    )
    args = parser.parse_args()

    base_url = args.url.strip().rstrip("/")
    out_mp4 = Path(args.out)
    screenshots_dir = Path(args.capture_screenshots_dir) if args.capture_screenshots_dir else None
    keyframes_dir = Path(args.keyframes_dir)

    tmp_dir = Path(tempfile.mkdtemp(prefix="antin_video_"))
    try:
        # 1. Generate neural voiceover first so each act's duration is known accurately
        rate = "+8%"
        audio_pairs = asyncio.run(synthesize_voiceover(ACTS, tmp_dir, args.voice, rate))
        total_audio = sum(d for _, d in audio_pairs)
        if total_audio > TARGET_MAX_AUDIO_SUM_SEC:
            log(f"Audio sum {total_audio:.2f}s > {TARGET_MAX_AUDIO_SUM_SEC}s; re-synthesizing at +14% rate")
            audio_pairs = asyncio.run(synthesize_voiceover(ACTS, tmp_dir, args.voice, "+14%"))
            total_audio = sum(d for _, d in audio_pairs)
        log(f"Total narration duration across 5 acts: {total_audio:.2f}s")

        # 2. Record the real live product across all 5 acts
        act_webms = record_all_acts(
            base_url=base_url,
            tmp_dir=tmp_dir,
            audio_durations=[d for _, d in audio_pairs],
            screenshots_dir=screenshots_dir,
        )

        # 3. Compose synchronized H.264 + AAC + Subtitles MP4
        slot_durations = compose_final_video(act_webms, audio_pairs, tmp_dir, out_mp4)

        # 4. Verify via PyAV and extract 5 representative keyframes
        verify_and_extract_keyframes(out_mp4, slot_durations, keyframes_dir)
        return 0
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
