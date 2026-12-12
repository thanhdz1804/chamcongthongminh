import { useEffect, useState } from "react";
import { Factory, HardHat, CheckCircle2, Calculator } from "lucide-react";
import { api } from "../api/client";
import { formatVND } from "../utils/format";

export default function OnboardingModal({ worker, onComplete, notify }) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const [name, setName] = useState(worker?.name || "Sổ của tôi");
  const [workerType, setWorkerType] = useState("cong_nhan");
  const [workMode, setWorkMode] = useState("daily");
  const [monthlySalary, setMonthlySalary] = useState("8100000");
  const [standardDays, setStandardDays] = useState("27");
  const [autoStandardDays, setAutoStandardDays] = useState(true);
  const [calendarInfo, setCalendarInfo] = useState(null);
  const [dailyWage, setDailyWage] = useState("450000");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .getCalendarInfo(currentYear, currentMonth, worker?.id)
      .then((info) => {
        if (!active) return;
        setCalendarInfo(info);
        setStandardDays(String(info.recommended_standard_work_days));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentYear, currentMonth, worker?.id]);

  const previewDailyRate =
    workerType === "cong_nhan"
      ? Number(standardDays) > 0
        ? Number(monthlySalary || 0) / Number(standardDays)
        : 0
      : Number(dailyWage || 0);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) {
      notify("Vui lòng nhập tên sổ ghi công.", "error");
      return;
    }
    if (workerType === "cong_nhan" && workMode !== "product") {
      if (!standardDays || Number(standardDays) <= 0 || Number(standardDays) > 31) {
        notify("Vui lòng nhập số ngày công tiêu chuẩn hợp lệ (1–31 ngày) cho tháng này.", "error");
        return;
      }
    }
    setSaving(true);
    try {
      const updated = await api.completeOnboarding(
        {
          name: name.trim(),
          worker_type: workerType,
          active_work_mode: workMode,
          year: currentYear,
          month: currentMonth,
          monthly_base_salary: workerType === "cong_nhan" ? Number(monthlySalary || 0) : 0,
          standard_work_days:
            workerType === "cong_nhan" && workMode !== "product" ? Number(standardDays) : null,
          auto_standard_days: autoStandardDays,
          sunday_multiplier: 2,
          daily_wage: workerType === "tho_xay" ? Number(dailyWage || 0) : 0,
        },
        worker?.id
      );
      notify("Đã thiết lập Sổ Ghi Công thành công!");
      onComplete(updated);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#1E293B]/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="mx-auto my-2 max-w-2xl rounded-3xl border border-[#E5DDD0] bg-[#FAF7F0] p-5 shadow-2xl md:p-6">
        <div className="mb-4 text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#166534] text-white">
            <Calculator className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold text-[#1E293B]">
            Chào mừng đến với Sổ Ghi Công
          </h1>
          <p className="mt-1 text-sm text-[#5C6470]">
            Hãy chọn loại hình lao động và cách tính tiền công phù hợp. Bạn có thể thay đổi lại bất cứ lúc nào trong phần Cài đặt mà không mất dữ liệu cũ.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-2 block text-base font-semibold text-[#1E293B]">
              1. Tên cuốn sổ (hoặc tên người dùng)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Sổ của Bố, Sổ ghi công anh Hùng..."
              className="w-full rounded-xl border border-[#D6CEC0] bg-white px-4 py-3 text-base focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-2 block text-base font-semibold text-[#1E293B]">
              2. Bạn thuộc loại hình lao động nào?
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                id="onboard-worker-cong-nhan"
                onClick={() => setWorkerType("cong_nhan")}
                className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  workerType === "cong_nhan"
                    ? "border-[#166534] bg-[#DCFCE7]/50"
                    : "border-[#E5DDD0] bg-white hover:border-[#166534]/40"
                }`}
              >
                <div
                  className={`rounded-xl p-3 ${
                    workerType === "cong_nhan"
                      ? "bg-[#166534] text-white"
                      : "bg-[#F3EDE1] text-[#1E293B]"
                  }`}
                >
                  <Factory className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-lg font-bold text-[#1E293B]">Công nhân</div>
                  <p className="mt-1 text-sm text-[#5C6470]">
                    Lương tháng, ngày công chuẩn từng tháng, phụ cấp thâm niên, chuyên cần, nghỉ phép.
                  </p>
                </div>
              </button>

              <button
                type="button"
                id="onboard-worker-tho-xay"
                onClick={() => setWorkerType("tho_xay")}
                className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition ${
                  workerType === "tho_xay"
                    ? "border-[#166534] bg-[#DCFCE7]/50"
                    : "border-[#E5DDD0] bg-white hover:border-[#166534]/40"
                }`}
              >
                <div
                  className={`rounded-xl p-3 ${
                    workerType === "tho_xay"
                      ? "bg-[#166534] text-white"
                      : "bg-[#F3EDE1] text-[#1E293B]"
                  }`}
                >
                  <HardHat className="h-6 w-6" />
                </div>
                <div>
                  <div className="text-lg font-bold text-[#1E293B]">Thợ xây</div>
                  <p className="mt-1 text-sm text-[#5C6470]">
                    Tính theo tiền công ngày, làm nửa ngày/tăng ca, ghi ứng tiền, phụ cấp và công việc.
                  </p>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-base font-semibold text-[#1E293B]">
              3. Chọn phương thức tính tiền công chính
            </label>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {[
                { code: "daily", label: "Tính theo ngày", desc: "Chấm công 1 / 0,5 / tùy chỉnh" },
                { code: "product", label: "Tính theo sản phẩm", desc: "Số lượng × Đơn giá" },
                { code: "combined", label: "Tính kết hợp", desc: "Cả ngày công & sản phẩm" },
              ].map((m) => (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => setWorkMode(m.code)}
                  className={`rounded-2xl border-2 p-3.5 text-left transition ${
                    workMode === m.code
                      ? "border-[#166534] bg-[#DCFCE7]/50"
                      : "border-[#E5DDD0] bg-white hover:border-[#166534]/40"
                  }`}
                >
                  <div className="font-bold text-[#1E293B]">{m.label}</div>
                  <div className="mt-0.5 text-xs text-[#5C6470]">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {workMode !== "product" && (
            <div className="rounded-2xl border border-[#E5DDD0] bg-white p-4">
              <div className="mb-3 font-bold text-[#1E293B]">
                4. Thiết lập mức công cho tháng {currentMonth}/{currentYear}
              </div>
              {workerType === "cong_nhan" ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[#5C6470]">
                      Lương cơ bản tháng (VNĐ)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      value={monthlySalary}
                      onChange={(e) => setMonthlySalary(e.target.value)}
                      className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-semibold"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-[#5C6470]">
                      Ngày công chuẩn tháng {currentMonth}/{currentYear}
                    </label>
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
                      className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-semibold"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-sm font-medium text-[#5C6470]">
                    Tiền công 1 ngày (VNĐ)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={dailyWage}
                    onChange={(e) => setDailyWage(e.target.value)}
                    className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-semibold"
                  />
                </div>
              )}
              <div className="mt-3 space-y-1.5 rounded-xl bg-[#FAF7F0] px-3.5 py-2.5 text-sm text-[#166534]">
                <div>
                  Đơn giá quy đổi 1 công tháng này:{" "}
                  <strong className="tabular-nums">{formatVND(previewDailyRate)}</strong> · Làm Chủ nhật:{" "}
                  <strong>lương × 2 ({formatVND(previewDailyRate * 2)})</strong>
                </div>
                {workerType === "cong_nhan" && calendarInfo && (
                  <div className="text-xs text-[#5C6470]">
                    Tự tính tháng {currentMonth}/{currentYear}: {calendarInfo.days_in_month} ngày −{" "}
                    {calendarInfo.sunday_count} Chủ nhật − {calendarInfo.non_sunday_holiday_count} ngày lễ ={" "}
                    <strong>{calendarInfo.recommended_standard_work_days} ngày công chuẩn</strong>.
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#166534] px-6 py-4 text-lg font-bold text-white shadow-md transition hover:bg-[#14532D] disabled:opacity-60"
          >
            <CheckCircle2 className="h-6 w-6" />
            {saving ? "Đang lưu thiết lập..." : "Bắt đầu ghi sổ ngay"}
          </button>
        </form>
      </div>
    </div>
  );
}
