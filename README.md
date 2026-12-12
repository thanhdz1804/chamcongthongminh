# Sổ Ghi Công — Ứng dụng ghi chép ngày công & tính tiền công

Ứng dụng Web App **Sổ Ghi Công** dành cho cá nhân và gia đình ghi chép ngày công, sản phẩm hoàn thành và tính tiền công hằng ngày. Giao diện 100% tiếng Việt, thiết kế theo phong cách sổ ghi chép điện tử, chữ to rõ ràng, thân thiện với cả người lớn tuổi trên điện thoại và máy tính.

## 1. Tính năng chính

- **Chọn loại hình lao động (Công nhân / Thợ xây)**:
  - Hỏi ngay khi mở ứng dụng lần đầu.
  - Chuyển đổi qua lại giữa **Công nhân** và **Thợ xây** trong phần Cài đặt **không làm mất dữ liệu cũ**.
- **Ba phương thức tính tiền công**:
  - **Tính theo ngày**: `1 công`, `0,5 công`, `Nghỉ (0 công)` hoặc nhập số công tùy chỉnh (`0,25`, `0,75`, `1,5`...), kèm ghi chú từng ngày.
  - **Tính theo sản phẩm**: danh mục sản phẩm/hạng mục công việc, hỗ trợ nhiều sản phẩm trong cùng một ngày, tự tính `Số lượng × Đơn giá`. Thay đổi đơn giá tương lai **không làm thay đổi đơn giá lịch sử** của các bản ghi cũ.
  - **Tính kết hợp**: ghi đồng thời cả ngày công và sản phẩm trong cùng tháng/ngày.
- **Nghiệp vụ Công nhân**:
  - Lương cơ bản tháng và **tự động tính số ngày công tiêu chuẩn riêng cho từng tháng** (`Tổng ngày trong tháng − Chủ nhật − Ngày lễ Âm/Dương lịch Việt Nam`), hỗ trợ thêm/bớt ngày lễ hoặc nghỉ bù tùy chỉnh (không mặc định cứng 26 hay 30 ngày).
  - **Làm ngày Chủ nhật tự động tính lương × 2** (có thể điều chỉnh hệ số theo tháng hoặc từng ngày nếu cần).
  - Phụ cấp thâm niên cố định + tăng theo số năm làm việc.
  - Cấu hình tiền chuyên cần theo điều kiện tự chọn (không nghỉ ngày nào, không nghỉ quá số ngày quy định, đủ ngày chuẩn, tùy chỉnh).
  - Quản lý nghỉ làm (Nghỉ phép, Nghỉ không phép, Nghỉ ốm, Nghỉ việc riêng, Nghỉ nửa ngày, loại tùy chỉnh) và cấu hình giữ nguyên hay khấu trừ lương, phụ cấp, thưởng khi nghỉ.
- **Nghiệp vụ Thợ xây**:
  - Thiết lập tiền công 1 ngày, chấm công chuẩn hoặc tùy chỉnh, làm Chủ nhật tự động tính lương × 2, ghi chú công việc, phụ cấp, thưởng, tiền ứng trước, khấu trừ.
- **Dashboard & Thống kê tháng / năm**:
  - Đầy đủ chỉ số thực nhận, tổng thu nhập, ngày công, sản phẩm, phụ cấp, thưởng, ứng trước, khấu trừ.
  - Biểu đồ cột thu nhập 12 tháng (Recharts), bảng so sánh từng tháng và lọc xem các năm trước.
- **Lưu trữ bền vững & Sao lưu/Khôi phục**:
  - Lưu trữ trong **PostgreSQL** qua SQLAlchemy + Alembic.
  - Xuất/nhập tệp sao lưu `.json` toàn bộ dữ liệu.

## 2. Công nghệ sử dụng

- **Frontend**: React 18, Vite, Tailwind CSS, Recharts, Lucide React
- **Backend**: Python 3.12, FastAPI, SQLAlchemy 2, Alembic
- **Database**: PostgreSQL 16

Tài liệu phân tích & thiết kế CSDL chi tiết xem tại [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

---

## 3. Hướng dẫn chạy Local (Phát triển)

### Yêu cầu môi trường
- Python 3.12+
- Node.js 20+
- PostgreSQL 16

### Bước 1: Tạo cơ sở dữ liệu PostgreSQL
```bash
sudo -u postgres psql -c "CREATE USER soghicong WITH PASSWORD 'soghicong123';"
sudo -u postgres createdb -O soghicong soghicong
```

### Bước 2: Chạy Backend FastAPI
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

### Bước 3: Chạy Frontend Vite
Mở terminal khác:
```bash
cd frontend
npm install
npm run dev
```
Truy cập ứng dụng tại `http://localhost:5173`.

---

## 4. Hướng dẫn chạy bằng Docker

```bash
docker compose up -d --build
```
Ứng dụng chạy trọn gói tại `http://localhost:8000` (gồm PostgreSQL 16, Backend API và Frontend build).

---

## 5. Hướng dẫn chạy Online (Deploy lên Cloud từ GitHub)

Dự án đã cấu hình sẵn `Dockerfile` và `render.yaml` để chạy online trực tiếp từ repository GitHub `thanhdz1804/chamcongthongminh`:

### Cách A: Deploy 1-click lên Render.com (khuyên dùng)
1. Bấm trực tiếp liên kết triển khai nhanh:
   https://render.com/deploy?repo=https://github.com/thanhdz1804/chamcongthongminh
   (hoặc đăng nhập [Render](https://render.com) → chọn **New +** → **Blueprint** → chọn repo `thanhdz1804/chamcongthongminh`).
2. Render tự đọc tệp `render.yaml`, tạo sẵn PostgreSQL 16 database (`soghicong-db`) và Web Service Docker (`so-ghi-cong`) tại khu vực Singapore, tự chạy `alembic upgrade head` và khởi chạy ứng dụng online với HTTPS.
3. Lưu ý với gói miễn phí của Render: Web Service tự ngủ sau 15 phút không có người truy cập (lần mở lại mất khoảng 30–50 giây để đánh thức) và PostgreSQL miễn phí có thời hạn 30 ngày (nhớ dùng chức năng **Sao lưu (.json)** trong mục Cài đặt của ứng dụng định kỳ).

### Cách B: Deploy lên Railway / Fly.io / VPS
- Trên **Railway**: tạo PostgreSQL service + Web Service từ repo GitHub (Railway tự build theo `Dockerfile`), truyền biến môi trường `DATABASE_URL` và `SERVE_STATIC=true`.
- Trên **VPS**: clone repo và chạy `docker compose up -d --build`.

---

## 6. Kiểm thử tự động

```bash
cd backend
.venv/bin/pytest -v
```
Bộ kiểm thử bao gồm kiểm tra quy tắc ngày công tiêu chuẩn riêng từng tháng, bất biến đơn giá sản phẩm lịch sử, chuyển đổi Công nhân ↔ Thợ xây không mất dữ liệu, quy tắc chuyên cần/nghỉ làm, tính lại khi sửa/xóa chéo tháng và sao lưu/khôi phục JSON.
