import Link from "next/link";
import {
  ArrowRight,
  Barcode,
  Building2,
  Camera,
  Eye,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      {/* Top Navbar */}
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2 text-lg font-bold text-white">
          <Sparkles className="h-5 w-5 text-emerald-400" />
          Akhanda Food Scanner
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500"
          >
            Login / Sign Up
          </Link>
          <Link
            href="/app"
            className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Open Scanner
          </Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="mx-auto max-w-5xl px-6 py-14 text-center">
        <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-medium text-emerald-300">
          Sarvam AI Hackathon · Hit the Gym &amp; Open Initiative
        </div>
        <h1 className="mb-5 text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
          Know What Every Packaged Food Does to{" "}
          <span className="bg-gradient-to-r from-emerald-400 to-sky-400 bg-clip-text text-transparent">
            Your Body &amp; Future
          </span>
        </h1>
        <p className="mx-auto mb-8 max-w-2xl text-base text-slate-400 sm:text-lg">
          Scan any packaged food from Rs. 1 chocolates to imported snacks. Get instant preservative analysis, skin &amp;
          hormonal triggers, gut/addiction risks, company track records, and summaries in 22 Indian languages plus English.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/app"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            Start Scanning Now
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:border-slate-500"
          >
            User / Admin Login
          </Link>
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto grid max-w-6xl gap-5 px-6 pb-20 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <Barcode className="mb-3 h-6 w-6 text-emerald-400" />
          <h3 className="mb-2 text-base font-semibold text-white">Live Barcode + Open Food Facts</h3>
          <p className="text-xs leading-relaxed text-slate-400">
            Scan any barcode with your phone or webcam to pull nutrition, ingredients, and brand metadata instantly.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <Eye className="mb-3 h-6 w-6 text-sky-400" />
          <h3 className="mb-2 text-base font-semibold text-white">Vision AI Studio &amp; Segmentation</h3>
          <p className="text-xs leading-relaxed text-slate-400">
            For Rs. 1–Rs. 10 packs not in Open Food Facts, Sarvam Vision OCR segments nutrition tables, preservatives,
            and FSSAI licenses with bounding boxes.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <ShieldCheck className="mb-3 h-6 w-6 text-amber-400" />
          <h3 className="mb-2 text-base font-semibold text-white">Deterministic Rules + Multi-LLM</h3>
          <p className="text-xs leading-relaxed text-slate-400">
            Grounded in WHO/FSSAI sugar, sodium, and INS/E-number rules—powered by Sarvam 105B or free open-source
            Llama 3.3 / Ollama models.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <Building2 className="mb-3 h-6 w-6 text-violet-400" />
          <h3 className="mb-2 text-base font-semibold text-white">Company Pros, Cons &amp; Global Cases</h3>
          <p className="text-xs leading-relaxed text-slate-400">
            Inspect parent companies, transparency ratings, and notable global regulatory warnings or health reports.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <Volume2 className="mb-3 h-6 w-6 text-indigo-400" />
          <h3 className="mb-2 text-base font-semibold text-white">Bulbul Voice Reports</h3>
          <p className="text-xs leading-relaxed text-slate-400">
            Listen to personalized health &amp; future-risk summaries aloud, or read them, in 22 Indian languages plus English.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <Camera className="mb-3 h-6 w-6 text-rose-400" />
          <h3 className="mb-2 text-base font-semibold text-white">Admin Dataset Collector</h3>
          <p className="text-xs leading-relaxed text-slate-400">
            Collect front &amp; back photos of all packaged products to benchmark Accuracy, Precision, Recall, and F1.
          </p>
        </div>
      </section>
    </div>
  );
}
