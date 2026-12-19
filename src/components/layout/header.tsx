"use client";

import Link from "next/link";
import { Menu, Search, Settings, BarChart3 } from "lucide-react";
import { GlobalSearch } from "./global-search";
import { NotificationBell } from "./notification-bell";
import { UserProfileMenu } from "./user-profile-menu";

interface HeaderProps {
  onMenuClick?: () => void;
  showMenuButton?: boolean;
  userName: string | null;
  userEmail: string;
  organizationName: string;
  userRole: string;
  onSignOut: () => void;
}

export function Header({
  onMenuClick,
  showMenuButton = false,
  userName,
  userEmail,
  organizationName,
  userRole,
  onSignOut,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200/80 bg-[#f4f6f9]/95 backdrop-blur px-4 sm:px-6">
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        {showMenuButton && (
          <button
            onClick={onMenuClick}
            className="p-2 rounded-full bg-white shadow-xs border border-slate-200/70 hover:bg-slate-50 transition-colors lg:hidden"
            aria-label="Toggle menu"
          >
            <Menu className="w-5 h-5 text-slate-600" />
          </button>
        )}

        {/* Pill Global Search */}
        <GlobalSearch />

        {/* Mobile search trigger */}
        <button
          className="p-2 rounded-full bg-white shadow-xs border border-slate-200/70 hover:bg-slate-50 transition-colors sm:hidden"
          aria-label="Search"
          onClick={() => {}}
        >
          <Search className="w-5 h-5 text-slate-600" />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href="/dashboard/settings"
          title="Settings"
          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full bg-[#e8ecf4] text-[#5b6787] hover:bg-[#007e00] hover:text-white transition-colors"
        >
          <Settings className="h-4 w-4" />
        </Link>
        <Link
          href="/dashboard/reports"
          title="Reports & Analytics"
          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full bg-[#e8ecf4] text-[#5b6787] hover:bg-[#007e00] hover:text-white transition-colors"
        >
          <BarChart3 className="h-4 w-4" />
        </Link>

        {/* Notifications */}
        <NotificationBell />

        {/* User menu */}
        <UserProfileMenu
          userName={userName}
          userEmail={userEmail}
          organizationName={organizationName}
          userRole={userRole}
          onSignOut={onSignOut}
        />
      </div>
    </header>
  );
}
