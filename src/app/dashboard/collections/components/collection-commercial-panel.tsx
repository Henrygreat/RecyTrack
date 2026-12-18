"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Receipt,
  TrendingUp,
  Plus,
  Trash2,
  Ban,
  RotateCcw,
  Loader2,
  PoundSterling,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  addCollectionCharge,
  toggleWaiveCollectionCharge,
  deleteCollectionCharge,
  addCollectionCost,
  deleteCollectionCost,
  recordAssetResaleRevenue,
} from "../commercial-actions";
import type { CostCategory, RevenueCategory, ServiceType } from "@prisma/client";

interface ChargeItem {
  id: string;
  serviceType: ServiceType;
  description: string;
  quantity: number;
  unit: string | null;
  unitPrice: number;
  lineTotal: number;
  taxRate: number;
  taxAmount: number;
  isWaived: boolean;
  waiveReason: string | null;
}

interface CostItem {
  id: string;
  costCategory: CostCategory;
  description: string;
  amount: number;
  sourceType: string | null;
  recordedByName: string | null;
}

interface CollectionAssetOption {
  id: string;
  assetTag: string;
  label: string;
}

interface CollectionCommercialPanelProps {
  collectionId: string;
  isFreeCollection: boolean;
  chargeableStatus: string;
  rebateAmount: number;
  assetRevenueTotal: number;
  charges: ChargeItem[];
  costs: CostItem[];
  assets?: CollectionAssetOption[];
  canManage: boolean;
}

const SERVICE_OPTIONS: Array<{ value: ServiceType; label: string }> = [
  { value: "COLLECTION", label: "Collection Service" },
  { value: "TRANSPORT_SCHEDULED", label: "Scheduled Transport" },
  { value: "TRANSPORT_DEDICATED", label: "Dedicated Transport" },
  { value: "TRANSPORT_URGENT", label: "Urgent Transport" },
  { value: "DATA_ERASURE_STANDARD", label: "Standard Erasure" },
  { value: "DATA_ERASURE_CERTIFIED", label: "Certified Erasure" },
  { value: "PHYSICAL_DESTRUCTION", label: "Physical Destruction" },
  { value: "RECYCLING", label: "WEEE Recycling" },
  { value: "DOCUMENTATION", label: "Documentation" },
];

const COST_OPTIONS: Array<{ value: CostCategory; label: string }> = [
  { value: "COST_TRANSPORT_FUEL", label: "Transport — Fuel" },
  { value: "COST_TRANSPORT_VEHICLE", label: "Transport — Vehicle" },
  { value: "COST_TRANSPORT_DRIVER", label: "Transport — Driver Labour" },
  { value: "COST_TRANSPORT_TOLLS", label: "Transport — Tolls/Congestion" },
  { value: "COST_PROCESSING_LABOUR", label: "Warehouse Processing Labour" },
  { value: "COST_PROCESSING_MATERIALS", label: "Packaging & Materials" },
  { value: "COST_DATA_ERASURE", label: "Data Erasure Licences" },
  { value: "COST_DESTRUCTION", label: "Shredding / Destruction" },
  { value: "COST_DISPOSAL", label: "WEEE / Waste Disposal" },
  { value: "COST_OVERHEAD", label: "Allocated Overhead" },
  { value: "COST_OTHER", label: "Other Cost" },
];

