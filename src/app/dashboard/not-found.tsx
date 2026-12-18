import Link from "next/link";
import { FileQuestion, LayoutDashboard } from "lucide-react";

export default function DashboardNotFound() {
  return (
    <div className="flex items-center justify-center py-16 px-4">
      <div className="max-w-md w-full bg-white rounded-xl border border-slate-200 shadow-sm p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 mb-4">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-semibold text-slate-900">Record not found</h2>
        <p className="mt-2 text-sm text-slate-600">
          This resource does not exist or does not belong to your active organisation.
        </p>
        <Link
          href="/dashboard"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 transition-colors"
        >
          <LayoutDashboard className="h-4 w-4" />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
