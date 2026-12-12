# Sổ Ghi Công — Phân Tích Yêu Cầu, Kiến Trúc & Thiết Kế Cơ Sở Dữ Liệu (Giai đoạn 1)

## 1. Phân tích toàn bộ yêu cầu

### 1.1 Mục tiêu & Đối tượng sử dụng
- **Tên ứng dụng:** Sổ Ghi Công.
- **Đối tượng:** Cá nhân và gia đình ghi chép ngày công, sản phẩm hoàn thành và tính tiền công hằng ngày.
- **Nguyên tắc cốt lõi:**
  - Đơn giản như một cuốn sổ ghi chép điện tử; giao diện **100% tiếng Việt**.
  - **Mobile-first**: nút bấm lớn, chữ rõ ràng, màu sắc nhẹ nhàng (giấy sổ tay ấm áp), thân thiện với cả người lớn tuổi.
  - Chính xác tuyệt đối trong tính tiền công và bảo toàn lịch sử (thay đổi lương/đơn giá tương lai không làm thay đổi dữ liệu quá khứ).
  - Không làm các tính năng quản trị doanh nghiệp phức tạp (không GPS, không QR, không phân ca, không quản lý nhân sự công ty, không xuất Excel/PDF).

### 1.2 Phân hệ chức năng chi tiết

1. **Khởi tạo & Loại hình lao động (`Công nhân` / `Thợ xây`)**:
   - Lần đầu mở ứng dụng: bắt buộc chọn **Công nhân** hoặc **Thợ xây** (kèm tên hồ sơ mặc định và phương thức tính công).
   - Trong **Cài đặt ứng dụng**, cho phép chuyển đổi qua lại giữa **Công nhân** và **Thợ xây** mà **không làm mất dữ liệu cũ**.
   - Mỗi bản ghi lịch sử lưu lại `worker_type_snapshot` và đơn giá tại thời điểm ghi nhận.

2. **Ba phương thức tính tiền công**:
   - **A. Tính theo ngày (`daily`)**:
     - Công nhân: dựa trên `Lương cơ bản tháng / Số ngày công tiêu chuẩn của đúng tháng đó`.
     - Thợ xây: dựa trên `Tiền công một ngày`.
     - Quy ước nhanh: 1 ngày = `1` công, nửa ngày = `0.5` công, nghỉ = `0` công; hỗ trợ nhập số công tùy chỉnh (`0.25`, `0.75`, `1.5`, v.v.) và ghi chú từng ngày.
   - **B. Tính theo sản phẩm (`product`)**:
     - Danh mục sản phẩm/hạng mục công việc có tên, mã (tùy chọn), đơn giá, đơn vị tính, ghi chú, trạng thái (`đang sử dụng` / `ngừng sử dụng`).
     - Hỗ trợ nhiều loại sản phẩm trong cùng một ngày.
     - Tự động tính `Thành tiền = Số lượng × Đơn giá`.
     - **Bất biến lịch sử:** Khi sửa đơn giá sản phẩm, các bản ghi cũ giữ nguyên `unit_price_snapshot` và `total_amount` tại thời điểm ghi nhận.
   - **C. Tính kết hợp (`combined`)**:
     - Cho phép ghi đồng thời cả ngày công và sản phẩm trong cùng một tháng (thậm chí trong cùng một ngày).
     - Công thức tổng quát:
       - `Tổng thu nhập = Tiền lương theo ngày + Tiền công theo sản phẩm + Phụ cấp + Thưởng`
       - `Tiền thực nhận = Tổng thu nhập - Tiền ứng trước - Các khoản khấu trừ`

3. **Nghiệp vụ riêng cho Công nhân**:
   - Thiết lập lương cơ bản theo tháng.
   - Thiết lập **số ngày công tiêu chuẩn riêng cho từng tháng** (không tự ý cố định 26 hay 30 ngày cho mọi tháng).
   - Phụ cấp thâm niên cố định theo tháng.
   - Phụ cấp thâm niên tăng theo số năm làm việc (`số năm làm việc × mức tăng/năm`).
   - Tiền chuyên cần + cấu hình điều kiện hưởng chuyên cần:
     - `no_leave`: Không nghỉ ngày nào.
     - `max_leave_days`: Không nghỉ quá số ngày quy định.
     - `full_standard_days`: Đi làm đủ số ngày công tiêu chuẩn.
     - `custom`: Điều kiện riêng (tối thiểu ngày công + tối đa ngày nghỉ + mức thưởng riêng).
   - Các khoản phụ cấp khác, các khoản thưởng, các khoản khấu trừ.
   - Quản lý nghỉ làm: Nghỉ phép, Nghỉ không phép, Nghỉ ốm, Nghỉ việc riêng, Nghỉ nửa ngày, Loại nghỉ tùy chỉnh.
   - Cho phép cấu hình từng khoản **lương**, **phụ cấp**, **thưởng** được **giữ nguyên** hay **bị khấu trừ** khi nghỉ theo từng loại nghỉ (và cho phép tinh chỉnh trên từng bản ghi nghỉ nếu cần).

