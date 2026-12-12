import { useEffect, useState, useCallback } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";
import { TrendingUp, TrendingDown, Award, Calendar } from "lucide-react";
import { api } from "../api/client";
import { formatNumber, formatVND } from "../utils/format";

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-2xl border border-[#E5DDD0] bg-white p-3.5 shadow-lg text-sm">
      <div className="mb-1.5 font-extrabold text-[#1E293B]">Tháng {row.month}</div>
      <div className="text-[#166534] font-bold">Tổng thu nhập: {formatVND(row.gross_income)}</div>
      <div className="text-sky-700 font-bold">Thực nhận: {formatVND(row.net_income)}</div>
      <div className="mt-1 text-xs text-[#5C6470]">
        Ngày công: {formatNumber(row.total_work_days)} · Sản phẩm:{" "}
        {formatNumber(row.total_product_quantity)}
      </div>
    </div>
  );
}

export default function YearlyStatsPage({ worker, notify, refreshTrigger }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState(null);

  const loadYearly = useCallback(async () => {
    if (!worker?.id) return;
    try {
      const res = await api.getYearlyStats(year, worker.id);
      setData(res);
    } catch (err) {
      notify(err.message, "error");
    }
  }, [worker?.id, year, notify]);

  useEffect(() => {
    loadYearly();
  }, [loadYearly, refreshTrigger]);

  const yearOptions = Array.from(
    new Set([
      ...(data?.available_years || []),
      now.getFullYear(),
      now.getFullYear() - 1,
      now.getFullYear() - 2,
      now.getFullYear() - 3,
      year,
    ])
  ).sort((a, b) => b - a);

  const chartData = (data?.months || []).map((m) => ({
    ...m,
    gross_income_num: Number(m.gross_income || 0),
    net_income_num: Number(m.net_income || 0),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E293B] md:text-3xl">
            Thống kê năm {year}
          </h1>
          <p className="mt-1 text-base text-[#5C6470]">
            Tổng hợp thu nhập 12 tháng, biểu đồ trực quan và so sánh giữa các tháng.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-[#166534]" />
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Chọn năm thống kê"
            className="rounded-xl border border-[#D6CEC0] bg-white px-4 py-2.5 text-base font-bold"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                Năm {y}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Annual KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="notebook-card p-5">
          <div className="text-sm font-semibold text-[#5C6470]">Tổng thu nhập cả năm</div>
          <div
            data-testid="yearly-gross-income"
            className="mt-1.5 text-2xl font-extrabold text-[#166534] tabular-nums"
          >
            {formatVND(data?.gross_income)}
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Thực nhận cả năm:{" "}
            <strong className="whitespace-nowrap">{formatVND(data?.net_income)}</strong>
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="text-sm font-semibold text-[#5C6470]">Tổng ngày công cả năm</div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#1E293B] tabular-nums">
            {formatNumber(data?.total_work_days)} công
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Tiền công ngày: {formatVND(data?.daily_income)}
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="text-sm font-semibold text-[#5C6470]">Tổng số lượng sản phẩm</div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#1E293B] tabular-nums">
            {formatNumber(data?.total_product_quantity)}
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Tiền sản phẩm: {formatVND(data?.product_income)}
          </div>
        </div>

        <div className="notebook-card p-5">
          <div className="text-sm font-semibold text-[#5C6470]">Trung bình thực nhận/tháng</div>
          <div className="mt-1.5 text-2xl font-extrabold text-sky-800 tabular-nums">
            {formatVND(data?.average_monthly_net)}
          </div>
          <div className="mt-1 text-xs text-[#5C6470]">
            Tính trên các tháng có phát sinh
          </div>
        </div>
      </div>

      {/* Month Comparison Highlights */}
      {(data?.highest_month || data?.lowest_month) && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {data.highest_month && (
            <div className="notebook-card flex items-center gap-4 p-4 border-emerald-200 bg-emerald-50/40">
              <div className="rounded-2xl bg-emerald-100 p-3 text-emerald-800">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase text-emerald-800">
                  Tháng thực nhận cao nhất
                </div>
                <div className="text-lg font-extrabold text-[#1E293B]">
                  Tháng {data.highest_month.month}/{year}:{" "}
                  <span className="text-emerald-800 tabular-nums">
                    {formatVND(data.highest_month.net_income)}
                  </span>
                </div>
              </div>
            </div>
          )}
          {data.lowest_month && (
            <div className="notebook-card flex items-center gap-4 p-4">
              <div className="rounded-2xl bg-[#FAF7F0] p-3 text-[#5C6470]">
                <TrendingDown className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase text-[#5C6470]">
                  Tháng thực nhận thấp nhất (có hoạt động)
                </div>
                <div className="text-lg font-extrabold text-[#1E293B]">
                  Tháng {data.lowest_month.month}/{year}:{" "}
                  <span className="tabular-nums">{formatVND(data.lowest_month.net_income)}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 12-Month Bar Chart */}
      <div className="notebook-card p-5">
        <div className="mb-4 flex items-center gap-2 text-lg font-extrabold text-[#1E293B]">
          <TrendingUp className="h-5 w-5 text-[#166534]" />
          Biểu đồ thu nhập 12 tháng năm {year}
        </div>
        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 12, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5DDD0" />
              <XAxis dataKey="month_label" tick={{ fill: "#1E293B", fontSize: 13 }} />
              <YAxis
                tick={{ fill: "#5C6470", fontSize: 12 }}
                tickFormatter={(v) =>
                  v >= 1000000 ? `${(v / 1000000).toFixed(1)}tr` : `${Math.round(v / 1000)}k`
                }
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Bar
                dataKey="gross_income_num"
                name="Tổng thu nhập"
                fill="#166534"
                radius={[6, 6, 0, 0]}
              />
              <Bar
                dataKey="net_income_num"
                name="Thực nhận"
                fill="#0284C7"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 12-Month Comparison Table */}
      <div className="notebook-card overflow-hidden p-5">
        <h2 className="mb-4 text-lg font-extrabold text-[#1E293B]">
          Bảng tổng hợp &amp; so sánh từng tháng năm {year}
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-[#E5DDD0] text-[#5C6470]">
                <th className="py-2.5 pr-3">Tháng</th>
                <th className="py-2.5 pr-3">Ngày công</th>
                <th className="py-2.5 pr-3">Sản phẩm</th>
                <th className="py-2.5 pr-3">Tổng thu nhập</th>
                <th className="py-2.5 pr-3">Ứng &amp; Trừ</th>
                <th className="py-2.5 pr-3">Thực nhận</th>
                <th className="py-2.5">So với tháng trước</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3EDE1]">
              {(data?.months || []).map((m) => {
                const dedAdv = Number(m.total_advances || 0) + Number(m.total_deductions || 0);
                const diff = m.change_from_prev_month;
                return (
                  <tr key={m.month} className="hover:bg-[#FAF7F0]">
                    <td className="py-3 pr-3 font-bold text-[#1E293B]">Tháng {m.month}</td>
                    <td className="py-3 pr-3 tabular-nums">{formatNumber(m.total_work_days)}</td>
                    <td className="py-3 pr-3 tabular-nums">
                      {formatNumber(m.total_product_quantity)}
                    </td>
                    <td className="py-3 pr-3 font-semibold text-[#166534] tabular-nums">
                      {formatVND(m.gross_income)}
                    </td>
                    <td className="py-3 pr-3 text-amber-800 tabular-nums">{formatVND(dedAdv)}</td>
                    <td className="py-3 pr-3 font-extrabold text-[#1E293B] tabular-nums">
                      {formatVND(m.net_income)}
                    </td>
                    <td className="py-3 text-xs font-bold tabular-nums">
                      {diff === null || diff === undefined ? (
                        <span className="text-[#5C6470]">—</span>
                      ) : Number(diff) > 0 ? (
                        <span className="text-emerald-700">
                          +{formatVND(diff)}
                          {m.change_percent_from_prev_month !== null
                            ? ` (+${m.change_percent_from_prev_month}%)`
                            : ""}
                        </span>
                      ) : Number(diff) < 0 ? (
                        <span className="text-red-700">
                          {formatVND(diff)}
                          {m.change_percent_from_prev_month !== null
                            ? ` (${m.change_percent_from_prev_month}%)`
                            : ""}
                        </span>
                      ) : (
                        <span className="text-[#5C6470]">Không đổi</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
