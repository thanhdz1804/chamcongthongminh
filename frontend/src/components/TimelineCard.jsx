import {
  CalendarCheck,
  Package,
  CalendarOff,
  Coins,
  Gift,
  MinusCircle,
  HandCoins,
  Pencil,
} from "lucide-react";
import { formatDateVN, formatVND } from "../utils/format";

const TYPE_STYLES = {
  attendance: {
    badge: "Ngày công",
    bg: "bg-emerald-50 text-emerald-800 border-emerald-200",
    icon: CalendarCheck,
  },
  product: {
    badge: "Sản phẩm",
    bg: "bg-sky-50 text-sky-800 border-sky-200",
    icon: Package,
  },
  leave: {
    badge: "Nghỉ làm",
    bg: "bg-amber-50 text-amber-800 border-amber-200",
    icon: CalendarOff,
  },
  allowance: {
    badge: "Phụ cấp",
    bg: "bg-teal-50 text-teal-800 border-teal-200",
    icon: Coins,
  },
  bonus: {
    badge: "Thưởng",
    bg: "bg-lime-50 text-lime-800 border-lime-200",
    icon: Gift,
  },
  deduction: {
    badge: "Khấu trừ",
    bg: "bg-red-50 text-red-800 border-red-200",
    icon: MinusCircle,
  },
  advance: {
    badge: "Ứng trước",
    bg: "bg-orange-50 text-orange-800 border-orange-200",
    icon: HandCoins,
  },
};

export default function TimelineCard({ item, onEdit }) {
  const meta = TYPE_STYLES[item.record_type] || TYPE_STYLES.attendance;
  const Icon = meta.icon;

  return (
    <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#E5DDD0] bg-white p-4 transition hover:border-[#C8BDA9] sm:flex-row sm:items-center">
      <div className="flex items-start gap-3.5">
        <div className={`mt-0.5 rounded-xl border p-2.5 ${meta.bg}`}>
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-[#5C6470]">
              {formatDateVN(item.record_date)}
            </span>
            <span className={`rounded-md border px-2 py-0.5 text-xs font-bold ${meta.bg}`}>
              {meta.badge}
            </span>
          </div>
          <div className="mt-1 text-base font-bold text-[#1E293B]">{item.title}</div>
          {item.subtitle && <div className="text-sm text-[#5C6470]">{item.subtitle}</div>}
          {item.note && (
            <div className="mt-1 rounded-lg bg-[#FAF7F0] px-2.5 py-1 text-sm italic text-[#475569]">
              Ghi chú: {item.note}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
        <div
          className={`text-lg font-extrabold tabular-nums ${
            item.is_positive ? "text-[#166534]" : "text-[#B91C1C]"
          }`}
        >
          {item.is_positive ? "+" : "-"}
          {formatVND(item.amount)}
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit(item)}
            className="flex items-center gap-1 rounded-xl border border-[#E5DDD0] bg-[#FAF7F0] px-3 py-1.5 text-sm font-semibold text-[#1E293B] hover:bg-[#F3EDE1]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Sửa / Xóa
          </button>
        )}
      </div>
    </div>
  );
}