function formatGBP(pence: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function CollectionCommercialPanel({
  collectionId,
  isFreeCollection,
  chargeableStatus,
  rebateAmount,
  assetRevenueTotal,
  charges,
  costs,
  assets = [],
  canManage,
}: CollectionCommercialPanelProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showAddCharge, setShowAddCharge] = useState(false);
  const [showAddCost, setShowAddCost] = useState(false);
  const [showAddRevenue, setShowAddRevenue] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add charge state
  const [serviceType, setServiceType] = useState<ServiceType>("TRANSPORT_DEDICATED");
  const [chargeDesc, setChargeDesc] = useState("");
  const [chargeQty, setChargeQty] = useState("1");
  const [chargePrice, setChargePrice] = useState("");
  const [chargeVat, setChargeVat] = useState("20");

  // Add cost state
  const [costCategory, setCostCategory] = useState<CostCategory>("COST_TRANSPORT_FUEL");
  const [costDesc, setCostDesc] = useState("");
  const [costAmount, setCostAmount] = useState("");

  // Add asset resale revenue state
  const [revAssetId, setRevAssetId] = useState(assets[0]?.id || "");
  const [revCategory, setRevCategory] = useState<RevenueCategory>("REVENUE_RESALE");
  const [revDesc, setRevDesc] = useState("Refurbished resale");
  const [revGross, setRevGross] = useState("");
  const [revRebatePct, setRevRebatePct] = useState("20");
  const [revRebateApplicable, setRevRebateApplicable] = useState(true);

  const activeCharges = charges.filter((c) => !c.isWaived);
  const serviceRevenue = activeCharges.reduce((sum, c) => sum + c.lineTotal, 0);
  const serviceTax = activeCharges.reduce((sum, c) => sum + c.taxAmount, 0);
  const customerTotal = serviceRevenue + serviceTax;
  const totalCosts = costs.reduce((sum, c) => sum + c.amount, 0);
  const totalRevenue = serviceRevenue + assetRevenueTotal;
  const netMargin = totalRevenue - totalCosts - rebateAmount;
  const marginPct = totalRevenue > 0 ? Math.round((netMargin / totalRevenue) * 100) : 0;

  const handleAddCharge = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addCollectionCharge({
        collectionId,
        serviceType,
        description: chargeDesc,
        quantity: parseInt(chargeQty, 10) || 1,
        unitPricePounds: parseFloat(chargePrice) || 0,
        taxRate: parseFloat(chargeVat) || 0,
      });
      if (result.error) {
        setError(result.error);
      } else {
        setChargeDesc("");
        setChargePrice("");
        setChargeQty("1");
        setShowAddCharge(false);
        router.refresh();
      }
    });
  };

  const handleAddCost = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await addCollectionCost({
        collectionId,
        costCategory,
        description: costDesc,
        amountPounds: parseFloat(costAmount) || 0,
      });
      if (result.error) {
        setError(result.error);
      } else {
        setCostDesc("");
        setCostAmount("");
        setShowAddCost(false);
        router.refresh();
      }
    });
  };

  const handleAddRevenue = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await recordAssetResaleRevenue({
        collectionId,
        assetId: revAssetId,
        revenueCategory: revCategory,
        description: revDesc,
        grossAmountPounds: parseFloat(revGross) || 0,
        rebateApplicable: revRebateApplicable,
        rebatePercentage: parseFloat(revRebatePct) || 0,
      });
      if (result.error) {
        setError(result.error);
      } else {
        setRevGross("");
        setShowAddRevenue(false);
        router.refresh();
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <PoundSterling className="w-4 h-4 text-teal-600" />
            Commercial &amp; Profitability
          </CardTitle>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              isFreeCollection
                ? "bg-teal-50 text-teal-700"
                : "bg-amber-50 text-amber-700"
            }`}
          >
            {isFreeCollection ? "Free Collection" : chargeableStatus.replace("CHARGEABLE_", "")}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error}
          </div>
        )}

        {/* Margin Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
          <div>
            <p className="text-[11px] uppercase text-slate-500">Customer Charges</p>
            <p className="text-base font-bold text-slate-900 font-mono">
              {formatGBP(customerTotal)}
            </p>
            <p className="text-[11px] text-slate-400">ex VAT: {formatGBP(serviceRevenue)}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-slate-500">Asset Revenue</p>
            <p className="text-base font-bold text-teal-700 font-mono">
              {formatGBP(assetRevenueTotal)}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-slate-500">Internal Costs</p>
            <p className="text-base font-bold text-red-600 font-mono">
              {formatGBP(totalCosts)}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-slate-500 flex items-center gap-1">
              <TrendingUp className="h-3 w-3" /> Net Margin
            </p>
            <p
              className={`text-base font-bold font-mono ${
                netMargin >= 0 ? "text-green-700" : "text-red-600"
              }`}
            >
              {formatGBP(netMargin)}
            </p>
            <p className="text-[11px] text-slate-500">{marginPct}% margin</p>
          </div>
        </div>

        {/* Customer Charges */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
              <Receipt className="h-3.5 w-3.5 text-teal-600" />
              Customer Charges ({charges.length})
            </h4>
            {canManage && (
              <button
                type="button"
                onClick={() => setShowAddCharge((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Charge
              </button>
            )}
          </div>

          {showAddCharge && (
            <form
              onSubmit={handleAddCharge}
              className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={serviceType}
                  onChange={(e) => setServiceType(e.target.value as ServiceType)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {SERVICE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={chargeDesc}
                  onChange={(e) => setChargeDesc(e.target.value)}
                  placeholder="Charge description"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  min={1}
                  value={chargeQty}
                  onChange={(e) => setChargeQty(e.target.value)}
                  placeholder="Qty"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={chargePrice}
                  onChange={(e) => setChargePrice(e.target.value)}
                  placeholder="Unit price (£)"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={100}
                  value={chargeVat}
                  onChange={(e) => setChargeVat(e.target.value)}
                  placeholder="VAT %"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCharge(false)}
                  className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1 rounded-md bg-teal-600 px-3 py-1 text-xs font-medium text-white hover:bg-teal-700"
                >
                  {isPending && <Loader2 className="h-3 w-3 animate-spin" />}
                  Save Charge
                </button>
              </div>
            </form>
          )}

          {charges.length === 0 ? (
            <p className="text-xs text-slate-500">No billable charges recorded (free collection).</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {charges.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p
                      className={`font-medium ${
                        c.isWaived ? "line-through text-slate-400" : "text-slate-800"
                      }`}
                    >
                      {c.description}
                    </p>
                    <p className="text-slate-400">
                      {c.quantity} × {formatGBP(c.unitPrice)} + {c.taxRate}% VAT
                      {c.isWaived && c.waiveReason ? ` • Waived: ${c.waiveReason}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono font-semibold ${
                        c.isWaived ? "line-through text-slate-400" : "text-slate-900"
                      }`}
                    >
                      {formatGBP(c.lineTotal + c.taxAmount)}
                    </span>
                    {canManage && (
                      <>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await toggleWaiveCollectionCharge(c.id);
                              router.refresh();
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-amber-600"
                          title={c.isWaived ? "Restore charge" : "Waive charge"}
                        >
                          {c.isWaived ? (
                            <RotateCcw className="h-3.5 w-3.5" />
                          ) : (
                            <Ban className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            startTransition(async () => {
                              await deleteCollectionCharge(c.id);
                              router.refresh();
                            })
                          }
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete charge"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Internal Operational Costs (Staff Only) */}
        <div className="border-t border-slate-200 pt-4">
          <div className="flex items-center justify-between mb-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
              Internal Operational Costs — Staff Only ({costs.length})
            </h4>
            {canManage && (
              <button
                type="button"
                onClick={() => setShowAddCost((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-600 hover:text-teal-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Cost
              </button>
            )}
          </div>

          {showAddCost && (
            <form
              onSubmit={handleAddCost}
              className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={costCategory}
                  onChange={(e) => setCostCategory(e.target.value as CostCategory)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {COST_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={costDesc}
                  onChange={(e) => setCostDesc(e.target.value)}
                  placeholder="Cost description"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  required
                  value={costAmount}
                  onChange={(e) => setCostAmount(e.target.value)}
                  placeholder="Amount (£)"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddCost(false)}
                  className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1 text-xs font-medium text-white hover:bg-slate-800"
                >
                  {isPending && <Loader2 className="h-3 w-3 animate-spin" />}
                  Save Cost
                </button>
              </div>
            </form>
          )}

          {costs.length === 0 ? (
            <p className="text-xs text-slate-500">No internal costs logged for this collection.</p>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {costs.map((cost) => (
                <div
                  key={cost.id}
                  className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-800">{cost.description}</p>
                    <p className="text-slate-400">
                      {cost.costCategory.replace("COST_", "").replace(/_/g, " ")}
                      {cost.recordedByName ? ` • ${cost.recordedByName}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-red-700">
                      {formatGBP(cost.amount)}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          startTransition(async () => {
                            await deleteCollectionCost(cost.id);
                            router.refresh();
                          })
                        }
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete cost"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Record Asset Resale Revenue (feeds Customer Earnings & Rebates) */}
        {canManage && assets.length > 0 && (
          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Asset Resale Revenue &amp; Customer Rebate Share
              </h4>
              <button
                type="button"
                onClick={() => setShowAddRevenue((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Log Asset Sale
              </button>
            </div>

            {showAddRevenue && (
              <form
                onSubmit={handleAddRevenue}
                className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-2"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={revAssetId}
                    onChange={(e) => setRevAssetId(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {assets.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.assetTag} — {a.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={revCategory}
                    onChange={(e) => setRevCategory(e.target.value as RevenueCategory)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="REVENUE_RESALE">Direct Resale</option>
                    <option value="REVENUE_REFURBISHMENT">Refurbished Resale</option>
                    <option value="REVENUE_PARTS">Parts Sale</option>
                    <option value="REVENUE_SCRAP_METAL">Scrap Metal Recovery</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={revDesc}
                    onChange={(e) => setRevDesc(e.target.value)}
                    placeholder="Sale description"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={revGross}
                    onChange={(e) => setRevGross(e.target.value)}
                    placeholder="Resale amount (£)"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    max="100"
                    value={revRebatePct}
                    onChange={(e) => setRevRebatePct(e.target.value)}
                    disabled={!revRebateApplicable}
                    placeholder="Customer share %"
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:opacity-50"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-1.5 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={revRebateApplicable}
                      onChange={(e) => setRevRebateApplicable(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600"
                    />
                    Credit customer rebate share (visible in Portal Funds)
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAddRevenue(false)}
                      className="rounded-md px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-200"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isPending}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      {isPending && <Loader2 className="h-3 w-3 animate-spin" />}
                      Record Sale
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
