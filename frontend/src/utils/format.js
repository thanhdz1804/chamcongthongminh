export function formatVND(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("vi-VN").format(Math.round(num)) + " đ";
}

export function formatNumber(value) {
  const num = Number(value || 0);
  return new Intl.NumberFormat("vi-VN", {
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateVN(dateStr) {
  if (!dateStr) return "";
  const parts = String(dateStr).slice(0, 10).split("-");
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getYesterdayISO() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const WORKER_TYPE_LABELS = {
  cong_nhan: "Công nhân",
  tho_xay: "Thợ xây",
};

export const WORK_MODE_LABELS = {
  daily: "Tính theo ngày",
  product: "Tính theo sản phẩm",
  combined: "Tính kết hợp",
};

export const ATTENDANCE_RULE_LABELS = {
  none: "Không áp dụng thưởng chuyên cần",
  no_leave: "Không nghỉ ngày nào",
  max_leave_days: "Không nghỉ quá số ngày quy định",
  full_standard_days: "Đi làm đủ số ngày công tiêu chuẩn",
  custom: "Điều kiện tùy chỉnh riêng",
};
