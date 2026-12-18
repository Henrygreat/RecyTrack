"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  PackageCheck,
  CheckCircle,
  Loader2,
  MapPin,
  Shield,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requestCustomerDispatch } from "../portal-features-actions";

interface DispatchRequestClientProps {
  sites: Array<{
    id: string;
    name: string;
    address: string;
    postcode: string;
  }>;
  facilityName: string;
  facilityAddress: string;
  recentDispatches: Array<{
    id: string;
    reference: string;
    status: string;
    expectedDate: string | null;
    courier: string;
    summary: string;
    siteName: string;
  }>;
}

const EQUIPMENT_CATEGORIES = [
  "Laptops",
  "Desktops",
  "Servers",
  "Monitors",
  "Mobile Phones & Tablets",
  "Networking Gear",
  "Storage Media (HDD/SSD)",
  "Printers & Peripherals",
];

export function DispatchRequestClient({
  sites,
  facilityName,
  facilityAddress,
  recentDispatches,
}: DispatchRequestClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const arrivalDefault = new Date();
  arrivalDefault.setDate(arrivalDefault.getDate() + 3);

  const [siteId, setSiteId] = useState(sites[0]?.id || "");
  const [courierName, setCourierName] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [packageCount, setPackageCount] = useState("1");
  const [itemEstimate, setItemEstimate] = useState("10");
  const [expectedArrivalDate, setExpectedArrivalDate] = useState(
    arrivalDefault.toISOString().slice(0, 10)
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>(["Laptops"]);
  const [requiresDataErasure, setRequiresDataErasure] = useState(true);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessRef(null);

    if (selectedCategories.length === 0) {
      setError("Please select at least one equipment category");
      return;
    }

    startTransition(async () => {
      const res = await requestCustomerDispatch({
        siteId,
        courierName,
        trackingNumber: trackingNumber || undefined,
        packageCount: parseInt(packageCount, 10) || 1,
        itemEstimate: parseInt(itemEstimate, 10) || 1,
        expectedArrivalDate,
        equipmentCategories: selectedCategories,
        requiresDataErasure,
        notes: notes || undefined,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccessRef(res.reference || "Scheduled");
        setCourierName("");
        setTrackingNumber("");
        setNotes("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Request a Dispatch</h1>
        <p className="text-sm text-slate-500 mt-1">
          Pre-advise a courier or pallet delivery sent from your site to arrive at our recycling facility.
        </p>
      </div>

      {/* Receiving Facility Destination Card */}
      <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 flex items-start gap-3">
        <MapPin className="h-5 w-5 text-teal-600 mt-0.5 flex-shrink-0" />
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
            Ship Goods To ({facilityName})
          </p>
          <p className="text-sm font-medium text-teal-950 mt-0.5">{facilityAddress}</p>
          <p className="text-xs text-teal-700 mt-1">
            Label every parcel or pallet clearly with your dispatch reference once submitted so our warehouse can receive it immediately.
          </p>
        </div>
      </div>

      {sites.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <MapPin className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">Add a site first</h3>
            <p className="mt-1 text-sm text-slate-500">
              Register at least one origin site before scheduling an inbound dispatch.
            </p>
            <Link
              href="/portal/sites/new"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            >
              Add Site <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <PackageCheck className="h-4 w-4 text-teal-600" />
                  Inbound Dispatch Pre-Advice
                </CardTitle>
              </CardHeader>
              <CardContent>
                {successRef && (
                  <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
                    <CheckCircle className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" />
                    <div>
                      <p className="font-semibold">Dispatch registered — Reference: {successRef}</p>
                      <p className="text-xs mt-0.5">
                        Please write <span className="font-mono font-bold">{successRef}</span> on your shipping labels. Our warehouse team has been notified.
                      </p>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                      Dispatching From Site *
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Courier / Carrier *
                      </label>
                      <input
                        type="text"
                        required
                        value={courierName}
                        onChange={(e) => setCourierName(e.target.value)}
                        placeholder="e.g. DPD, DHL, Palletways, Own Van"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Tracking / Consignment Number
                      </label>
                      <input
                        type="text"
                        value={trackingNumber}
                        onChange={(e) => setTrackingNumber(e.target.value)}
                        placeholder="Optional tracking reference"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Boxes / Pallets *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={packageCount}
                        onChange={(e) => setPackageCount(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Estimated Items *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={itemEstimate}
                        onChange={(e) => setItemEstimate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Expected Arrival *
                      </label>
                      <input
                        type="date"
                        required
                        value={expectedArrivalDate}
                        onChange={(e) => setExpectedArrivalDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-2">
                      Equipment Categories *
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {EQUIPMENT_CATEGORIES.map((cat) => {
                        const active = selectedCategories.includes(cat);
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => toggleCategory(cat)}
                            className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? "bg-teal-600 text-white"
                                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={requiresDataErasure}
                      onChange={(e) => setRequiresDataErasure(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    <Shield className="h-4 w-4 text-teal-600 flex-shrink-0" />
                    <span className="text-xs font-medium text-slate-700">
                      Shipment contains data-bearing media requiring certified erasure / destruction
                    </span>
                  </label>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                      Additional Notes
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Serial list reference, PO number, or special handling..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isPending}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <PackageCheck className="h-4 w-4" />
                    )}
                    Schedule Inbound Dispatch
                  </button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Dispatches</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {recentDispatches.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">
                    No inbound dispatches scheduled yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentDispatches.map((item) => (
                      <Link
                        key={item.id}
                        href={`/portal/collections/${item.id}`}
                        className="block px-5 py-3.5 hover:bg-slate-50"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-teal-700">
                            {item.reference}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                            {item.status}
                          </span>
                        </div>
                        <p className="mt-1 text-sm font-medium text-slate-900">{item.summary}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          From {item.siteName}
                          {item.expectedDate
                            ? ` • ETA ${new Date(item.expectedDate).toLocaleDateString("en-GB")}`
                            : ""}
                        </p>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
