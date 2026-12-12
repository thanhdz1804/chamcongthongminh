import { useEffect, useState, useCallback } from "react";
import {
  Save,
  Plus,
  Trash2,
  Calendar,
  AlertTriangle,
  Coins,
  Gift,
  HandCoins,
  MinusCircle,
  CheckCircle2,
} from "lucide-react";
import { api } from "../api/client";
import {
  formatVND,
  getTodayISO,
  getYesterdayISO,
  WORK_MODE_LABELS,
} from "../utils/format";

export default function DailyEntryPage({ worker, onNavigate, notify, onDataChanged }) {
  const [entryDate, setEntryDate] = useState(getTodayISO());
  const [workMode, setWorkMode] = useState(worker?.active_work_mode || "daily");

  // Context loaded from backend
  const [monthSetting, setMonthSetting] = useState(null);
  const [products, setProducts] = useState([]);
  const [leavePolicies, setLeavePolicies] = useState([]);

  // Quick inline salary setup if selected month is missing standard_work_days or daily_wage
  const [quickMonthlySalary, setQuickMonthlySalary] = useState("8100000");
  const [quickStdDays, setQuickStdDays] = useState("27");
  const [quickDailyWage, setQuickDailyWage] = useState("450000");
  const [calendarInfo, setCalendarInfo] = useState(null);
  const [savingQuickSetting, setSavingQuickSetting] = useState(false);

  // Attendance form state
  const [includeAttendance, setIncludeAttendance] = useState(true);
  const [workUnitsPreset, setWorkUnitsPreset] = useState("1"); // "1" | "0.5" | "0" | "custom"
  const [customWorkUnits, setCustomWorkUnits] = useState("1.5");
  const [multiplier, setMultiplier] = useState("1");
  const [attendanceNote, setAttendanceNote] = useState("");

  // Leave form state (shown when 0 or 0.5 day or user toggles leave)
  const [recordLeave, setRecordLeave] = useState(false);
  const [leaveType, setLeaveType] = useState("nghi_phep");
  const [customLeaveName, setCustomLeaveName] = useState("");
  const [leaveDays, setLeaveDays] = useState("1");
  const [leaveSalaryImpact, setLeaveSalaryImpact] = useState("keep");
  const [leaveAllowanceImpact, setLeaveAllowanceImpact] = useState("keep");
  const [leaveBonusImpact, setLeaveBonusImpact] = useState("keep");
  const [leaveAllowanceDeduction, setLeaveAllowanceDeduction] = useState("0");
  const [leaveBonusDeduction, setLeaveBonusDeduction] = useState("0");
  const [leaveNote, setLeaveNote] = useState("");

  // Product items state
  const [productRows, setProductRows] = useState([]);

  // Extras toggles & lists
  const [showAllowanceForm, setShowAllowanceForm] = useState(false);
  const [allowances, setAllowances] = useState([]);
  const [alwName, setAlwName] = useState("");
  const [alwAmount, setAlwAmount] = useState("");
  const [alwAffectedByLeave, setAlwAffectedByLeave] = useState(false);

  const [showBonusForm, setShowBonusForm] = useState(false);
  const [bonuses, setBonuses] = useState([]);
  const [bonName, setBonName] = useState("");
  const [bonAmount, setBonAmount] = useState("");

  const [showAdvanceForm, setShowAdvanceForm] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [advanceNote, setAdvanceNote] = useState("");

  const [showDeductionForm, setShowDeductionForm] = useState(false);
  const [deductions, setDeductions] = useState([]);
  const [dedName, setDedName] = useState("");
  const [dedAmount, setDedAmount] = useState("");

  const [saving, setSaving] = useState(false);

  const [entryYear, entryMonth] = entryDate
    ? entryDate.split("-").map(Number)
    : [new Date().getFullYear(), new Date().getMonth() + 1];

  const isEntrySunday = entryDate
    ? new Date(`${entryDate}T00:00:00`).getDay() === 0
    : false;

  useEffect(() => {
    if (worker?.active_work_mode) {
      setWorkMode(worker.active_work_mode);
    }
  }, [worker?.active_work_mode]);

  const loadContext = useCallback(async () => {
    if (!worker?.id || !entryYear || !entryMonth) return;
    try {
      const [setting, prods, policies, cal] = await Promise.all([
        api.getSalarySetting(entryYear, entryMonth, worker.id),
        api.listProducts(worker.id, true),
        api.listLeavePolicies(worker.id),
        api.getCalendarInfo(entryYear, entryMonth, worker.id),
      ]);
      setMonthSetting(setting);
      setProducts(prods);
      setLeavePolicies(policies);
      setCalendarInfo(cal);
      if (cal?.recommended_standard_work_days) {
        setQuickStdDays(String(cal.recommended_standard_work_days));
      }
      if (prods.length > 0 && productRows.length === 0) {
        setProductRows([{ product_id: String(prods[0].id), quantity: "1", note: "" }]);
      }
    } catch (err) {
      notify(err.message, "error");
    }
  }, [worker?.id, entryYear, entryMonth, notify]);

  useEffect(() => {
    loadContext();
  }, [loadContext]);

  // Tự động đặt hệ số lương x2 khi chọn ngày Chủ nhật
  useEffect(() => {
    if (isEntrySunday) {
      setMultiplier(String(monthSetting?.sunday_multiplier ?? 2));
    } else {
      setMultiplier("1");
    }
  }, [isEntrySunday, monthSetting?.sunday_multiplier]);

  // Sync leave defaults when leaveType changes
  useEffect(() => {
    const policy = leavePolicies.find((lp) => lp.leave_type === leaveType);
    if (policy) {
      setLeaveSalaryImpact(policy.salary_impact);
      setLeaveAllowanceImpact(policy.allowance_impact);
      setLeaveBonusImpact(policy.bonus_impact);
    }
  }, [leaveType, leavePolicies]);

  function selectWorkUnitPreset(preset) {
    setWorkUnitsPreset(preset);
    if (preset === "0") {
      setRecordLeave(true);
      setLeaveDays("1");
    } else if (preset === "0.5") {
      setLeaveDays("0.5");
    } else {
      setRecordLeave(false);
    }
  }

  const effectiveWorkUnits =
    workUnitsPreset === "custom" ? Number(customWorkUnits || 0) : Number(workUnitsPreset);

  const effectiveDailyRate = Number(monthSetting?.computed_daily_rate || 0);
  const needsMonthSetupForDaily =
    (workMode === "daily" || workMode === "combined") &&
    includeAttendance &&
    (worker?.worker_type === "cong_nhan"
      ? !monthSetting || !monthSetting.standard_work_days
      : effectiveDailyRate <= 0);

  async function handleQuickSaveSetting() {
    setSavingQuickSetting(true);
    try {
      const saved = await api.upsertSalarySetting({
        worker_id: worker.id,
        year: entryYear,
        month: entryMonth,
        worker_type_snapshot: worker.worker_type,
        monthly_base_salary:
          worker.worker_type === "cong_nhan" ? Number(quickMonthlySalary || 0) : 0,
        standard_work_days:
          worker.worker_type === "cong_nhan" ? Number(quickStdDays || 27) : null,
        auto_standard_days:
          calendarInfo && Number(quickStdDays) === Number(calendarInfo.recommended_standard_work_days),
        sunday_multiplier: 2,
        daily_wage: worker.worker_type === "tho_xay" ? Number(quickDailyWage || 0) : 0,
      });
      setMonthSetting(saved);
      notify(`Đã thiết lập mức công tháng ${entryMonth}/${entryYear}!`);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSavingQuickSetting(false);
    }
  }

  function addProductRow() {
    if (!products.length) return;
    setProductRows((prev) => [
      ...prev,
      { product_id: String(products[0].id), quantity: "1", note: "" },
    ]);
  }

  function updateProductRow(idx, field, val) {
    setProductRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: val } : row))
    );
  }

  function removeProductRow(idx) {
    setProductRows((prev) => prev.filter((_, i) => i !== idx));
  }

  function addAllowanceItem() {
    if (!alwName.trim() || !alwAmount || Number(alwAmount) <= 0) {
      notify("Vui lòng nhập tên và số tiền phụ cấp.", "error");
      return;
    }
    setAllowances((prev) => [
      ...prev,
      {
        name: alwName.trim(),
        category: "khac",
        amount: Number(alwAmount),
        affected_by_leave: alwAffectedByLeave,
      },
    ]);
    setAlwName("");
    setAlwAmount("");
  }

  function addBonusItem() {
    if (!bonName.trim() || !bonAmount || Number(bonAmount) <= 0) {
      notify("Vui lòng nhập tên và số tiền thưởng.", "error");
      return;
    }
    setBonuses((prev) => [
      ...prev,
      { name: bonName.trim(), category: "khac", amount: Number(bonAmount), affected_by_leave: false },
    ]);
    setBonName("");
    setBonAmount("");
  }

  function addDeductionItem() {
    if (!dedName.trim() || !dedAmount || Number(dedAmount) <= 0) {
      notify("Vui lòng nhập tên và số tiền khấu trừ.", "error");
      return;
    }
    setDeductions((prev) => [
      ...prev,
      { name: dedName.trim(), category: "khac", amount: Number(dedAmount) },
    ]);
    setDedName("");
    setDedAmount("");
  }

  const productPreviewTotal =
    workMode === "product" || workMode === "combined"
      ? productRows.reduce((sum, row) => {
          const prod = products.find((p) => String(p.id) === String(row.product_id));
          return sum + Number(row.quantity || 0) * Number(prod?.unit_price || 0);
        }, 0)
      : 0;

  const effectiveMultiplier = Number(multiplier || 1);
  const attendancePreviewTotal =
    (workMode === "daily" || workMode === "combined") && includeAttendance
      ? effectiveWorkUnits * effectiveDailyRate * effectiveMultiplier
      : 0;

  async function handleSaveAll(e) {
    e.preventDefault();
    const shouldSendAttendance =
      (workMode === "daily" || workMode === "combined") && includeAttendance;
    const validProductItems =
      workMode === "product" || workMode === "combined"
        ? productRows
            .filter((r) => r.product_id && Number(r.quantity) > 0)
            .map((r) => ({
              product_id: Number(r.product_id),
              quantity: Number(r.quantity),
              note: r.note || null,
            }))
        : [];

    if (
      !shouldSendAttendance &&
      !recordLeave &&
      validProductItems.length === 0 &&
      allowances.length === 0 &&
      bonuses.length === 0 &&
      deductions.length === 0 &&
      !advanceAmount
    ) {
      notify("Vui lòng nhập ít nhất một mục (công, sản phẩm, phụ cấp, thưởng, ứng hoặc trừ).", "error");
      return;
    }

    setSaving(true);
    try {
      await api.createDailyBatch({
        worker_id: worker.id,
        entry_date: entryDate,
        work_mode: workMode,
        work_units: shouldSendAttendance ? effectiveWorkUnits : null,
        multiplier: shouldSendAttendance ? effectiveMultiplier : null,
        is_custom_units: workUnitsPreset === "custom",
        attendance_note: attendanceNote || null,
        leave_type: recordLeave ? leaveType : null,
        custom_leave_name:
          recordLeave && leaveType === "tuy_chinh" ? customLeaveName || "Nghỉ tùy chỉnh" : null,
        leave_days: recordLeave ? Number(leaveDays || 1) : null,
        leave_salary_impact: recordLeave ? leaveSalaryImpact : null,
        leave_allowance_impact: recordLeave ? leaveAllowanceImpact : null,
        leave_bonus_impact: recordLeave ? leaveBonusImpact : null,
        leave_allowance_deduction_amount: recordLeave ? Number(leaveAllowanceDeduction || 0) : 0,
        leave_bonus_deduction_amount: recordLeave ? Number(leaveBonusDeduction || 0) : 0,
        leave_note: recordLeave ? leaveNote || attendanceNote || null : null,
        products: validProductItems,
        allowances,
        bonuses,
        deductions,
        advance_amount: advanceAmount && Number(advanceAmount) > 0 ? Number(advanceAmount) : null,
        advance_note: advanceNote || null,
      });

      notify("Đã lưu ghi công vào sổ thành công!");
      // Reset transient extras
      setAttendanceNote("");
      setLeaveNote("");
      setAllowances([]);
      setBonuses([]);
      setDeductions([]);
      setAdvanceAmount("");
      setAdvanceNote("");
      setRecordLeave(false);
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
          Ghi công hằng ngày
        </h1>
        <p className="mt-1 text-base text-[#5C6470]">
          Đơn giản như ghi sổ tay: chọn ngày, bấm chọn công hoặc sản phẩm, rồi lưu lại.
        </p>
      </div>

      <form onSubmit={handleSaveAll} className="space-y-6">
        {/* Step 1: Date & Work Mode */}
        <div className="notebook-card p-5 space-y-5">
          <div>
            <label className="mb-2 flex items-center gap-2 text-base font-bold text-[#1E293B]">
              <Calendar className="h-5 w-5 text-[#166534]" />
              1. Chọn ngày ghi sổ
            </label>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                required
                className="rounded-xl border border-[#D6CEC0] bg-white px-4 py-3 text-base font-bold"
              />
              <button
                type="button"
                onClick={() => setEntryDate(getTodayISO())}
                className={`rounded-xl border px-4 py-3 text-sm font-bold transition ${
                  entryDate === getTodayISO()
                    ? "border-[#166534] bg-[#DCFCE7] text-[#166534]"
                    : "border-[#D6CEC0] bg-[#FAF7F0] text-[#1E293B]"
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setEntryDate(getYesterdayISO())}
                className={`rounded-xl border px-4 py-3 text-sm font-bold transition ${
                  entryDate === getYesterdayISO()
                    ? "border-[#166534] bg-[#DCFCE7] text-[#166534]"
                    : "border-[#D6CEC0] bg-[#FAF7F0] text-[#1E293B]"
                }`}
              >
                Hôm qua
              </button>
              {isEntrySunday && (
                <span className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-sm font-extrabold text-amber-900">
                  Chủ nhật — Tính lương ×{effectiveMultiplier}!
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-base font-bold text-[#1E293B]">
              2. Phương thức tính công cho ngày này
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {["daily", "product", "combined"].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setWorkMode(mode)}
                  className={`rounded-2xl border-2 px-4 py-3 text-left text-base font-bold transition ${
                    workMode === mode
                      ? "border-[#166534] bg-[#DCFCE7]/60 text-[#166534]"
                      : "border-[#E5DDD0] bg-[#FAF7F0] text-[#1E293B] hover:border-[#166534]/40"
                  }`}
                >
                  {WORK_MODE_LABELS[mode]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Step 2A: Attendance section */}
        {(workMode === "daily" || workMode === "combined") && (
          <div className="notebook-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#1E293B]">
                Chấm ngày công ({worker?.worker_type === "cong_nhan" ? "Công nhân" : "Thợ xây"})
              </h2>
              {workMode === "combined" && (
                <label className="flex items-center gap-2 text-sm font-semibold text-[#5C6470]">
                  <input
                    type="checkbox"
                    checked={includeAttendance}
                    onChange={(e) => setIncludeAttendance(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Có ghi ngày công hôm nay
                </label>
              )}
            </div>

            {includeAttendance && (
              <>
                {needsMonthSetupForDaily ? (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                      <div className="text-sm text-amber-950">
                        <strong>
                          Tháng {entryMonth}/{entryYear} chưa thiết lập mức lương/công chuẩn.
                        </strong>{" "}
                        {calendarInfo && worker?.worker_type === "cong_nhan"
                          ? `Hệ thống đã tự tính công chuẩn tháng ${entryMonth}/${entryYear}: ${calendarInfo.days_in_month} ngày − ${calendarInfo.sunday_count} Chủ nhật − ${calendarInfo.non_sunday_holiday_count} ngày lễ = ${calendarInfo.recommended_standard_work_days} ngày.`
                          : `Nhập nhanh bên dưới cho tháng ${entryMonth}/${entryYear}:`}
                      </div>
                    </div>

                    {worker?.worker_type === "cong_nhan" ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-amber-950">
                            Lương cơ bản tháng {entryMonth}/{entryYear} (VNĐ)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1000"
                            value={quickMonthlySalary}
                            onChange={(e) => setQuickMonthlySalary(e.target.value)}
                            className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-base font-bold"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs font-bold text-amber-950">
                            Ngày công chuẩn tháng {entryMonth}/{entryYear} (đã trừ CN &amp; Lễ)
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="31"
                            step="0.5"
                            value={quickStdDays}
                            onChange={(e) => setQuickStdDays(e.target.value)}
                            className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-base font-bold"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="mb-1 block text-xs font-bold text-amber-950">
                          Tiền công 1 ngày (VNĐ)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          value={quickDailyWage}
                          onChange={(e) => setQuickDailyWage(e.target.value)}
                          className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-base font-bold"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={savingQuickSetting}
                      onClick={handleQuickSaveSetting}
                      className="rounded-xl bg-amber-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-800"
                    >
                      {savingQuickSetting
                        ? "Đang lưu..."
                        : `Lưu cài đặt tháng ${entryMonth}/${entryYear}`}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF7F0] px-4 py-2.5 text-sm text-[#5C6470]">
                    <div>
                      Đơn giá áp dụng tháng {entryMonth}/{entryYear}:{" "}
                      <strong className="text-[#166534] tabular-nums">
                        {formatVND(effectiveDailyRate)} / 1 công
                      </strong>
                      {monthSetting?.standard_work_days
                        ? ` (chuẩn ${monthSetting.standard_work_days} ngày)`
                        : ""}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold">Hệ số ngày này:</span>
                      {[
                        { val: "1", label: "×1" },
                        { val: "2", label: "×2 (CN)" },
                        { val: "3", label: "×3 (Lễ)" },
                      ].map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setMultiplier(opt.val)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                            Number(multiplier) === Number(opt.val)
                              ? "border-[#166534] bg-[#166534] text-white"
                              : "border-[#D6CEC0] bg-white text-[#1E293B]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { key: "1", label: "Làm đủ", sub: "1 công" },
                    { key: "0.5", label: "Nửa ngày", sub: "0,5 công" },
                    { key: "0", label: "Nghỉ", sub: "0 công" },
                    { key: "custom", label: "Tùy chỉnh", sub: "0,25 · 0,75 · 1,5..." },
                  ].map((btn) => (
                    <button
                      key={btn.key}
                      type="button"
                      onClick={() => selectWorkUnitPreset(btn.key)}
                      className={`rounded-2xl border-2 p-3.5 text-center transition ${
                        workUnitsPreset === btn.key
                          ? "border-[#166534] bg-[#DCFCE7] text-[#166534]"
                          : "border-[#E5DDD0] bg-white text-[#1E293B] hover:border-[#166534]/40"
                      }`}
                    >
                      <div className="text-base font-extrabold">{btn.label}</div>
                      <div className="mt-0.5 text-xs font-medium opacity-80">{btn.sub}</div>
                    </button>
                  ))}
                </div>

                {workUnitsPreset === "custom" && (
                  <div>
                    <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                      Nhập số công tùy chỉnh (ví dụ: 0.25, 0.75, 1.25, 1.5)
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="10"
                      value={customWorkUnits}
                      onChange={(e) => setCustomWorkUnits(e.target.value)}
                      className="w-full rounded-xl border border-[#D6CEC0] px-4 py-3 text-lg font-bold"
                    />
                  </div>
                )}

                {(workUnitsPreset === "0" || workUnitsPreset === "0.5") && (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                    <label className="flex items-center gap-2 text-base font-bold text-[#1E293B]">
                      <input
                        type="checkbox"
                        checked={recordLeave}
                        onChange={(e) => setRecordLeave(e.target.checked)}
                        className="h-5 w-5 rounded"
                      />
                      Ghi nhận lý do nghỉ làm (để tính giữ/trừ lương, phụ cấp, chuyên cần)
                    </label>

                    {recordLeave && (
                      <div className="space-y-3 pt-1">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-bold text-[#5C6470]">
                              Loại nghỉ làm
                            </label>
                            <select
                              value={leaveType}
                              onChange={(e) => setLeaveType(e.target.value)}
                              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-base font-semibold"
                            >
                              {leavePolicies.map((lp) => (
                                <option key={lp.leave_type} value={lp.leave_type}>
                                  {lp.label}
                                </option>
                              ))}
                              <option value="tuy_chinh">Loại nghỉ tùy chỉnh khác...</option>
                            </select>
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-[#5C6470]">
                              Số ngày nghỉ
                            </label>
                            <select
                              value={leaveDays}
                              onChange={(e) => setLeaveDays(e.target.value)}
                              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-base font-semibold"
                            >
                              <option value="1">1 ngày</option>
                              <option value="0.5">Nửa ngày (0,5)</option>
                            </select>
                          </div>
                        </div>

                        {leaveType === "tuy_chinh" && (
                          <input
                            type="text"
                            placeholder="Nhập tên loại nghỉ tùy chỉnh..."
                            value={customLeaveName}
                            onChange={(e) => setCustomLeaveName(e.target.value)}
                            className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base"
                          />
                        )}

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                              Lương ngày nghỉ
                            </label>
                            <select
                              value={leaveSalaryImpact}
                              onChange={(e) => setLeaveSalaryImpact(e.target.value)}
                              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm font-semibold"
                            >
                              <option value="keep">Giữ nguyên lương</option>
                              <option value="deduct">Không tính lương (Trừ)</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                              Phụ cấp
                            </label>
                            <select
                              value={leaveAllowanceImpact}
                              onChange={(e) => setLeaveAllowanceImpact(e.target.value)}
                              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm font-semibold"
                            >
                              <option value="keep">Giữ nguyên</option>
                              <option value="deduct">Bị khấu trừ</option>
                            </select>
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                              Thưởng / Chuyên cần
                            </label>
                            <select
                              value={leaveBonusImpact}
                              onChange={(e) => setLeaveBonusImpact(e.target.value)}
                              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm font-semibold"
                            >
                              <option value="keep">Giữ nguyên</option>
                              <option value="deduct">Bị mất / Khấu trừ</option>
                            </select>
                          </div>
                        </div>

                        {leaveAllowanceImpact === "deduct" && (
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                              Tiền trừ phụ cấp cụ thể (để 0 nếu tự trừ theo tỷ lệ ngày chuẩn)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={leaveAllowanceDeduction}
                              onChange={(e) => setLeaveAllowanceDeduction(e.target.value)}
                              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                        )}
                        {leaveBonusImpact === "deduct" && (
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                              Tiền trừ thưởng thêm (nếu có)
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="1000"
                              value={leaveBonusDeduction}
                              onChange={(e) => setLeaveBonusDeduction(e.target.value)}
                              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm"
                            />
                          </div>
                        )}

                        <input
                          type="text"
                          placeholder="Ghi chú ngày nghỉ (ví dụ: Nghỉ có xin phép trước)..."
                          value={leaveNote}
                          onChange={(e) => setLeaveNote(e.target.value)}
                          className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2 text-sm"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                    Ghi chú công việc hôm nay (không bắt buộc)
                  </label>
                  <input
                    type="text"
                    value={attendanceNote}
                    onChange={(e) => setAttendanceNote(e.target.value)}
                    placeholder={
                      worker?.worker_type === "tho_xay"
                        ? "Ví dụ: Xây tường tầng 2 nhà anh Ba, làm thêm giờ..."
                        : "Ví dụ: Làm tăng ca 2 tiếng, đổi chuyền..."
                    }
                    className="w-full rounded-xl border border-[#D6CEC0] px-4 py-3 text-base"
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl bg-[#DCFCE7]/50 px-4 py-3 text-base font-bold text-[#166534]">
                  <span>Tiền công ngày dự kiến:</span>
                  <span className="text-xl tabular-nums">{formatVND(attendancePreviewTotal)}</span>
                </div>
              </>
            )}
          </div>
        )}

        {/* Step 2B: Product Work Section */}
        {(workMode === "product" || workMode === "combined") && (
          <div className="notebook-card p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#1E293B]">
                Ghi sản phẩm hoàn thành
              </h2>
              {products.length > 0 && (
                <button
                  type="button"
                  onClick={addProductRow}
                  className="flex items-center gap-1.5 rounded-xl bg-[#DCFCE7] px-3.5 py-2 text-sm font-bold text-[#166534] hover:bg-emerald-200"
                >
                  <Plus className="h-4 w-4" />
                  Thêm sản phẩm khác
                </button>
              )}
            </div>

            {products.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D6CEC0] bg-[#FAF7F0] p-6 text-center">
                <p className="text-base text-[#5C6470]">
                  Bạn chưa tạo sản phẩm hoặc hạng mục công việc nào.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("products")}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-bold text-white"
                >
                  <Plus className="h-4 w-4" />
                  Tạo danh sách sản phẩm
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {productRows.map((row, idx) => {
                  const selectedProd = products.find(
                    (p) => String(p.id) === String(row.product_id)
                  );
                  const lineTotal =
                    Number(row.quantity || 0) * Number(selectedProd?.unit_price || 0);
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#5C6470]">
                          Mục sản phẩm #{idx + 1}
                        </span>
                        {productRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeProductRow(idx)}
                            className="flex items-center gap-1 text-sm font-semibold text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                            Bỏ dòng
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                            Chọn sản phẩm / hạng mục
                          </label>
                          <select
                            value={row.product_id}
                            onChange={(e) => updateProductRow(idx, "product_id", e.target.value)}
                            className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-semibold"
                          >
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} — {formatVND(p.unit_price)}/{p.unit}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                            Số lượng ({selectedProd?.unit || "cái"})
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.quantity}
                            onChange={(e) => updateProductRow(idx, "quantity", e.target.value)}
                            className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) => updateProductRow(idx, "note", e.target.value)}
                          placeholder="Ghi chú sản phẩm (không bắt buộc)..."
                          className="flex-1 rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2 text-sm"
                        />
                        <div className="text-right text-base font-extrabold text-[#166534] tabular-nums">
                          Thành tiền: {formatVND(lineTotal)}
                        </div>
                      </div>
                    </div>
                  );
                })}

                <div className="flex items-center justify-between rounded-xl bg-sky-50 px-4 py-3 text-base font-bold text-sky-900">
                  <span>Tổng tiền công sản phẩm:</span>
                  <span className="text-xl tabular-nums">{formatVND(productPreviewTotal)}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 3: Optional Extras (Allowances, Bonuses, Advances, Deductions) */}
        <div className="notebook-card p-5 space-y-4">
          <div className="text-base font-extrabold text-[#1E293B]">
            Khoản phát sinh trong ngày (nếu có)
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAllowanceForm((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-bold ${
                showAllowanceForm || allowances.length > 0
                  ? "border-teal-600 bg-teal-50 text-teal-800"
                  : "border-[#D6CEC0] bg-[#FAF7F0] text-[#1E293B]"
              }`}
            >
              <Coins className="h-4 w-4" />+ Phụ cấp ({allowances.length})
            </button>
            <button
              type="button"
              onClick={() => setShowBonusForm((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-bold ${
                showBonusForm || bonuses.length > 0
                  ? "border-lime-600 bg-lime-50 text-lime-800"
                  : "border-[#D6CEC0] bg-[#FAF7F0] text-[#1E293B]"
              }`}
            >
              <Gift className="h-4 w-4" />+ Thưởng ({bonuses.length})
            </button>
            <button
              type="button"
              onClick={() => setShowAdvanceForm((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-bold ${
                showAdvanceForm || Number(advanceAmount) > 0
                  ? "border-amber-600 bg-amber-50 text-amber-800"
                  : "border-[#D6CEC0] bg-[#FAF7F0] text-[#1E293B]"
              }`}
            >
              <HandCoins className="h-4 w-4" />+ Tiền ứng trước
            </button>
            <button
              type="button"
              onClick={() => setShowDeductionForm((v) => !v)}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-bold ${
                showDeductionForm || deductions.length > 0
                  ? "border-red-600 bg-red-50 text-red-800"
                  : "border-[#D6CEC0] bg-[#FAF7F0] text-[#1E293B]"
              }`}
            >
              <MinusCircle className="h-4 w-4" />+ Khấu trừ ({deductions.length})
            </button>
          </div>

          {showAllowanceForm && (
            <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-3">
              <div className="font-bold text-teal-950">Thêm phụ cấp</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="Tên (vd: Tiền ăn, Xăng xe)"
                  value={alwName}
                  onChange={(e) => setAlwName(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Số tiền (VNĐ)"
                  value={alwAmount}
                  onChange={(e) => setAlwAmount(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={addAllowanceItem}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white"
                >
                  Thêm vào danh sách
                </button>
              </div>
              <label className="flex items-center gap-2 text-xs text-teal-900">
                <input
                  type="checkbox"
                  checked={alwAffectedByLeave}
                  onChange={(e) => setAlwAffectedByLeave(e.target.checked)}
                />
                Bị trừ theo tỷ lệ nếu nghỉ làm
              </label>
              {allowances.map((a, i) => (
                <div key={i} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm">
                  <span>
                    {a.name}: <strong>{formatVND(a.amount)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setAllowances((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-red-600"
                  >
                    Xóa
                  </button>
                </div>
              ))}
            </div>
          )}

          {showBonusForm && (
            <div className="rounded-2xl border border-lime-200 bg-lime-50/50 p-4 space-y-3">
              <div className="font-bold text-lime-950">Thêm khoản thưởng</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="Tên (vd: Thưởng năng suất)"
                  value={bonName}
                  onChange={(e) => setBonName(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Số tiền (VNĐ)"
                  value={bonAmount}
                  onChange={(e) => setBonAmount(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={addBonusItem}
                  className="rounded-xl bg-lime-700 px-4 py-2 text-sm font-bold text-white"
                >
                  Thêm vào danh sách
                </button>
              </div>
              {bonuses.map((b, i) => (
                <div key={i} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm">
                  <span>
                    {b.name}: <strong>{formatVND(b.amount)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setBonuses((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-red-600"
                  >
                    Xóa
                  </button>
                </div>
              ))}
            </div>
          )}

          {showAdvanceForm && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-2">
              <div className="font-bold text-amber-950">Ghi tiền ứng trước hôm nay</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Số tiền đã ứng (VNĐ)"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
                />
                <input
                  type="text"
                  placeholder="Ghi chú (vd: Ứng tiền mặt cuối tuần)"
                  value={advanceNote}
                  onChange={(e) => setAdvanceNote(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
          )}

          {showDeductionForm && (
            <div className="rounded-2xl border border-red-200 bg-red-50/50 p-4 space-y-3">
              <div className="font-bold text-red-950">Thêm khoản khấu trừ</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  placeholder="Tên khoản trừ (vd: BHXH, Tiền đồ)"
                  value={dedName}
                  onChange={(e) => setDedName(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  step="1000"
                  placeholder="Số tiền trừ (VNĐ)"
                  value={dedAmount}
                  onChange={(e) => setDedAmount(e.target.value)}
                  className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm font-bold"
                />
                <button
                  type="button"
                  onClick={addDeductionItem}
                  className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white"
                >
                  Thêm vào danh sách
                </button>
              </div>
              {deductions.map((d, i) => (
                <div key={i} className="flex items-center justify-between rounded-xl bg-white px-3 py-2 text-sm">
                  <span>
                    {d.name}: <strong>{formatVND(d.amount)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setDeductions((prev) => prev.filter((_, idx) => idx !== i))}
                    className="text-red-600"
                  >
                    Xóa
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Save Button */}
        <button
          type="submit"
          id="btn-save-daily-batch"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#166534] px-6 py-4 text-xl font-extrabold text-white shadow-lg transition hover:bg-[#14532D] disabled:opacity-60"
        >
          {saving ? (
            "Đang lưu vào sổ..."
          ) : (
            <>
              <CheckCircle2 className="h-6 w-6" />
              Lưu bản ghi vào sổ
            </>
          )}
        </button>
      </form>
    </div>
  );
}
