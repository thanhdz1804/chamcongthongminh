import { useState } from "react";
import { X, Save, Trash2 } from "lucide-react";
import { api } from "../api/client";
import { formatVND } from "../utils/format";

export default function RecordEditModal({ item, leavePolicies = [], onClose, onSaved, notify }) {
  const raw = item.raw_data || {};
  const [saving, setSaving] = useState(false);

  const [workDate, setWorkDate] = useState(
    raw.work_date || raw.leave_date || raw.record_date || raw.advance_date || item.record_date
  );
  const [workUnits, setWorkUnits] = useState(String(raw.work_units ?? 1));
  const [dailyRate, setDailyRate] = useState(String(raw.daily_rate_snapshot ?? 0));
  const [multiplier, setMultiplier] = useState(String(raw.multiplier ?? 1));
  const [quantity, setQuantity] = useState(String(raw.quantity ?? 1));
  const [name, setName] = useState(raw.name || "");
  const [amount, setAmount] = useState(String(raw.amount ?? 0));
  const [affectedByLeave, setAffectedByLeave] = useState(Boolean(raw.affected_by_leave));
  const [note, setNote] = useState(raw.note || "");

  // Leave fields
  const [leaveType, setLeaveType] = useState(raw.leave_type || "nghi_phep");
  const [leaveDays, setLeaveDays] = useState(String(raw.leave_days ?? 1));
  const [salaryImpact, setSalaryImpact] = useState(raw.salary_impact || "deduct");
  const [allowanceImpact, setAllowanceImpact] = useState(raw.allowance_impact || "keep");
  const [bonusImpact, setBonusImpact] = useState(raw.bonus_impact || "deduct");
  const [allowanceDed, setAllowanceDed] = useState(String(raw.allowance_deduction_amount ?? 0));
  const [bonusDed, setBonusDed] = useState(String(raw.bonus_deduction_amount ?? 0));

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      if (item.record_type === "attendance") {
        await api.updateAttendance(item.id, {
          work_date: workDate,
          work_units: Number(workUnits),
          daily_rate_snapshot: Number(dailyRate),
          multiplier: Number(multiplier || 1),
          note,
        });
      } else if (item.record_type === "product") {
        await api.updateProductWork(item.id, {
          work_date: workDate,
          quantity: Number(quantity),
          note,
        });
      } else if (item.record_type === "leave") {
        await api.updateLeave(item.id, {
          leave_date: workDate,
          leave_type: leaveType,
          leave_days: Number(leaveDays),
          salary_impact: salaryImpact,
          allowance_impact: allowanceImpact,
          bonus_impact: bonusImpact,
          allowance_deduction_amount: Number(allowanceDed || 0),
          bonus_deduction_amount: Number(bonusDed || 0),
          note,
        });
      } else if (item.record_type === "allowance") {
        await api.updateAllowance(item.id, {
          record_date: workDate,
          name,
          amount: Number(amount),
          affected_by_leave: affectedByLeave,
          note,
        });
      } else if (item.record_type === "bonus") {
        await api.updateBonus(item.id, {
          record_date: workDate,
          name,
          amount: Number(amount),
          affected_by_leave: affectedByLeave,
          note,
        });
      } else if (item.record_type === "deduction") {
        await api.updateDeduction(item.id, {
          record_date: workDate,
          name,
          amount: Number(amount),
          note,
        });
      } else if (item.record_type === "advance") {
        await api.updateAdvance(item.id, {
          advance_date: workDate,
          amount: Number(amount),
          note,
        });
      }
      notify("Đã cập nhật bản ghi và tính lại tổng tháng/năm!");
      onSaved();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm("Bạn có chắc chắn muốn xóa bản ghi này không?")) return;
    setSaving(true);
    try {
      if (item.record_type === "attendance") await api.deleteAttendance(item.id);
      else if (item.record_type === "product") await api.deleteProductWork(item.id);
      else if (item.record_type === "leave") await api.deleteLeave(item.id);
      else if (item.record_type === "allowance") await api.deleteAllowance(item.id);
      else if (item.record_type === "bonus") await api.deleteBonus(item.id);
      else if (item.record_type === "deduction") await api.deleteDeduction(item.id);
      else if (item.record_type === "advance") await api.deleteAdvance(item.id);
      notify("Đã xóa bản ghi và cập nhật lại số liệu thống kê.");
      onSaved();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-3xl border border-[#E5DDD0] bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between border-b border-[#E5DDD0] pb-3">
          <h2 className="text-xl font-bold text-[#1E293B]">Chỉnh sửa: {item.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[#5C6470] hover:bg-[#FAF7F0]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Ngày ghi nhận</label>
            <input
              type="date"
              value={workDate}
              onChange={(e) => {
                const nextDate = e.target.value;
                setWorkDate(nextDate);
                if (item.record_type === "attendance" && nextDate) {
                  const isSun = new Date(`${nextDate}T00:00:00`).getDay() === 0;
                  setMultiplier(isSun ? "2" : "1");
                }
              }}
              required
              className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base"
            />
          </div>

          {item.record_type === "attendance" && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Số công</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="10"
                    value={workUnits}
                    onChange={(e) => setWorkUnits(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#D6CEC0] px-3 py-2.5 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                    Đơn giá (VNĐ)
                  </label>
                  <input
                    type="number"
                    step="1000"
                    min="0"
                    value={dailyRate}
                    onChange={(e) => setDailyRate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#D6CEC0] px-3 py-2.5 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                    Hệ số (×2 CN)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="10"
                    value={multiplier}
                    onChange={(e) => setMultiplier(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[#D6CEC0] px-3 py-2.5 text-base font-bold"
                  />
                </div>
              </div>
              <div className="rounded-xl bg-[#FAF7F0] px-3.5 py-2 text-sm font-semibold text-[#166534]">
                Thành tiền sau sửa:{" "}
                {formatVND(Number(workUnits || 0) * Number(dailyRate || 0) * Number(multiplier || 1))}
              </div>
            </>
          )}

          {item.record_type === "product" && (
            <>
              <div className="rounded-xl bg-[#FAF7F0] p-3 text-sm text-[#5C6470]">
                Đơn giá lịch sử tại thời điểm ghi nhận:{" "}
                <strong className="text-[#1E293B]">
                  {formatVND(raw.unit_price_snapshot)} / {raw.unit_snapshot}
                </strong>
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                  Số lượng hoàn thành ({raw.unit_snapshot})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-bold"
                />
              </div>
              <div className="rounded-xl bg-[#FAF7F0] px-3.5 py-2 text-sm font-semibold text-[#166534]">
                Thành tiền: {formatVND(Number(quantity || 0) * Number(raw.unit_price_snapshot || 0))}
              </div>
            </>
          )}

          {item.record_type === "leave" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Loại nghỉ</label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] px-3 py-2.5 text-base"
                  >
                    {leavePolicies.map((lp) => (
                      <option key={lp.leave_type} value={lp.leave_type}>
                        {lp.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Số ngày nghỉ</label>
                  <select
                    value={leaveDays}
                    onChange={(e) => setLeaveDays(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] px-3 py-2.5 text-base"
                  >
                    <option value="1">1 ngày</option>
                    <option value="0.5">Nửa ngày (0,5)</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="mb-1 block font-semibold text-[#5C6470]">Lương ngày</label>
                  <select
                    value={salaryImpact}
                    onChange={(e) => setSalaryImpact(e.target.value)}
                    className="w-full rounded-lg border border-[#D6CEC0] px-2 py-2"
                  >
                    <option value="keep">Giữ nguyên</option>
                    <option value="deduct">Khấu trừ</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#5C6470]">Phụ cấp</label>
                  <select
                    value={allowanceImpact}
                    onChange={(e) => setAllowanceImpact(e.target.value)}
                    className="w-full rounded-lg border border-[#D6CEC0] px-2 py-2"
                  >
                    <option value="keep">Giữ nguyên</option>
                    <option value="deduct">Khấu trừ</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[#5C6470]">Thưởng</label>
                  <select
                    value={bonusImpact}
                    onChange={(e) => setBonusImpact(e.target.value)}
                    className="w-full rounded-lg border border-[#D6CEC0] px-2 py-2"
                  >
                    <option value="keep">Giữ nguyên</option>
                    <option value="deduct">Khấu trừ</option>
                  </select>
                </div>
              </div>
              {allowanceImpact === "deduct" && (
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                    Số tiền trừ phụ cấp (để 0 để tự chia theo ngày chuẩn)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={allowanceDed}
                    onChange={(e) => setAllowanceDed(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2 text-base"
                  />
                </div>
              )}
              {bonusImpact === "deduct" && (
                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                    Số tiền trừ thưởng thêm (nếu có)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={bonusDed}
                    onChange={(e) => setBonusDed(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2 text-base"
                  />
                </div>
              )}
            </>
          )}

          {["allowance", "bonus", "deduction"].includes(item.record_type) && (
            <>
              <div>
                <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Tên khoản</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Số tiền (VNĐ)</label>
                <input
                  type="number"
                  min="0"
                  step="1000"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-bold"
                />
              </div>
              {["allowance", "bonus"].includes(item.record_type) && (
                <label className="flex items-center gap-2 text-sm text-[#1E293B]">
                  <input
                    type="checkbox"
                    checked={affectedByLeave}
                    onChange={(e) => setAffectedByLeave(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Có thể bị khấu trừ tỷ lệ khi nghỉ làm
                </label>
              )}
            </>
          )}

          {item.record_type === "advance" && (
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Số tiền ứng (VNĐ)</label>
              <input
                type="number"
                min="1000"
                step="1000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-bold"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Ghi chú</label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2 text-base"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleDelete}
              className="flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 hover:bg-red-100"
            >
              <Trash2 className="h-4 w-4" />
              Xóa
            </button>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#D6CEC0] px-4 py-3 text-sm font-semibold text-[#5C6470] hover:bg-[#FAF7F0]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-1.5 rounded-xl bg-[#166534] px-5 py-3 text-sm font-bold text-white hover:bg-[#14532D] disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
