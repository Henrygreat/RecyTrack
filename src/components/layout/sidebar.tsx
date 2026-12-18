"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Package,
  Calendar,
  Warehouse,
  Shield,
  FileText,
  BarChart3,
  Settings,
  UserCog,
  ChevronLeft,
  ChevronDown,
  LogOut,
  Box,
  ClipboardCheck,
  ShieldAlert,
  GitBranch,
  QrCode,
  Award,
  AlertTriangle,
  UserPlus,
  Receipt,
  PiggyBank,
  Check,
  Building2,
  Loader2,
} from "lucide-react";
import type { UserOrganizationSummary } from "@/lib/access";
import { switchActiveOrganization } from "@/app/dashboard/org-actions";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
  badge?: string;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const navigation: NavGroup[] = [
  {
    label: "Operations",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
      { label: "Customers", href: "/dashboard/customers", icon: Users },
      { label: "Collections", href: "/dashboard/collections", icon: Package },
      { label: "Route Calendar", href: "/dashboard/routes", icon: Calendar },
    ],
  },
  {
    label: "Asset Management",
    items: [
      { label: "Asset Inventory", href: "/dashboard/assets", icon: Box },
      { label: "Scan Mode", href: "/dashboard/scan", icon: QrCode },
      { label: "Inspections", href: "/dashboard/inspections", icon: ClipboardCheck },
      { label: "Warehouse", href: "/dashboard/warehouse", icon: Warehouse },
      { label: "Quarantine", href: "/dashboard/quarantine", icon: ShieldAlert },
      { label: "Chain of Custody", href: "/dashboard/custody", icon: GitBranch },
      { label: "Data Destruction", href: "/dashboard/destruction", icon: Shield },
    ],
  },
  {
    label: "Compliance",
    items: [
      { label: "Certificates", href: "/dashboard/certificates", icon: Award },
      { label: "Compliance Centre", href: "/dashboard/compliance", icon: ShieldAlert },
      { label: "Policies", href: "/dashboard/compliance/policies", icon: FileText },
      { label: "Exceptions", href: "/dashboard/compliance/exceptions", icon: AlertTriangle },
      { label: "Audits", href: "/dashboard/compliance/audits", icon: ClipboardCheck },
    ],
  },
  {
    label: "Business",
    items: [
      { label: "Quotes", href: "/dashboard/quotes", icon: Receipt },
      { label: "Rebates", href: "/dashboard/rebates", icon: PiggyBank },
      { label: "Documents", href: "/dashboard/documents", icon: FileText },
      { label: "Reports", href: "/dashboard/reports", icon: BarChart3 },
    ],
  },
  {
    label: "Administration",
    items: [
      { label: "Settings", href: "/dashboard/settings", icon: Settings },
      { label: "Users", href: "/dashboard/users", icon: UserCog },
      { label: "Registrations", href: "/dashboard/registrations", icon: UserPlus },
    ],
  },
];

interface SidebarProps {
  organizationId: string;
  organizationName: string;
  organizations?: UserOrganizationSummary[];
  collapsed?: boolean;
  onToggle?: () => void;
  onSignOut: () => void;
}

export function Sidebar({
  organizationId,
  organizationName,
  organizations = [],
  collapsed = false,
  onToggle,
  onSignOut,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [isSwitching, startTransition] = useTransition();

  const hasMultipleOrgs = organizations.length > 1;

  const handleOrgSwitch = (targetOrgId: string) => {
    setOrgMenuOpen(false);
    if (targetOrgId === organizationId) return;

    startTransition(async () => {
      const result = await switchActiveOrganization(targetOrgId);
      if (result.success) {
        // Navigate back to /dashboard if currently on a record detail route so we don't 404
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
      className={`fixed left-0 top-0 z-40 h-screen bg-slate-900 text-white transition-all duration-300 ${
        collapsed ? "w-[70px]" : "w-[260px]"
      }`}
    >
      <div className="flex h-full flex-col">
        {/* Header */}
        <div className="flex h-16 items-center justify-between px-4 border-b border-slate-800">
          <Link href="/dashboard" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500 font-bold text-white">
              R
            </div>
            {!collapsed && (
              <span className="text-lg font-bold">
                Recy<span className="text-teal-400">Track</span>
              </span>
            )}
          </Link>
          {onToggle && (
            <button
              onClick={onToggle}
              className="p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <ChevronLeft
                className={`w-4 h-4 text-slate-400 transition-transform ${collapsed ? "rotate-180" : ""}`}
              />
            </button>
          )}
        </div>

        {/* Organization Switcher */}
        {!collapsed && (
          <div className="relative px-3 py-3 border-b border-slate-800">
            <p className="px-1 text-[10px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
              Organization
            </p>
            {hasMultipleOrgs ? (
              <>
                <button
                  type="button"
                  onClick={() => setOrgMenuOpen((prev) => !prev)}
                  disabled={isSwitching}
                  className="flex w-full items-center justify-between gap-2 rounded-lg bg-slate-800/80 px-2.5 py-2 text-left text-sm font-medium text-slate-200 hover:bg-slate-800 transition-colors"
                  aria-expanded={orgMenuOpen}
                  aria-haspopup="listbox"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {isSwitching ? (
                      <Loader2 className="h-4 w-4 animate-spin text-teal-400 flex-shrink-0" />
                    ) : (
                      <Building2 className="h-4 w-4 text-teal-400 flex-shrink-0" />
                    )}
                    <span className="truncate">{organizationName}</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 flex-shrink-0 transition-transform ${
                      orgMenuOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {orgMenuOpen && (
                  <div
                    role="listbox"
                    className="absolute left-3 right-3 top-full z-50 mt-1 rounded-lg border border-slate-700 bg-slate-800 py-1 shadow-xl"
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
                          className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm transition-colors ${
                            isCurrent
                              ? "bg-teal-500/15 text-teal-300"
                              : "text-slate-300 hover:bg-slate-700/70 hover:text-white"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{org.organizationName}</div>
                            <div className="text-[11px] text-slate-400">{org.role}</div>
                          </div>
                          {isCurrent && <Check className="h-4 w-4 text-teal-400 flex-shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center gap-2 px-1 py-0.5">
                <Building2 className="h-4 w-4 text-teal-400 flex-shrink-0" />
                <p className="text-sm font-medium text-slate-300 truncate">{organizationName}</p>
              </div>
            )}
          </div>
        )}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-4 px-3">
          {navigation.map((group) => (
            <div key={group.label} className="mb-6">
              {!collapsed && (
                <p className="px-3 mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  {group.label}
                </p>
              )}
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
                  const Icon = item.icon;

                  return (
                    <li key={item.href}>
                      <Link
                        href={item.badge ? "#" : item.href}
                        className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                          isActive
                            ? "bg-teal-500/10 text-teal-400"
                            : item.badge
                            ? "text-slate-500 cursor-not-allowed"
                            : "text-slate-400 hover:bg-slate-800 hover:text-white"
                        }`}
                        onClick={item.badge ? (e) => e.preventDefault() : undefined}
                      >
                        <Icon className="w-5 h-5 flex-shrink-0" />
                        {!collapsed && (
                          <>
                            <span className="flex-1">{item.label}</span>
                            {item.badge && (
                              <span className="px-1.5 py-0.5 text-[10px] font-medium bg-slate-700 text-slate-400 rounded">
                                {item.badge}
                              </span>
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

        {/* Footer */}
        <div className="border-t border-slate-800 p-3">
          <button
            onClick={onSignOut}
            className="flex w-full items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
          >
            <LogOut className="w-5 h-5" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
