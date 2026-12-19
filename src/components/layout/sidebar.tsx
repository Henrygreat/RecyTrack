"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogOut,
  QrCode,
  Check,
  Building2,
  Loader2,
  Search,
  Truck,
  Plus,
  GripVertical,
} from "lucide-react";
import type { UserOrganizationSummary } from "@/lib/access";
import {
  getPermittedNavGroups,
  isPinnableNavItem,
} from "@/lib/dashboard-navigation";
import { switchActiveOrganization } from "@/app/dashboard/org-actions";
import { DashboardNavIcon } from "./dashboard-nav-icon";
import {
  SHORTCUT_DRAG_MIME,
  useShortcutEdit,
} from "./shortcut-edit-context";

interface SidebarProps {
  organizationId: string;
  organizationName: string;
  organizations?: UserOrganizationSummary[];
  userRole: string;
  collapsed?: boolean;
  onToggle?: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  organizationId,
  organizationName,
  organizations = [],
  userRole,
  collapsed = false,
  onToggle,
  onSignOut,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [navFilter, setNavFilter] = useState("");
  const [isSwitching, startTransition] = useTransition();

  const {
    isEditingShortcuts,
    pinnedShortcutIds,
    activeDrag,
    setActiveDrag,
  } = useShortcutEdit();

  const pinnedSet = new Set(pinnedShortcutIds);
  const hasMultipleOrgs = organizations.length > 1;
  const filterTerm = navFilter.trim().toLowerCase();

  const permittedGroups = getPermittedNavGroups(userRole);
  const filteredGroups = permittedGroups
    .map((group) => ({
      ...group,
      items: filterTerm
        ? group.items.filter((i) => i.label.toLowerCase().includes(filterTerm))
        : group.items,
    }))
    .filter((group) => group.items.length > 0);

  const handleOrgSwitch = (targetOrgId: string) => {
    setOrgMenuOpen(false);
    if (targetOrgId === organizationId) return;

    startTransition(async () => {
      const result = await switchActiveOrganization(targetOrgId);
      if (result.success) {
        const segments = pathname.split("/").filter(Boolean);
        if (segments.length > 2) {
          router.push("/dashboard");
        }
        router.refresh();
      }
    });
  };

