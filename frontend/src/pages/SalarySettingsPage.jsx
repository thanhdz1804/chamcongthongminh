import { useEffect, useState, useCallback } from "react";
import { Save, Copy, Plus, Trash2, ShieldCheck, CalendarCog } from "lucide-react";
import { api } from "../api/client";
import { formatVND, ATTENDANCE_RULE_LABELS } from "../utils/format";

export default function SalarySettingsPage({ worker, notify, onDataChanged }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [monthlySalary, setMonthlySalary] = useState("0");
  const [standardDays, setStandardDays] = useState("");
  const [autoStandardDays, setAutoStandardDays] = useState(true);
  const [sundayMultiplier, setSundayMultiplier] = useState("2");
  const [holidayDatesJson, setHolidayDatesJson] = useState("");
  const [calendarInfo, setCalendarInfo] = useState(null);
  const [customHolidayDate, setCustomHolidayDate] = useState("");
  const [customHolidayName, setCustomHolidayName] = useState("");
  const [dailyWage, setDailyWage] = useState("0");
  const [senFixed, setSenFixed] = useState("0");
  const [senYears, setSenYears] = useState("0");
  const [senPerYear, setSenPerYear] = useState("0");
  const [attBonus, setAttBonus] = useState("0");
  const [attRule, setAttRule] = useState("no_leave");
  const [attMaxLeave, setAttMaxLeave] = useState("0");
  const [attMinWork, setAttMinWork] = useState("0");
  const [attCustomNote, setAttCustomNote] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const [savedHistory, setSavedHistory] = useState([]);
  const [leavePolicies, setLeavePolicies] = useState([]);
  const [newLeaveLabel, setNewLeaveLabel] = useState("");
  const [newLeaveSalary, setNewLeaveSalary] = useState("deduct");
  const [newLeaveAllowance, setNewLeaveAllowance] = useState("keep");
  const [newLeaveBonus, setNewLeaveBonus] = useState("deduct");

  // Monthly extra items (Phụ cấp khác, Thưởng, Khấu trừ)
  const [monthAllowances, setMonthAllowances] = useState([]);
  const [monthBonuses, setMonthBonuses] = useState([]);
  const [monthDeductions, setMonthDeductions] = useState([]);
  const [extraType, setExtraType] = useState("allowance");
  const [extraName, setExtraName] = useState("");
  const [extraAmount, setExtraAmount] = useState("");
  const [extraAffectedByLeave, setExtraAffectedByLeave] = useState(true);

  const loadMonthData = useCallback(async () => {
    if (!worker?.id) return;
    try {
      const [setting, history, policies, alws, bons, deds] = await Promise.all([
        api.getSalarySetting(year, month, worker.id),
        api.listSalarySettings(worker.id),
        api.listLeavePolicies(worker.id),
        api.getHistory({ worker_id: worker.id, year, month, record_type: "allowance" }),
        api.getHistory({ worker_id: worker.id, year, month, record_type: "bonus" }),
        api.getHistory({ worker_id: worker.id, year, month, record_type: "deduction" }),
      ]);
      setSavedHistory(history);
      setLeavePolicies(policies);
      setMonthAllowances(alws);
      setMonthBonuses(bons);
      setMonthDeductions(deds);

      const hJson = setting?.holiday_dates_json || "";
      const cal = await api.getCalendarInfo(year, month, worker.id, hJson || undefined);
      setCalendarInfo(cal);

      if (setting) {
        const isAuto = setting.auto_standard_days !== false;
        setAutoStandardDays(isAuto);
        setHolidayDatesJson(hJson);
        setSundayMultiplier(String(setting.sunday_multiplier ?? 2));
        setMonthlySalary(String(setting.monthly_base_salary ?? 0));
        setStandardDays(
          isAuto
            ? String(cal.recommended_standard_work_days)
            : setting.standard_work_days
            ? String(setting.standard_work_days)
            : String(cal.recommended_standard_work_days)
        );
        setDailyWage(String(setting.daily_wage ?? 0));
        setSenFixed(String(setting.seniority_fixed_allowance ?? 0));
        setSenYears(String(setting.seniority_years ?? 0));
        setSenPerYear(String(setting.seniority_per_year_amount ?? 0));
        setAttBonus(String(setting.attendance_bonus_amount ?? 0));
        setAttRule(setting.attendance_rule_type || "no_leave");
        setAttMaxLeave(String(setting.attendance_max_leave_days ?? 0));
        setAttMinWork(String(setting.attendance_min_work_days ?? 0));
        setAttCustomNote(setting.attendance_custom_note || "");
        setNote(setting.note || "");
      } else {
        setAutoStandardDays(true);
        setHolidayDatesJson("");
        setSundayMultiplier("2");
        setMonthlySalary("0");
        setStandardDays(String(cal.recommended_standard_work_days));
        setDailyWage("0");
        setSenFixed("0");
        setSenYears("0");
        setSenPerYear("0");
        setAttBonus("0");
        setAttRule("no_leave");
        setAttMaxLeave("0");
        setAttMinWork("0");
        setAttCustomNote("");
        setNote("");
      }
    } catch (err) {
      notify(err.message, "error");
    }
  }, [worker?.id, year, month, notify]);

  async function refreshCalendarWithHolidays(nextJsonStr, keepAuto = autoStandardDays) {
    setHolidayDatesJson(nextJsonStr);
    try {
      const cal = await api.getCalendarInfo(year, month, worker.id, nextJsonStr || undefined);
      setCalendarInfo(cal);
      if (keepAuto) {
        setStandardDays(String(cal.recommended_standard_work_days));
      }
    } catch (err) {
      notify(err.message, "error");
    }
  }

  function handleAddCustomHoliday() {
    if (!customHolidayDate) {
      notify("Vui lòng chọn ngày lễ / nghỉ bù muốn thêm.", "error");
      return;
    }
    const [hy, hm] = customHolidayDate.split("-").map(Number);
    if (hy !== year || hm !== month) {
      notify(`Ngày được chọn phải nằm trong tháng ${month}/${year}.`, "error");
      return;
    }
    let parsed = { add: [], remove: [] };
    try {
      if (holidayDatesJson) {
        const cur = JSON.parse(holidayDatesJson);
        if (!Array.isArray(cur)) parsed = { add: cur.add || [], remove: cur.remove || [] };
      }
    } catch {
      parsed = { add: [], remove: [] };
    }
    parsed.remove = (parsed.remove || []).filter((d) => d !== customHolidayDate);
    parsed.add = [
      ...(parsed.add || []).filter((it) => (typeof it === "string" ? it : it.date) !== customHolidayDate),
      { date: customHolidayDate, name: customHolidayName.trim() || "Ngày lễ / Nghỉ bù" },
    ];
    setCustomHolidayDate("");
    setCustomHolidayName("");
    setAutoStandardDays(true);
    refreshCalendarWithHolidays(JSON.stringify(parsed), true);
  }

  function handleRemoveHolidayDate(isoDate) {
    let parsed = { add: [], remove: [] };
    try {
      if (holidayDatesJson) {
        const cur = JSON.parse(holidayDatesJson);
        if (!Array.isArray(cur)) parsed = { add: cur.add || [], remove: cur.remove || [] };
      }
    } catch {
      parsed = { add: [], remove: [] };
    }
    const wasCustomAdded = (parsed.add || []).some(
      (it) => (typeof it === "string" ? it : it.date) === isoDate
    );
    if (wasCustomAdded) {
      parsed.add = (parsed.add || []).filter(
        (it) => (typeof it === "string" ? it : it.date) !== isoDate
      );
    } else {
      parsed.remove = Array.from(new Set([...(parsed.remove || []), isoDate]));
    }
    setAutoStandardDays(true);
    refreshCalendarWithHolidays(JSON.stringify(parsed), true);
  }

  async function handleAddMonthExtra(e) {
    e.preventDefault();
    if (!extraName.trim() || !extraAmount || Number(extraAmount) <= 0) {
      notify("Vui lòng nhập tên khoản và số tiền hợp lệ.", "error");
      return;
    }
    const targetDate = `${year}-${String(month).padStart(2, "0")}-01`;
    try {
      await api.createDailyBatch({
        worker_id: worker.id,
        entry_date: targetDate,
        work_mode: "daily",
        allowances:
          extraType === "allowance"
            ? [
                {
                  name: extraName.trim(),
                  category: "khac",
                  amount: Number(extraAmount),
                  affected_by_leave: extraAffectedByLeave,
                },
              ]
            : [],
        bonuses:
          extraType === "bonus"
            ? [
                {
                  name: extraName.trim(),
                  category: "khac",
                  amount: Number(extraAmount),
                  affected_by_leave: false,
                },
              ]
            : [],
        deductions:
          extraType === "deduction"
            ? [
                {
                  name: extraName.trim(),
                  category: "khac",
                  amount: Number(extraAmount),
                },
              ]
            : [],
      });
      setExtraName("");
      setExtraAmount("");
      notify(`Đã thêm khoản vào tháng ${month}/${year}!`);
      loadMonthData();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleDeleteMonthExtra(item) {
    try {
      if (item.record_type === "allowance") await api.deleteAllowance(item.id);
      else if (item.record_type === "bonus") await api.deleteBonus(item.id);
      else if (item.record_type === "deduction") await api.deleteDeduction(item.id);
      notify("Đã xóa khoản và tính lại tổng tháng.");
      loadMonthData();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  useEffect(() => {
    loadMonthData();
  }, [loadMonthData]);

  async function handleCopyFromPreviousMonth() {
    const prevMonth = month === 1 ? 12 : month - 1;
    const prevYear = month === 1 ? year - 1 : year;
    try {
      const prev = await api.getSalarySetting(prevYear, prevMonth, worker.id);
      if (!prev) {
        notify(`Tháng ${prevMonth}/${prevYear} chưa có cài đặt để sao chép.`, "error");
        return;
      }
      setMonthlySalary(String(prev.monthly_base_salary ?? 0));
      setSundayMultiplier(String(prev.sunday_multiplier ?? 2));
      if (calendarInfo) {
        setAutoStandardDays(true);
        setStandardDays(String(calendarInfo.recommended_standard_work_days));
      } else {
        setStandardDays(prev.standard_work_days ? String(prev.standard_work_days) : "");
      }
      setDailyWage(String(prev.daily_wage ?? 0));
      setSenFixed(String(prev.seniority_fixed_allowance ?? 0));
      setSenYears(String(prev.seniority_years ?? 0));
      setSenPerYear(String(prev.seniority_per_year_amount ?? 0));
      setAttBonus(String(prev.attendance_bonus_amount ?? 0));
      setAttRule(prev.attendance_rule_type || "no_leave");
      setAttMaxLeave(String(prev.attendance_max_leave_days ?? 0));
      setAttMinWork(String(prev.attendance_min_work_days ?? 0));
      setAttCustomNote(prev.attendance_custom_note || "");
      notify(
        `Đã điền theo mẫu tháng ${prevMonth}/${prevYear} và tự tính công chuẩn tháng ${month}/${year} (${calendarInfo?.recommended_standard_work_days ?? ""} ngày). Bấm Lưu để áp dụng!`
      );
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleSaveSetting(e) {
    e.preventDefault();
    if (worker?.worker_type === "cong_nhan" && (!standardDays || Number(standardDays) <= 0)) {
      notify(
        `Vui lòng nhập số ngày công tiêu chuẩn riêng cho tháng ${month}/${year}.`,
        "error"
      );
      return;
    }
    setSaving(true);
    try {
      await api.upsertSalarySetting({
        worker_id: worker.id,
        year,
        month,
        worker_type_snapshot: worker.worker_type,
        monthly_base_salary: Number(monthlySalary || 0),
        standard_work_days: standardDays ? Number(standardDays) : null,
        auto_standard_days: autoStandardDays,
        sunday_multiplier: Number(sundayMultiplier || 2),
        holiday_dates_json: holidayDatesJson || null,
        daily_wage: Number(dailyWage || 0),
        seniority_fixed_allowance: Number(senFixed || 0),
        seniority_years: Number(senYears || 0),
        seniority_per_year_amount: Number(senPerYear || 0),
        attendance_bonus_amount: Number(attBonus || 0),
        attendance_rule_type: attRule,
        attendance_max_leave_days: Number(attMaxLeave || 0),
        attendance_min_work_days: Number(attMinWork || 0),
        attendance_custom_note: attCustomNote || null,
        note: note || null,
      });
      notify(`Đã lưu cài đặt lương cho tháng ${month}/${year}!`);
      loadMonthData();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdatePolicy(policyId, patch) {
    try {
      await api.updateLeavePolicy(policyId, patch);
      notify("Đã cập nhật quy tắc nghỉ làm!");
      const policies = await api.listLeavePolicies(worker.id);
      setLeavePolicies(policies);
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleAddCustomLeave(e) {
    e.preventDefault();
    if (!newLeaveLabel.trim()) {
      notify("Vui lòng nhập tên loại nghỉ tùy chỉnh.", "error");
      return;
    }
    try {
      const slug = `custom_${Date.now()}`;
      await api.createLeavePolicy({
        worker_id: worker.id,
        leave_type: slug,
        label: newLeaveLabel.trim(),
        salary_impact: newLeaveSalary,
        allowance_impact: newLeaveAllowance,
        bonus_impact: newLeaveBonus,
        counts_as_absence_for_attendance: newLeaveSalary === "deduct",
      });
      setNewLeaveLabel("");
      notify("Đã thêm loại nghỉ tùy chỉnh mới!");
      const policies = await api.listLeavePolicies(worker.id);
      setLeavePolicies(policies);
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleDeletePolicy(policyId) {
    try {
      await api.deleteLeavePolicy(policyId);
      notify("Đã xóa loại nghỉ tùy chỉnh.");
      const policies = await api.listLeavePolicies(worker.id);
      setLeavePolicies(policies);
    } catch (err) {
      notify(err.message, "error");
    }
  }

  const computedDailyRate =
    worker?.worker_type === "cong_nhan"
      ? Number(standardDays) > 0
        ? Number(monthlySalary || 0) / Number(standardDays)
        : 0
      : Number(dailyWage || 0);

  const totalSeniority =
    Number(senFixed || 0) + Number(senYears || 0) * Number(senPerYear || 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
            Cài đặt lương &amp; phụ cấp
          </h1>
          <p className="mt-1 text-base text-[#5C6470]">
            Thiết lập riêng theo từng tháng để bảo toàn chính xác dữ liệu lịch sử.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleCopyFromPreviousMonth}
            className="flex items-center gap-1.5 rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-sm font-bold text-[#1E293B] hover:bg-[#FAF7F0]"
          >
            <Copy className="h-4 w-4" />
            Lấy mẫu tháng trước
          </button>
        </div>
      </div>

      {/* Main Salary Setting Form */}
      <form onSubmit={handleSaveSetting} className="notebook-card p-5 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DDD0] pb-3">
          <div className="flex items-center gap-2 text-lg font-extrabold text-[#1E293B]">
            <CalendarCog className="h-5 w-5 text-[#166534]" />
            Cấu hình tháng {month}/{year} — Chế độ:{" "}
            <span className="text-[#166534]">
              {worker?.worker_type === "cong_nhan" ? "Công nhân" : "Thợ xây"}
            </span>
          </div>
          <div className="rounded-xl bg-[#DCFCE7] px-3.5 py-1.5 text-sm font-bold text-[#166534] tabular-nums">
            Đơn giá 1 công: {formatVND(computedDailyRate)}
          </div>
        </div>

        {worker?.worker_type === "cong_nhan" ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-bold text-[#5C6470]">
                  Lương cơ bản tháng {month}/{year} (VNĐ)
                </label>
                <input
                  type="number"
                  min="0"
                  step="10000"
                  value={monthlySalary}
                  onChange={(e) => setMonthlySalary(e.target.value)}
                  className="w-full rounded-xl border border-[#D6CEC0] px-4 py-3 text-lg font-bold"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label className="block text-sm font-bold text-[#5C6470]">
                    Số ngày công chuẩn tháng {month}/{year} *
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-bold text-[#166534]">
                    <input
                      type="checkbox"
                      checked={autoStandardDays}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setAutoStandardDays(checked);
                        if (checked && calendarInfo) {
                          setStandardDays(String(calendarInfo.recommended_standard_work_days));
                        }
                      }}
                      className="h-4 w-4 rounded"
                    />
                    Tự tính trừ CN &amp; Lễ
                  </label>
                </div>
                <input
                  type="number"
                  min="1"
                  max="31"
                  step="0.5"
                  value={standardDays}
                  onChange={(e) => {
                    setStandardDays(e.target.value);
                    setAutoStandardDays(false);
                  }}
                  placeholder="Ví dụ: 24, 25, 26 hoặc 27"
                  required
                  className="w-full rounded-xl border border-[#D6CEC0] px-4 py-3 text-lg font-bold"
                />
                <p className="mt-1 text-xs text-[#5C6470]">
                  {autoStandardDays && calendarInfo
                    ? `Tự động: ${calendarInfo.days_in_month} ngày − ${calendarInfo.sunday_count} Chủ nhật − ${calendarInfo.non_sunday_holiday_count} ngày lễ = ${calendarInfo.recommended_standard_work_days} ngày.`
                    : "Đang nhập thủ công cho riêng tháng này."}
                </p>
              </div>
            </div>

            {/* Lịch Chủ nhật & Ngày lễ của tháng */}
            {calendarInfo && (
              <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#1E293B]">
                    Lịch trừ Chủ nhật &amp; Ngày lễ tháng {month}/{year}
                  </span>
                  <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-[#166534] border border-[#E5DDD0]">
                    Công chuẩn đề xuất: {calendarInfo.recommended_standard_work_days} ngày
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded-xl bg-white p-3 border border-[#E5DDD0]">
                    <div className="font-bold text-[#1E293B]">
                      Chủ nhật ({calendarInfo.sunday_count} ngày):
                    </div>
                    <div className="mt-1 text-[#5C6470]">
                      {calendarInfo.sundays
                        .map((d) => {
                          const [yy, mm, dd] = d.split("-");
                          return `${dd}/${mm}`;
                        })
                        .join(", ")}
                    </div>
                  </div>

                  <div className="rounded-xl bg-white p-3 border border-[#E5DDD0]">
                    <div className="font-bold text-[#1E293B]">
                      Ngày lễ trong tháng ({calendarInfo.holidays.length} ngày):
                    </div>
                    {calendarInfo.holidays.length === 0 ? (
                      <div className="mt-1 text-[#5C6470]">Không có ngày lễ nào trong tháng này.</div>
                    ) : (
                      <ul className="mt-1 space-y-1">
                        {calendarInfo.holidays.map((h) => {
                          const [yy, mm, dd] = h.date.split("-");
                          return (
                            <li key={h.date} className="flex items-center justify-between gap-2">
                              <span className="text-[#1E293B]">
                                <strong>
                                  {dd}/{mm}
                                </strong>
                                : {h.name}
                                {h.is_sunday ? " (trùng Chủ nhật)" : ""}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveHolidayDate(h.date)}
                                className="text-red-600 hover:underline shrink-0"
                              >
                                Bỏ
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="date"
                    value={customHolidayDate}
                    onChange={(e) => setCustomHolidayDate(e.target.value)}
                    className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={customHolidayName}
                    onChange={(e) => setCustomHolidayName(e.target.value)}
                    placeholder="Tên ngày lễ / nghỉ bù (vd: Nghỉ bù Giỗ Tổ)"
                    className="flex-1 min-w-[180px] rounded-xl border border-[#D6CEC0] bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomHoliday}
                    className="rounded-xl border border-[#166534] bg-white px-3 py-1.5 text-xs font-bold text-[#166534] hover:bg-[#DCFCE7]"
                  >
                    + Thêm ngày lễ / nghỉ bù
                  </button>
                </div>
              </div>
            )}

            {/* Seniority Allowances */}
            <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-base font-extrabold text-[#1E293B]">
                  Phụ cấp thâm niên tháng {month}/{year}
                </span>
                <span className="text-sm font-bold text-[#166534] tabular-nums">
                  Tổng thâm niên: {formatVND(totalSeniority)}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Thâm niên cố định/tháng (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={senFixed}
                    onChange={(e) => setSenFixed(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Số năm làm việc
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={senYears}
                    onChange={(e) => setSenYears(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Mức tăng mỗi năm (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={senPerYear}
                    onChange={(e) => setSenPerYear(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Attendance Bonus Rules */}
            <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-4 space-y-3">
              <div className="text-base font-extrabold text-[#1E293B]">
                Cấu hình tiền chuyên cần tháng {month}/{year}
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Mức thưởng chuyên cần (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="10000"
                    value={attBonus}
                    onChange={(e) => setAttBonus(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Điều kiện để được hưởng
                  </label>
                  <select
                    value={attRule}
                    onChange={(e) => setAttRule(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-base font-semibold"
                  >
                    {Object.entries(ATTENDANCE_RULE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(attRule === "max_leave_days" || attRule === "custom") && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                      Số ngày nghỉ tối đa cho phép
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      value={attMaxLeave}
                      onChange={(e) => setAttMaxLeave(e.target.value)}
                      className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2 text-base font-bold"
                    />
                  </div>
                  {attRule === "custom" && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                        Số ngày công tối thiểu phải đạt
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={attMinWork}
                        onChange={(e) => setAttMinWork(e.target.value)}
                        className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2 text-base font-bold"
                      />
                    </div>
                  )}
                </div>
              )}

              {attRule === "custom" && (
                <input
                  type="text"
                  value={attCustomNote}
                  onChange={(e) => setAttCustomNote(e.target.value)}
                  placeholder="Ghi chú điều kiện chuyên cần riêng..."
                  className="w-full rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2 text-sm"
                />
              )}
            </div>
          </>
        ) : (
          <div>
            <label className="mb-1 block text-sm font-bold text-[#5C6470]">
              Tiền công một ngày của Thợ xây (VNĐ)
            </label>
            <input
              type="number"
              min="0"
              step="10000"
              value={dailyWage}
              onChange={(e) => setDailyWage(e.target.value)}
              className="w-full rounded-xl border border-[#D6CEC0] px-4 py-3 text-xl font-bold"
            />
            <div className="mt-2 grid grid-cols-3 gap-2 text-center text-sm">
              <div className="rounded-xl bg-[#FAF7F0] p-2">
                0,5 công = <strong>{formatVND(Number(dailyWage || 0) * 0.5)}</strong>
              </div>
              <div className="rounded-xl bg-[#DCFCE7] p-2 text-[#166534]">
                1 công = <strong>{formatVND(Number(dailyWage || 0))}</strong>
              </div>
              <div className="rounded-xl bg-[#FAF7F0] p-2">
                1 công Chủ nhật (×{sundayMultiplier || 2}) ={" "}
                <strong>{formatVND(Number(dailyWage || 0) * Number(sundayMultiplier || 2))}</strong>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
              Hệ số lương khi làm Chủ nhật (mặc định x2)
            </label>
            <input
              type="number"
              min="1"
              max="5"
              step="0.5"
              value={sundayMultiplier}
              onChange={(e) => setSundayMultiplier(e.target.value)}
              className="w-full rounded-xl border border-[#D6CEC0] px-4 py-2.5 text-base font-bold"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
              Ghi chú mức lương tháng {month}/{year}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: Tăng lương cơ bản từ tháng này..."
              className="w-full rounded-xl border border-[#D6CEC0] px-4 py-2.5 text-base"
            />
          </div>
        </div>

        <button
          type="submit"
          id="btn-save-salary-setting"
          disabled={saving}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#166534] px-6 py-3.5 text-lg font-extrabold text-white hover:bg-[#14532D] disabled:opacity-60"
        >
          <Save className="h-5 w-5" />
          {saving ? "Đang lưu..." : `Lưu cài đặt tháng ${month}/${year}`}
        </button>
      </form>

      {/* Monthly Allowances, Bonuses & Deductions */}
      <div className="notebook-card p-5 space-y-4">
        <div className="text-lg font-extrabold text-[#1E293B]">
          Phụ cấp khác, Thưởng &amp; Khấu trừ trong tháng {month}/{year}
        </div>
        <form onSubmit={handleAddMonthExtra} className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <select
            value={extraType}
            onChange={(e) => setExtraType(e.target.value)}
            className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-sm font-bold"
          >
            <option value="allowance">Phụ cấp khác</option>
            <option value="bonus">Khoản thưởng</option>
            <option value="deduction">Khoản khấu trừ</option>
          </select>
          <input
            type="text"
            value={extraName}
            onChange={(e) => setExtraName(e.target.value)}
            placeholder="Tên khoản (vd: Tiền trọ, BHXH...)"
            className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-sm"
          />
          <input
            type="number"
            min="0"
            step="1000"
            value={extraAmount}
            onChange={(e) => setExtraAmount(e.target.value)}
            placeholder="Số tiền (VNĐ)"
            className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-sm font-bold"
          />
          <button
            type="submit"
            className="flex items-center justify-center gap-1.5 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#14532D]"
          >
            <Plus className="h-4 w-4" />
            Thêm khoản
          </button>
        </form>

        {extraType === "allowance" && (
          <label className="flex items-center gap-2 text-xs font-medium text-[#5C6470]">
            <input
              type="checkbox"
              checked={extraAffectedByLeave}
              onChange={(e) => setExtraAffectedByLeave(e.target.checked)}
            />
            Khoản phụ cấp này có thể bị khấu trừ theo tỷ lệ ngày nghỉ nếu chọn loại nghỉ trừ phụ cấp
          </label>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-3.5 space-y-2">
            <div className="text-sm font-extrabold text-teal-800">
              Phụ cấp khác ({monthAllowances.length})
            </div>
            {monthAllowances.length === 0 ? (
              <div className="text-xs text-[#5C6470]">Chưa có khoản nào</div>
            ) : (
              monthAllowances.map((it) => (
                <div key={it.id} className="flex items-center justify-between rounded-xl bg-white px-2.5 py-2 text-xs">
                  <div>
                    <div className="font-bold text-[#1E293B]">{it.title.replace("Phụ cấp: ", "")}</div>
                    <div className="font-semibold text-teal-700">{formatVND(it.amount)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteMonthExtra(it)}
                    className="text-red-600 hover:underline"
                  >
                    Xóa
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-3.5 space-y-2">
            <div className="text-sm font-extrabold text-lime-800">
              Các khoản thưởng ({monthBonuses.length})
            </div>
            {monthBonuses.length === 0 ? (
              <div className="text-xs text-[#5C6470]">Chưa có khoản nào</div>
            ) : (
              monthBonuses.map((it) => (
                <div key={it.id} className="flex items-center justify-between rounded-xl bg-white px-2.5 py-2 text-xs">
                  <div>
                    <div className="font-bold text-[#1E293B]">{it.title.replace("Thưởng: ", "")}</div>
                    <div className="font-semibold text-lime-700">{formatVND(it.amount)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteMonthExtra(it)}
                    className="text-red-600 hover:underline"
                  >
                    Xóa
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-3.5 space-y-2">
            <div className="text-sm font-extrabold text-red-800">
              Các khoản khấu trừ ({monthDeductions.length})
            </div>
            {monthDeductions.length === 0 ? (
              <div className="text-xs text-[#5C6470]">Chưa có khoản nào</div>
            ) : (
              monthDeductions.map((it) => (
                <div key={it.id} className="flex items-center justify-between rounded-xl bg-white px-2.5 py-2 text-xs">
                  <div>
                    <div className="font-bold text-[#1E293B]">{it.title.replace("Khấu trừ: ", "")}</div>
                    <div className="font-semibold text-red-700">-{formatVND(it.amount)}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteMonthExtra(it)}
                    className="text-red-600 hover:underline"
                  >
                    Xóa
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Leave Policy Config (Giữ nguyên / Khấu trừ khi nghỉ) */}
      <div className="notebook-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-lg font-extrabold text-[#1E293B]">
          <ShieldCheck className="h-5 w-5 text-[#166534]" />
          Quy tắc giữ nguyên hay khấu trừ khi nghỉ làm
        </div>
        <p className="text-sm text-[#5C6470]">
          Thiết lập từng loại nghỉ xem lương ngày, phụ cấp và thưởng chuyên cần được giữ nguyên hay khấu trừ.
        </p>

        <div className="space-y-3">
          {leavePolicies.map((lp) => (
            <div
              key={lp.id}
              className="rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-base font-extrabold text-[#1E293B]">{lp.label}</div>
                {lp.is_custom && (
                  <button
                    type="button"
                    onClick={() => handleDeletePolicy(lp.id)}
                    className="flex items-center gap-1 text-xs font-bold text-red-700 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa loại nghỉ
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Lương ngày
                  </label>
                  <select
                    value={lp.salary_impact}
                    onChange={(e) => handleUpdatePolicy(lp.id, { salary_impact: e.target.value })}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-2.5 py-2 text-sm font-semibold"
                  >
                    <option value="keep">Giữ nguyên</option>
                    <option value="deduct">Khấu trừ</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Phụ cấp
                  </label>
                  <select
                    value={lp.allowance_impact}
                    onChange={(e) => handleUpdatePolicy(lp.id, { allowance_impact: e.target.value })}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-2.5 py-2 text-sm font-semibold"
                  >
                    <option value="keep">Giữ nguyên</option>
                    <option value="deduct">Khấu trừ</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Thưởng / Chuyên cần
                  </label>
                  <select
                    value={lp.bonus_impact}
                    onChange={(e) => handleUpdatePolicy(lp.id, { bonus_impact: e.target.value })}
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-2.5 py-2 text-sm font-semibold"
                  >
                    <option value="keep">Giữ nguyên</option>
                    <option value="deduct">Khấu trừ</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C6470]">
                    Tính vào ngày vắng
                  </label>
                  <select
                    value={lp.counts_as_absence_for_attendance ? "yes" : "no"}
                    onChange={(e) =>
                      handleUpdatePolicy(lp.id, {
                        counts_as_absence_for_attendance: e.target.value === "yes",
                      })
                    }
                    className="w-full rounded-xl border border-[#D6CEC0] bg-white px-2.5 py-2 text-sm font-semibold"
                  >
                    <option value="yes">Có tính nghỉ</option>
                    <option value="no">Không tính nghỉ</option>
                  </select>
                </div>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={handleAddCustomLeave} className="rounded-2xl border border-dashed border-[#C8BDA9] p-4 space-y-3">
          <div className="text-sm font-bold text-[#1E293B]">+ Thêm loại nghỉ tùy chỉnh</div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={newLeaveLabel}
              onChange={(e) => setNewLeaveLabel(e.target.value)}
              placeholder="Tên loại nghỉ (vd: Nghỉ cưới)"
              className="rounded-xl border border-[#D6CEC0] px-3 py-2 text-sm"
            />
            <select
              value={newLeaveSalary}
              onChange={(e) => setNewLeaveSalary(e.target.value)}
              className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm"
            >
              <option value="keep">Lương: Giữ nguyên</option>
              <option value="deduct">Lương: Khấu trừ</option>
            </select>
            <select
              value={newLeaveAllowance}
              onChange={(e) => setNewLeaveAllowance(e.target.value)}
              className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2 text-sm"
            >
              <option value="keep">Phụ cấp: Giữ nguyên</option>
              <option value="deduct">Phụ cấp: Khấu trừ</option>
            </select>
            <button
              type="submit"
              className="flex items-center justify-center gap-1 rounded-xl bg-[#166534] px-4 py-2 text-sm font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Thêm
            </button>
          </div>
        </form>
      </div>

      {/* History of monthly salary configs */}
      {savedHistory.length > 0 && (
        <div className="notebook-card p-5 space-y-3">
          <h3 className="text-base font-extrabold text-[#1E293B]">
            Các tháng đã thiết lập lương (Lịch sử)
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DDD0] text-[#5C6470]">
                  <th className="py-2 pr-3">Tháng/Năm</th>
                  <th className="py-2 pr-3">Loại</th>
                  <th className="py-2 pr-3">Lương cơ bản / Ngày</th>
                  <th className="py-2 pr-3">Ngày chuẩn</th>
                  <th className="py-2">Đơn giá 1 công</th>
                </tr>
              </thead>
              <tbody>
                {savedHistory.map((item) => (
                  <tr key={item.id} className="border-b border-[#F3EDE1]">
                    <td className="py-2.5 pr-3 font-bold">
                      {String(item.month).padStart(2, "0")}/{item.year}
                    </td>
                    <td className="py-2.5 pr-3">
                      {item.worker_type_snapshot === "cong_nhan" ? "Công nhân" : "Thợ xây"}
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">
                      {item.worker_type_snapshot === "cong_nhan"
                        ? formatVND(item.monthly_base_salary)
                        : formatVND(item.daily_wage)}
                    </td>
                    <td className="py-2.5 pr-3">
                      {item.standard_work_days ? `${item.standard_work_days} ngày` : "—"}
                    </td>
                    <td className="py-2.5 font-bold text-[#166534] tabular-nums">
                      {formatVND(item.computed_daily_rate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
