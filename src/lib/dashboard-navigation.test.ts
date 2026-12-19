import { describe, expect, it } from "vitest";
import {
  canAccessNavItem,
  DASHBOARD_NAV_ITEMS_BY_ID,
  getPermittedNavGroups,
  getPermittedShortcutItems,
  insertShortcutId,
  moveShortcutToSlot,
  sanitizeShortcutIds,
  shiftShortcutByOffset,
} from "./dashboard-navigation";

describe("dashboard-navigation & shortcuts", () => {
  it("reuses exact sidebar labels, icons and destinations for Certificates, Asset Inventory and Reports", () => {
    const certificates = DASHBOARD_NAV_ITEMS_BY_ID.get("certificates");
    const assets = DASHBOARD_NAV_ITEMS_BY_ID.get("assets");
    const reports = DASHBOARD_NAV_ITEMS_BY_ID.get("reports");

    expect(certificates).toMatchObject({
      id: "certificates",
      label: "Certificates",
      href: "/dashboard/certificates",
      icon: "award",
    });
    expect(assets).toMatchObject({
      id: "assets",
      label: "Asset Inventory",
      href: "/dashboard/assets",
      icon: "box",
    });
    expect(reports).toMatchObject({
      id: "reports",
      label: "Reports",
      href: "/dashboard/reports",
      icon: "bar-chart-3",
    });
  });

  it("pins modules in order, prevents duplicates, and supports drag-slot & keyboard reordering", () => {
    let ids: string[] = [];

    // Pin Certificates, Asset Inventory, Reports
    let res = insertShortcutId(ids, "certificates");
    expect(res.added).toBe(true);
    ids = res.nextIds;

    res = insertShortcutId(ids, "assets");
    expect(res.added).toBe(true);
    ids = res.nextIds;

    res = insertShortcutId(ids, "reports");
    expect(res.added).toBe(true);
    ids = res.nextIds;

    expect(ids).toEqual(["certificates", "assets", "reports"]);

    // Duplicate prevention
    const dup = insertShortcutId(ids, "assets", 0);
    expect(dup.added).toBe(false);
    expect(dup.nextIds).toEqual(["certificates", "assets", "reports"]);

    // Insert at a specific slot
    const inserted = insertShortcutId(ids, "collections", 1);
    expect(inserted.added).toBe(true);
    expect(inserted.nextIds).toEqual([
      "certificates",
      "collections",
      "assets",
      "reports",
    ]);

    // Drag Reports (index 2) before Certificates (slot 0)
    const afterDrag = moveShortcutToSlot(ids, 2, 0);
    expect(afterDrag).toEqual(["reports", "certificates", "assets"]);

    // Keyboard shift left / right
    const shiftedLeft = shiftShortcutByOffset(afterDrag, 2, -1);
    expect(shiftedLeft).toEqual(["reports", "assets", "certificates"]);

    const shiftedRight = shiftShortcutByOffset(shiftedLeft, 0, 1);
    expect(shiftedRight).toEqual(["assets", "reports", "certificates"]);

    // Boundary shifts are safe no-ops
    expect(shiftShortcutByOffset(shiftedRight, 0, -1)).toEqual(shiftedRight);
    expect(shiftShortcutByOffset(shiftedRight, 2, 1)).toEqual(shiftedRight);
  });

  it("enforces module permissions and hides shortcuts the user no longer has access to", () => {
    const saved = ["certificates", "assets", "reports", "users", "dashboard", "unknown"];

    // OWNER can access Certificates, Asset Inventory, Reports, and Users (but Dashboard is non-pinnable)
    expect(sanitizeShortcutIds(saved, "OWNER")).toEqual([
      "certificates",
      "assets",
      "reports",
      "users",
    ]);

    // OPERATIONS (staff, non-admin) loses Users but keeps Certificates, Asset Inventory, Reports
    expect(sanitizeShortcutIds(saved, "OPERATIONS")).toEqual([
      "certificates",
      "assets",
      "reports",
    ]);

    // DRIVER loses Certificates, Reports, and Users, keeping only Asset Inventory
    expect(sanitizeShortcutIds(saved, "DRIVER")).toEqual(["assets"]);

    // Sidebar nav groups and picker items match role permissions
    const driverItems = getPermittedShortcutItems("DRIVER");
    expect(driverItems.some((i) => i.id === "assets")).toBe(true);
    expect(driverItems.some((i) => i.id === "certificates")).toBe(false);
    expect(driverItems.some((i) => i.id === "reports")).toBe(false);
    expect(driverItems.some((i) => i.id === "users")).toBe(false);

    const driverGroups = getPermittedNavGroups("DRIVER");
    expect(driverGroups.some((g) => g.label === "Administration")).toBe(false);
    expect(driverGroups.some((g) => g.label === "Compliance")).toBe(false);

    const usersItem = DASHBOARD_NAV_ITEMS_BY_ID.get("users")!;
    expect(canAccessNavItem(usersItem, "ADMIN")).toBe(true);
    expect(canAccessNavItem(usersItem, "WAREHOUSE")).toBe(false);
  });
});
