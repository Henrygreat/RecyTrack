"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Wallet,
  Plus,
  Trash2,
  CheckCircle,
  Loader2,
  TrendingUp,
  Banknote,
  Clock,
  Tag,
  ArrowRight,
  X,
  Sparkles,
  Camera,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { submitBuybackRequest } from "../commercial-portal-actions";

interface FundsClientProps {
  effectiveRebatePct: number;
  approvedBalance: number;
  paidTotal: number;
  pendingRebates: number;
  sites: Array<{ id: string; name: string; postcode: string }>;
  resoldAssets: Array<{
    id: string;
    assetId: string;
    assetTag: string;
    deviceName: string;
    category: string;
    revenueCategory: string;
    netResaleAmount: number;
    rebateApplicable: boolean;
    sharePct: number;
    customerEarned: number;
    rebatePaid: boolean;
    realizedAt: string;
  }>;
  buybackRequests: Array<{
    id: string;
    reference: string;
    status: string;
    itemEstimate: number;
    estimatedAssetValue: number | null;
    summary: string;
    details: string | null;
    photos: string[];
    siteName: string;
    createdAt: string;
  }>;
}

const MAX_BUYBACK_PHOTOS = 6;
const MAX_PHOTO_WIDTH = 1024;

async function compressBuybackPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const scale = img.width > MAX_PHOTO_WIDTH ? MAX_PHOTO_WIDTH / img.width : 1;
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Image processing unavailable"));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

interface DraftBuybackItem {
  category: string;
  makeModel: string;
  specs: string;
  condition: "EXCELLENT" | "GOOD" | "FAIR" | "FAULTY_PARTS";
  quantity: number;
}

const DEVICE_CATEGORIES = [
  "Laptops",
  "Apple MacBooks",
  "Desktops / Workstations",
  "Servers & Storage",
  "Monitors",
  "Smartphones & Tablets",
  "Networking Switches / Routers",
  "Components (RAM / SSD / GPU)",
];

