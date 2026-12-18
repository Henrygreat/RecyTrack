import { Loader2 } from "lucide-react";

export default function RootLoading() {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-600 text-white font-bold mb-3">
        R
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
        <span>Loading RecyTrack...</span>
      </div>
    </div>
  );
}