  return (
    <aside
      className={`fixed left-0 top-0 z-40 h-screen bg-[#f4f6f9] border-r border-slate-200/80 text-slate-700 transition-all duration-300 ${
        collapsed ? "w-[76px]" : "w-[260px]"
      }`}
    >
      <div className="flex h-full flex-col">
        {/* Brand Header */}
        <div className="flex h-16 flex-shrink-0 items-center justify-between px-4">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#007e00] font-bold text-white shadow-sm">
              R
            </div>
            {!collapsed && (
              <span className="text-lg font-bold tracking-tight text-slate-900 truncate">
                RecyTrack<span className="text-[#007e00]">.</span>
              </span>
            )}
          </Link>
          {onToggle && (
            <button
              onClick={onToggle}
              className="p-1.5 rounded-full text-slate-500 hover:bg-white hover:text-slate-800 transition-colors"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <ChevronLeft
                className={`w-4 h-4 transition-transform ${collapsed ? "rotate-180" : ""}`}
              />
            </button>
          )}
        </div>

        {/* Sidebar Pill Search & Org Switcher */}
        {!collapsed && (
          <div className="flex-shrink-0 px-4 pb-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={navFilter}
                onChange={(e) => setNavFilter(e.target.value)}
                placeholder="Search menu..."
                className="w-full rounded-full bg-white border border-slate-200/80 pl-8 pr-7 py-2 text-xs text-slate-800 placeholder:text-slate-400 shadow-xs focus:border-[#007e00] focus:outline-none"
              />
              <ChevronRight className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
            </div>

            {/* Organization Switcher */}
            <div className="relative">
              {hasMultipleOrgs ? (
                <>
                  <button
                    type="button"
                    onClick={() => setOrgMenuOpen((prev) => !prev)}
                    disabled={isSwitching}
                    className="flex w-full items-center justify-between gap-2 rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-left text-xs font-medium text-slate-800 shadow-xs hover:border-[#007e00]/40 transition-colors"
                    aria-expanded={orgMenuOpen}
                    aria-haspopup="listbox"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {isSwitching ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007e00] flex-shrink-0" />
                      ) : (
                        <Building2 className="h-3.5 w-3.5 text-[#007e00] flex-shrink-0" />
                      )}
                      <span className="truncate">{organizationName}</span>
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-slate-400 flex-shrink-0 transition-transform ${
                        orgMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {orgMenuOpen && (
                    <div
                      role="listbox"
                      className="absolute left-0 right-0 top-full z-50 mt-1 rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
                    >
                      {organizations.map((org) => {
                        const isCurrent = org.organizationId === organizationId;
                        return (
                          <button
                            key={org.organizationId}
                            type="button"
                            role="option"
                            aria-selected={isCurrent}
                            onClick={() => handleOrgSwitch(org.organizationId)}
                            className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                              isCurrent
                                ? "bg-[#eef9ee] text-[#007e00] font-semibold"
                                : "text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="truncate">{org.organizationName}</div>
                              <div className="text-[10px] text-slate-500">{org.role}</div>
                            </div>
                            {isCurrent && <Check className="h-3.5 w-3.5 text-[#007e00] flex-shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-2 px-1.5 py-0.5 text-xs text-slate-600">
                  <Building2 className="h-3.5 w-3.5 text-[#007e00] flex-shrink-0" />
                  <span className="truncate font-medium text-slate-700">{organizationName}</span>
                </div>
              )}
            </div>

            {isEditingShortcuts && (
              <div className="rounded-xl border border-[#007e00]/30 bg-[#eef9ee] px-3 py-2 text-[11px] font-medium text-[#005a00]">
                Drag any module below into <span className="font-bold">My Shortcuts</span>.
              </div>
            )}
          </div>
        )}

        {/* Navigation List */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-1 space-y-4">
          {filteredGroups.map((group) => (
            <div key={group.label}>
              {!collapsed && (
                <p className="px-3 mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  {group.label}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                  const pinnable = isPinnableNavItem(item);
                  const isPinned = pinnable && pinnedSet.has(item.id);
                  const canDrag = isEditingShortcuts && pinnable && !isPinned;
                  const isDraggingThis =
                    activeDrag?.source === "sidebar" && activeDrag.id === item.id;

                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        draggable={canDrag}
                        data-shortcut-id={item.id}
                        title={
                          canDrag
                            ? `Drag ${item.label} into My Shortcuts`
                            : collapsed
                            ? item.label
                            : undefined
                        }
                        onDragStart={
                          canDrag
                            ? (e) => {
                                e.dataTransfer.effectAllowed = "copy";
                                e.dataTransfer.setData(
                                  SHORTCUT_DRAG_MIME,
                                  JSON.stringify({ source: "sidebar", id: item.id })
                                );
                                e.dataTransfer.setData("text/plain", item.id);
                                setActiveDrag({ source: "sidebar", id: item.id });
                              }
                            : undefined
                        }
                        onDragEnd={
                          canDrag
                            ? () => {
                                setActiveDrag(null);
                              }
                            : undefined
                        }
                        className={`group flex items-center gap-2.5 px-3 py-2 rounded-2xl text-sm transition-all ${
                          isActive
                            ? "bg-white text-slate-900 font-semibold shadow-sm"
                            : "text-slate-700 font-medium hover:bg-white/75 hover:text-slate-900"
                        } ${
                          canDrag
                            ? "cursor-grab active:cursor-grabbing ring-1 ring-dashed ring-[#007e00]/35 hover:ring-[#007e00]"
                            : ""
                        } ${isDraggingThis ? "opacity-50" : ""}`}
                      >
                        {isActive ? (
                          <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#007e00] text-white">
                            <DashboardNavIcon name={item.icon} className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <DashboardNavIcon
                            name={item.icon}
                            className="w-4 h-4 flex-shrink-0 text-slate-500 group-hover:text-[#007e00]"
                          />
                        )}
                        {!collapsed && (
                          <>
                            <span className="flex-1 truncate text-[13px]">{item.label}</span>
                            {isEditingShortcuts && isPinned ? (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#eef9ee] px-2 py-0.5 text-[10px] font-semibold text-[#007e00] flex-shrink-0">
                                <Check className="h-2.5 w-2.5" />
                                Pinned
                              </span>
                            ) : canDrag ? (
                              <GripVertical
                                className="h-3.5 w-3.5 flex-shrink-0 text-[#007e00]"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronRight
                                className={`h-3.5 w-3.5 flex-shrink-0 transition-colors ${
                                  isActive ? "text-[#007e00]" : "text-slate-400 group-hover:text-slate-600"
                                }`}
                              />
                            )}
                          </>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom Overview Quick-Tiles + Primary CTA Pill */}
        <div className="flex-shrink-0 p-3 space-y-2.5 border-t border-slate-200/80">
          {!collapsed && (
            <div>
              <p className="px-1 mb-1.5 text-[11px] font-bold text-slate-700">Quick Access</p>
              <div className="grid grid-cols-3 gap-2">
                <Link
                  href="/dashboard/collections/new"
                  className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white py-2 px-1 shadow-xs border border-slate-200/70 hover:border-[#007e00]/40 transition-colors"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#fef3c7] text-amber-800">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Book</span>
                </Link>
                <Link
                  href="/dashboard/scan"
                  className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white py-2 px-1 shadow-xs border border-slate-200/70 hover:border-[#007e00]/40 transition-colors"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#eef9ee] text-[#007e00]">
                    <QrCode className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Scan</span>
                </Link>
                <Link
                  href="/dashboard/driver"
                  className="flex flex-col items-center justify-center gap-1 rounded-xl bg-white py-2 px-1 shadow-xs border border-slate-200/70 hover:border-[#007e00]/40 transition-colors"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#e8ecf6] text-[#434e6e]">
                    <Truck className="h-3.5 w-3.5" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-700">Driver</span>
                </Link>
              </div>
            </div>
          )}

          <Link
            href="/dashboard/settings"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#007e00] px-3 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#006600] transition-colors"
          >
            <span className="h-2 w-2 rounded-full bg-white/90 flex-shrink-0" />
            {!collapsed && <span>Profile &amp; Settings</span>}
            {collapsed && <Settings className="h-4 w-4" />}
          </Link>

          <button
            onClick={onSignOut}
            className="flex w-full items-center justify-center gap-2 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 hover:bg-white hover:text-slate-900 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
