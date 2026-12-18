"use client";

import { useState, useTransition } from "react";
import {
  HelpCircle,
  Search,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Send,
  CheckCircle,
  Loader2,
  BookOpen,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { submitPortalSupportMessage } from "../portal-features-actions";

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

const PORTAL_FAQS: FaqItem[] = [
  {
    id: "book-collection",
    category: "Collections",
    question: "How do I book a free IT or WEEE collection?",
    answer:
      "Open 'Book a Collection' or check the Regional Route Calendar to see when our vehicles are next scheduled in your area. Select your site, choose an available route date (or request an alternative date), list your equipment categories, and submit.",
  },
  {
    id: "cage-delivery",
    category: "Cages & Bins",
    question: "How does Request a Delivery (cage or bin drop-off) work?",
    answer:
      "Use 'Request a Delivery' to order lockable roll cages, WEEE wheelie bins, pallet boxes, or secure data media consoles to any of your registered business sites. Once full, simply book a collection or cage swap.",
  },
  {
    id: "dispatch-goods",
    category: "Dispatches",
    question: "Can we send equipment via our own courier?",
    answer:
      "Yes. Use 'Request a Dispatch' to pre-advise our warehouse before shipping parcels or pallets. Include your courier name, tracking reference, parcel count, and expected arrival date so we can book items straight into your account on arrival.",
  },
  {
    id: "duty-of-care",
    category: "Compliance & Docs",
    question: "Where do I download Waste Transfer Notes and Data Destruction Certificates?",
    answer:
      "All Duty of Care records—including Waste Transfer Notes, Stock Reports, and signed Data Erasure / Physical Destruction Certificates—are stored under Compliance → Documents and Certificates. Every issued certificate includes a downloadable PDF with a live verification QR code.",
  },
  {
    id: "data-sanitisation",
    category: "Data Security",
    question: "How is sensitive data destroyed and verified?",
    answer:
      "All storage media (HDDs, SSDs, NVMe drives, mobile devices) undergo certified multi-pass software erasure or witnessed physical destruction. Each drive's serial number, method, date, and verified outcome is logged and included on your certificate.",
  },
  {
    id: "delegates",
    category: "Sites & Delegates",
    question: "How do I add additional sites or appoint site delegates?",
    answer:
      "Customer Administrators can add and edit locations under 'Manage Sites' and invite colleagues under 'Manage Users'. Delegates can be granted access to all sites or restricted to specific locations.",
  },
];

const CATEGORIES = ["All", "Collections", "Cages & Bins", "Dispatches", "Compliance & Docs", "Data Security", "Sites & Delegates"];

export default function PortalHelpPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [openId, setOpenId] = useState<string | null>(PORTAL_FAQS[0].id);

  const [supportCategory, setSupportCategory] = useState("Collections & Logistics");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredFaqs = PORTAL_FAQS.filter((faq) => {
    if (category !== "All" && faq.category !== category) return false;
    if (search.trim()) {
      const term = search.toLowerCase();
      return (
        faq.question.toLowerCase().includes(term) ||
        faq.answer.toLowerCase().includes(term) ||
        faq.category.toLowerCase().includes(term)
      );
    }
    return true;
  });

  const handleSubmitSupport = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitted(false);

    startTransition(async () => {
      const result = await submitPortalSupportMessage({
        category: supportCategory,
        subject,
        message,
      });
      if (result.error) {
        setError(result.error);
      } else {
        setSubmitted(true);
        setSubject("");
        setMessage("");
      }
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">FAQs &amp; Support</h1>
        <p className="text-sm text-slate-500 mt-1">
          Find answers to common IT recycling &amp; Duty of Care questions, or message our operations team directly.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* FAQs Column */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search FAQs (e.g. cages, WTN, certificates, dispatch)..."
              className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-4 py-2.5 text-sm focus:border-teal-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  category === cat
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <BookOpen className="h-4 w-4 text-teal-600" />
                Frequently Asked Questions ({filteredFaqs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {filteredFaqs.length === 0 ? (
                <div className="p-8 text-center">
                  <HelpCircle className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-2 text-sm text-slate-500">
                    No matching FAQs found. Send us a message on the right and our team will assist!
                  </p>
                </div>
              ) : (
                filteredFaqs.map((faq) => {
                  const isOpen = openId === faq.id;
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        onClick={() => setOpenId(isOpen ? null : faq.id)}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left hover:bg-slate-50"
                      >
                        <div>
                          <span className="inline-block rounded bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-teal-700 mb-1">
                            {faq.category}
                          </span>
                          <p className="text-sm font-semibold text-slate-900">{faq.question}</p>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 text-slate-400 flex-shrink-0" />
                        ) : (
                          <ChevronDown className="h-4 w-4 text-slate-400 flex-shrink-0" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>

        {/* Direct Support Message Column */}
        <div className="lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquare className="h-4 w-4 text-teal-600" />
                Message Operations Support
              </CardTitle>
            </CardHeader>
            <CardContent>
              {submitted && (
                <div className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                  <CheckCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">Message sent!</p>
                    <p className="text-xs mt-0.5">
                      Our operations team has been notified and will respond shortly.
                    </p>
                  </div>
                </div>
              )}

              {error && (
                <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmitSupport} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Topic
                  </label>
                  <select
                    value={supportCategory}
                    onChange={(e) => setSupportCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option>Collections &amp; Logistics</option>
                    <option>Cage / Bin Delivery</option>
                    <option>Self-Ship Dispatch</option>
                    <option>Certificates &amp; Duty of Care</option>
                    <option>Account, Sites &amp; Delegates</option>
                    <option>Billing &amp; Rebates</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    Subject *
                  </label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Need extra roll cages for Manchester site"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                    How can we help? *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Include any collection reference numbers or site details..."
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
                    <Send className="h-4 w-4" />
                  )}
                  Send Message to Support
                </button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
