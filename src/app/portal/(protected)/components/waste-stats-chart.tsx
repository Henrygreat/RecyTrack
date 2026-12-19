"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
} from "recharts";
import { BarChart3 } from "lucide-react";

interface WasteCategoryPoint {
  category: string;
  count: number;
}

const CHART_COLORS = [
  "#007e00",
  "#ef8663",
  "#f6b868",
  "#7d82b8",
  "#2e9d5b",
  "#0284c7",
  "#64748b",
];

function formatCategoryLabel(raw: string): string {
  return raw
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function WasteStatsChart({ data }: { data: WasteCategoryPoint[] }) {
  const chartData = data
    .slice(0, 7)
    .map((item) => ({
      name: formatCategoryLabel(item.category),
      count: item.count,
    }));

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm h-full">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Waste Statistics by Category</h3>
          <p className="text-xs text-slate-500">
            Breakdown of IT &amp; WEEE assets processed under your account
          </p>
        </div>
        <BarChart3 className="h-5 w-5 text-teal-600" />
      </div>

      {chartData.length === 0 ? (
        <div className="flex h-52 items-center justify-center rounded-xl bg-slate-50 text-xs text-slate-500">
          Asset category analytics will appear once your first collection is processed.
        </div>
      ) : (
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
            >
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: "#64748b" }} />
              <YAxis
                type="category"
                dataKey="name"
                width={105}
                tick={{ fontSize: 11, fill: "#334155" }}
              />
              <Tooltip
                cursor={{ fill: "#f1f5f9" }}
                contentStyle={{
                  borderRadius: "0.75rem",
                  border: "1px solid #e2e8f0",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="count" name="Assets" radius={[0, 6, 6, 0]} barSize={20}>
                {chartData.map((entry, idx) => (
                  <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
