# AnTín - Future Fintech Workspace (Human Centered. AI Powered)

**AnTín (An toàn & Tín nhiệm)** là nền tảng không gian làm việc tài chính thế hệ mới hợp nhất **Trợ lý AI Tài chính & Mua sắm**, **Lá chắn Chống Lừa Đảo Đa phương thức**, và **Trung tâm Điều hành An ninh Mạng Fintech SecOps** trong cùng một **Vòng lặp Bảo vệ Khép kín dưới 1 giây**.

- **Liên kết trải nghiệm trực tuyến (Live Demo):** `https://antin-fintech-workspace.onrender.com`
- **Khẩu hiệu sản phẩm:** *Human Centered. AI Powered.*
- **Phạm vi chủ đề cuộc thi:** Đáp ứng đồng thời cả 3 chủ đề trọng tâm: **Trợ lý AI**, **An ninh mạng**, và **Chống lừa đảo**.

---

## 1. Tổng quan Sản phẩm & Đối tượng Mục tiêu

### Ba trụ cột giá trị hợp nhất
1. **Chủ đề 1 - Trợ lý AI Mua sắm & Tài chính cá nhân (Consumer AI Copilot):**
   - Vận hành trên **Google Gemini 2.5 Flash** với cơ chế **Function Calling 5 công cụ thật** truy vấn trực tiếp cơ sở dữ liệu sổ cái kép và kho luật bảo vệ (`get_wallet_and_budget`, `get_recent_transactions`, `check_merchant_or_link_safety`, `run_prepayment_scam_shield`, `prepare_safe_transfer_draft`).
   - Tuân thủ tuyệt đối nguyên tắc **Human-in-the-Loop**: AI chỉ tra cứu ngân sách, đánh giá rủi ro cửa hàng/liên kết và lập *Phiếu Lệnh Thanh Toán Chờ Xác Nhận*; tuyệt đối không tự ý trừ tiền khi chưa có thao tác xác nhận trực tiếp từ người dùng kèm khóa chống trùng lặp `Idempotency-Key`.
2. **Chủ đề 2 - Không gian Tương lai An ninh Mạng (Fintech SecOps Command Center):**
   - Buồng điều hành tập trung dành cho chuyên viên an ninh tài chính với hàng đợi vụ việc thời gian thực, phân quyền **RBAC fail-closed (`401`/`403`)**, **Đồ thị Truy vết Liên đới SVG** (kết nối IP, dấu vân tay thiết bị, số tài khoản, tên miền, hồ sơ vụ việc và luật chặn), thanh **Mô phỏng Tấn công An toàn** (HMAC Replay Attack, Brute-Force API, Đợt lừa đảo Shipper) và **Nhật ký Kiểm toán (Audit Log)** bất biến.
   - Tích hợp **Tác nhân AI Điều tra (Gemini 2.5 Flash)** tự động phân tích chuỗi tấn công, chỉ ra nguyên nhân gốc rễ và tổng hợp sẵn mẫu luật chặn để chuyên viên phê duyệt 1 chạm.
3. **Chủ đề 3 - Lá chắn Chống Lừa Đảo Đa phương thức (Multimodal Anti-Scam Shield):**
   - Kiểm tra cùng lúc tin nhắn SMS/Zalo/Email, đường dẫn website, số tài khoản ngân hàng và **ảnh chụp biên lai chuyển khoản / mã QR giả mạo** bằng **Gemini 2.5 Flash Vision** (xuất JSON Schema chuẩn hóa), kết hợp động cơ quy tắc tất định (Deterministic Rule Engine) phản hồi nhanh, chống giả mạo và kháng Prompt Injection.
   - Cho phép người dùng báo cáo chỉ dấu lừa đảo mới chỉ bằng 1 chạm để đẩy thẳng hồ sơ về Trung tâm Fintech SecOps.

