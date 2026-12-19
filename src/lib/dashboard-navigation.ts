import type { Role } from "@prisma/client";

export const ADMIN_ROLES: readonly Role[] = ["OWNER", "ADMIN"];
export const MANAGEMENT_ROLES: readonly Role[] = ["OWNER", "ADMIN", "OPERATIONS"];
export const STAFF_ROLES: readonly Role[] = ["OWNER", "ADMIN", "OPERATIONS", "WAREHOUSE"];

export type DashboardNavIconName =
  | "layout-dashboard"
  | "users"
  | "package"
  | "calendar"
  | "truck"
  | "box"
  | "qr-code"
  | "clipboard-check"
  | "warehouse"
  | "shield-alert"
  | "git-branch"
  | "shield"
  | "award"
  | "file-text"
  | "alert-triangle"
  | "receipt"
  | "piggy-bank"
  | "bar-chart-3"
  | "user-cog"
  | "user-plus"
  | "settings"
  | "message-circle";

export interface DashboardNavItem {
  id: string;
  label: string;
  href: string;
  group: string;
  icon: DashboardNavIconName;
  /**
   * Roles allowed to access this module.
   * When omitted, any active organisation member in the internal dashboard may access it.
   */
  allowedRoles?: readonly Role[];
  /**
   * Whether this item can be pinned to "My Shortcuts". Defaults to true.
   */
  pinnable?: boolean;
}

export interface DashboardNavGroup {
  label: string;
  items: DashboardNavItem[];
}

export const DASHBOARD_NAV_GROUPS: readonly DashboardNavGroup[] = [
  {
    label: "Operations",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        href: "/dashboard",
        group: "Operations",
        icon: "layout-dashboard",
        pinnable: false,
      },
      {
        id: "customers",
        label: "Customers",
        href: "/dashboard/customers",
        group: "Operations",
        icon: "users",
      },
      {
        id: "collections",
        label: "Collections",
        href: "/dashboard/collections",
        group: "Operations",
        icon: "package",
      },
      {
        id: "routes",
        label: "Route Calendar",
        href: "/dashboard/routes",
        group: "Operations",
        icon: "calendar",
      },
      {
        id: "driver",
        label: "Driver Queue",
        href: "/dashboard/driver",
        group: "Operations",
        icon: "truck",
      },
      {
        id: "support",
        label: "Support Chat",
        href: "/dashboard/support",
        group: "Operations",
        icon: "message-circle",
        allowedRoles: MANAGEMENT_ROLES,
      },
    ],
  },
  {
    label: "Asset Management",
    items: [
      {
        id: "assets",
        label: "Asset Inventory",
        href: "/dashboard/assets",
        group: "Asset Management",
        icon: "box",
      },
      {
        id: "scan",
        label: "Scan Mode",
        href: "/dashboard/scan",
        group: "Asset Management",
        icon: "qr-code",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "inspections",
        label: "Inspections",
        href: "/dashboard/inspections",
        group: "Asset Management",
        icon: "clipboard-check",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "warehouse",
        label: "Warehouse",
        href: "/dashboard/warehouse",
        group: "Asset Management",
        icon: "warehouse",
      },
      {
        id: "quarantine",
        label: "Quarantine",
        href: "/dashboard/quarantine",
        group: "Asset Management",
        icon: "shield-alert",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "custody",
        label: "Chain of Custody",
        href: "/dashboard/custody",
        group: "Asset Management",
        icon: "git-branch",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "destruction",
        label: "Data Destruction",
        href: "/dashboard/destruction",
        group: "Asset Management",
        icon: "shield",
        allowedRoles: STAFF_ROLES,
      },
    ],
  },
  {
    label: "Compliance",
    items: [
      {
        id: "certificates",
        label: "Certificates",
        href: "/dashboard/certificates",
        group: "Compliance",
        icon: "award",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "compliance",
        label: "Compliance Centre",
        href: "/dashboard/compliance",
        group: "Compliance",
        icon: "shield-alert",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "compliance-policies",
        label: "Policies",
        href: "/dashboard/compliance/policies",
        group: "Compliance",
        icon: "file-text",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "compliance-exceptions",
        label: "Exceptions",
        href: "/dashboard/compliance/exceptions",
        group: "Compliance",
        icon: "alert-triangle",
        allowedRoles: STAFF_ROLES,
      },
      {
        id: "compliance-audits",
        label: "Audits",
        href: "/dashboard/compliance/audits",
        group: "Compliance",
        icon: "clipboard-check",
        allowedRoles: STAFF_ROLES,
      },
    ],
  },
  {
    label: "Business",
    items: [
      {
        id: "quotes",
        label: "Quotes",
        href: "/dashboard/quotes",
        group: "Business",
        icon: "receipt",
      },
      {
        id: "rebates",
        label: "Rebates",
        href: "/dashboard/rebates",
        group: "Business",
        icon: "piggy-bank",
      },
      {
        id: "documents",
        label: "Documents",
        href: "/dashboard/documents",
        group: "Business",
        icon: "file-text",
      },
      {
        id: "reports",
        label: "Reports",
        href: "/dashboard/reports",
        group: "Business",
        icon: "bar-chart-3",
        allowedRoles: STAFF_ROLES,
      },
    ],
  },
  {
    label: "Administration",
    items: [
      {
        id: "users",
        label: "Users",
        href: "/dashboard/users",
        group: "Administration",
        icon: "user-cog",
        allowedRoles: ADMIN_ROLES,
      },
      {
        id: "registrations",
        label: "Registrations",
        href: "/dashboard/registrations",
        group: "Administration",
        icon: "user-plus",
        allowedRoles: ADMIN_ROLES,
      },
    ],
  },
];

