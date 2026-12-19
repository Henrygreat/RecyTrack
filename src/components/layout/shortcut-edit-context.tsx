"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";

export const SHORTCUT_DRAG_MIME = "application/x-recytrack-shortcut";

export interface ActiveShortcutDrag {
  source: "sidebar" | "shortcuts";
  id: string;
}

interface ShortcutEditContextValue {
  isEditingShortcuts: boolean;
  setIsEditingShortcuts: (editing: boolean) => void;
  pinnedShortcutIds: string[];
  setPinnedShortcutIds: (ids: string[]) => void;
  activeDrag: ActiveShortcutDrag | null;
  setActiveDrag: (drag: ActiveShortcutDrag | null) => void;
}

const ShortcutEditContext = createContext<ShortcutEditContextValue | null>(null);

export function ShortcutEditProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [isEditingShortcuts, setIsEditingShortcuts] = useState(false);
  const [pinnedShortcutIds, setPinnedShortcutIds] = useState<string[]>([]);
  const [activeDrag, setActiveDrag] = useState<ActiveShortcutDrag | null>(null);

  // Exit edit mode automatically when leaving the Overview page
  useEffect(() => {
    if (pathname !== "/dashboard") {
      setIsEditingShortcuts(false);
      setActiveDrag(null);
    }
  }, [pathname]);

  const value = useMemo<ShortcutEditContextValue>(
    () => ({
      isEditingShortcuts,
      setIsEditingShortcuts,
      pinnedShortcutIds,
      setPinnedShortcutIds,
      activeDrag,
      setActiveDrag,
    }),
    [isEditingShortcuts, pinnedShortcutIds, activeDrag]
  );

  return (
    <ShortcutEditContext.Provider value={value}>
      {children}
    </ShortcutEditContext.Provider>
  );
}

export function useShortcutEdit(): ShortcutEditContextValue {
  const ctx = useContext(ShortcutEditContext);
  if (!ctx) {
    return {
      isEditingShortcuts: false,
      setIsEditingShortcuts: () => {},
      pinnedShortcutIds: [],
      setPinnedShortcutIds: () => {},
      activeDrag: null,
      setActiveDrag: () => {},
    };
  }
  return ctx;
}
