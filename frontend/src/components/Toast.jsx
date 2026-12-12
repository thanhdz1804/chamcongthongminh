import { CheckCircle2, AlertCircle, X } from "lucide-react";

export default function Toast({ toast, onClose }) {
  if (!toast) return null;
  const isError = toast.type === "error";

  return (
    <div className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 md:bottom-6 md:left-auto md:right-6 md:translate-x-0">
      <div
        className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 shadow-lg ${
          isError
            ? "border-red-200 bg-red-50 text-red-900"
            : "border-emerald-200 bg-emerald-50 text-emerald-950"
        }`}
        role="status"
        aria-live="polite"
      >
        {isError ? (
          <AlertCircle className="h-6 w-6 shrink-0 text-red-600" />
        ) : (
          <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-700" />
        )}
        <p className="flex-1 text-base font-medium">{toast.message}</p>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 hover:bg-black/5"
          aria-label="Đóng thông báo"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
