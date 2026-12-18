"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Box,
  CheckCircle,
  Loader2,
  MapPin,
  Truck,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requestContainerDelivery } from "../portal-features-actions";

interface DeliveryRequestClientProps {
  sites: Array<{
    id: string;
    name: string;
    address: string;
    postcode: string;
    contactName: string | null;
    contactPhone: string | null;
  }>;
  recentDeliveries: Array<{
    id: string;
    reference: string;
    status: string;
    requestedDate: string | null;
    summary: string;
    siteName: string;
    createdAt: string;
  }>;
}

const CONTAINERS = [
  {
    id: "LOCKABLE_ROLL_CAGE" as const,
    name: "Lockable Roll Cage",
    desc: "Ideal for laptops, desktops, servers & bulk office IT.",
  },
  {
    id: "WEEE_WHEELIE_BIN" as const,
    name: "WEEE Wheelie Bin (240L)",
    desc: "For peripherals, cables, keyboards, mice & small electronics.",
  },
  {
    id: "PALLET_BOX" as const,
    name: "Heavy-Duty Pallet Box",
    desc: "High-capacity Gaylord / pallet box for warehouse clearances.",
  },
  {
    id: "MEDIA_CONSOLE" as const,
    name: "Secure Data Media Console",
    desc: "Tamper-evident console for HDDs, SSDs, tapes & mobile phones.",
  },
  {
    id: "BATTERY_BIN" as const,
    name: "Hazardous Battery Drum",
    desc: "UN-approved storage drum for lithium-ion & UPS batteries.",
  },
];

export function DeliveryRequestClient({
  sites,
  recentDeliveries,
}: DeliveryRequestClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 2);
  const defaultDate = tomorrow.toISOString().slice(0, 10);

  const [siteId, setSiteId] = useState(sites[0]?.id || "");
  const [containerType, setContainerType] = useState<
    "LOCKABLE_ROLL_CAGE" | "WEEE_WHEELIE_BIN" | "PALLET_BOX" | "BATTERY_BIN" | "MEDIA_CONSOLE"
  >("LOCKABLE_ROLL_CAGE");
  const [quantity, setQuantity] = useState("1");
  const [preferredDate, setPreferredDate] = useState(defaultDate);
  const [contactName, setContactName] = useState(sites[0]?.contactName || "");
  const [contactPhone, setContactPhone] = useState(sites[0]?.contactPhone || "");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successRef, setSuccessRef] = useState<string | null>(null);

  const handleSiteChange = (nextSiteId: string) => {
    setSiteId(nextSiteId);
    const matched = sites.find((s) => s.id === nextSiteId);
    if (matched) {
      setContactName(matched.contactName || "");
      setContactPhone(matched.contactPhone || "");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessRef(null);

    startTransition(async () => {
      const res = await requestContainerDelivery({
        siteId,
        containerType,
        quantity: parseInt(quantity, 10) || 1,
        preferredDate,
        contactName,
        contactPhone: contactPhone || undefined,
        notes: notes || undefined,
      });

      if (res.error) {
        setError(res.error);
      } else {
        setSuccessRef(res.reference || "Requested");
        setNotes("");
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Request a Cage or Bin Delivery</h1>
        <p className="text-sm text-slate-500 mt-1">
          Order lockable cages, WEEE bins, or secure data consoles delivered straight to your business site.
        </p>
      </div>

      {sites.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <MapPin className="mx-auto h-10 w-10 text-slate-300" />
            <h3 className="mt-3 text-base font-semibold text-slate-900">Add a site first</h3>
            <p className="mt-1 text-sm text-slate-500">
              You need at least one active business location before requesting a cage or bin delivery.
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
                  <Truck className="h-4 w-4 text-teal-600" />
                  Delivery Details
                </CardTitle>
              </CardHeader>
              <CardContent>
                {successRef && (
                  <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
                    <CheckCircle className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" />
                    <div>
                      <p className="font-semibold">Delivery request submitted ({successRef})</p>
                      <p className="text-xs mt-0.5">
                        Our operations team has been notified and will confirm your drop-off date.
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
                      Delivery Location *
                    </label>
                    <select
                      value={siteId}
                      onChange={(e) => handleSiteChange(e.target.value)}
                      required
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    >
                      {sites.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — {s.address}, {s.postcode}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-2">
                      Container Type *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CONTAINERS.map((c) => {
                        const selected = containerType === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setContainerType(c.id)}
                            className={`rounded-xl border p-3 text-left transition-all ${
                              selected
                                ? "border-teal-600 bg-teal-50/70 ring-1 ring-teal-600"
                                : "border-slate-200 bg-white hover:bg-slate-50"
                            }`}
                          >
                            <p className="text-sm font-semibold text-slate-900">{c.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{c.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Quantity *
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        required
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Preferred Delivery Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={preferredDate}
                        onChange={(e) => setPreferredDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        On-site Contact Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Reception / Facilities contact"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                        Contact Phone
                      </label>
                      <input
                        type="tel"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="020 7946 0000"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                      Access &amp; Drop-off Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Loading bay height limits, reception sign-in, lift access..."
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
                      <Box className="h-4 w-4" />
                    )}
                    Submit Delivery Request
                  </button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-5">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Delivery Requests</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {recentDeliveries.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500">
                    No cage or bin deliveries requested yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {recentDeliveries.map((item) => (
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
                          {item.siteName}
                          {item.requestedDate
                            ? ` • Requested for ${new Date(item.requestedDate).toLocaleDateString("en-GB")}`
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
