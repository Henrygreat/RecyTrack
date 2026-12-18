"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Award,
  Download,
  ExternalLink,
  FileCheck,
  FileSpreadsheet,
  FileText,
  Search,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface DocumentsHubClientProps {
  certificates: Array<{
    id: string;
    certificateNumber: string;
    certificateType: string;
    status: string;
    issueDate: string | null;
    totalMediaCount: number;
    verificationToken: string;
  }>;
  wasteNotes: Array<{
    id: string;
    reference: string;
    status: string;
    date: string;
    siteName: string;
    address: string;
    itemCount: number;
    signedBy: string | null;
  }>;
  complianceDocs: Array<{
    id: string;
    reference: string;
    title: string;
    description: string | null;
    category: string;
    fileName: string;
    fileUrl: string;
    version: number;
    updatedAt: string;
  }>;
}

type DocTab = "all" | "wtn" | "certificates" | "policies";

export function DocumentsHubClient({
  certificates,
  wasteNotes,
  complianceDocs,
}: DocumentsHubClientProps) {
  const [tab, setTab] = useState<DocTab>("all");
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();

  const filteredCerts = certificates.filter(
    (c) =>
      !term ||
      c.certificateNumber.toLowerCase().includes(term) ||
      c.certificateType.toLowerCase().includes(term)
  );

  const filteredWtns = wasteNotes.filter(
    (w) =>
      !term ||
      w.reference.toLowerCase().includes(term) ||
      w.siteName.toLowerCase().includes(term) ||
      w.address.toLowerCase().includes(term)
  );

  const filteredDocs = complianceDocs.filter(
    (d) =>
      !term ||
      d.title.toLowerCase().includes(term) ||
      d.reference.toLowerCase().includes(term) ||
      d.category.toLowerCase().includes(term)
  );

  const showWtn = tab === "all" || tab === "wtn";
  const showCerts = tab === "all" || tab === "certificates";
  const showPolicies = tab === "all" || tab === "policies";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Duty of Care &amp; Compliance Documents
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Access Waste Transfer Notes, Data Destruction Certificates, Stock Reports, and provider compliance records.
          </p>
        </div>
        <Link
          href="/portal/reports"
          className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
        >
          <FileSpreadsheet className="h-4 w-4" />
          Export Stock Reports
        </Link>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Waste Transfer Notes</p>
              <p className="text-xl font-bold text-slate-900">{wasteNotes.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Award className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Destruction Certificates</p>
              <p className="text-xl font-bold text-slate-900">{certificates.length}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Provider Licences &amp; Policies</p>
              <p className="text-xl font-bold text-slate-900">{complianceDocs.length}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "All Documents" },
            { id: "certificates", label: `Destruction Certificates (${certificates.length})` },
            { id: "wtn", label: `Waste Transfer Notes (${wasteNotes.length})` },
            { id: "policies", label: `Compliance & Licences (${complianceDocs.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as DocTab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === item.id
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter documents..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-teal-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Destruction & Erasure Certificates */}
      {showCerts && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Award className="h-4 w-4 text-emerald-600" />
              Data Erasure &amp; Destruction Notices ({filteredCerts.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {filteredCerts.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">No issued destruction certificates yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredCerts.map((cert) => (
                  <div
                    key={cert.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/portal/certificates/${cert.id}`}
                          className="font-mono text-sm font-semibold text-teal-700 hover:underline"
                        >
                          {cert.certificateNumber}
                        </Link>
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                          {cert.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {cert.certificateType.replace(/_/g, " ")} • {cert.totalMediaCount} media items
                        {cert.issueDate
                          ? ` • Issued ${new Date(cert.issueDate).toLocaleDateString("en-GB")}`
                          : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/verify/certificate/${cert.verificationToken}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Verify
                      </Link>
                      <a
                        href={`/api/certificates/${cert.id}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download PDF
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Waste Transfer Notes (Completed/Collected Handovers) */}
      {showWtn && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FileCheck className="h-4 w-4 text-teal-600" />
              Waste Transfer &amp; Collection Handover Notes ({filteredWtns.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {filteredWtns.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                Waste transfer records appear automatically once a collection has been picked up or received.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredWtns.map((wtn) => (
                  <div
                    key={wtn.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/portal/collections/${wtn.id}`}
                          className="font-mono text-sm font-semibold text-slate-900 hover:text-teal-700"
                        >
                          WTN-{wtn.reference}
                        </Link>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          {wtn.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {wtn.siteName} • {wtn.itemCount} items •{" "}
                        {new Date(wtn.date).toLocaleDateString("en-GB")}
                        {wtn.signedBy ? ` • Signed by ${wtn.signedBy}` : ""}
                      </p>
                    </div>
                    <Link
                      href={`/portal/collections/${wtn.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      View Record
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Provider Compliance & Policy Documents */}
      {showPolicies && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              Compliance Licences &amp; Policies ({filteredDocs.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {filteredDocs.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                No published compliance documents available yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-slate-900">{doc.title}</span>
                        <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                          {doc.category}
                        </span>
                        <span className="text-xs font-mono text-slate-400">v{doc.version}</span>
                      </div>
                      {doc.description && (
                        <p className="text-xs text-slate-500 mt-0.5">{doc.description}</p>
                      )}
                    </div>
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {doc.fileName}
                    </a>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
