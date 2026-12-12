import { useEffect, useState, useCallback } from "react";
import { Search, Filter } from "lucide-react";
import { api } from "../api/client";
import TimelineCard from "../components/TimelineCard";
import RecordEditModal from "../components/RecordEditModal";

export default function HistoryPage({ worker, notify, refreshTrigger, onDataChanged }) {
  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [recordType, setRecordType] = useState("all");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState([]);
  const [leavePolicies, setLeavePolicies] = useState([]);
  const [editingItem, setEditingItem] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    if (!worker?.id) return;
    setLoading(true);
    try {
      const [rows, policies] = await Promise.all([
        api.getHistory({
          worker_id: worker.id,
          year: year || undefined,
          month: month || undefined,
          record_type: recordType,
          search: search.trim() || undefined,
        }),
        api.listLeavePolicies(worker.id),
      ]);
      setItems(rows);
      setLeavePolicies(policies);
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [worker?.id, year, month, recordType, search, notify]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory, refreshTrigger]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
          Lịch sử ghi công
        </h1>
        <p className="mt-1 text-base text-[#5C6470]">
          Xem lại, sửa hoặc xóa các bản ghi. Mọi thay đổi tự động cập nhật lại tổng tháng và năm.
        </p>
      </div>

      {/* Filters */}
      <div className="notebook-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-[#5C6470]">
          <Filter className="h-4 w-4" />
          Bộ lọc lịch sử
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <select
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-base font-semibold"
          >
            <option value="">Tất cả các tháng</option>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </select>

          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-base font-semibold"
          >
            <option value="">Tất cả các năm</option>
            {[now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map(
              (y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              )
            )}
          </select>

          <select
            value={recordType}
            onChange={(e) => setRecordType(e.target.value)}
            className="rounded-xl border border-[#D6CEC0] bg-white px-3 py-2.5 text-base font-semibold"
          >
            <option value="all">Tất cả loại ghi chép</option>
            <option value="attendance">Ngày công</option>
            <option value="product">Sản phẩm</option>
            <option value="leave">Nghỉ làm</option>
            <option value="allowance">Phụ cấp</option>
            <option value="bonus">Thưởng</option>
            <option value="advance">Ứng trước</option>
            <option value="deduction">Khấu trừ</option>
          </select>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-5 w-5 text-[#5C6470]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm ghi chú, tên..."
              className="w-full rounded-xl border border-[#D6CEC0] bg-white py-2.5 pl-10 pr-3 text-base"
            />
          </div>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="notebook-card p-8 text-center text-base text-[#5C6470]">
          Đang tải dữ liệu...
        </div>
      ) : items.length === 0 ? (
        <div className="notebook-card p-8 text-center text-base text-[#5C6470]">
          Không tìm thấy bản ghi nào khớp bộ lọc hiện tại.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <TimelineCard
              key={`${item.record_type}-${item.id}`}
              item={item}
              onEdit={(it) => setEditingItem(it)}
            />
          ))}
        </div>
      )}

      {editingItem && (
        <RecordEditModal
          item={editingItem}
          leavePolicies={leavePolicies}
          onClose={() => setEditingItem(null)}
          onSaved={() => {
            setEditingItem(null);
            loadHistory();
            if (onDataChanged) onDataChanged();
          }}
          notify={notify}
        />
      )}
    </div>
  );
}