export const ALL_DASHBOARD_NAV_ITEMS: readonly DashboardNavItem[] =
  DASHBOARD_NAV_GROUPS.flatMap((group) => group.items);

export const DASHBOARD_NAV_ITEMS_BY_ID: ReadonlyMap<string, DashboardNavItem> = new Map(
  ALL_DASHBOARD_NAV_ITEMS.map((item) => [item.id, item])
);

export function canAccessNavItem(item: DashboardNavItem, role: string): boolean {
  if (!item.allowedRoles) return true;
  return item.allowedRoles.includes(role as Role);
}

export function isPinnableNavItem(item: DashboardNavItem): boolean {
  return item.pinnable !== false;
}

export function getPermittedNavGroups(role: string): DashboardNavGroup[] {
  return DASHBOARD_NAV_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => canAccessNavItem(item, role)),
  })).filter((group) => group.items.length > 0);
}

export function getPermittedShortcutItems(role: string): DashboardNavItem[] {
  return ALL_DASHBOARD_NAV_ITEMS.filter(
    (item) => isPinnableNavItem(item) && canAccessNavItem(item, role)
  );
}

/**
 * Filter a list of shortcut IDs so it contains only unique, pinnable modules
 * permitted for the user's current role, preserving the saved order.
 */
export function sanitizeShortcutIds(rawIds: unknown, role: string): string[] {
  if (!Array.isArray(rawIds)) return [];

  const seen = new Set<string>();
  const valid: string[] = [];

  for (const entry of rawIds) {
    if (typeof entry !== "string") continue;
    const id = entry.trim();
    if (!id || seen.has(id)) continue;

    const item = DASHBOARD_NAV_ITEMS_BY_ID.get(id);
    if (!item || !isPinnableNavItem(item) || !canAccessNavItem(item, role)) {
      continue;
    }

    seen.add(id);
    valid.push(id);
  }

  return valid;
}

/**
 * Insert a shortcut ID at a specific index.
 * Prevents duplicates: if the ID already exists, returns the original list unchanged.
 */
export function insertShortcutId(
  currentIds: readonly string[],
  shortcutId: string,
  targetIndex?: number
): { nextIds: string[]; added: boolean } {
  if (currentIds.includes(shortcutId)) {
    return { nextIds: [...currentIds], added: false };
  }

  const nextIds = [...currentIds];
  const clampedIndex =
    typeof targetIndex === "number"
      ? Math.max(0, Math.min(targetIndex, nextIds.length))
      : nextIds.length;

  nextIds.splice(clampedIndex, 0, shortcutId);
  return { nextIds, added: true };
}

/**
 * Move an existing shortcut from `fromIndex` to `insertBeforeIndex` (slot index in the pre-move array).
 */
export function moveShortcutToSlot(
  currentIds: readonly string[],
  fromIndex: number,
  insertBeforeIndex: number
): string[] {
  if (
    fromIndex < 0 ||
    fromIndex >= currentIds.length ||
    insertBeforeIndex < 0 ||
    insertBeforeIndex > currentIds.length
  ) {
    return [...currentIds];
  }

  // Dropping immediately before or after itself is a no-op
  if (insertBeforeIndex === fromIndex || insertBeforeIndex === fromIndex + 1) {
    return [...currentIds];
  }

  const nextIds = [...currentIds];
  const [moved] = nextIds.splice(fromIndex, 1);
  const adjustedIndex =
    insertBeforeIndex > fromIndex ? insertBeforeIndex - 1 : insertBeforeIndex;
  nextIds.splice(adjustedIndex, 0, moved);
  return nextIds;
}

/**
 * Swap an item one step earlier (-1) or later (+1) for keyboard reordering.
 */
export function shiftShortcutByOffset(
  currentIds: readonly string[],
  index: number,
  offset: -1 | 1
): string[] {
  const targetIndex = index + offset;
  if (index < 0 || index >= currentIds.length) return [...currentIds];
  if (targetIndex < 0 || targetIndex >= currentIds.length) return [...currentIds];

  const nextIds = [...currentIds];
  const [moved] = nextIds.splice(index, 1);
  nextIds.splice(targetIndex, 0, moved);
  return nextIds;
}
