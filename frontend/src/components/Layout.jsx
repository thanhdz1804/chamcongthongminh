import { useState } from "react";
import {
  Home,
  PenSquare,
  History,
  Package,
  Wallet,
  CalendarDays,
  BarChart3,
  Settings,
  Menu,
  X,
  BookOpen,
} from "lucide-react";
import { WORKER_TYPE_LABELS, WORK_MODE_LABELS } from "../utils/format";

export const NAV_ITEMS = [
  { id: "dashboard", label: "Trang tổng quan", shortLabel: "Tổng quan", icon: Home },
  { id: "daily", label: "Ghi công hằng ngày", shortLabel: "Ghi công", icon: PenSquare },
  { id: "history", label: "Lịch sử ghi công", shortLabel: "Lịch sử", icon: History },
  { id: "products", label: "Quản lý sản phẩm", shortLabel: "Sản phẩm", icon: Package },
  { id: "salary", label: "Lương & Phụ cấp", shortLabel: "Lương/PC", icon: Wallet },
  { id: "monthly", label: "Thống kê tháng", shortLabel: "Tháng", icon: CalendarDays },
  { id: "yearly", label: "Thống kê năm", shortLabel: "Năm", icon: BarChart3 },
  { id: "settings", label: "Cài đặt ứng dụng", shortLabel: "Cài đặt", icon: Settings },
];

export default function Layout({ activePage, onNavigate, worker, children }) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const mobileTabs = NAV_ITEMS.slice(0, 3);

  return (
    <div className="min-h-screen bg-[#FAF7F0] text-[#1E293B]">
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E5DDD0] bg-white/95 px-4 py-3 backdrop-blur md:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#166534] text-white">
            <BookOpen className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-extrabold leading-tight text-[#1E293B]">Sổ Ghi Công</div>
            {worker && (
              <div className="text-xs font-medium text-[#5C6470]">
                {worker.name} · {WORKER_TYPE_LABELS[worker.worker_type]}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="flex items-center gap-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F0] px-3 py-2 text-sm font-semibold"
          aria-label="Mở menu trang"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          <span>Menu</span>
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="absolute right-0 top-0 h-full w-72 bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between border-b border-[#E5DDD0] pb-3">
              <span className="text-lg font-extrabold text-[#166534]">Danh mục sổ</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 hover:bg-[#FAF7F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-base font-semibold transition ${
                      active
                        ? "bg-[#166534] text-white"
                        : "text-[#1E293B] hover:bg-[#FAF7F0]"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      <div className="mx-auto flex max-w-7xl">
        {/* Desktop Sidebar */}
        <aside className="sticky top-0 hidden h-screen w-72 shrink-0 flex-col overflow-y-auto border-r border-[#E5DDD0] bg-white p-4 md:flex">
          <div className="mb-4 flex items-center gap-3 border-b border-[#E5DDD0] pb-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#166534] text-white shadow-sm">
              <BookOpen className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xl font-extrabold text-[#1E293B]">Sổ Ghi Công</div>
              <div className="text-xs font-medium text-[#5C6470]">Sổ tay ghi công &amp; tính lương</div>
            </div>
          </div>

          {worker && (
            <div className="mb-4 rounded-2xl border border-[#E5DDD0] bg-[#FAF7F0] p-3">
              <div className="text-sm font-bold text-[#1E293B]">{worker.name}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <span className="rounded-lg bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-bold text-[#166534]">
                  {WORKER_TYPE_LABELS[worker.worker_type]}
                </span>
                <span className="rounded-lg bg-white px-2.5 py-0.5 text-xs font-semibold text-[#5C6470] border border-[#E5DDD0]">
                  {WORK_MODE_LABELS[worker.active_work_mode]}
                </span>
              </div>
            </div>
          )}

          <nav className="flex-1 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  id={`nav-${item.id}`}
                  onClick={() => onNavigate(item.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-base font-semibold transition ${
                    active
                      ? "bg-[#166534] text-white shadow-sm"
                      : "text-[#1E293B] hover:bg-[#FAF7F0]"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-4 rounded-xl bg-[#FAF7F0] p-3 text-xs leading-relaxed text-[#5C6470]">
            Dữ liệu được lưu bền vững trong cơ sở dữ liệu PostgreSQL. Nhớ sao lưu định kỳ trong mục Cài đặt.
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 px-4 pb-24 pt-5 md:px-8 md:pb-10 md:pt-7">
          <div className="mx-auto max-w-5xl">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-5 border-t border-[#E5DDD0] bg-white/95 backdrop-blur md:hidden">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold ${
                active ? "text-[#166534]" : "text-[#5C6470]"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onNavigate("monthly")}
          className={`flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold ${
            activePage === "monthly" || activePage === "yearly" ? "text-[#166534]" : "text-[#5C6470]"
          }`}
        >
          <BarChart3 className="h-5 w-5" />
          <span>Thống kê</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold text-[#5C6470]"
        >
          <Menu className="h-5 w-5" />
          <span>Thêm</span>
        </button>
      </nav>
    </div>
  );
}