### Đối tượng người dùng mục tiêu (Target Users)
| Nhóm người dùng | Vai trò trong AnTín | Nỗi đau thực tế được giải quyết |
| :--- | :--- | :--- |
| **Người dùng cá nhân (Consumer)** | Khách hàng ngân hàng số, ví điện tử, người mua sắm trực tuyến tại Việt Nam | Không thể tự phân biệt biên lai giả, tin nhắn thương hiệu giả (phishing), shipper lừa thu phí mở đơn hay shop ảo; thiếu công cụ kiểm soát ngân sách theo danh mục đi kèm lá chắn an toàn trước khi bấm chuyển tiền. |
| **Đội ngũ Fintech SecOps / Risk Operations** | Chuyên viên an ninh mạng, điều tra gian lận và quản trị rủi ro tại ngân hàng, trung gian thanh toán, ví điện tử | Quá tải cảnh báo rời rạc, mất hàng giờ gom log thủ công để truy vết mạng lưới tài khoản rác (mule accounts) và độ trễ lớn khi triển khai luật chặn mới xuống cổng thanh toán khách hàng. |

---

## 2. Kiến trúc Vòng lặp Bảo vệ Khép kín (4 Bước)

AnTín xóa bỏ khoảng cách giữa người dùng cuối và trung tâm an ninh mạng bằng vòng lặp khép kín hoạt động theo thời gian thực:

```text
[1] Người dùng quét & Báo cáo 1 chạm (/consumer)
    Quét STK mới (6677889900), ảnh biên lai giả hoặc link phishing -> Nhận điểm rủi ro cao -> Gửi hồ sơ SecOps
                                           |
                                           v
[2] AI Điều tra & Đồ thị Truy vết Liên đới (/secops)
    Chuyên viên SecOps mở vụ việc -> Xem Đồ thị IP/Thiết bị/Tài khoản -> Chạy Gemini 2.5 Flash tổng hợp nguyên nhân & mẫu luật chặn
                                           |
                                           v
[3] Phê duyệt & Phát hành Luật 1 chạm (/api/secops/rules)
    Chuyên viên rà soát và bật luật trạng thái ACTIVE -> Hồ sơ chuyển MITIGATED -> Ghi Nhật ký Kiểm toán bất biến
                                           |
                                           v
[4] Chặn Tức Thì Toàn Hệ Thống (< 1 giây)
    Mọi khách hàng quét lại hoặc chuyển tiền tới 6677889900 đều bị ĐÃ CHẶN TỨC THÌ (100/100) trước khi Sổ cái kép ghi nợ
```

### Đảm bảo Kỹ thuật Tài chính & An ninh Doanh nghiệp
- **Sổ cái kép (Double-Entry Ledger):** Mọi biến động số dư đều ghi nhận cặp bút toán Nợ/Có cân bằng tuyệt đối (`SUM(debit) === SUM(credit)`), hiển thị công khai chỉ báo kiểm chứng trực tiếp trên giao diện.
- **Chống trừ tiền 2 lần (`Idempotency-Key` SHA-256):** API `POST /api/consumer/transfer` bắt buộc header `Idempotency-Key`, băm nội dung yêu cầu bằng SHA-256; phát lại cùng khóa và cùng nội dung sẽ trả về kết quả đã lưu (`idempotentReplay: true`) không trừ tiền lần 2; tái sử dụng khóa cho nội dung khác bị từ chối ngay với `HTTP 400`.
- **Xác thực Webhook HMAC-SHA256 chống Replay (`300s`):** API `POST /api/secops/webhook` kiểm tra chữ ký `X-Signature: sha256=<hex>` bằng `crypto.timingSafeEqual` và cửa sổ thời gian `X-Timestamp` trong vòng 300 giây; gói tin giả mạo hoặc hết hạn bị từ chối `HTTP 401` kèm sự kiện an ninh mức `CRITICAL`.
- **Xác thực & Phân quyền chặt chẽ:** Mật khẩu lưu dạng băm `crypto.scrypt` với salt ngẫu nhiên riêng từng tài khoản; phiên đăng nhập dùng cookie `HttpOnly; SameSite=Lax` (tự bật `Secure` trên HTTPS) ký HMAC-SHA256; mọi hành vi truy cập vượt quyền vào `/api/secops/*` bị chặn `403` và ghi nhật ký `RBAC_FORBIDDEN_ACCESS`.
- **Phòng thủ đầu vào & Tốc độ truy cập:** Chặn Path Traversal trên tham số `sampleImagePath` (`HTTP 400` + log `PATH_TRAVERSAL_ATTEMPT`), kháng Prompt Injection trong bộ phân tích lừa đảo, và giới hạn tần suất sliding-window (`HTTP 429`) trên các điểm cuối nhạy cảm.

