"use client";

import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";

export interface MonthlyInsightPoint {
  month: string;
  collections: number;
  assets: number;
  capacity: number;
}

export interface ActivityTrendPoint {
  name: string;
  collections: number;
  assets: number;
}

interface OverallInsightsChartProps {
  data: MonthlyInsightPoint[];
}

export function OverallInsightsChart({ data }: OverallInsightsChartProps) {
  return (
    <div className="h-44 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 6, left: -24, bottom: 0 }} barSize={22}>
          <XAxis
            dataKey="month"
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 11, fill: "#94a3b8" }}
          />
          <YAxis
            allowDecimals={false}
            axisLine={false}
            tickLine={false}
            tick={{ fontSize: 10, fill: "#94a3b8" }}
          />
          <Tooltip
            cursor={{ fill: "#f4f6f9" }}
            contentStyle={{
              borderRadius: "12px",
              border: "1px solid #e2e8f0",
              fontSize: "12px",
            }}
          />
          <Bar dataKey="collections" name="Collections" stackId="a" fill="#007e00" radius={[0, 0, 4, 4]} />
          <Bar dataKey="assets" name="Assets" stackId="a" fill="#7d82b8" />
          <Bar dataKey="capacity" name="Target" stackId="a" fill="#e9edf5" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

interface ActivityReportCardProps {
  data: ActivityTrendPoint[];
}

export function ActivityReportCard({ data }: ActivityReportCardProps) {
  const [activeTab, setActiveTab] = useState<"collections" | "assets">("collections");
  const strokeColor = activeTab === "collections" ? "#007e00" : "#ef8663";

  return (
    <div className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/60 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-900">Activity Report</h2>
          <span className="text-[11px] font-medium text-slate-400">Last 7 days</span>
        </div>

        {/* Soft Pill Switcher (Orders / Sales style) */}
        <div className="grid grid-cols-2 gap-2 mb-4">
          <button
            type="button"
            onClick={() => setActiveTab("collections")}
            className={`rounded-xl py-2.5 text-sm font-semibold transition-all ${
              activeTab === "collections"
                ? "bg-[#eef9ee] text-[#007e00] ring-1 ring-[#007e00]/25"
                : "bg-[#f4f6f9] text-slate-600 hover:bg-slate-200/60"
            }`}
          >
            Collections
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("assets")}
            className={`rounded-xl py-2.5 text-sm font-semibold transition-all ${
              activeTab === "assets"
                ? "bg-[#fef2ed] text-[#d9623b] ring-1 ring-[#ef8663]/30"
                : "bg-[#f4f6f9] text-slate-600 hover:bg-slate-200/60"
            }`}
          >
            Assets
          </button>
        </div>
      </div>

      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 12, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 11, fill: "#94a3b8" }}
            />
            <YAxis
              allowDecimals={false}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10, fill: "#94a3b8" }}
            />
            <Tooltip
              contentStyle={{
                borderRadius: "12px",
                border: "1px solid #e2e8f0",
                fontSize: "12px",
              }}
            />
            <Line
              type="monotone"
              dataKey={activeTab}
              name={activeTab === "collections" ? "Collections" : "Assets"}
              stroke={strokeColor}
              strokeWidth={2.2}
              dot={{ r: 4, fill: "#ffffff", stroke: strokeColor, strokeWidth: 2 }}
              activeDot={{ r: 5.5, fill: strokeColor, stroke: "#ffffff", strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