4. **Nghiệp vụ riêng cho Thợ xây**:
   - Thiết lập tiền công một ngày.
   - Nhập công chuẩn (`1`, `0.5`, `0`) hoặc tùy chỉnh (`0.25`, `0.75`, `1.5`, ...).
   - Ghi chú công việc từng ngày.
   - Thêm phụ cấp, thưởng, tiền ứng trước, các khoản khấu trừ.

5. **Ghi chép hằng ngày & Lịch sử**:
   - Màn hình **Ghi công hằng ngày** đơn giản, chọn ngày, phương thức, công/sản phẩm, phụ cấp, thưởng, ứng trước, khấu trừ, ghi chú.
   - Sửa, xóa bản ghi trong lịch sử; tự động tính lại `monthly_summaries` và `yearly_summaries`.

6. **Dashboard tổng quan & Thống kê tháng/năm**:
   - Trang tổng quan hiển thị đủ 8 chỉ số tháng hiện tại (Tổng tiền công/thu nhập, Tổng ngày công, Tổng sản phẩm, Tổng phụ cấp, Tổng thưởng, Tổng tiền đã ứng, Tổng khấu trừ, Tiền thực nhận) + bản ghi gần đây.
   - Thống kê tháng: đầy đủ chi tiết thu/chi công và bộ lọc tháng/năm.
   - Thống kê năm: tổng hợp cả năm, bảng 12 tháng, biểu đồ thu nhập 12 tháng (Recharts), so sánh giữa các tháng (cao nhất, thấp nhất, trung bình, chênh lệch tháng trước), xem lại các năm trước.

7. **Lưu trữ bền vững & Sao lưu/Khôi phục**:
   - PostgreSQL lưu trữ bền vững; Alembic quản lý schema migration.
   - Export/Import JSON toàn bộ dữ liệu để sao lưu và khôi phục an toàn theo transaction.

---

## 2. Kiến trúc hệ thống đề xuất

### 2.1 Kiến trúc tổng thể (Frontend - Backend - Database tách biệt)

```
┌──────────────────────────────────────────────────────────┐
│                 Frontend (React 18 + Vite)               │
│  Tailwind CSS · Recharts · Lucide React · Mobile-first   │
│  8 màn hình chính + Onboarding chọn loại lao động        │
└───────────────────────────┬──────────────────────────────┘
                            │ REST API (JSON / HTTPS)
                            ▼
┌──────────────────────────────────────────────────────────┐
│                  Backend (Python FastAPI)                │
│  Pydantic v2 · SQLAlchemy 2.0 · Alembic · Pytest         │
│  Service layer tính lương chính xác & đồng bộ tổng hợp   │
└───────────────────────────┬──────────────────────────────┘
                            │ SQLAlchemy ORM / psycopg
                            ▼
┌──────────────────────────────────────────────────────────┐
│                 Database (PostgreSQL 16)                 │
│  14 bảng chuẩn hóa + Snapshot lịch sử + Trigger/Summary  │
└──────────────────────────────────────────────────────────┘
```

### 2.2 Cấu trúc thư mục dự án

```
chamcongthongminh/
├── backend/
│   ├── alembic/                    # Migrations quản lý phiên bản CSDL
│   ├── app/
│   │   ├── api/                    # Routers theo module (workers, settings, daily, products, stats, backup)
│   │   ├── core/                   # Config, DB session, constants
│   │   ├── models/                 # SQLAlchemy ORM models (14 bảng)
│   │   ├── schemas/                # Pydantic schemas validation
│   │   ├── services/               # Nghiệp vụ tính lương, chuyên cần, nghỉ làm, tổng hợp tháng/năm, backup
│   │   └── main.py                 # FastAPI app entrypoint (+ serve static build khi chạy online)
│   ├── tests/                      # Pytest kiểm thử API & công thức tính tiền
│   ├── alembic.ini
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/                    # HTTP client giao tiếp Backend
│   │   ├── components/             # Layout sổ tay, Navbar, Toast, OnboardingModal, UI primitives
│   │   ├── pages/                  # 8 màn hình chính
│   │   ├── utils/                  # Format tiền tệ VNĐ, ngày tháng tiếng Việt
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── docs/
│   └── ARCHITECTURE.md
├── Dockerfile                      # Đóng gói chạy online (Backend + Frontend build)
├── docker-compose.yml              # Chạy full stack local/VPS (PostgreSQL + App)
├── render.yaml                     # Cấu hình deploy online 1-click lên Render
└── README.md                       # Hướng dẫn cài đặt, chạy local & deploy online
```