---

## 3. Tài khoản Dùng thử cho Ban Giám Khảo & Kịch bản Kiểm thử 3 Phút

Truy cập `https://antin-fintech-workspace.onrender.com/login` (hoặc `http://localhost:3000/login` khi chạy cục bộ). Trang đăng nhập tích hợp sẵn nút **Vào nhanh 1 chạm** cho cả hai vai trò:

| Vai trò | Họ tên hiển thị | Email đăng nhập | Mật khẩu | Không gian truy cập |
| :--- | :--- | :--- | :--- | :--- |
| **Khách hàng cá nhân (`consumer`)** | Nguyễn Minh Anh | `minhanh@antin.vn` | `AnTinDemo#2026` | `/consumer` (Số dư sổ cái kép `24.500.000 VND`, 6 giao dịch mẫu) |
| **Chuyên viên Fintech SecOps (`secops_analyst`)** | Trần Quốc Bảo | `quocbao@antin.vn` | `SecOpsDemo#2026` | `/secops` (Hàng đợi vụ việc, AI Điều tra, Đồ thị Truy vết, Quản trị Luật) |

### Kịch bản kiểm chứng nhanh trong 3 phút
1. **Lá chắn Đa phương thức (`/consumer`):** Đăng nhập nhanh *Nguyễn Minh Anh*. Bấm `Ảnh mẫu: Biên lai giả mạo` -> `Phân tích mức độ an toàn ngay`. Tiếp theo chọn `Kịch bản: STK lừa đảo mới (Test vòng lặp)` (`6677889900`) -> Quét -> Bấm `Báo cáo ngay cho Đội Fintech SecOps`.
2. **Trợ lý AI & Sổ cái kép (`/consumer`):** Chuyển sang tab `Trợ lý AI Mua sắm & Tài chính`, bấm gợi ý *Lập lệnh chuyển 500.000đ thanh toán tiền điện cho EVN Hà Nội* để xem Function Calling và Phiếu Lệnh Human-in-the-Loop. Tại tab `Ví Sổ Cái Kép & Chuyển Tiền An Toàn`, thử chuyển vào STK bị chặn `9988776655`, sau đó thử chuyển hợp lệ và bấm `Thử gửi lại cùng Idempotency-Key` để xác nhận không trừ tiền lần 2.
3. **RBAC & Buồng điều hành SecOps (`/secops`):** Khi đang ở phiên Khách hàng, bấm mở `/secops` để chứng kiến lá chắn `HTTP 403 FORBIDDEN`. Sau đó bấm `Chuyển nhanh 1 chạm sang Trần Quốc Bảo (SecOps)`, chọn hồ sơ `6677889900`, bấm `Chạy AI Điều tra`, rà soát luật đề xuất và bấm `Phê duyệt & Phát hành Luật toàn hệ thống`. Thử `Mô phỏng Replay Attack HMAC` và tương tác trực tiếp với Đồ thị Truy vết Liên đới.
4. **Kiểm chứng Vòng lặp Khép kín (`/consumer`):** Quay lại phiên *Nguyễn Minh Anh*, chọn lại kịch bản `6677889900` và bấm quét -> hệ thống lập tức trả về **`ĐÃ CHẶN TỨC THÌ (100/100)`** trích dẫn chính xác mã luật vừa ban hành. Bấm `Đặt lại Demo` bất cứ lúc nào để khôi phục dữ liệu gốc sạch sẽ.

