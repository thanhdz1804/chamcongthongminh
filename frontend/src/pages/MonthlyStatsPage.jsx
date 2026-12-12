import { useEffect, useState, useCallback } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { api } from "../api/client";
import { formatNumber, formatVND } from "../utils/format";
import TimelineCard from "../components/TimelineCard";
import RecordEditModal from "../components/RecordEditModal";

export default function MonthlyStatsPage({ worker, notify, refreshTrigger, onDataChanged }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [data, setData] = useState(null);
  const [leavePolicies, setLeavePolicies] = useState([]);
  const [editingItem, setEditingItem] = useState(null);

  const loadStats = useCallback(async () => {
    if (!worker?.id) return;
    try {
      const [res, policies] = await Promise.all([
        api.getMonthlyStats(year, month, worker.id),
        api.listLeavePolicies(worker.id),
      ]);
      setData(res);
      setLeavePolicies(policies);
    } catch (err) {
      notify(err.message, "error");
    }
  }, [worker?.id, year, month, notify]);

  useEffect(() => {
    loadStats();
  }, [loadStats, refreshTrigger]);

  const s = data?.summary;
  const totalDayPay = Number(s?.daily_income || 0) + Number(s?.paid_leave_income || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
            Thống kê tháng
          </h1>
          <p className="mt-1 text-base text-[#5C6470]">
            Bảng kê chi tiết thu nhập, phụ cấp, thưởng, ứng trước và thực nhận tháng{" "}
            {String(month).padStart(2, "0")}/{year}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
          >
            {[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
              (y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              )
            )}
          </select>
        </div>
      </div>

      {/* Summary Ledger Sheet */}
      <div className="notebook-card overflow-hidden">
        <div className="border-b border-[#E5DDD0] bg-[#FAF7F0] px-5 py-4">
          <div className="text-lg font-extrabold text-[#1E293B]">
            Phiếu tổng hợp tiền công tháng {String(month).padStart(2, "0")}/{year}
          </div>
          {data?.salary_setting?.standard_work_days && (
            <div className="mt-0.5 text-sm text-[#5C6470]">
              Số ngày công tiêu chuẩn tháng này:{" "}
              <strong>{formatNumber(data.salary_setting.standard_work_days)} ngày</strong> · Đơn
              giá ngày: <strong>{formatVND(data.salary_setting.computed_daily_rate)}</strong>
            </div>
          )}
        </div>

        <div className="divide-y divide-[#F3EDE1] px-5">
          <div className="flex items-center justify-between py-3.5">
            <div>
              <div className="font-bold text-[#1E293B]">Tổng ngày công</div>
              <div className="text-xs text-[#5C6470]">
                Làm thực tế: {formatNumber(s?.total_work_days)} công
                {Number(s?.sunday_work_days || 0) > 0
                  ? ` (gồm ${formatNumber(s?.sunday_work_days)} công Chủ nhật ×2)`
                  : ""}{" "}
                · Nghỉ giữ lương: {formatNumber(s?.total_paid_leave_days)} ngày · Nghỉ trừ lương:{" "}
                {formatNumber(s?.total_unpaid_leave_days)} ngày
              </div>
            </div>
            <div className="text-lg font-extrabold tabular-nums">
              {formatNumber(s?.total_work_days)} công
            </div>
          </div>

          <div className="flex items-center justify-between py-3.5">
            <div className="font-bold text-[#1E293B]">Tổng số lượng sản phẩm</div>
            <div className="text-lg font-extrabold tabular-nums">
              {formatNumber(s?.total_product_quantity)}
            </div>
          </div>

          <div className="flex items-center justify-between py-3.5">
            <div>
              <div className="font-bold text-[#1E293B]">Tổng tiền theo ngày</div>
              {(Number(s?.paid_leave_income || 0) > 0 || Number(s?.sunday_income || 0) > 0) && (
                <div className="text-xs text-[#5C6470]">
                  Công làm: {formatVND(s?.daily_income)}
                  {Number(s?.sunday_income || 0) > 0
                    ? ` (trong đó Chủ nhật ×2: ${formatVND(s?.sunday_income)})`
                    : ""}
                  {Number(s?.paid_leave_income || 0) > 0
                    ? ` + Nghỉ giữ lương: ${formatVND(s?.paid_leave_income)}`
                    : ""}
                </div>
              )}
            </div>
            <div className="text-lg font-extrabold text-[#166534] tabular-nums">
              {formatVND(totalDayPay)}
            </div>
          </div>

          <div className="flex items-center justify-between py-3.5">
            <div className="font-bold text-[#1E293B]">Tổng tiền theo sản phẩm</div>
            <div className="text-lg font-extrabold text-[#166534] tabular-nums">
              {formatVND(s?.product_income)}
            </div>
          </div>

          <div className="flex items-center justify-between py-3.5">
            <div>
              <div className="font-bold text-[#1E293B]">Tổng phụ cấp</div>
              <div className="text-xs text-[#5C6470]">
                Thâm niên: {formatVND(s?.seniority_allowance_total)} · Phụ cấp khác:{" "}
                {formatVND(s?.other_allowances_total)}
                {Number(s?.leave_allowance_deduction || 0) > 0
                  ? ` · Trừ khi nghỉ: -${formatVND(s.leave_allowance_deduction)}`
                  : ""}
              </div>
            </div>
            <div className="text-lg font-extrabold text-[#166534] tabular-nums">
              {formatVND(s?.total_allowances)}
            </div>
          </div>

          <div className="flex items-center justify-between py-3.5">
            <div>
              <div className="font-bold text-[#1E293B]">Tổng thưởng</div>
              <div className="mt-0.5 flex items-center gap-1 text-xs text-[#5C6470]">
                {s?.attendance_bonus_qualified ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>
                  Chuyên cần: {formatVND(s?.attendance_bonus_earned)} ({s?.attendance_bonus_reason}) ·
                  Thưởng khác: {formatVND(s?.other_bonuses_total)}
                </span>
              </div>
            </div>
            <div className="text-lg font-extrabold text-[#166534] tabular-nums">
              {formatVND(s?.total_bonuses)}
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#FAF7F0] -mx-5 px-5 py-3.5">
            <div className="text-base font-extrabold text-[#1E293B]">
              Tổng thu nhập (Lương ngày + Sản phẩm + Phụ cấp + Thưởng)
            </div>
            <div className="text-xl font-extrabold text-[#1E293B] tabular-nums">
              {formatVND(s?.gross_income)}
            </div>
          </div>

          <div className="flex items-center justify-between py-3.5">
            <div className="font-bold text-amber-800">Tổng tiền ứng trước</div>
            <div className="text-lg font-extrabold text-amber-800 tabular-nums">
              -{formatVND(s?.total_advances)}
            </div>
          </div>

          <div className="flex items-center justify-between py-3.5">
            <div className="font-bold text-red-700">Tổng khấu trừ</div>
            <div className="text-lg font-extrabold text-red-700 tabular-nums">
              -{formatVND(s?.total_deductions)}
            </div>
          </div>

          <div className="flex items-center justify-between bg-[#166534] -mx-5 px-5 py-4 text-white">
            <div className="text-lg font-extrabold">TỔNG TIỀN THỰC NHẬN</div>
            <div
              data-testid="monthly-net-income"
              className="text-2xl font-extrabold tabular-nums"
            >
              {formatVND(s?.net_income)}
            </div>
          </div>
        </div>
      </div>

      {/* Itemized Month Entries */}
      <div className="notebook-card p-5 space-y-3">
        <h2 className="text-lg font-extrabold text-[#1E293B]">
          Chi tiết các khoản đã ghi trong tháng {month}/{year}
        </h2>
        {!data?.items?.length ? (
          <p className="py-6 text-center text-base text-[#5C6470]">
            Chưa có bản ghi chi tiết nào trong tháng này.
          </p>
        ) : (
          <div className="space-y-3">
            {data.items.map((item) => (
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
            loadStats();
            if (onDataChanged) onDataChanged();
          }}
          notify={notify}
        />
      )}
    </div>
  );
}
