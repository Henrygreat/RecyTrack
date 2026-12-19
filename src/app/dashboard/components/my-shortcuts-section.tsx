"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  GripVertical,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import {
  canAccessNavItem,
  DASHBOARD_NAV_ITEMS_BY_ID,
  getPermittedShortcutItems,
  insertShortcutId,
  isPinnableNavItem,
  moveShortcutToSlot,
  sanitizeShortcutIds,
  shiftShortcutByOffset,
  type DashboardNavItem,
} from "@/lib/dashboard-navigation";
import { DashboardNavIcon } from "@/components/layout/dashboard-nav-icon";
import {
  SHORTCUT_DRAG_MIME,
  useShortcutEdit,
  type ActiveShortcutDrag,
} from "@/components/layout/shortcut-edit-context";
import { saveDashboardShortcuts } from "../shortcut-actions";

interface MyShortcutsSectionProps {
  organizationId: string;
  userRole: string;
  initialShortcutIds: string[];
}

export function MyShortcutsSection({
  organizationId,
  userRole,
  initialShortcutIds,
}: MyShortcutsSectionProps) {
  const {
    isEditingShortcuts,
    setIsEditingShortcuts,
    setPinnedShortcutIds,
    activeDrag,
    setActiveDrag,
  } = useShortcutEdit();

  const sanitizedInitial = useMemo(
    () => sanitizeShortcutIds(initialShortcutIds, userRole),
    [initialShortcutIds, userRole]
  );

  const [shortcutIds, setShortcutIds] = useState<string[]>(sanitizedInitial);
  const [isDragOverZone, setIsDragOverZone] = useState(false);
  const [dropSlotIndex, setDropSlotIndex] = useState<number | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const saveSeqRef = useRef(0);
  const cardRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const pickerInputRef = useRef<HTMLInputElement | null>(null);

  // Keep state synchronized when organisation switches or server props refresh
  useEffect(() => {
    setShortcutIds(sanitizedInitial);
  }, [organizationId, sanitizedInitial]);

  // Share pinned IDs with Sidebar so it marks already-pinned items and prevents duplicates
  useEffect(() => {
    setPinnedShortcutIds(shortcutIds);
  }, [shortcutIds, setPinnedShortcutIds]);

  // Focus picker search input when opened, and allow Escape to close
  useEffect(() => {
    if (!pickerOpen) return;
    const timer = window.setTimeout(() => {
      pickerInputRef.current?.focus();
    }, 20);
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickerOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKey);
    };
  }, [pickerOpen]);

  const permittedItems = useMemo(
    () => getPermittedShortcutItems(userRole),
    [userRole]
  );

  const shortcutItems = useMemo(() => {
    const resolved: DashboardNavItem[] = [];
    for (const id of shortcutIds) {
      const item = DASHBOARD_NAV_ITEMS_BY_ID.get(id);
      if (item && isPinnableNavItem(item) && canAccessNavItem(item, userRole)) {
        resolved.push(item);
      }
    }
    return resolved;
  }, [shortcutIds, userRole]);

  const pinnedSet = useMemo(() => new Set(shortcutIds), [shortcutIds]);

  const filteredPickerGroups = useMemo(() => {
    const term = pickerQuery.trim().toLowerCase();
    const matching = term
      ? permittedItems.filter(
          (item) =>
            item.label.toLowerCase().includes(term) ||
            item.group.toLowerCase().includes(term)
        )
      : permittedItems;

    const grouped = new Map<string, DashboardNavItem[]>();
    for (const item of matching) {
      const existing = grouped.get(item.group) ?? [];
      existing.push(item);
      grouped.set(item.group, existing);
    }
    return Array.from(grouped.entries());
  }, [permittedItems, pickerQuery]);

  const persistShortcuts = useCallback(
    async (
      nextIds: string[],
      previousIds: string[],
      announcement?: string
    ) => {
      const seq = ++saveSeqRef.current;
      setShortcutIds(nextIds);
      setErrorMessage(null);
      setIsSaving(true);
      if (announcement) {
        setStatusMessage(announcement);
      }

      try {
        const result = await saveDashboardShortcuts(nextIds);
        // Ignore out-of-order responses if a newer mutation already started
        if (seq !== saveSeqRef.current) return;

        if (!result.success) {
          setShortcutIds(previousIds);
          setErrorMessage(result.error || "Could not save shortcuts.");
          setStatusMessage(null);
        } else {
          setShortcutIds(result.shortcuts);
        }
      } catch {
        if (seq !== saveSeqRef.current) return;
        setShortcutIds(previousIds);
        setErrorMessage("Could not save shortcuts. Please try again.");
        setStatusMessage(null);
      } finally {
        if (seq === saveSeqRef.current) {
          setIsSaving(false);
        }
      }
    },
    []
  );

  const handleAddShortcut = useCallback(
    (itemId: string, targetIndex?: number) => {
      const item = DASHBOARD_NAV_ITEMS_BY_ID.get(itemId);
      if (!item || !isPinnableNavItem(item) || !canAccessNavItem(item, userRole)) {
        return;
      }

      const { nextIds, added } = insertShortcutId(shortcutIds, itemId, targetIndex);
      if (!added) {
        setStatusMessage(`${item.label} is already in My Shortcuts.`);
        return;
      }

      void persistShortcuts(
        nextIds,
        shortcutIds,
        `Pinned ${item.label} to My Shortcuts.`
      );
    },
    [persistShortcuts, shortcutIds, userRole]
  );

  const handleRemoveShortcut = useCallback(
    (itemId: string) => {
      const item = DASHBOARD_NAV_ITEMS_BY_ID.get(itemId);
      const nextIds = shortcutIds.filter((id) => id !== itemId);
      if (nextIds.length === shortcutIds.length) return;

      void persistShortcuts(
        nextIds,
        shortcutIds,
        item ? `Removed ${item.label} from My Shortcuts.` : "Removed shortcut."
      );
    },
    [persistShortcuts, shortcutIds]
  );

  const handleShiftShortcut = useCallback(
    (index: number, offset: -1 | 1, preserveFocusId?: string) => {
      const item = shortcutItems[index];
      if (!item) return;

      const nextIds = shiftShortcutByOffset(shortcutIds, index, offset);
      if (nextIds.every((id, i) => id === shortcutIds[i])) return;

      const newPosition = index + offset + 1;
      void persistShortcuts(
        nextIds,
        shortcutIds,
        `Moved ${item.label} to position ${newPosition} of ${shortcutIds.length}.`
      );

      if (preserveFocusId) {
        window.requestAnimationFrame(() => {
          cardRefs.current.get(preserveFocusId)?.focus();
        });
      }
    },
    [persistShortcuts, shortcutIds, shortcutItems]
  );

  const handleCardKeyDown = (
    e: KeyboardEvent<HTMLDivElement>,
    index: number,
    item: DashboardNavItem
  ) => {
    if (!isEditingShortcuts) return;
    // Only handle direct card keyboard shortcuts when focus is on the card container itself
    if (e.target !== e.currentTarget) return;

    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      handleShiftShortcut(index, -1, item.id);
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      handleShiftShortcut(index, 1, item.id);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      handleRemoveShortcut(item.id);
    }
  };

  const parseDragPayload = (e: DragEvent): ActiveShortcutDrag | null => {
    const raw = e.dataTransfer.getData(SHORTCUT_DRAG_MIME);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as Partial<ActiveShortcutDrag>;
        if (
          (parsed.source === "sidebar" || parsed.source === "shortcuts") &&
          typeof parsed.id === "string"
        ) {
          return { source: parsed.source, id: parsed.id };
        }
      } catch {
        // Fallback below
      }
    }

    if (activeDrag) return activeDrag;

    const plain = e.dataTransfer.getData("text/plain")?.trim();
    if (plain && DASHBOARD_NAV_ITEMS_BY_ID.has(plain)) {
      return {
        source: shortcutIds.includes(plain) ? "shortcuts" : "sidebar",
        id: plain,
      };
    }

    return null;
  };

  const handleZoneDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (!isEditingShortcuts) return;
    e.preventDefault();
    e.dataTransfer.dropEffect =
      activeDrag?.source === "shortcuts" ? "move" : "copy";
    if (!isDragOverZone) {
      setIsDragOverZone(true);
    }
    if (dropSlotIndex === null) {
      setDropSlotIndex(shortcutItems.length);
    }
  };

  const handleZoneDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setIsDragOverZone(false);
      setDropSlotIndex(null);
    }
  };

  const handleCardDragOver = (
    e: DragEvent<HTMLDivElement>,
    index: number
  ) => {
    if (!isEditingShortcuts) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect =
      activeDrag?.source === "shortcuts" ? "move" : "copy";

    const rect = e.currentTarget.getBoundingClientRect();
    const isBefore = e.clientX < rect.left + rect.width / 2;
    const nextSlot = isBefore ? index : index + 1;

    setIsDragOverZone(true);
    if (dropSlotIndex !== nextSlot) {
      setDropSlotIndex(nextSlot);
    }
  };

  const handleZoneDrop = (e: DragEvent<HTMLDivElement>) => {
    if (!isEditingShortcuts) return;
    e.preventDefault();

    const payload = parseDragPayload(e);
    const targetSlot =
      dropSlotIndex !== null ? dropSlotIndex : shortcutIds.length;

    setIsDragOverZone(false);
    setDropSlotIndex(null);
    setActiveDrag(null);

    if (!payload) return;

    const item = DASHBOARD_NAV_ITEMS_BY_ID.get(payload.id);
    if (!item || !isPinnableNavItem(item) || !canAccessNavItem(item, userRole)) {
      return;
    }

    const existingIndex = shortcutIds.indexOf(payload.id);

    if (payload.source === "shortcuts" && existingIndex !== -1) {
      const nextIds = moveShortcutToSlot(shortcutIds, existingIndex, targetSlot);
      if (nextIds.every((id, i) => id === shortcutIds[i])) return;
      const finalPos = nextIds.indexOf(payload.id) + 1;
      void persistShortcuts(
        nextIds,
        shortcutIds,
        `Moved ${item.label} to position ${finalPos} of ${nextIds.length}.`
      );
      return;
    }

    // Adding from sidebar (prevent duplicates)
    if (existingIndex !== -1) {
      setStatusMessage(`${item.label} is already in My Shortcuts.`);
      return;
    }

    handleAddShortcut(payload.id, targetSlot);
  };

  const toggleEditMode = () => {
    const next = !isEditingShortcuts;
    setIsEditingShortcuts(next);
    setIsDragOverZone(false);
    setDropSlotIndex(null);
    setActiveDrag(null);
    setErrorMessage(null);
    if (!next) {
      setPickerOpen(false);
      setPickerQuery("");
      setStatusMessage(null);
    }
  };

  const hasAvailableToAdd = permittedItems.some((item) => !pinnedSet.has(item.id));

  return (
    <section
      aria-labelledby="my-shortcuts-heading"
      className="rounded-2xl bg-white p-5 shadow-[0_2px_10px_rgb(15_23_42_/_0.03)] border border-slate-200/70"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl bg-[#eef9ee] text-[#007e00]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2
                id="my-shortcuts-heading"
                className="text-base font-bold text-slate-900"
              >
                My Shortcuts
              </h2>
              {shortcutItems.length > 0 && (
                <span className="rounded-full bg-[#f4f6f9] px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                  {shortcutItems.length}
                </span>
              )}
              {isEditingShortcuts && (
                <span className="rounded-full bg-[#eef9ee] px-2.5 py-0.5 text-[11px] font-semibold text-[#007e00]">
                  Edit mode
                </span>
              )}
              {isSaving && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007e00]" />
                  Saving...
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              Pin your frequently used modules for one-click access
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isEditingShortcuts && (
            <button
              type="button"
              onClick={() => {
                setPickerQuery("");
                setPickerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#007e00]/30 bg-[#eef9ee] px-3.5 py-1.5 text-xs font-semibold text-[#007e00] hover:bg-[#d5f0d5] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add shortcut
            </button>
          )}
          <button
            type="button"
            onClick={toggleEditMode}
            aria-pressed={isEditingShortcuts}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              isEditingShortcuts
                ? "bg-[#007e00] text-white hover:bg-[#006600] shadow-xs"
                : "border border-slate-200 bg-white text-slate-700 hover:border-[#007e00]/50 hover:text-[#007e00]"
            }`}
          >
            {isEditingShortcuts ? (
              <>
                <Check className="h-3.5 w-3.5" />
                Done
              </>
            ) : (
              <>
                <SlidersHorizontal className="h-3.5 w-3.5" />
                Customise
              </>
            )}
          </button>
        </div>
      </div>

      {/* Screen-reader & inline feedback */}
      <div aria-live="polite" className="sr-only">
        {statusMessage || ""}
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="rounded p-0.5 hover:bg-rose-100"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {isEditingShortcuts && statusMessage && !errorMessage && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#007e00]/20 bg-[#eef9ee]/70 px-3.5 py-2 text-xs font-medium text-[#005a00]">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="rounded p-0.5 hover:bg-[#d5f0d5]"
            aria-label="Dismiss message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Content / Drop Target */}
      {isEditingShortcuts ? (
        <div
          data-testid="my-shortcuts-dropzone"
          onDragOver={handleZoneDragOver}
          onDragLeave={handleZoneDragLeave}
          onDrop={handleZoneDrop}
          className={`rounded-2xl border-2 border-dashed p-4 transition-all ${
            isDragOverZone
              ? "border-[#007e00] bg-[#eef9ee]/70 ring-2 ring-[#007e00]/20"
              : "border-[#007e00]/35 bg-[#f4f6f9]/65"
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Drag permitted items from the sidebar here, drag cards to reorder, or use{" "}
              <button
                type="button"
                onClick={() => {
                  setPickerQuery("");
                  setPickerOpen(true);
                }}
                className="font-semibold text-[#007e00] underline-offset-2 hover:underline"
              >
                Add shortcut
              </button>
              .
            </span>
            <span className="text-[11px] text-slate-500">
              Keyboard: focus a card and press Left / Right arrows to reorder
            </span>
          </div>

          {shortcutItems.length === 0 ? (
            <div
              className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center transition-colors ${
                isDragOverZone
                  ? "border-[#007e00] bg-white"
                  : "border-slate-300 bg-white/80"
              }`}
            >
              {isDragOverZone && (
                <div
                  data-testid="shortcut-insertion-marker"
                  className="mb-3 h-1.5 w-24 rounded-full bg-[#007e00] shadow-[0_0_0_4px_rgba(0,126,0,0.18)]"
                />
              )}
              <p className="text-sm font-semibold text-slate-800">
                {isDragOverZone
                  ? "Release to pin module here"
                  : "Drop a sidebar module here to pin it"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                On mobile or with a collapsed sidebar, click{" "}
                <span className="font-semibold text-slate-700">Add shortcut</span> above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {shortcutItems.map((item, index) => {
                const isDraggingThis =
                  activeDrag?.source === "shortcuts" && activeDrag.id === item.id;
                const showMarkerBefore =
                  isDragOverZone && dropSlotIndex === index;
                const showMarkerAfter =
                  isDragOverZone &&
                  index === shortcutItems.length - 1 &&
                  dropSlotIndex === shortcutItems.length;

                return (
                  <div
                    key={item.id}
                    ref={(el) => {
                      cardRefs.current.set(item.id, el);
                    }}
                    tabIndex={0}
                    role="group"
                    aria-label={`${item.label} shortcut, position ${index + 1} of ${shortcutItems.length}. Use Left or Right arrow keys to reorder.`}
                    draggable
                    onKeyDown={(e) => handleCardKeyDown(e, index, item)}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData(
                        SHORTCUT_DRAG_MIME,
                        JSON.stringify({ source: "shortcuts", id: item.id })
                      );
                      e.dataTransfer.setData("text/plain", item.id);
                      setActiveDrag({ source: "shortcuts", id: item.id });
                    }}
                    onDragEnd={() => {
                      setActiveDrag(null);
                      setIsDragOverZone(false);
                      setDropSlotIndex(null);
                    }}
                    onDragOver={(e) => handleCardDragOver(e, index)}
                    className={`relative flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-xs transition-all cursor-grab active:cursor-grabbing focus:outline-none focus:ring-2 focus:ring-[#007e00] ${
                      isDraggingThis
                        ? "opacity-45 border-[#007e00] scale-[0.98]"
                        : "border-slate-200 hover:border-[#007e00]/60"
                    }`}
                  >
                    {/* Insertion Marker BEFORE this card */}
                    {showMarkerBefore && (
                      <div
                        data-testid="shortcut-insertion-marker"
                        aria-hidden="true"
                        className="pointer-events-none absolute -left-2.5 top-1 bottom-1 z-20 flex flex-col items-center justify-between"
                      >
                        <span className="h-2.5 w-2.5 rounded-full bg-[#007e00] ring-2 ring-white" />
                        <span className="w-1 flex-1 rounded-full bg-[#007e00] shadow-[0_0_0_3px_rgba(0,126,0,0.18)]" />
                        <span className="h-2.5 w-2.5 rounded-full bg-[#007e00] ring-2 ring-white" />
                      </div>
                    )}

                    {/* Insertion Marker AFTER the last card */}
                    {showMarkerAfter && (
                      <div
                        data-testid="shortcut-insertion-marker"
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-2.5 top-1 bottom-1 z-20 flex flex-col items-center justify-between"
                      >
                        <span className="h-2.5 w-2.5 rounded-full bg-[#007e00] ring-2 ring-white" />
                        <span className="w-1 flex-1 rounded-full bg-[#007e00] shadow-[0_0_0_3px_rgba(0,126,0,0.18)]" />
                        <span className="h-2.5 w-2.5 rounded-full bg-[#007e00] ring-2 ring-white" />
                      </div>
                    )}

                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-[#eef9ee] text-[#007e00]">
                          <DashboardNavIcon name={item.icon} className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {item.label}
                          </p>
                          <p className="text-xs font-medium text-slate-500 truncate">
                            {item.group}
                          </p>
                        </div>
                      </div>
                      <GripVertical
                        className="h-4 w-4 flex-shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    </div>

                    {/* Keyboard-accessible reorder & remove controls */}
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleShiftShortcut(index, -1)}
                          disabled={index === 0}
                          aria-label={`Move ${item.label} earlier`}
                          title="Move earlier"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#007e00] hover:text-[#007e00] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShiftShortcut(index, 1)}
                          disabled={index === shortcutItems.length - 1}
                          aria-label={`Move ${item.label} later`}
                          title="Move later"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#007e00] hover:text-[#007e00] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                        >
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveShortcut(item.id)}
                        aria-label={`Remove ${item.label} from My Shortcuts`}
                        title="Remove shortcut"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50 transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* End Drop Tile */}
              {hasAvailableToAdd && (
                <button
                  type="button"
                  onClick={() => {
                    setPickerQuery("");
                    setPickerOpen(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    e.dataTransfer.dropEffect =
                      activeDrag?.source === "shortcuts" ? "move" : "copy";
                    setIsDragOverZone(true);
                    setDropSlotIndex(shortcutItems.length);
                  }}
                  className={`flex min-h-[108px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed p-4 text-xs font-semibold transition-colors ${
                    isDragOverZone && dropSlotIndex === shortcutItems.length
                      ? "border-[#007e00] bg-[#eef9ee] text-[#007e00]"
                      : "border-slate-300 bg-white/70 text-slate-600 hover:border-[#007e00]/60 hover:text-[#007e00]"
                  }`}
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {isDragOverZone && dropSlotIndex === shortcutItems.length
                      ? "Drop here"
                      : "Add shortcut"}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      ) : shortcutItems.length === 0 ? (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 rounded-2xl border border-dashed border-slate-200 bg-[#f4f6f9]/70 px-5 py-5">
          <div>
            <p className="text-sm font-semibold text-slate-900">
              No shortcuts pinned yet
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              Click <span className="font-semibold text-slate-800">Customise</span> to drag
              modules like Certificates, Asset Inventory, or Reports from the sidebar — or pick
              them from the menu.
            </p>
          </div>
          <button
            type="button"
            onClick={toggleEditMode}
            className="inline-flex flex-shrink-0 items-center gap-1.5 rounded-full bg-[#007e00] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006600] transition-colors shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            Add shortcuts
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {shortcutItems.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#f4f6f9]/60 p-4 transition-all hover:border-[#007e00]/50 hover:bg-[#eef9ee]/45 hover:shadow-xs"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-white text-[#007e00] shadow-xs ring-1 ring-slate-200/60 group-hover:bg-[#007e00] group-hover:text-white group-hover:ring-[#007e00] transition-colors">
                  <DashboardNavIcon name={item.icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate group-hover:text-[#006600]">
                    {item.label}
                  </p>
                  <p className="text-xs font-medium text-slate-500 truncate">
                    {item.group}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 flex-shrink-0 text-slate-400 group-hover:text-[#007e00] group-hover:translate-x-0.5 transition-all" />
            </Link>
          ))}
        </div>
      )}

      {/* Searchable "Add shortcut" Picker Modal (great for mobile & collapsed sidebar) */}
      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-shortcut-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPickerOpen(false);
            }
          }}
        >
          <div className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h3
                  id="add-shortcut-modal-title"
                  className="text-base font-bold text-slate-900"
                >
                  Add shortcut
                </h3>
                <p className="text-xs text-slate-500">
                  Choose from modules available to your role
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                aria-label="Close Add shortcut picker"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="border-b border-slate-100 px-5 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={pickerInputRef}
                  type="text"
                  value={pickerQuery}
                  onChange={(e) => setPickerQuery(e.target.value)}
                  placeholder="Search modules (e.g. Certificates, Asset Inventory, Reports)..."
                  aria-label="Search modules to add as shortcuts"
                  className="w-full rounded-xl border border-slate-200 bg-[#f4f6f9] pl-9 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#007e00] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007e00]/20"
                />
                {pickerQuery && (
                  <button
                    type="button"
                    onClick={() => setPickerQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-4">
              {filteredPickerGroups.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No permitted modules match &ldquo;{pickerQuery}&rdquo;.
                </p>
              ) : (
                filteredPickerGroups.map(([groupLabel, items]) => (
                  <div key={groupLabel}>
                    <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {groupLabel}
                    </p>
                    <div className="space-y-1.5">
                      {items.map((item) => {
                        const isPinned = pinnedSet.has(item.id);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            disabled={isPinned}
                            onClick={() => handleAddShortcut(item.id)}
                            className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                              isPinned
                                ? "border-slate-100 bg-slate-50 text-slate-400 cursor-not-allowed"
                                : "border-slate-200/80 bg-white text-slate-800 hover:border-[#007e00] hover:bg-[#eef9ee]/50"
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg ${
                                  isPinned
                                    ? "bg-slate-100 text-slate-400"
                                    : "bg-[#eef9ee] text-[#007e00]"
                                }`}
                              >
                                <DashboardNavIcon name={item.icon} className="h-4 w-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">{item.label}</p>
                                <p className="text-[11px] text-slate-500 truncate">{item.href}</p>
                              </div>
                            </div>
                            {isPinned ? (
                              <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-[#eef9ee] px-2.5 py-1 text-[11px] font-semibold text-[#007e00]">
                                <Check className="h-3 w-3" />
                                Pinned
                              </span>
                            ) : (
                              <span className="inline-flex flex-shrink-0 items-center gap-1 rounded-full bg-[#007e00] px-2.5 py-1 text-[11px] font-semibold text-white">
                                <Plus className="h-3 w-3" />
                                Add
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3">
              <span className="text-xs text-slate-600">
                {shortcutIds.length} module{shortcutIds.length === 1 ? "" : "s"} pinned
              </span>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-full bg-[#007e00] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#006600] transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
