import type { Metadata } from "next";
import { Suspense } from "react";
import { Toaster } from "sonner";
import Header from "@/components/Header";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Visibility Checker - Google & AI Search Ranking Scanner",
  description: "Check how prominently your business appears on Google Search and AI search engines across customer prompts worldwide.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-[#070A12] text-slate-100 flex flex-col relative selection:bg-indigo-500/30 selection:text-indigo-200">
        {/* Subtle grid pattern background */}
        <div className="fixed inset-0 bg-grid pointer-events-none opacity-40 z-0" />

        {/* Ambient Aurora Gradient Mesh */}
        <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
          <div className="aurora-blob-1 absolute -top-40 -left-40 w-[600px] h-[600px] rounded-full bg-indigo-600/15 blur-[120px]" />
          <div className="aurora-blob-2 absolute top-1/4 -right-40 w-[550px] h-[550px] rounded-full bg-cyan-500/12 blur-[130px]" />
          <div className="aurora-blob-3 absolute -bottom-40 left-1/3 w-[650px] h-[650px] rounded-full bg-emerald-500/10 blur-[140px]" />
        </div>

        {/* Header navigation & status */}
        <Suspense fallback={<header className="sticky top-0 z-50 backdrop-blur-xl bg-[#070A12]/80 border-b border-white/10 h-16" />}>
          <Header />
        </Suspense>

        {/* Main Content */}
        <main className="flex-1 relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>

        {/* Minimal Footer */}
        <footer className="relative z-10 border-t border-white/5 py-6 text-center text-xs text-slate-500">
          <p>AI Visibility Checker &bull; Next-Gen Search &amp; AI Recommendation Benchmarking</p>
        </footer>

        {/* Toast notifications */}
        <Toaster position="bottom-right" richColors theme="dark" />
      </body>
    </html>
  );
}
