"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, Loader2 } from "lucide-react";
import { createInspection, type InspectionActionState } from "../actions";
import type { AssetCategory, AssetStatus } from "@prisma/client";
import {
  ASSET_CATEGORY_LABELS,
  PHYSICAL_CONDITION_LABELS,
  FUNCTIONAL_CONDITION_LABELS,
} from "@/lib/assets";

const INSPECTION_TYPES = [
  { value: "RECEIVING", label: "Receiving Inspection" },
  { value: "PERIODIC", label: "Periodic Inspection" },
  { value: "PRE_SALE", label: "Pre-Sale Check" },
  { value: "RANDOM", label: "Random Audit" },
  { value: "QUALITY_CONTROL", label: "Quality Control" },
  { value: "CUSTOMER_REQUEST", label: "Customer Request" },
  { value: "POST_REPAIR", label: "Post-Repair" },
];

const CONDITION_GRADES = [
  { value: "A", label: "Grade A - Excellent", description: "Like new, minimal wear" },
  { value: "B", label: "Grade B - Good", description: "Light wear, fully functional" },
  { value: "C", label: "Grade C - Fair", description: "Moderate wear, functional" },
  { value: "D", label: "Grade D - Poor", description: "Heavy wear, may have issues" },
  { value: "F", label: "Grade F - Faulty", description: "Non-functional or damaged" },
];

type Asset = {
  id: string;
  assetTag: string;
  manufacturer: string | null;
  model: string | null;
  category: AssetCategory;
  serialNumber: string | null;
  status: AssetStatus;
};

type Template = {
  id: string;
  name: string;
  category: AssetCategory;
  version: number;
};

type Props = {
  assets: Asset[];
  templates: Template[];
  preselectedAssetId?: string;
};

