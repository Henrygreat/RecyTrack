"use client";

import {
  LayoutDashboard,
  Users,
  Package,
  Calendar,
  Truck,
  Box,
  QrCode,
  ClipboardCheck,
  Warehouse,
  ShieldAlert,
  GitBranch,
  Shield,
  Award,
  FileText,
  AlertTriangle,
  Receipt,
  PiggyBank,
  BarChart3,
  UserCog,
  UserPlus,
  Settings,
  MessageCircle,
} from "lucide-react";
import type { DashboardNavIconName } from "@/lib/dashboard-navigation";

const ICON_MAP: Record<DashboardNavIconName, typeof LayoutDashboard> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  package: Package,
  calendar: Calendar,
  truck: Truck,
  box: Box,
  "qr-code": QrCode,
  "clipboard-check": ClipboardCheck,
  warehouse: Warehouse,
  "shield-alert": ShieldAlert,
  "git-branch": GitBranch,
  shield: Shield,
  award: Award,
  "file-text": FileText,
  "alert-triangle": AlertTriangle,
  receipt: Receipt,
  "piggy-bank": PiggyBank,
  "bar-chart-3": BarChart3,
  "user-cog": UserCog,
  "user-plus": UserPlus,
  settings: Settings,
  "message-circle": MessageCircle,
};

export function DashboardNavIcon({
  name,
  className = "w-4 h-4",
}: {
  name: DashboardNavIconName;
  className?: string;
}) {
  const Icon = ICON_MAP[name] || LayoutDashboard;
  return <Icon className={className} aria-hidden="true" />;
}