---

## 4. Hướng dẫn Cài đặt, Chạy Cục bộ & Kiểm thử

### Yêu cầu môi trường
- **Node.js** `>= 20.x` và **npm** `>= 10.x`
- *(Tùy chọn cho kiểm thử E2E trình duyệt)* **Python 3.10+** kèm `playwright`

### Kiến trúc Lưu trữ Kép (Dual Persistence)
AnTín hỗ trợ 2 chế độ lưu trữ liền mạch không cần chỉnh sửa mã nguồn:
- **Chế độ Production (Cloud PostgreSQL - Render / Neon):** Khi biến môi trường `DATABASE_URL` được cấu hình, hệ thống dùng `pg` Connection Pool (`max: 5`, tự điều chỉnh SSL cho mạng nội bộ Render hoặc máy chủ từ xa), tự động khởi tạo lược đồ bảng (`CREATE TABLE IF NOT EXISTS ...`) và seed dữ liệu chuẩn ngay lần khởi chạy đầu tiên.
- **Chế độ Cục bộ Không cần Cài đặt (Zero-Setup Local Atomic DB):** Khi bỏ trống `DATABASE_URL`, AnTín tự động khởi tạo cơ sở dữ liệu JSON-WAL nguyên tử tại `./data/antin-local-db.json` với hàng đợi khóa bất đồng bộ trong tiến trình (in-process async mutex) và cơ chế ghi file tạm rồi đổi tên nguyên tử (atomic rename), giúp Ban Giám Khảo giải nén mã nguồn và chạy ngay lập tức mà không phải cài đặt PostgreSQL.

### Các bước chạy cục bộ
```bash
# 1. Cài đặt phụ thuộc
npm install

# 2. Tạo tệp cấu hình môi trường từ mẫu (bổ sung GEMINI_API_KEY để kích hoạt Gemini 2.5 Flash thật)
cp .env.example .env.local

# 3. Khởi chạy máy chủ phát triển tại http://localhost:3000
npm run dev
```

### Bộ lệnh Kiểm thử & Xây dựng Sản phẩm
```bash
# Kiểm tra kiểu tĩnh TypeScript và lint
npm run typecheck
npm run lint

# Chạy toàn bộ 7 bộ kiểm thử đơn vị và tích hợp API (Vitest)
npm test

# Biên dịch bản production Next.js
npm run build

# Chạy bộ kiểm thử E2E thực tế trên bản production (Gates 2-4, 14 ảnh chụp màn hình sáng/tối/mobile)
python tests/e2e/verify_local.py
```

---

## 5. Hướng dẫn Triển khai Trực tuyến

AnTín hỗ trợ triển khai trên nhiều nền tảng cloud (Render, Vercel, Netlify, v.v.) kết hợp PostgreSQL từ xa.