export function InspectionForm({ assets, templates, preselectedAssetId }: Props) {
  const router = useRouter();
  const [state, formAction, isPending] = useActionState<InspectionActionState, FormData>(
    createInspection,
    {}
  );
  const [selectedAssetId, setSelectedAssetId] = useState(preselectedAssetId || "");
  const [assetSearch, setAssetSearch] = useState("");
  const [remoteAssets, setRemoteAssets] = useState<Asset[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Merge initial server-loaded assets with any live search results (deduped by id)
  const allAssets = useMemo(() => {
    const map = new Map<string, Asset>();
    for (const a of assets) map.set(a.id, a);
    for (const a of remoteAssets) map.set(a.id, a);
    return Array.from(map.values());
  }, [assets, remoteAssets]);

  // Debounced live search against /api/assets/search so orgs with >250 assets always find matches
  useEffect(() => {
    const trimmed = assetSearch.trim();
    if (trimmed.length < 2) {
      setRemoteAssets([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/assets/search?q=${encodeURIComponent(trimmed)}&limit=30`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { assets?: Asset[] };
          setRemoteAssets(data.assets || []);
        }
      } catch (err) {
        if ((err as { name?: string })?.name !== "AbortError") {
          console.error("Inspection asset search error:", err);
        }
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [assetSearch]);

  // Client-side filtered options (always preserve currently selected asset)
  const visibleAssets = useMemo(() => {
    const term = assetSearch.trim().toLowerCase();
    if (!term) return allAssets;

    return allAssets.filter(
      (a) =>
        a.id === selectedAssetId ||
        a.assetTag.toLowerCase().includes(term) ||
        (a.serialNumber?.toLowerCase().includes(term) ?? false) ||
        (a.manufacturer?.toLowerCase().includes(term) ?? false) ||
        (a.model?.toLowerCase().includes(term) ?? false) ||
        a.status.toLowerCase().includes(term)
    );
  }, [allAssets, assetSearch, selectedAssetId]);

  const selectedAsset = allAssets.find((a) => a.id === selectedAssetId);
  const matchingTemplates = selectedAsset
    ? templates.filter((t) => t.category === selectedAsset.category)
    : [];

  useEffect(() => {
    if (state.success && state.inspectionId) {
      router.push(`/dashboard/inspections/${state.inspectionId}`);
    }
  }, [state.success, state.inspectionId, router]);

  return (
    <form action={formAction} className="space-y-6">
      {state.error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-600">
          {state.error}
        </div>
      )}

      {/* Asset Selection with Live Search */}
      <div className="space-y-2">
        <label htmlFor="assetId" className="block text-sm font-medium text-slate-700">
          Asset <span className="text-red-500">*</span>
        </label>

        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={assetSearch}
            onChange={(e) => setAssetSearch(e.target.value)}
            placeholder="Filter or search by asset tag, serial number, make, or model..."
            className="w-full pl-9 pr-9 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
          {isSearching && (
            <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-teal-600" />
          )}
        </div>

        <select
          id="assetId"
          name="assetId"
          required
          value={selectedAssetId}
          onChange={(e) => setSelectedAssetId(e.target.value)}
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="">
            {visibleAssets.length === 0
              ? "No matching assets found..."
              : `Select an asset (${visibleAssets.length} available)...`}
          </option>
          {visibleAssets.map((asset) => (
            <option key={asset.id} value={asset.id}>
              {asset.assetTag} — {ASSET_CATEGORY_LABELS[asset.category]}
              {asset.manufacturer || asset.model
                ? ` (${[asset.manufacturer, asset.model].filter(Boolean).join(" ")})`
                : ""}
              {` [${asset.status.replace(/_/g, " ")}]`}
            </option>
          ))}
        </select>

        {allAssets.length === 0 && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
            No assets exist in this organisation yet.{" "}
            <Link href="/dashboard/assets/new" className="font-semibold underline">
              Create an asset first
            </Link>
            .
          </p>
        )}

        {selectedAsset && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
            <span>
              <strong className="text-slate-800">Tag:</strong>{" "}
              <span className="font-mono">{selectedAsset.assetTag}</span>
            </span>
            <span>
              <strong className="text-slate-800">Serial:</strong>{" "}
              <span className="font-mono">{selectedAsset.serialNumber || "N/A"}</span>
            </span>
            <span>
              <strong className="text-slate-800">Status:</strong>{" "}
              {selectedAsset.status.replace(/_/g, " ")}
            </span>
          </div>
        )}
      </div>

      {/* Inspection Type */}
      <div>
        <label htmlFor="inspectionType" className="block text-sm font-medium text-slate-700 mb-1">
          Inspection Type <span className="text-red-500">*</span>
        </label>
        <select
          id="inspectionType"
          name="inspectionType"
          required
          defaultValue="RECEIVING"
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          {INSPECTION_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </div>

      {/* Template Selection */}
      {matchingTemplates.length > 0 && (
        <div>
          <label htmlFor="templateId" className="block text-sm font-medium text-slate-700 mb-1">
            Inspection Template (Optional)
          </label>
          <select
            id="templateId"
            name="templateId"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="">No template</option>
            {matchingTemplates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name} (v{template.version})
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">
            Templates provide a checklist for consistent inspections.
          </p>
        </div>
      )}

      <hr className="border-slate-200" />

      {/* Condition Assessment */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="physicalCondition" className="block text-sm font-medium text-slate-700 mb-1">
            Physical Condition
          </label>
          <select
            id="physicalCondition"
            name="physicalCondition"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="">Not assessed</option>
            {Object.entries(PHYSICAL_CONDITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="functionalCondition" className="block text-sm font-medium text-slate-700 mb-1">
            Functional Condition
          </label>
          <select
            id="functionalCondition"
            name="functionalCondition"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          >
            <option value="">Not assessed</option>
            {Object.entries(FUNCTIONAL_CONDITION_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Condition Grade */}
      <div>
        <label htmlFor="conditionGrade" className="block text-sm font-medium text-slate-700 mb-1">
          Overall Condition Grade
        </label>
        <select
          id="conditionGrade"
          name="conditionGrade"
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
          <option value="">Select grade...</option>
          {CONDITION_GRADES.map((grade) => (
            <option key={grade.value} value={grade.value}>
              {grade.label} — {grade.description}
            </option>
          ))}
        </select>
      </div>

      {/* Grade Rationale */}
      <div>
        <label htmlFor="gradeRationale" className="block text-sm font-medium text-slate-700 mb-1">
          Grade Rationale
        </label>
        <textarea
          id="gradeRationale"
          name="gradeRationale"
          rows={2}
          placeholder="Explain why this grade was assigned..."
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      <hr className="border-slate-200" />

      {/* Findings */}
      <div>
        <label htmlFor="findings" className="block text-sm font-medium text-slate-700 mb-1">
          Inspection Findings
        </label>
        <textarea
          id="findings"
          name="findings"
          rows={4}
          placeholder="Describe what was found during inspection..."
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {/* Recommended Action */}
      <div>
        <label htmlFor="recommendedAction" className="block text-sm font-medium text-slate-700 mb-1">
          Recommended Action
        </label>
        <textarea
          id="recommendedAction"
          name="recommendedAction"
          rows={2}
          placeholder="What should be done with this asset?"
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {/* Inspector Comments */}
      <div>
        <label htmlFor="inspectorComments" className="block text-sm font-medium text-slate-700 mb-1">
          Additional Comments
        </label>
        <textarea
          id="inspectorComments"
          name="inspectorComments"
          rows={2}
          placeholder="Any additional notes or observations..."
          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
        />
      </div>

      {/* Actions */}
      <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
        <button
          type="button"
          onClick={() => router.back()}
          className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isPending}
          className="px-4 py-2 text-sm font-medium text-white bg-teal-600 rounded-lg hover:bg-teal-700 transition-colors disabled:opacity-50"
        >
          {isPending ? "Creating..." : "Create Inspection"}
        </button>
      </div>
    </form>
  );
}
