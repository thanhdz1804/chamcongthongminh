import { useState, useRef } from "react";
import {
  Factory,
  HardHat,
  Save,
  Download,
  Upload,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { api } from "../api/client";
import { WORKER_TYPE_LABELS, WORK_MODE_LABELS } from "../utils/format";

export default function SettingsPage({
  worker,
  workers,
  onSelectWorker,
  onWorkerUpdated,
  notify,
  onDataChanged,
}) {
  const [name, setName] = useState(worker?.name || "");
  const [workerType, setWorkerType] = useState(worker?.worker_type || "cong_nhan");
  const [workMode, setWorkMode] = useState(worker?.active_work_mode || "daily");
  const [saving, setSaving] = useState(false);

  const [newProfileName, setNewProfileName] = useState("");
  const [newProfileType, setNewProfileType] = useState("cong_nhan");
  const [creatingProfile, setCreatingProfile] = useState(false);

  const [restoring, setRestoring] = useState(false);
  const fileInputRef = useRef(null);

  async function handleSaveSettings(e) {
    e.preventDefault();
    if (!name.trim()) {
      notify("Tên sổ không được để trống.", "error");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.updateCurrentWorker(
        {
          name: name.trim(),
          worker_type: workerType,
          active_work_mode: workMode,
        },
        worker.id
      );
      notify(
        "Đã lưu cài đặt! Toàn bộ dữ liệu lịch sử cũ trước đây vẫn được giữ nguyên vẹn."
      );
      onWorkerUpdated(updated);
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateFamilyProfile(e) {
    e.preventDefault();
    if (!newProfileName.trim()) {
      notify("Vui lòng nhập tên sổ cho thành viên gia đình.", "error");
      return;
    }
    setCreatingProfile(true);
    try {
      const created = await api.createWorker({
        name: newProfileName.trim(),
        worker_type: newProfileType,
        active_work_mode: "daily",
      });
      setNewProfileName("");
      notify(`Đã tạo sổ mới "${created.name}"!`);
      onSelectWorker(created);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setCreatingProfile(false);
    }
  }

  async function handleRestoreFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (
      !window.confirm(
        "Khôi phục dữ liệu từ tệp sao lưu sẽ thay thế dữ liệu hiện tại bằng nội dung trong tệp. Bạn có muốn tiếp tục?"
      )
    ) {
      e.target.value = "";
      return;
    }
    setRestoring(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await api.restoreBackup(parsed);
      notify("Đã khôi phục toàn bộ dữ liệu thành công!");
      if (onDataChanged) onDataChanged();
      window.location.reload();
    } catch (err) {
      notify(err.message || "Tệp sao lưu không hợp lệ.", "error");
    } finally {
      setRestoring(false);
      e.target.value = "";
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
          Cài đặt ứng dụng
        </h1>
        <p className="mt-1 text-base text-[#5C6470]">
          Chuyển đổi loại hình lao động, chọn phương thức tính công và sao lưu dữ liệu an toàn.
        </p>
      </div>

      {/* Main Worker Settings */}
      <form onSubmit={handleSaveSettings} className="notebook-card p-5 space-y-5">
        <div>
          <label className="mb-1 block text-sm font-bold text-[#5C6470]">
            Tên sổ ghi công
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-[#D6CEC0] px-4 py-3 text-base font-bold"
          />
        </div>

        <div>
          <label className="mb-2 block text-base font-extrabold text-[#1E293B]">
            Chuyển đổi loại hình lao động (Công nhân ↔ Thợ xây)
          </label>
          <p className="mb-3 text-sm text-[#5C6470]">
            Khi chuyển đổi, tất cả bản ghi ngày công, sản phẩm và tiền lương lịch sử trước đó được giữ nguyên hoàn toàn.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              id="btn-switch-cong-nhan"
              onClick={() => setWorkerType("cong_nhan")}
              className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition ${
                workerType === "cong_nhan"
                  ? "border-[#166534] bg-[#DCFCE7]/60"
                  : "border-[#E5DDD0] bg-white"
              }`}
            >
              <Factory className="h-6 w-6 text-[#166534]" />
              <div>
                <div className="text-base font-extrabold">Công nhân</div>
                <div className="text-xs text-[#5C6470]">
                  Lương tháng, ngày chuẩn từng tháng, thâm niên, chuyên cần
                </div>
              </div>
            </button>

            <button
              type="button"
              id="btn-switch-tho-xay"
              onClick={() => setWorkerType("tho_xay")}
              className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left transition ${
                workerType === "tho_xay"
                  ? "border-[#166534] bg-[#DCFCE7]/60"
                  : "border-[#E5DDD0] bg-white"
              }`}
            >
              <HardHat className="h-6 w-6 text-[#166534]" />
              <div>
                <div className="text-base font-extrabold">Thợ xây</div>
                <div className="text-xs text-[#5C6470]">
                  Tiền công ngày, công tùy chỉnh 0,25 / 0,75 / 1,5, ứng trước
                </div>
              </div>
            </button>
          </div>
        </div>

        <div>
          <label className="mb-2 block text-base font-extrabold text-[#1E293B]">
            Phương thức tính tiền công mặc định
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {["daily", "product", "combined"].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setWorkMode(mode)}
                className={`rounded-2xl border-2 px-4 py-3 text-left font-bold ${
                  workMode === mode
                    ? "border-[#166534] bg-[#DCFCE7]/60 text-[#166534]"
                    : "border-[#E5DDD0] bg-[#FAF7F0] text-[#1E293B]"
                }`}
              >
                {WORK_MODE_LABELS[mode]}
              </button>
            ))}
          </div>
        </div>

        <button
          type="submit"
          id="btn-save-app-settings"
          disabled={saving}
          className="flex items-center justify-center gap-2 rounded-2xl bg-[#166534] px-6 py-3.5 text-base font-extrabold text-white hover:bg-[#14532D]"
        >
          <Save className="h-5 w-5" />
          {saving ? "Đang lưu..." : "Lưu thay đổi cài đặt"}
        </button>
      </form>

      {/* Family Notebook Switcher */}
      <div className="notebook-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-lg font-extrabold text-[#1E293B]">
          <Users className="h-5 w-5 text-[#166534]" />
          Sổ của các thành viên gia đình
        </div>
        <div className="flex flex-wrap gap-2">
          {workers.map((w) => (
            <button
              key={w.id}
              type="button"
              onClick={() => {
                onSelectWorker(w);
                setName(w.name);
                setWorkerType(w.worker_type);
                setWorkMode(w.active_work_mode);
              }}
              className={`rounded-xl border-2 px-4 py-2.5 text-sm font-bold ${
                w.id === worker?.id
                  ? "border-[#166534] bg-[#DCFCE7] text-[#166534]"
                  : "border-[#E5DDD0] bg-[#FAF7F0] text-[#1E293B]"
              }`}
            >
              {w.name} ({WORKER_TYPE_LABELS[w.worker_type]})
            </button>
          ))}
        </div>

        <form onSubmit={handleCreateFamilyProfile} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            placeholder="Tên sổ mới (vd: Sổ của Mẹ)"
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            className="rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-sm"
          />
          <select
            value={newProfileType}
            onChange={(e) => setNewProfileType(e.target.value)}
            className="rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2.5 text-sm font-semibold"
          >
            <option value="cong_nhan">Công nhân</option>
            <option value="tho_xay">Thợ xây</option>
          </select>
          <button
            type="submit"
            disabled={creatingProfile}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-[#166534] bg-[#FAF7F0] px-4 py-2.5 text-sm font-bold text-[#166534] hover:bg-[#DCFCE7]"
          >
            <UserPlus className="h-4 w-4" />
            Thêm sổ gia đình
          </button>
        </form>
      </div>

      {/* Backup & Restore */}
      <div className="notebook-card p-5 space-y-4">
        <div className="flex items-center gap-2 text-lg font-extrabold text-[#1E293B]">
          <ShieldAlert className="h-5 w-5 text-[#166534]" />
          Sao lưu &amp; Khôi phục dữ liệu
        </div>
        <p className="text-sm text-[#5C6470]">
          Tải xuống tệp sao lưu toàn bộ sổ ghi công (.json) để cất giữ an toàn, hoặc khôi phục lại khi chuyển sang thiết bị mới.
        </p>

        <div className="flex flex-wrap gap-3">
          <a
            href={api.exportBackupUrl}
            download
            id="btn-download-backup"
            className="flex items-center gap-2 rounded-2xl bg-[#166534] px-5 py-3 text-base font-bold text-white hover:bg-[#14532D]"
          >
            <Download className="h-5 w-5" />
            Tải xuống bản sao lưu (.json)
          </a>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <button
            type="button"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 rounded-2xl border-2 border-[#D6CEC0] bg-white px-5 py-3 text-base font-bold text-[#1E293B] hover:bg-[#FAF7F0]"
          >
            <Upload className="h-5 w-5" />
            {restoring ? "Đang khôi phục..." : "Khôi phục từ tệp sao lưu"}
          </button>
        </div>
      </div>
    </div>
  );
}