function formatGBP(pence: number): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function FundsClient({
  effectiveRebatePct,
  approvedBalance,
  paidTotal,
  pendingRebates,
  sites,
  resoldAssets,
  buybackRequests,
}: FundsClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [showSellModal, setShowSellModal] = useState(false);
  const [siteId, setSiteId] = useState(sites[0]?.id || "");
  const [payoutPreference, setPayoutPreference] = useState<"BACS_PAYOUT" | "ACCOUNT_CREDIT">(
    "BACS_PAYOUT"
  );
  const [expectedValuePounds, setExpectedValuePounds] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [items, setItems] = useState<DraftBuybackItem[]>([
    {
      category: "Laptops",
      makeModel: "",
      specs: "",
      condition: "GOOD",
      quantity: 1,
    },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  const totalResaleEarnings = resoldAssets.reduce((sum, r) => sum + r.customerEarned, 0);

  const addDeviceRow = () => {
    setItems((prev) => [
      ...prev,
      { category: "Laptops", makeModel: "", specs: "", condition: "GOOD", quantity: 1 },
    ]);
  };

  const updateDeviceRow = (index: number, patch: Partial<DraftBuybackItem>) => {
    setItems((prev) => prev.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const removeDeviceRow = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remaining = MAX_BUYBACK_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`You can attach up to ${MAX_BUYBACK_PHOTOS} equipment photos per valuation request.`);
      return;
    }

    setUploadingPhotos(true);
    setError(null);
    try {
      const selected = files.slice(0, remaining);
      const compressed = await Promise.all(selected.map(compressBuybackPhoto));
      setPhotos((prev) => [...prev, ...compressed]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process selected photo");
    } finally {
      setUploadingPhotos(false);
      e.target.value = "";
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitBuyback = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await submitBuybackRequest({
        siteId,
        payoutPreference,
        expectedValuePounds: expectedValuePounds
          ? parseFloat(expectedValuePounds)
          : undefined,
        notes: notes || undefined,
        items: items.map((i) => ({
          category: i.category,
          makeModel: i.makeModel,
          specs: i.specs || undefined,
          condition: i.condition,
          quantity: i.quantity,
        })),
        photos,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccessRef(res.reference || "Submitted");
        setShowSellModal(false);
        setExpectedValuePounds("");
        setNotes("");
        setPhotos([]);
        setItems([
          { category: "Laptops", makeModel: "", specs: "", condition: "GOOD", quantity: 1 },
        ]);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800 mb-2">
              <Sparkles className="h-3.5 w-3.5" />
              IT Buyback &amp; Revenue Share ({effectiveRebatePct}% standard share)
            </div>
            <h1 className="text-2xl font-bold text-slate-900">
              Sell Equipment &amp; Customer Funds
            </h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Turn retired laptops, servers, desktops, and mobile devices into cash payouts (BACS)
              or service credits. Submit surplus stock for a free buyback valuation and track your
              resale earnings per device.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setError(null);
                setShowSellModal(true);
              }}
              disabled={sites.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
            >
              <Tag className="h-4 w-4" />
              Sell Equipment / Get Valuation
            </button>
            <Link
              href="/portal/rebates"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Rebate Statements
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>

      {successRef && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" />
          <div>
            <p className="font-semibold">
              Buyback valuation request submitted ({successRef})
            </p>
            <p className="text-xs mt-0.5">
              Our remarketing team will review your equipment list and send a buyback offer to your Quotes tab.
            </p>
          </div>
        </div>
      )}

      {/* Earnings KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">Available / Approved</p>
              <Wallet className="h-4 w-4 text-teal-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-teal-700 font-mono">
              {formatGBP(approvedBalance)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Approved for BACS or credit</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">Paid Out to Date</p>
              <Banknote className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-emerald-700 font-mono">
              {formatGBP(paidTotal)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Settled rebate payouts</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">Pending Statements</p>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-amber-600 font-mono">
              {formatGBP(pendingRebates)}
            </p>
            <p className="mt-1 text-xs text-slate-500">Calculated &amp; awaiting sign-off</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase text-slate-500">Resold Assets Earned</p>
              <TrendingUp className="h-4 w-4 text-blue-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 font-mono">
              {formatGBP(totalResaleEarnings)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Across {resoldAssets.length} remarketed device{resoldAssets.length === 1 ? "" : "s"}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Resold Equipment Earnings Table */}
        <div className="lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4 text-teal-600" />
                Earnings by Resold Equipment ({resoldAssets.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {resoldAssets.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <Wallet className="mx-auto h-10 w-10 text-slate-300" />
                  <p className="mt-3 text-sm font-medium text-slate-700">
                    No resold equipment recorded yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                    When reusable laptops, servers, or phones from your collections are refurbished
                    and sold, your device-by-device resale proceeds and rebate share appear here.
                  </p>
                  {sites.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowSellModal(true)}
                      className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700"
                    >
                      <Tag className="h-3.5 w-3.5" />
                      Submit Equipment to Sell
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                        <th className="px-4 py-3">Asset</th>
                        <th className="px-4 py-3">Device</th>
                        <th className="px-4 py-3">Date Sold</th>
                        <th className="px-4 py-3 text-right">Resale Value</th>
                        <th className="px-4 py-3 text-right">Your Share</th>
                        <th className="px-4 py-3 text-right">You Earned</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {resoldAssets.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <Link
                              href={`/portal/assets/${item.assetId}`}
                              className="font-mono text-xs font-semibold text-teal-700 hover:underline"
                            >
                              {item.assetTag}
                            </Link>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{item.deviceName}</p>
                            <p className="text-xs text-slate-400">
                              {item.revenueCategory.replace("REVENUE_", "").replace(/_/g, " ")}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500">
                            {new Date(item.realizedAt).toLocaleDateString("en-GB")}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-slate-700">
                            {formatGBP(item.netResaleAmount)}
                          </td>
                          <td className="px-4 py-3 text-right text-xs text-slate-600">
                            {item.rebateApplicable ? `${item.sharePct}%` : "N/A"}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                            {formatGBP(item.customerEarned)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Your Buyback Requests */}
        <div className="lg:col-span-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Tag className="h-4 w-4 text-teal-600" />
                Buyback Valuation Requests ({buybackRequests.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {buybackRequests.length === 0 ? (
                <p className="p-6 text-xs text-slate-500">
                  No buyback requests submitted yet. Click &ldquo;Sell Equipment&rdquo; above to get
                  an offer on retired working hardware.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {buybackRequests.map((req) => (
                    <Link
                      key={req.id}
                      href={`/portal/collections/${req.id}`}
                      className="block p-4 hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-teal-700">
                          {req.reference}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-slate-900">{req.summary}</p>
                      {req.details && (
                        <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{req.details}</p>
                      )}
                      {req.photos.length > 0 && (
                        <div className="mt-2 flex items-center gap-1.5">
                          {req.photos.slice(0, 4).map((photo, idx) => (
                            <div
                              key={idx}
                              className="h-10 w-10 overflow-hidden rounded-md border border-slate-200 bg-slate-100"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={photo}
                                alt={`Equipment ${idx + 1}`}
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ))}
                          {req.photos.length > 4 && (
                            <span className="text-[11px] font-medium text-slate-500">
                              +{req.photos.length - 4} more
                            </span>
                          )}
                        </div>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        {req.siteName} • {new Date(req.createdAt).toLocaleDateString("en-GB")}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Sell Equipment / Request Buyback Valuation Modal */}
      {showSellModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Sell Your Equipment — Request Buyback Valuation
                </h2>
                <p className="text-xs text-slate-500">
                  List the IT assets you&apos;d like to sell. We&apos;ll send a valuation quote and handle certified data erasure + collection.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSellModal(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBuyback} className="space-y-5 p-6">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Collection Site *
                  </label>
                  <select
                    value={siteId}
                    onChange={(e) => setSiteId(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.postcode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Preferred Payout Method *
                  </label>
                  <select
                    value={payoutPreference}
                    onChange={(e) =>
                      setPayoutPreference(
                        e.target.value as "BACS_PAYOUT" | "ACCOUNT_CREDIT"
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="BACS_PAYOUT">Cash Payout via Bank Transfer (BACS)</option>
                    <option value="ACCOUNT_CREDIT">Credit Offset Against Recycling Invoices</option>
                  </select>
                </div>
              </div>

              {/* Equipment List */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold uppercase text-slate-600">
                    Equipment to Sell
                  </label>
                  <button
                    type="button"
                    onClick={addDeviceRow}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Another Model
                  </button>
                </div>

                <div className="space-y-3">
                  {items.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <select
                          value={item.category}
                          onChange={(e) =>
                            updateDeviceRow(idx, { category: e.target.value })
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          {DEVICE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          required
                          value={item.makeModel}
                          onChange={(e) =>
                            updateDeviceRow(idx, { makeModel: e.target.value })
                          }
                          placeholder="Make & Model (e.g. Dell Latitude 5420 / MacBook Pro M2)"
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={item.specs}
                          onChange={(e) => updateDeviceRow(idx, { specs: e.target.value })}
                          placeholder="Specs (e.g. i5 11th Gen, 16GB, 512GB SSD)"
                          className="sm:col-span-6 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <select
                          value={item.condition}
                          onChange={(e) =>
                            updateDeviceRow(idx, {
                              condition: e.target.value as DraftBuybackItem["condition"],
                            })
                          }
                          className="sm:col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                        >
                          <option value="EXCELLENT">Grade A (Excellent)</option>
                          <option value="GOOD">Grade B (Good)</option>
                          <option value="FAIR">Grade C (Fair)</option>
                          <option value="FAULTY_PARTS">Faulty / Spares</option>
                        </select>
                        <div className="sm:col-span-3 flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            required
                            value={item.quantity}
                            onChange={(e) =>
                              updateDeviceRow(idx, {
                                quantity: parseInt(e.target.value, 10) || 1,
                              })
                            }
                            placeholder="Qty"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          />
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDeviceRow(idx)}
                              className="p-1 text-slate-400 hover:text-red-600"
                              aria-label="Remove item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Target / Expected Value (£, optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={expectedValuePounds}
                    onChange={(e) => setExpectedValuePounds(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Additional Notes
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Chargers included? MDM/BIOS unlocked?"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* Equipment Photos Upload */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase text-slate-600">
                    <Camera className="h-3.5 w-3.5 text-teal-600" />
                    Equipment Photos ({photos.length}/{MAX_BUYBACK_PHOTOS})
                  </label>
                  {photos.length < MAX_BUYBACK_PHOTOS && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-700 hover:bg-teal-100">
                      {uploadingPhotos ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Camera className="h-3.5 w-3.5" />
                      )}
                      Upload Photos
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handlePhotoUpload}
                        disabled={uploadingPhotos}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>

                {photos.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-3 text-xs text-slate-500">
                    Optional — attach up to {MAX_BUYBACK_PHOTOS} photos of the devices, cosmetic condition, spec stickers, or pallet/cage layout for a faster, more accurate buyback offer.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {photos.map((photo, idx) => (
                      <div
                        key={idx}
                        className="relative aspect-square overflow-hidden rounded-lg border border-slate-200 bg-slate-100"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo}
                          alt={`Equipment preview ${idx + 1}`}
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removePhoto(idx)}
                          className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white hover:bg-red-600"
                          aria-label={`Remove photo ${idx + 1}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSellModal(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isPending || uploadingPhotos}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Tag className="h-4 w-4" />
                  )}
                  Submit for Valuation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