---

## 3. Thiết kế cơ sở dữ liệu (PostgreSQL)

Các bảng tối thiểu theo yêu cầu và bảng bổ trợ nhằm bảo toàn lịch sử & tính chính xác:

1. **`workers`** (Hồ sơ người lao động):
   - `id` (PK), `name`, `worker_type` (`cong_nhan` | `tho_xay`), `active_work_mode` (`daily` | `product` | `combined`), `onboarding_completed` (bool), `created_at`, `updated_at`.
2. **`work_modes`** (Phương thức tính công):
   - `code` (PK: `daily`, `product`, `combined`), `name`, `description`, `is_active`.
3. **`salary_settings`** (Cài đặt lương theo từng tháng/năm & lịch sử thay đổi):
   - `id` (PK), `worker_id` (FK -> `workers.id`), `year`, `month`, `worker_type_snapshot`,
   - `monthly_base_salary` (Numeric 14,2), `standard_work_days` (Numeric 5,2 — thiết lập riêng cho đúng tháng đó),
   - `daily_wage` (Numeric 14,2 — cho thợ xây hoặc đơn giá ngày),
   - `seniority_fixed_allowance` (Numeric 14,2), `seniority_years` (Numeric 5,2), `seniority_per_year_amount` (Numeric 14,2),
   - `attendance_bonus_amount` (Numeric 14,2), `attendance_rule_type` (`none` | `no_leave` | `max_leave_days` | `full_standard_days` | `custom`),
   - `attendance_max_leave_days` (Numeric 5,2), `attendance_min_work_days` (Numeric 5,2), `attendance_custom_note` (Text),
   - `effective_date` (Date), `note` (Text), `created_at`, `updated_at`.
   - Ràng buộc unique `(worker_id, year, month)`.
4. **`attendance_records`** (Bản ghi ngày công):
   - `id` (PK), `worker_id` (FK), `work_date` (Date), `year`, `month`,
   - `worker_type_snapshot`, `work_units` (Numeric 6,2), `daily_rate_snapshot` (Numeric 14,2), `base_amount` (Numeric 14,2),
   - `is_custom_units` (bool), `note` (Text), `created_at`, `updated_at`.
5. **`products`** (Danh sách sản phẩm / hạng mục công việc):
   - `id` (PK), `worker_id` (FK), `name` (String), `code` (String nullable), `unit_price` (Numeric 14,2), `unit` (String), `note` (Text), `is_active` (bool), `created_at`, `updated_at`.
6. **`product_work_records`** (Bản ghi sản phẩm hoàn thành):
   - `id` (PK), `worker_id` (FK), `product_id` (FK -> `products.id` ON DELETE SET NULL),
   - `work_date` (Date), `year`, `month`,
   - `product_name_snapshot`, `product_code_snapshot`, `unit_snapshot`, `unit_price_snapshot` (Numeric 14,2),
   - `quantity` (Numeric 10,2), `total_amount` (Numeric 14,2), `note` (Text), `created_at`, `updated_at`.
7. **`allowances`** (Các khoản phụ cấp):
   - `id` (PK), `worker_id` (FK), `record_date` (Date), `year`, `month`, `name`, `category`, `amount` (Numeric 14,2), `affected_by_leave` (bool), `note`, `created_at`, `updated_at`.
8. **`bonuses`** (Các khoản thưởng):
   - `id` (PK), `worker_id` (FK), `record_date` (Date), `year`, `month`, `name`, `category`, `amount` (Numeric 14,2), `affected_by_leave` (bool), `note`, `created_at`, `updated_at`.
9. **`deductions`** (Các khoản khấu trừ):
   - `id` (PK), `worker_id` (FK), `record_date` (Date), `year`, `month`, `name`, `category`, `amount` (Numeric 14,2), `note`, `created_at`, `updated_at`.
10. **`leave_policies`** (Bảng bổ sung: cấu hình giữ nguyên / khấu trừ khi nghỉ theo từng loại nghỉ):
    - `id` (PK), `worker_id` (FK), `leave_type`, `label`, `salary_impact` (`keep` | `deduct`), `allowance_impact` (`keep` | `deduct`), `bonus_impact` (`keep` | `deduct`), `counts_as_absence_for_attendance` (bool), `is_custom` (bool), `created_at`, `updated_at`.