### Phương án A: Render (Hiện tại)
1. Đẩy mã nguồn lên kho GitHub. Tạo **Web Service** trên [render.com](https://render.com) trỏ vào kho vừa tạo.
2. Tạo **PostgreSQL** trên Render (hoặc Neon) và lấy chuỗi kết nối `DATABASE_URL` (Internal URL cho cùng Render Region).
3. Trong **Render Dashboard -> Environment**, khai báo:
   - `GEMINI_API_KEY`: Khóa API Google AI Studio cho Gemini 2.5 Flash.
   - `GEMINI_MODEL`: `gemini-2.5-flash`
   - `DATABASE_URL`: Chuỗi kết nối PostgreSQL (`postgresql://...`).
   - `AUTH_SESSION_SECRET`: Chuỗi ngẫu nhiên bảo mật tối thiểu 32 ký tự.
   - `WEBHOOK_HMAC_SECRET`: Chuỗi bí mật ký HMAC-SHA256 cho cổng webhook.
   - `NEXT_PUBLIC_APP_URL`: URL công khai (VD: `https://antin-fintech-workspace.onrender.com`).
4. Render tự động build (`npm run build`) và khởi chạy (`npm start`). Hệ thống tự khởi tạo bảng SQL và dữ liệu mẫu ngay khi nhận yêu cầu đầu tiên.

### Phương án B: Vercel + Neon Postgres
1. Đẩy mã nguồn lên kho GitHub/GitLab hoặc dùng `vercel` CLI tại thư mục dự án.
2. Tạo cơ sở dữ liệu PostgreSQL trên **Neon** (hoặc bật tích hợp Neon Postgres ngay trong Vercel Marketplace) và lấy chuỗi kết nối `DATABASE_URL`.
3. Trong **Vercel Project Settings -> Environment Variables**, khai báo các biến tương tự Phương án A.
4. Triển khai dự án (`vercel --prod` hoặc đẩy nhánh chính).

---

## 6. Công bố Minh bạch theo Thể lệ Cuộc thi

### Bảng 1: Công nghệ sử dụng (Tech Stack)
| Lớp kiến trúc | Công nghệ / Nền tảng | Vai trò trong hệ thống |
| :--- | :--- | :--- |
| **Framework Full-stack** | Next.js 15 (App Router) + React 19 + TypeScript 5 | Giao diện SSR/CSR hiệu năng cao và hệ thống API Route Handlers đồng nhất. |
| **Thiết kế & Giao diện** | Tailwind CSS v4 + Motion (`motion/react`) | Hệ thống thiết kế Sunlit Pearl / Deep Forest Emerald, hỗ trợ Chế độ Sáng/Tối và giảm chuyển động (`useReducedMotion`). |
| **Lõi Trí tuệ Nhân tạo** | Google Gemini 2.5 Flash (`@google/genai`) | Phân tích đa phương thức ảnh/văn bản JSON Schema, Function Calling 5 công cụ tài chính và tác nhân điều tra SecOps. |
| **Cơ sở dữ liệu & Lưu trữ** | PostgreSQL (Render / Neon) + Local Atomic JSON-WAL (`pg` / `fs`) | Lưu trữ kép bền vững cho Sổ cái kép, Luật chặn, Hồ sơ SecOps, Sự kiện an ninh và Nhật ký kiểm toán. |
| **Mật mã & An ninh** | Node.js `crypto` (`scrypt`, `HMAC-SHA256`, `timingSafeEqual`, `SHA-256`) + `zod` | Băm mật khẩu có salt, ký phiên cookie, kiểm tra chữ ký Webhook chống Replay, khóa Idempotency và xác thực lược đồ đầu vào. |
| **Kiểm thử & Đảm bảo Chất lượng** | Vitest + Playwright (Python) + ESLint 9 | Kiểm thử đơn vị/tích hợp 7 kịch bản lõi và kiểm thử E2E thực tế 14 màn hình. |

### Bảng 2: Tài sản có sẵn (Pre-existing & Static Visual Assets)
| Tên tài sản | Nguồn / Vị trí | Mục đích sử dụng |
| :--- | :--- | :--- |
| **Be Vietnam Pro** | Google Fonts (`next/font/google`, SIL OFL 1.1) | Phông chữ chính cho giao diện và tài liệu, tối ưu hiển thị dấu thanh tiếng Việt. |
| **JetBrains Mono** | Google Fonts (`next/font/google`, SIL OFL 1.1) | Phông chữ đơn cách (`tabular-nums`) cho số tiền VND, số tài khoản, điểm rủi ro, IP và mã băm SHA-256. |
| **Bộ biểu tượng Phosphor Icons** | `@phosphor-icons/react` (MIT) | Toàn bộ biểu tượng UI chuẩn `regular` và `duotone` đồng nhất xuyên suốt ứng dụng. |
| **Ảnh minh họa Hero Workspace** | `public/images/hero-workspace.jpg` | Ảnh minh họa không gian làm việc tài chính an ninh trên trang chủ (tài sản tổng hợp không bản quyền bên thứ ba). |
| **Ảnh mẫu kiểm thử Biên lai giả** | `public/samples/sample-fake-bill.jpg` | Dữ liệu ảnh tổng hợp phục vụ Ban Giám Khảo kiểm thử 1 chạm tính năng Gemini Vision quét biên lai chuyển khoản giả mạo. |
| **Ảnh mẫu kiểm thử SMS giả ngân hàng** | `public/samples/sample-phishing-sms.jpg` | Dữ liệu ảnh tổng hợp phục vụ kiểm thử 1 chạm tính năng nhận diện tin nhắn giả mạo thương hiệu ngân hàng. |

### Bảng 3: Thư viện Mã nguồn mở (Open-Source Libraries - Đầy đủ từ `package.json`)
| Tên thư viện | Nhóm | Phiên bản khai báo | Giấy phép | Mục đích sử dụng |
| :--- | :--- | :--- | :--- | :--- |
| `@google/genai` | dependencies | `^1.0.0` | Apache-2.0 | SDK chính thức kết nối mô hình Google Gemini 2.5 Flash (Vision, JSON Schema, Function Calling). |
| `@phosphor-icons/react` | dependencies | `^2.1.7` | MIT | Bộ biểu tượng React hiện đại cho toàn bộ giao diện Consumer và SecOps. |
| `motion` | dependencies | `^12.9.0` | MIT | Chuyển động giao diện mượt mà có hỗ trợ `useReducedMotion()`. |
| `next` | dependencies | `^15.3.2` | MIT | Framework React full-stack (App Router, API Routes, tối ưu tải trang). |
| `pg` | dependencies | `^8.14.1` | MIT | Trình điều khiển PostgreSQL kết nối cơ sở dữ liệu PostgreSQL (Render / Neon) trên production. |
| `qrcode` | dependencies | `^1.5.4` | MIT | Sinh mã QR hỗ trợ trải nghiệm và chia sẻ truy cập nhanh. |
| `react` | dependencies | `^19.1.0` | MIT | Thư viện lõi xây dựng giao diện người dùng theo thành phần. |
| `react-dom` | dependencies | `^19.1.0` | MIT | Kết xuất thành phần React trên trình duyệt và máy chủ. |
| `zod` | dependencies | `^3.24.2` | MIT | Xác thực nghiêm ngặt kiểu dữ liệu và hợp đồng API đầu vào. |
| `@tailwindcss/postcss` | devDependencies | `^4.1.0` | MIT | Plugin PostCSS biên dịch Tailwind CSS v4. |
| `@types/node` | devDependencies | `^22.15.0` | MIT | Khai báo kiểu TypeScript cho API runtime Node.js. |
| `@types/pg` | devDependencies | `^8.11.11` | MIT | Khai báo kiểu TypeScript cho thư viện `pg`. |
| `@types/qrcode` | devDependencies | `^1.5.5` | MIT | Khai báo kiểu TypeScript cho thư viện `qrcode`. |
| `@types/react` | devDependencies | `^19.1.2` | MIT | Khai báo kiểu TypeScript cho React 19. |
| `@types/react-dom` | devDependencies | `^19.1.2` | MIT | Khai báo kiểu TypeScript cho React DOM 19. |
| `eslint` | devDependencies | `^9.25.0` | MIT | Công cụ phân tích tĩnh và chuẩn hóa chất lượng mã nguồn. |
| `eslint-config-next` | devDependencies | `^15.3.2` | MIT | Bộ quy tắc ESLint chuyên biệt cho ứng dụng Next.js. |
| `tailwindcss` | devDependencies | `^4.1.0` | MIT | Framework CSS utility-first cho hệ thống thiết kế AnTín. |
| `tsx` | devDependencies | `^4.19.3` | MIT | Trình thực thi tệp TypeScript phục vụ kịch bản kiểm thử và phát triển. |
| `typescript` | devDependencies | `^5.8.3` | Apache-2.0 | Ngôn ngữ lập trình có kiểu tĩnh chặt chẽ cho toàn bộ dự án. |
| `vitest` | devDependencies | `^3.1.2` | MIT | Trình chạy kiểm thử đơn vị và kiểm thử tích hợp API tốc độ cao. |

### Bảng 4: Công cụ AI đã dùng (AI Tools Disclosure)
| Phân loại | Công cụ / Mô hình AI | Vai trò và phạm vi áp dụng |
| :--- | :--- | :--- |
| **Lõi AI trong Sản phẩm (Runtime)** | **Google Gemini 2.5 Flash** (qua `@google/genai`) | Vận hành trực tiếp 3 luồng cốt lõi: (1) Quét đa phương thức ảnh biên lai/SMS trả JSON Schema, (2) Trợ lý Tài chính Function Calling 5 công cụ thật, (3) Tác nhân Điều tra SecOps phân tích nguyên nhân gốc rễ và đề xuất luật chặn. |
| **Trợ lý Kỹ thuật Phát triển** | **Antigravity AI Engineering Assistant** | Hỗ trợ thiết kế kiến trúc hệ thống, sinh mã nguồn ứng dụng, xây dựng kịch bản kiểm thử tự động (Vitest & Playwright) và rà soát lỗ hổng bảo mật. |
| **Công cụ Tạo Ảnh Tổng hợp** | **AI Image Generation** | Tạo ảnh minh họa không gian làm việc (`public/images/hero-workspace.jpg`) và 2 mẫu ảnh biên lai/SMS giả mạo hoàn toàn tổng hợp (`public/samples/*.jpg`), đảm bảo không lộ thông tin cá nhân thật. |
| **Công cụ Giọng đọc Video Demo** | **Microsoft Edge Neural TTS (`vi-VN-HoaiMyNeural` / `vi-VN-NamMinhNeural`)** | Tổng hợp giọng thuyết minh tiếng Việt tự nhiên, rõ ràng cho video giới thiệu và minh họa thao tác trực tiếp trên sản phẩm. |

---

## 7. Cấu trúc Thư mục Chính

```text
antin-fintech-workspace/
├── public/
│   ├── images/hero-workspace.jpg          # Ảnh bìa Landing Page
│   └── samples/                           # 2 ảnh mẫu kiểm thử 1 chạm (biên lai giả, SMS giả)
├── src/
│   ├── app/
│   │   ├── page.tsx                       # Trang chủ giới thiệu & sơ đồ Vòng lặp Khép kín
│   │   ├── login/page.tsx                 # Trang đăng nhập 1 chạm cho 2 vai trò
│   │   ├── consumer/page.tsx              # Không gian Người dùng (Shield, Copilot, Ví Sổ cái kép)
│   │   ├── secops/page.tsx                # Buồng điều hành Fintech SecOps & RBAC 403 Guard
│   │   └── api/                           # 17 API routes (auth, consumer, scam, assistant, secops, demo, health)
│   ├── components/                        # Thành phần UI theo miền Consumer, SecOps, Landing, Shared
│   └── lib/
│       ├── ai/                            # Lõi Gemini 2.5 Flash (Vision, Copilot 5 tools, SecOps Investigator)
│       ├── auth/                          # scrypt, HMAC session cookie, RBAC, sliding-window rate limit
│       ├── db/                            # Dual persistence (Cloud PostgreSQL + Atomic JSON-WAL) & seed/reset
│       ├── fintech/                       # Double-Entry Ledger, Idempotency-Key SHA-256, Webhook HMAC-SHA256
│       └── security/                      # Bộ trích xuất thực thể, động cơ quy tắc tất định, đồ thị truy vết
├── tests/
│   ├── unit/core.test.ts                  # 7 bộ test tự động xác minh lõi Fintech, RBAC, Closed-Loop & AI
│   └── e2e/verify_local.py                # Bộ kiểm thử E2E Playwright (Gates 2-4) & chụp màn hình QA
├── scripts/                               # Kịch bản tạo tài liệu hướng dẫn A4, slide 10 trang, video demo & đóng gói ZIP
├── DESIGN.md                              # Đặc tả hệ thống thiết kế AnTín
└── .env.example                           # Mẫu cấu hình biến môi trường an toàn
```
