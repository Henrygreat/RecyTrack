"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  Truck,
  MapPin,
  Package,
  Award,
  FileText,
  Users,
  Bell,
  Calendar,
  ClipboardList,
  Settings,
  HelpCircle,
  ChevronLeft,
  ChevronRight,
  Building2,
  Recycle,
  FileCheck,
  Wallet,
  Receipt,
  CreditCard,
  PiggyBank,
  Box,
  PackageCheck,
} from "lucide-react";

interface PortalSidebarProps {
  customerName: string;
  customerReference: string;
  isAdmin: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
  badge?: number;
};

type NavGroup = {
  title: string;
  items: NavItem[];
};

const navGroups: NavGroup[] = [
  {
    title: "Overview",
    items: [
      { href: "/portal/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/portal/notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    title: "Logistics",
    items: [
      { href: "/portal/book", label: "Book a Collection", icon: ClipboardList },
      { href: "/portal/delivery", label: "Request a Delivery", icon: Box },
      { href: "/portal/dispatch", label: "Request a Dispatch", icon: PackageCheck },
      { href: "/portal/collections", label: "My Collections", icon: Truck },
      { href: "/portal/calendar", label: "Route Calendar", icon: Calendar },
    ],
  },
  {
    title: "Asset Management",
    items: [
      { href: "/portal/assets", label: "My Assets", icon: Package },
      { href: "/portal/tracking", label: "Asset Tracking", icon: Recycle },
    ],
  },
  {
    title: "Compliance",
    items: [
      { href: "/portal/certificates", label: "Certificates", icon: Award },
      { href: "/portal/documents", label: "Documents", icon: FileCheck },
      { href: "/portal/reports", label: "Reports", icon: FileText },
    ],
  },
  {
    title: "Commercial",
    items: [
      { href: "/portal/funds", label: "Sell & Funds", icon: Wallet },
      { href: "/portal/rebates", label: "Rebates", icon: PiggyBank },
      { href: "/portal/quotes", label: "Quotes", icon: Receipt },
      { href: "/portal/invoices", label: "Invoices", icon: CreditCard },
    ],
  },
  {
    title: "Account",
    items: [
      { href: "/portal/sites", label: "Manage Sites", icon: MapPin },
      { href: "/portal/users", label: "Manage Users", icon: Users, adminOnly: true },
      { href: "/portal/settings", label: "Settings", icon: Settings },
      { href: "/portal/help", label: "Help & Support", icon: HelpCircle },
    ],
  },
];

// Routes that are fully implemented
const implementedRoutes = new Set([
  "/portal/dashboard",
  "/portal/notifications",
  "/portal/book",
  "/portal/delivery",
  "/portal/dispatch",
  "/portal/collections",
  "/portal/calendar",
  "/portal/assets",
  "/portal/certificates",
  "/portal/documents",
  "/portal/reports",
  "/portal/funds",
  "/portal/rebates",
  "/portal/quotes",
  "/portal/sites",
  "/portal/users",
  "/portal/help",
]);

export function PortalSidebar({
  customerName,
  customerReference,
  isAdmin,
  isCollapsed,
  onToggleCollapse,
}: PortalSidebarProps) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <aside
      className={`
        fixed left-0 top-0 z-40 h-screen bg-[#f4f6f9] border-r border-slate-200/80
        transition-all duration-300 ease-in-out
        ${isCollapsed ? "w-[72px]" : "w-64"}
        flex flex-col
      `}
    >
      {/* Logo and Brand */}
      <div className="flex flex-shrink-0 items-center h-16 px-4">
        <Link
          href="/portal/dashboard"
          className="flex items-center gap-2.5 text-slate-900 group"
        >
          <div className="flex-shrink-0 w-9 h-9 rounded-full bg-[#007e00] flex items-center justify-center shadow-sm">
            <Recycle className="w-5 h-5 text-white" />
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden">
              <div className="font-bold text-base tracking-tight text-slate-900">
                RecyTrack<span className="text-[#007e00]">.</span>
              </div>
              <div className="text-[11px] font-medium text-slate-500 truncate max-w-[140px]">
                {customerReference}
              </div>
            </div>
          )}
        </Link>
      </div>

      {/* Customer Info Card */}
      {!isCollapsed && (
        <div className="flex-shrink-0 mx-3 mt-1 p-3 rounded-2xl bg-white border border-slate-200/70 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-[#eef9ee] flex items-center justify-center flex-shrink-0">
              <Building2 className="w-4 h-4 text-[#007e00]" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{customerName}</p>
              <p className="text-[11px] text-slate-500">
                {isAdmin ? "Administrator" : "Site Delegate"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Navigation Groups */}
      <nav className="min-h-0 flex-1 overflow-y-auto py-4 px-3 space-y-5">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => {
            if (item.adminOnly && !isAdmin) return false;
            return implementedRoutes.has(item.href);
          });

          if (visibleItems.length === 0) return null;

          return (
            <div key={group.title}>
              {!isCollapsed && (
                <h3 className="px-3 mb-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  {group.title}
                </h3>
              )}
              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/portal/dashboard" && pathname.startsWith(item.href));

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={isCollapsed ? item.label : undefined}
                      className={`
                        relative flex items-center gap-2.5 px-3 py-2 rounded-2xl
                        transition-all duration-150 group
                        ${
                          isActive
                            ? "bg-white text-slate-900 font-semibold shadow-sm"
                            : "text-slate-600 font-medium hover:text-slate-900 hover:bg-white/75"
                        }
                        ${isCollapsed ? "justify-center" : ""}
                      `}
                    >
                      {isActive ? (
                        <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#007e00] text-white">
                          <Icon className="w-3.5 h-3.5" aria-current="page" />
                        </span>
                      ) : (
                        <Icon className="w-4 h-4 flex-shrink-0 text-slate-500 group-hover:text-[#007e00]" />
                      )}
                      {!isCollapsed && (
                        <>
                          <span className="text-[13px] truncate flex-1">{item.label}</span>
                          {item.badge && item.badge > 0 ? (
                            <span className="ml-auto px-2 py-0.5 text-xs font-medium rounded-full bg-red-500 text-white">
                              {item.badge}
                            </span>
                          ) : (
                            <ChevronRight
                              className={`h-3.5 w-3.5 flex-shrink-0 ${
                                isActive ? "text-[#007e00]" : "text-slate-400 group-hover:text-slate-600"
                              }`}
                            />
                          )}
                        </>
                      )}
                      {isCollapsed && item.badge && item.badge > 0 && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 flex items-center justify-center text-2xs font-medium rounded-full bg-red-500 text-white">
                          {item.badge > 9 ? "9+" : item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Bottom CTA + Collapse Toggle */}
      <div className="flex-shrink-0 p-3 border-t border-slate-200/70 space-y-2">
        {!isCollapsed && (
          <Link
            href="/portal/book"
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#007e00] px-3 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#006600] transition-colors"
          >
            <span className="h-2 w-2 rounded-full bg-white/90" />
            <span>Book Collection</span>
          </Link>
        )}
        <button
          onClick={onToggleCollapse}
          className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl text-xs text-slate-500 hover:text-slate-900 hover:bg-white transition-colors"
          aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {isCollapsed ? (
            <ChevronRight className="w-5 h-5" />
          ) : (
            <>
              <ChevronLeft className="w-5 h-5" />
              <span className="text-sm">Collapse</span>
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
