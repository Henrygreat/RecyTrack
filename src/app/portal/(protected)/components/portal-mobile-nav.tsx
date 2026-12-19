"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Truck,
  MapPin,
  Package,
  Award,
  FileText,
  Users,
  Bell,
  ClipboardList,
  Settings,
  HelpCircle,
  Recycle,
  X,
  Box,
  PackageCheck,
  Calendar,
  FileCheck,
  Wallet,
  PiggyBank,
  Receipt,
} from "lucide-react";

interface PortalMobileNavProps {
  isOpen: boolean;
  onClose: () => void;
  customerName: string;
  customerReference: string;
  isAdmin: boolean;
}

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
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

export function PortalMobileNav({
  isOpen,
  onClose,
  customerName,
  customerReference,
  isAdmin,
}: PortalMobileNavProps) {
  const pathname = usePathname();

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer */}
      <div className="fixed inset-y-0 left-0 z-50 flex flex-col w-80 max-w-[85vw] bg-[#f4f6f9] border-r border-slate-200/80 lg:hidden">
        {/* Header */}
        <div className="flex flex-shrink-0 items-center justify-between h-16 px-4 border-b border-slate-200/80">
          <Link href="/portal/dashboard" onClick={onClose} className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#007e00] flex items-center justify-center shadow-sm">
              <Recycle className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-slate-900">
                RecyTrack<span className="text-[#007e00]">.</span>
              </div>
              <div className="text-xs font-medium text-slate-500">{customerReference}</div>
            </div>
          </Link>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-white transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Customer Card */}
        <div className="flex-shrink-0 mx-3 mt-4 p-3 rounded-2xl bg-white border border-slate-200/80 shadow-xs">
          <p className="text-sm font-semibold text-slate-900 truncate">{customerName}</p>
          <p className="text-xs text-slate-600">{isAdmin ? "Administrator" : "User"}</p>
        </div>

        {/* Navigation */}
        <nav className="min-h-0 flex-1 overflow-y-auto py-4 px-3">
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((item) => {
              if (item.adminOnly && !isAdmin) return false;
              return implementedRoutes.has(item.href);
            });

            if (visibleItems.length === 0) return null;

            return (
              <div key={group.title} className="mb-5">
                <h3 className="px-3 mb-2 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  {group.title}
                </h3>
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
                        onClick={onClose}
                        className={`
                          flex items-center gap-3 px-3 py-2.5 rounded-2xl
                          transition-colors touch-manipulation
                          ${
                            isActive
                              ? "bg-white text-slate-900 font-semibold shadow-sm"
                              : "text-slate-600 font-medium hover:text-slate-900 hover:bg-white/75 active:bg-white"
                          }
                        `}
                        aria-current={isActive ? "page" : undefined}
                      >
                        {isActive ? (
                          <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#007e00] text-white">
                            <Icon className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <Icon className="w-4 h-4 flex-shrink-0 text-slate-500" />
                        )}
                        <span className="text-sm">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>
    </>
  );
}
