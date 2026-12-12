const API_BASE = import.meta.env.VITE_API_BASE || "/api";

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!res.ok) {
    let message = "Đã xảy ra lỗi khi kết nối máy chủ.";
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      message = res.statusText || message;
    }
    throw new Error(message);
  }

  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  // Workers & Onboarding
  getWorkers: () => request("/workers"),
  getCurrentWorker: (workerId) =>
    request(`/workers/current${workerId ? `?worker_id=${workerId}` : ""}`),
  createWorker: (data) => request("/workers", { method: "POST", body: JSON.stringify(data) }),
  updateCurrentWorker: (data, workerId) =>
    request(`/workers/current${workerId ? `?worker_id=${workerId}` : ""}`, {
      method: "PATCH",
      body: JSON.stringify(data),
    }),
  completeOnboarding: (data, workerId) =>
    request(`/workers/onboarding${workerId ? `?worker_id=${workerId}` : ""}`, {
      method: "POST",
      body: JSON.stringify(data),
    }),
  getWorkModes: () => request("/work-modes"),

  // Salary Settings & Leave Policies & Calendar
  getCalendarInfo: (year, month, workerId, holidayDatesJson) => {
    const params = new URLSearchParams();
    if (workerId) params.set("worker_id", workerId);
    if (holidayDatesJson) params.set("holiday_dates_json", holidayDatesJson);
    const qs = params.toString();
    return request(`/calendar-info/${year}/${month}${qs ? `?${qs}` : ""}`);
  },
  listSalarySettings: (workerId, year) => {
    const params = new URLSearchParams();
    if (workerId) params.set("worker_id", workerId);
    if (year) params.set("year", year);
    return request(`/salary-settings?${params.toString()}`);
  },
  getSalarySetting: (year, month, workerId) =>
    request(`/salary-settings/${year}/${month}${workerId ? `?worker_id=${workerId}` : ""}`),
  upsertSalarySetting: (data) =>
    request("/salary-settings", { method: "PUT", body: JSON.stringify(data) }),
  listLeavePolicies: (workerId) =>
    request(`/leave-policies${workerId ? `?worker_id=${workerId}` : ""}`),
  createLeavePolicy: (data) =>
    request("/leave-policies", { method: "POST", body: JSON.stringify(data) }),
  updateLeavePolicy: (id, data) =>
    request(`/leave-policies/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
  deleteLeavePolicy: (id) => request(`/leave-policies/${id}`, { method: "DELETE" }),

  // Products
  listProducts: (workerId, activeOnly = false, search = "") => {
    const params = new URLSearchParams();
    if (workerId) params.set("worker_id", workerId);
    if (activeOnly) params.set("active_only", "true");
    if (search) params.set("search", search);
    return request(`/products?${params.toString()}`);
  },
  createProduct: (data) => request("/products", { method: "POST", body: JSON.stringify(data) }),
  updateProduct: (id, data) =>
    request(`/products/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteProduct: (id) => request(`/products/${id}`, { method: "DELETE" }),

  // Daily Batch & Individual Records
  createDailyBatch: (data) =>
    request("/records/daily-batch", { method: "POST", body: JSON.stringify(data) }),

  getHistory: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.set(k, v);
    });
    return request(`/history?${qs.toString()}`);
  },

  updateAttendance: (id, data) =>
    request(`/attendance/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteAttendance: (id) => request(`/attendance/${id}`, { method: "DELETE" }),

  updateProductWork: (id, data) =>
    request(`/product-work/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteProductWork: (id) => request(`/product-work/${id}`, { method: "DELETE" }),

  updateLeave: (id, data) =>
    request(`/leaves/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteLeave: (id) => request(`/leaves/${id}`, { method: "DELETE" }),

  updateAllowance: (id, data) =>
    request(`/allowances/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteAllowance: (id) => request(`/allowances/${id}`, { method: "DELETE" }),

  updateBonus: (id, data) =>
    request(`/bonuses/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteBonus: (id) => request(`/bonuses/${id}`, { method: "DELETE" }),

  updateDeduction: (id, data) =>
    request(`/deductions/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteDeduction: (id) => request(`/deductions/${id}`, { method: "DELETE" }),

  updateAdvance: (id, data) =>
    request(`/advances/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  deleteAdvance: (id) => request(`/advances/${id}`, { method: "DELETE" }),

  // Dashboard & Stats
  getDashboard: (year, month, workerId) => {
    const qs = new URLSearchParams();
    if (year) qs.set("year", year);
    if (month) qs.set("month", month);
    if (workerId) qs.set("worker_id", workerId);
    return request(`/dashboard?${qs.toString()}`);
  },
  getMonthlyStats: (year, month, workerId) => {
    const qs = new URLSearchParams();
    if (year) qs.set("year", year);
    if (month) qs.set("month", month);
    if (workerId) qs.set("worker_id", workerId);
    return request(`/stats/monthly?${qs.toString()}`);
  },
  getYearlyStats: (year, workerId) => {
    const qs = new URLSearchParams();
    if (year) qs.set("year", year);
    if (workerId) qs.set("worker_id", workerId);
    return request(`/stats/yearly?${qs.toString()}`);
  },

  // Backup & Restore
  exportBackupUrl: `${API_BASE}/backup/export`,
  restoreBackup: (payload) =>
    request("/backup/restore", { method: "POST", body: JSON.stringify(payload) }),
};
