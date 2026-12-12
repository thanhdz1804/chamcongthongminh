import { useEffect, useState, useCallback } from "react";
import { Plus, Pencil, Trash2, Info, Package, Power } from "lucide-react";
import { api } from "../api/client";
import { formatVND } from "../utils/format";

export default function ProductsPage({ worker, notify, onDataChanged }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [unit, setUnit] = useState("cái");
  const [note, setNote] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProducts = useCallback(async () => {
    if (!worker?.id) return;
    try {
      const list = await api.listProducts(worker.id, false, search);
      setProducts(list);
    } catch (err) {
      notify(err.message, "error");
    }
  }, [worker?.id, search, notify]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  function openNewForm() {
    setEditing(null);
    setName("");
    setCode("");
    setUnitPrice("");
    setUnit("cái");
    setNote("");
    setIsActive(true);
    setShowForm(true);
  }

  function openEditForm(prod) {
    setEditing(prod);
    setName(prod.name);
    setCode(prod.code || "");
    setUnitPrice(String(prod.unit_price));
    setUnit(prod.unit);
    setNote(prod.note || "");
    setIsActive(prod.is_active);
    setShowForm(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    if (!name.trim() || unitPrice === "" || Number(unitPrice) < 0) {
      notify("Vui lòng nhập tên sản phẩm và đơn giá hợp lệ.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await api.updateProduct(editing.id, {
          name: name.trim(),
          code: code.trim() || null,
          unit_price: Number(unitPrice),
          unit: unit.trim() || "cái",
          note: note.trim() || null,
          is_active: isActive,
        });
        notify("Đã cập nhật sản phẩm! Các bản ghi cũ vẫn giữ nguyên đơn giá lịch sử.");
      } else {
        await api.createProduct({
          worker_id: worker.id,
          name: name.trim(),
          code: code.trim() || null,
          unit_price: Number(unitPrice),
          unit: unit.trim() || "cái",
          note: note.trim() || null,
          is_active: isActive,
        });
        notify("Đã thêm sản phẩm mới!");
      }
      setShowForm(false);
      loadProducts();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(prod) {
    try {
      await api.updateProduct(prod.id, { is_active: !prod.is_active });
      notify(
        !prod.is_active ? "Đã bật lại trạng thái đang sử dụng." : "Đã chuyển sang ngừng sử dụng."
      );
      loadProducts();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  async function handleDelete(prod) {
    if (
      !window.confirm(
        `Xóa "${prod.name}" khỏi danh mục? Các bản ghi công sản phẩm đã ghi trước đây vẫn được giữ nguyên lịch sử.`
      )
    )
      return;
    try {
      await api.deleteProduct(prod.id);
      notify("Đã xóa sản phẩm khỏi danh mục.");
      loadProducts();
    } catch (err) {
      notify(err.message, "error");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
            Quản lý sản phẩm &amp; Đơn giá
          </h1>
          <p className="mt-1 text-base text-[#5C6470]">
            Danh sách sản phẩm hoặc hạng mục công việc tính tiền theo số lượng.
          </p>
        </div>

        <button
          type="button"
          id="btn-add-product"
          onClick={openNewForm}
          className="flex items-center gap-2 rounded-2xl bg-[#166534] px-5 py-3 text-base font-bold text-white shadow-sm hover:bg-[#14532D]"
        >
          <Plus className="h-5 w-5" />
          Thêm sản phẩm mới
        </button>
      </div>

      {/* Historical Snapshot Guarantee Banner */}
      <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-700" />
        <div>
          <strong>Bảo toàn lịch sử đơn giá:</strong> Khi bạn thay đổi đơn giá ở đây, chỉ các bản ghi
          mới về sau mới áp dụng giá mới. Tất cả bản ghi đã ghi trước đó vẫn giữ nguyên đơn giá tại
          thời điểm ghi nhận.
        </div>
      </div>

      {/* Create / Edit Form */}
      {showForm && (
        <form onSubmit={handleSave} className="notebook-card p-5 space-y-4 border-2 border-[#166534]/40">
          <div className="text-lg font-extrabold text-[#1E293B]">
            {editing ? `Sửa sản phẩm: ${editing.name}` : "Thêm sản phẩm / hạng mục mới"}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                Tên sản phẩm / hạng mục *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ví dụ: May cổ áo, Lát gạch nền, Đóng thùng..."
                required
                className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-semibold"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                Mã sản phẩm (không bắt buộc)
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Ví dụ: SP01"
                className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                Đơn giá (VNĐ) *
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="Ví dụ: 15000"
                required
                className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base font-bold"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-[#5C6470]">
                Đơn vị tính *
              </label>
              <input
                type="text"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                placeholder="cái, chiếc, m2, mét, kg, bộ..."
                required
                className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-semibold text-[#5C6470]">Ghi chú</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Mô tả thêm nếu cần..."
              className="w-full rounded-xl border border-[#D6CEC0] px-3.5 py-2.5 text-base"
            />
          </div>

          <label className="flex items-center gap-2 text-base font-semibold text-[#1E293B]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-5 w-5 rounded"
            />
            Đang sử dụng (hiện trong danh sách chọn khi ghi công)
          </label>

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-[#D6CEC0] px-5 py-2.5 text-base font-semibold text-[#5C6470]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#166534] px-6 py-2.5 text-base font-bold text-white hover:bg-[#14532D]"
            >
              {saving ? "Đang lưu..." : editing ? "Cập nhật sản phẩm" : "Lưu sản phẩm"}
            </button>
          </div>
        </form>
      )}

      {/* Search */}
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Tìm theo tên hoặc mã sản phẩm..."
        className="w-full rounded-2xl border border-[#D6CEC0] bg-white px-4 py-3 text-base"
      />

      {/* Product List */}
      {products.length === 0 ? (
        <div className="notebook-card p-10 text-center">
          <Package className="mx-auto h-10 w-10 text-[#5C6470]" />
          <p className="mt-3 text-base font-semibold text-[#5C6470]">
            Chưa có sản phẩm nào. Bấm "Thêm sản phẩm mới" để tạo danh mục tính công.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {products.map((prod) => (
            <div
              key={prod.id}
              className={`notebook-card p-5 flex flex-col justify-between gap-4 ${
                !prod.is_active ? "opacity-70 bg-[#F3EDE1]/40" : ""
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-extrabold text-[#1E293B]">{prod.name}</h3>
                      {prod.code && (
                        <span className="rounded-md bg-[#FAF7F0] px-2 py-0.5 text-xs font-bold text-[#5C6470] border border-[#E5DDD0]">
                          {prod.code}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xl font-extrabold text-[#166534] tabular-nums">
                      {formatVND(prod.unit_price)}{" "}
                      <span className="text-sm font-semibold text-[#5C6470]">/ {prod.unit}</span>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      prod.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {prod.is_active ? "Đang sử dụng" : "Ngừng sử dụng"}
                  </span>
                </div>
                {prod.note && (
                  <p className="mt-2 text-sm text-[#5C6470]">Ghi chú: {prod.note}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 border-t border-[#E5DDD0] pt-3">
                <button
                  type="button"
                  onClick={() => openEditForm(prod)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#D6CEC0] bg-[#FAF7F0] px-3.5 py-2 text-sm font-bold text-[#1E293B] hover:bg-[#F3EDE1]"
                >
                  <Pencil className="h-4 w-4" />
                  Sửa giá / thông tin
                </button>
                <button
                  type="button"
                  onClick={() => toggleStatus(prod)}
                  className="flex items-center gap-1.5 rounded-xl border border-[#D6CEC0] bg-white px-3.5 py-2 text-sm font-semibold text-[#5C6470] hover:bg-[#FAF7F0]"
                >
                  <Power className="h-4 w-4" />
                  {prod.is_active ? "Ngừng dùng" : "Bật lại"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(prod)}
                  className="ml-auto flex items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