11. **`leave_records`** (Lịch sử nghỉ):
    - `id` (PK), `worker_id` (FK), `leave_date` (Date), `year`, `month`, `leave_type`, `custom_leave_name`, `leave_days` (Numeric 4,2: `1.0` hoặc `0.5`),
    - `daily_rate_snapshot` (Numeric 14,2), `paid_leave_amount` (Numeric 14,2),
    - `salary_impact` (`keep` | `deduct`), `allowance_impact` (`keep` | `deduct`), `bonus_impact` (`keep` | `deduct`),
    - `allowance_deduction_amount` (Numeric 14,2), `bonus_deduction_amount` (Numeric 14,2), `note`, `created_at`, `updated_at`.
12. **`advances`** (Tiền ứng trước):
    - `id` (PK), `worker_id` (FK), `advance_date` (Date), `year`, `month`, `amount` (Numeric 14,2), `note`, `created_at`, `updated_at`.
13. **`monthly_summaries`** (Tổng hợp tháng):
    - `id` (PK), `worker_id` (FK), `year`, `month`,
    - `total_work_days`, `total_paid_leave_days`, `total_unpaid_leave_days`, `total_product_quantity`,
    - `daily_income`, `paid_leave_income`, `product_income`,
    - `seniority_allowance_total`, `other_allowances_total`, `leave_allowance_deduction`, `total_allowances`,
    - `attendance_bonus_earned`, `attendance_bonus_qualified` (bool), `attendance_bonus_reason`, `other_bonuses_total`, `leave_bonus_deduction`, `total_bonuses`,
    - `total_advances`, `total_deductions`, `gross_income`, `net_income`, `updated_at`.
    - Ràng buộc unique `(worker_id, year, month)`.
14. **`yearly_summaries`** (Tổng hợp năm):
    - `id` (PK), `worker_id` (FK), `year`,
    - `total_work_days`, `total_product_quantity`, `daily_income`, `product_income`, `total_allowances`, `total_bonuses`, `total_advances`, `total_deductions`, `gross_income`, `net_income`, `updated_at`.
    - Ràng buộc unique `(worker_id, year)`.

---

## 4. Quy tắc tính toán chính xác

1. **Đơn giá 1 ngày công**:
   - **Công nhân**: `daily_rate = round(monthly_base_salary / standard_work_days, 2)` dựa trên `salary_settings` của đúng tháng `(year, month)`. Không dùng hằng số cứng 26 hoặc 30 ngày cho mọi tháng.
   - **Thợ xây**: `daily_rate = daily_wage` của `salary_settings` tại thời điểm ghi nhận.
2. **Tiền công theo ngày**:
   - `daily_income = sum(attendance_records.base_amount)` với `base_amount = round(work_units * daily_rate_snapshot, 2)`.
   - `paid_leave_income = sum(leave_records.paid_leave_amount)` với các ngày nghỉ có `salary_impact == 'keep'` (`paid_leave_amount = round(leave_days * daily_rate_snapshot, 2)`).
   - Tổng tiền lương theo ngày trong tháng = `daily_income + paid_leave_income`.
3. **Tiền công theo sản phẩm**:
   - `product_income = sum(product_work_records.total_amount)` với `total_amount = round(quantity * unit_price_snapshot, 2)`.
4. **Phụ cấp**:
   - Công nhân: `seniority_allowance_total = seniority_fixed_allowance + (seniority_years * seniority_per_year_amount)`.
   - Phụ cấp phát sinh: `other_allowances_total = sum(allowances.amount)`.
   - Khấu trừ phụ cấp khi nghỉ (`leave_allowance_deduction`): tổng mức trừ từ các bản ghi nghỉ có `allowance_impact == 'deduct'` (nếu không nhập tay mức trừ, tự tính theo tỷ lệ trên nhóm phụ cấp chịu ảnh hưởng nghỉ và số ngày công tiêu chuẩn của tháng).
   - `total_allowances = max(0, seniority_allowance_total + other_allowances_total - leave_allowance_deduction)`.
5. **Thưởng & Chuyên cần**:
   - Kiểm tra điều kiện chuyên cần của tháng (dựa theo `attendance_rule_type`, số ngày nghỉ tính vắng và tổng ngày công trong tháng; nếu có bản ghi nghỉ đặt `bonus_impact == 'deduct'`, không đạt hoặc bị trừ chuyên cần).
   - `other_bonuses_total = sum(bonuses.amount)`.
   - `total_bonuses = max(0, attendance_bonus_earned + other_bonuses_total - leave_bonus_deduction)`.
6. **Tổng thu nhập & Thực nhận**:
   - `gross_income = (daily_income + paid_leave_income) + product_income + total_allowances + total_bonuses`.
   - `net_income = gross_income - total_advances - total_deductions`.
