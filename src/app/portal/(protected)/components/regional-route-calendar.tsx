"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, MapPin, ArrowRight } from "lucide-react";

export interface CalendarZoneItem {
  id: string;
  name: string;
  postcodePrefixes: string[];
}

export interface CalendarRouteDateItem {
  id: string;
  zoneId: string;
  zoneName: string;
  serviceDate: string; // YYYY-MM-DD
  capacity: number;
  bookedCount: number;
  isOpen: boolean;
}

interface RegionalRouteCalendarProps {
  zones: CalendarZoneItem[];
  routeDates: CalendarRouteDateItem[];
  compact?: boolean;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function RegionalRouteCalendar({
  zones,
  routeDates,
  compact = false,
}: RegionalRouteCalendarProps) {
  const today = useMemo(() => new Date(), []);
  const [viewMonth, setViewMonth] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1)
  );
  const [selectedZoneIds, setSelectedZoneIds] = useState<string[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const toggleZone = (zoneId: string) => {
    setSelectedZoneIds((prev) =>
      prev.includes(zoneId) ? prev.filter((id) => id !== zoneId) : [...prev, zoneId]
    );
  };

  const filteredRoutes = useMemo(() => {
    if (selectedZoneIds.length === 0) return routeDates;
    return routeDates.filter((r) => selectedZoneIds.includes(r.zoneId));
  }, [routeDates, selectedZoneIds]);

  const routesByDate = useMemo(() => {
    const map = new Map<string, CalendarRouteDateItem[]>();
    for (const r of filteredRoutes) {
      const existing = map.get(r.serviceDate) || [];
      existing.push(r);
      map.set(r.serviceDate, existing);
    }
    return map;
  }, [filteredRoutes]);

  // Build 42-day calendar grid
  const calendarDays = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const start = new Date(year, month, 1 - firstDayOfWeek);

    const days: Array<{ date: Date; key: string; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      days.push({
        date: d,
        key,
        inMonth: d.getMonth() === month,
      });
    }
    return days;
  }, [viewMonth]);

  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(today.getDate()).padStart(2, "0")}`;

  const monthLabel = viewMonth.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });

  const selectedDayRoutes = selectedDateKey ? routesByDate.get(selectedDateKey) || [] : [];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">Collection Route Calendar</h3>
          <p className="text-xs text-slate-500">
            Select regions to view upcoming scheduled van runs and available booking slots.
          </p>
        </div>
        <CalendarIcon className="h-5 w-5 text-teal-600" />
      </div>

      <div className={`grid grid-cols-1 ${compact ? "md:grid-cols-12" : "lg:grid-cols-12"}`}>
        {/* Region / Zone Checkboxes */}
        <div
          className={`border-b md:border-b-0 md:border-r border-slate-100 p-4 ${
            compact ? "md:col-span-4" : "lg:col-span-4"
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Select region
            </span>
            {selectedZoneIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedZoneIds([])}
                className="text-xs font-medium text-teal-600 hover:underline"
              >
                Clear ({selectedZoneIds.length})
              </button>
            )}
          </div>

          {zones.length === 0 ? (
            <p className="text-xs text-slate-400 py-4">
              No scheduled regions configured yet. You can still request an alternative collection date.
            </p>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-1 pr-1">
              {zones.map((zone) => {
                const checked = selectedZoneIds.includes(zone.id);
                return (
                  <label
                    key={zone.id}
                    className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors ${
                      checked ? "bg-teal-50 text-teal-900 font-medium" : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleZone(zone.id)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="truncate flex-1">{zone.name}</span>
                    {zone.postcodePrefixes.length > 0 && (
                      <span className="text-[11px] font-mono text-slate-400">
                        {zone.postcodePrefixes.slice(0, 2).join(",")}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Month Calendar Grid */}
        <div className={`p-4 ${compact ? "md:col-span-8" : "lg:col-span-8"}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
                }
                className="rounded-lg bg-teal-600 p-1.5 text-white hover:bg-teal-700 transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
                }
                className="rounded-lg bg-teal-600 p-1.5 text-white hover:bg-teal-700 transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMonth(new Date(today.getFullYear(), today.getMonth(), 1))}
                className="ml-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                today
              </button>
            </div>
            <h4 className="text-base font-semibold text-slate-900">{monthLabel}</h4>
          </div>

          <div className="grid grid-cols-7 border-t border-l border-slate-200 text-center text-xs">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="border-r border-b border-slate-200 bg-slate-50 py-2 font-semibold text-slate-600"
              >
                {day}
              </div>
            ))}

            {calendarDays.map(({ date, key, inMonth }) => {
              const dayRoutes = routesByDate.get(key) || [];
              const openRoutes = dayRoutes.filter(
                (r) => r.isOpen && r.bookedCount < r.capacity && key >= todayKey
              );
              const isToday = key === todayKey;
              const isSelected = key === selectedDateKey;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedDateKey(key)}
                  className={`relative min-h-[54px] border-r border-b border-slate-200 p-1.5 text-left transition-colors ${
                    !inMonth
                      ? "bg-slate-50/50 text-slate-300"
                      : isSelected
                      ? "bg-teal-50 ring-2 ring-inset ring-teal-500"
                      : isToday
                      ? "bg-amber-50/70"
                      : "bg-white hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`block text-right text-xs font-medium ${
                      isToday ? "text-amber-700 font-bold" : inMonth ? "text-slate-700" : "text-slate-300"
                    }`}
                  >
                    {date.getDate()}
                  </span>
                  {openRoutes.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-0.5">
                      <span className="inline-block rounded bg-teal-600 px-1 py-0.5 text-[10px] font-medium text-white truncate max-w-full">
                        {openRoutes.length === 1
                          ? openRoutes[0].zoneName
                          : `${openRoutes.length} routes`}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected date details */}
          {selectedDateKey && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Routes on{" "}
                  {new Date(`${selectedDateKey}T12:00:00Z`).toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })}
                </p>
                <Link
                  href="/portal/book"
                  className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                >
                  Request Collection <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              {selectedDayRoutes.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No scheduled van runs listed for the selected regions on this day. You can still book an alternative date or dispatch.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedDayRoutes.map((route) => {
                    const remaining = Math.max(0, route.capacity - route.bookedCount);
                    const available = route.isOpen && remaining > 0 && selectedDateKey >= todayKey;
                    return (
                      <div
                        key={route.id}
                        className="flex items-center justify-between rounded-lg bg-white border border-slate-200 px-3 py-2"
                      >
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-teal-600" />
                          <div>
                            <p className="text-sm font-medium text-slate-900">{route.zoneName}</p>
                            <p className="text-xs text-slate-500">
                              {available
                                ? `${remaining} of ${route.capacity} collection slots available`
                                : "Fully booked or closed"}
                            </p>
                          </div>
                        </div>
                        {available && (
                          <Link
                            href={`/portal/book?routeDateId=${route.id}`}
                            className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                          >
                            Book Slot
                          </Link>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
