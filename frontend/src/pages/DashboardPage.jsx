import { useEffect, useState, useCallback } from "react";
import {
  PenSquare,
  CalendarCheck,
  Package,
  Coins,
  Gift,
  HandCoins,
  MinusCircle,
  Wallet,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import { formatNumber, formatVND } from "../utils/format";
import TimelineCard from "../components/TimelineCard";
import RecordEditModal from "../components/RecordEditModal";

export default function DashboardPage({ worker, onNavigate, notify, refreshTrigger }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState(null);
  const [leavePolicies, setLeavePolicies] = useState([]);
  const [editingItem, setEditingItem] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!worker?.id) return;
    setLoading(true);
    try {
      const [dash, policies] = await Promise.all([
        api.getDashboard(year, month, worker.id),
        api.listLeavePolicies(worker.id),
      ]);
      setData(dash);
      setLeavePolicies(policies);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [worker?.id, year, month, notify]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  const summary = data?.summary;
  const totalDaySalary =
    Number(summary?.daily_income || 0) + Number(summary?.paid_leave_income || 0);

  return (
    <div className="space-y-6">
      {/* Header & Month Filter */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
            Trang tổng quan
          </h1>
          <p className="mt-1 text-base text-[#5C6470]">
            Tổng hợp tiền công tháng {String(month).padStart(2, "0")}/{year}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            aria-label="Chọn tháng"
            className="rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-semibold"
          >
            {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Chọn năm"
            className="rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-semibold"
          >
            {[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
              (y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              )
            )}
          </select>

          <button
            type="button"
            id="btn-quick-record"
            onClick={() => onNavigate("daily")}
            className="flex items-center gap-2 rounded-2xl bg-[#166534] px-5 py-3 text-base font-bold text-white shadow-sm transition hover:bg-[#14532D]"
          >
            <PenSquare className="h-5 w-5" />
            Ghi công hôm nay
          </button>
        </div>
      </div>

      {/* Warning if month salary settings are not configured */}
      {data?.needs_month_setup && (
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
            <div>
              <div className="font-bold text-amber-950">
                Tháng {month}/{year} chưa có cài đặt mức lương
              </div>
              <p className="text-sm text-amber-900">
                {worker?.worker_type === "cong_nhan"
                  ? "Vui lòng nhập lương cơ bản và số ngày công tiêu chuẩn riêng cho tháng này để hệ thống tính chính xác đơn giá ngày công."
                  : "Vui lòng nhập tiền công một ngày cho Thợ xây trước khi chấm công."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("salary")}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-800"
          >
            Thiết lập ngay
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Net Income Hero Card */}
      <div className="rounded-3xl border border-[#C7D9C9] bg-gradient-to-br from-[#166534] to-[#14532D] p-6 text-white shadow-md">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-emerald-100">
              <Wallet className="h-4 w-4" />
              Số tiền thực nhận tháng {month}/{year}
            </div>
            <div
              data-testid="dashboard-net-income"
              className="mt-2 text-4xl font-extrabold tracking-tight tabular-nums md:text-5xl"
            >
              {loading ? "..." : formatVND(summary?.net_income)}
            </div>
            <p className="mt-2 text-sm text-emerald-100">
              Công thức: Tổng thu nhập (<span className="whitespace-nowrap font-semibold">{formatVND(summary?.gross_income)}</span>) − Đã ứng (
              <span className="whitespace-nowrap font-semibold">{formatVND(summary?.total_advances)}</span>) − Khấu trừ (
              <span className="whitespace-nowrap font-semibold">{formatVND(summary?.total_deductions)}</span>)
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate("monthly")}
              className="whitespace-nowrap rounded-xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white backdrop-blur hover:bg-white/25"
            >
              Xem chi tiết tháng
            </button>
            <button
              type="button"
              onClick={() => onNavigate("yearly")}
              className="whitespace-nowrap rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#166534] hover:bg-emerald-50"
            >
              Thống kê năm {year}
            </button>
          </div>
        </div>
      </div>

      {/* 7 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="notebook-card p-5">
          <div className="flex items-center justify-between text-sm font-semibold text-[#5C6470]">
            <span>Tổng tiền công tháng</span>
            <Wallet className="h-5 w-5 text-[#166534]" />
          </div>
          <div
            data-testid="dashboard-gross-income"
            className="mt-2 text-2xl font-extrabold text-[#1E293B] tabular-nums"
          >
            {formatVND(summary?.gross_income)}
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Lương ngày: {formatVND(totalDaySalary)} · Sản phẩm: {formatVND(summary?.product_income)}
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="flex items-center justify-between text-sm font-semibold text-[#5C6470]">
            <span>Tổng số ngày công</span>
            <CalendarCheck className="h-5 w-5 text-[#166534]" />
          </div>
          <div
            data-testid="dashboard-work-days"
            className="mt-2 text-2xl font-extrabold text-[#1E293B] tabular-nums"
          >
            {formatNumber(summary?.total_work_days)} công
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            {Number(summary?.sunday_work_days || 0) > 0
              ? `Gồm ${formatNumber(summary?.sunday_work_days)} công Chủ nhật ×2 (${formatVND(
                  summary?.sunday_income
                )})`
              : Number(summary?.total_paid_leave_days || 0) > 0
              ? `Cộng ${formatNumber(summary?.total_paid_leave_days)} ngày nghỉ giữ lương`
              : data?.salary_setting?.standard_work_days
              ? `Chuẩn tháng: ${formatNumber(data.salary_setting.standard_work_days)} ngày`
              : "Ghi nhận ngày công thực tế"}
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="flex items-center justify-between text-sm font-semibold text-[#5C6470]">
            <span>Sản phẩm hoàn thành</span>
            <Package className="h-5 w-5 text-sky-700" />
          </div>
          <div
            data-testid="dashboard-product-qty"
            className="mt-2 text-2xl font-extrabold text-[#1E293B] tabular-nums"
          >
            {formatNumber(summary?.total_product_quantity)}
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Thành tiền: {formatVND(summary?.product_income)}
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="flex items-center justify-between text-sm font-semibold text-[#5C6470]">
            <span>Tổng tiền phụ cấp</span>
            <Coins className="h-5 w-5 text-teal-700" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1E293B] tabular-nums">
            {formatVND(summary?.total_allowances)}
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Thâm niên: {formatVND(summary?.seniority_allowance_total)} · Khác:{" "}
            {formatVND(summary?.other_allowances_total)}
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="flex items-center justify-between text-sm font-semibold text-[#5C6470]">
            <span>Tổng tiền thưởng</span>
            <Gift className="h-5 w-5 text-lime-700" />
          </div>
          <div className="mt-2 text-2xl font-extrabold text-[#1E293B] tabular-nums">
            {formatVND(summary?.total_bonuses)}
          </div>
          <div className="mt-1 flex items-center gap-1 text-xs text-[#5C6470]">
            {worker?.worker_type === "cong_nhan" && summary?.attendance_bonus_reason ? (
              summary.attendance_bonus_qualified ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Chuyên cần: {formatVND(summary.attendance_bonus_earned)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#5C6470]">
                  <XCircle className="h-3.5 w-3.5" />
                  {summary.attendance_bonus_reason}
                </span>
              )
            ) : (
              <span>Bao gồm thưởng thêm trong tháng</span>
            )}
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="flex items-center justify-between text-sm font-semibold text-[#5C6470]">
            <span>Ứng trước &amp; Khấu trừ</span>
            <div className="flex gap-1">
              <HandCoins className="h-5 w-5 text-amber-700" />
              <MinusCircle className="h-5 w-5 text-red-700" />
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <div>
              <span className="text-xs text-[#5C6470]">Đã ứng: </span>
              <span className="text-xl font-extrabold text-amber-800 tabular-nums">
                {formatVND(summary?.total_advances)}
              </span>
            </div>
            <div>
              <span className="text-xs text-[#5C6470]">Khấu trừ: </span>
              <span className="text-xl font-extrabold text-red-700 tabular-nums">
                {formatVND(summary?.total_deductions)}
              </span>
            </div>
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Được trừ khỏi tổng thu nhập khi tính thực nhận
          </div>
        </div>
      </div>

      {/* Recent Records */}
      <div className="notebook-card p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-[#1E293B]">Các bản ghi gần đây</h2>
            <p className="text-sm text-[#5C6470]">
              Nhật ký tháng {month}/{year} — bấm Sửa / Xóa nếu cần điều chỉnh
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("history")}
            className="flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-[#FAF7F0] px-3.5 py-2 text-sm font-bold text-[#166534] hover:bg-[#F3EDE1]"
          >
            Xem toàn bộ
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {!data?.recent_records?.length ? (
          <div className="rounded-2xl border border-dashed border-[#D6CEC0] bg-[#FAF7F0] p-8 text-center">
            <p className="text-base font-semibold text-[#5C6470]">
              Chưa có bản ghi nào trong tháng {month}/{year}.
            </p>
            <button
              type="button"
              onClick={() => onNavigate("daily")}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-bold text-white hover:bg-[#14532D]"
            >
              <PenSquare className="h-5 w-5" />
              Ghi dòng đầu tiên ngay
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {data.recent_records.map((item) => (
              <TimelineCard
                key={`${item.record_type}-${item.id}`}
                item={item}
                onEdit={(it) => setEditingItem(it)}
              />
            ))}
          </div>
        )}
      </div>

      {editingItem && (
        <RecordEditModal
          item={editingItem}
          leavePolicies={leavePolicies}
          onClose={() => setEditingItem(null)}
          onSaved={() => {
            setEditingItem(null);
            loadData();
          }}
          notify={notify}
        />
      )}
    </div>
  );
}
