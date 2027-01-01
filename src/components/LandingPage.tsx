import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';

interface LandingPageProps {
  onGetStarted: () => void;
  onSignIn: () => void;
  authLoading: boolean;
  authError: string | null;
}

export function LandingPage({ onGetStarted, onSignIn, authLoading, authError }: LandingPageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [vialsImgFailed, setVialsImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-[#1E293B]">
      {/* Top Bar — Strict 3-zone contract */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MediTrack
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#features"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB]"
            >
              Features
            </a>
            <a
              href="#preview"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB]"
            >
              Preview
            </a>
            <a
              href="#how-it-works"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB]"
            >
              How It Works
            </a>
            <a
              href="#benefits"
              className="whitespace-nowrap shrink-0 transition-colors hover:text-[#2563EB]"
            >
              Benefits
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 whitespace-nowrap shrink-0 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-60"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onGetStarted}
              disabled={authLoading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white whitespace-nowrap shrink-0 transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-60"
            >
              <span>Create Account</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 items-stretch gap-12 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-semibold text-[#2563EB] mb-4">
                Healthcare Pharmacy Inventory Platform
              </p>
              <h1
                className="font-display font-bold tracking-tight text-slate-900 leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4.1vw, 3.65rem)', textWrap: 'balance' }}
              >
                Smarter Medicine Management, Safer Inventory.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 lg:text-lg">
                Track every batch, automate 30, 60, and 90-day expiry warnings, block expired
                stock from dispensing, and generate audit-ready inventory reports in one calm workspace.
              </p>

              {authError && (
                <div
                  role="alert"
                  className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {authError}
                </div>
              )}

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onGetStarted}
                  disabled={authLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white whitespace-nowrap transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-60"
                >
                  <span>Create Account</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
                <a
                  href="#preview"
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white/80 px-5 py-3 text-sm font-medium text-slate-700 whitespace-nowrap transition-colors hover:bg-white hover:text-slate-900"
                >
                  Explore Dashboard Preview
                </a>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-lg shadow-slate-900/5">
                {heroImgFailed ? (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-blue-50 via-white to-cyan-50 p-10 text-center">
                    <ShieldCheck className="h-14 w-14 text-[#2563EB] mb-3" />
                    <p className="font-display text-lg font-semibold text-slate-900">
                      Clinical Inventory Control
                    </p>
                    <p className="mt-1 text-sm text-slate-500">
                      Batch expiry monitoring and stock safety checks
                    </p>
                  </div>
                ) : (
                  <img
                    src="/src/assets/images/hero_pharmacy_lab_1798618778838.jpg"
                    alt="Modern clinical hospital pharmacy with organized frosted glass medicine shelves"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            </div>
          </div>

          {/* 4-column capability summary row */}
          <div className="mt-14 grid grid-cols-1 gap-6 border-t border-slate-200/80 pt-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">5 Tiers</p>
              <p className="mt-1 text-sm font-medium text-slate-700">Expiry Classification</p>
              <p className="mt-1 text-xs text-slate-500">Expired, 30, 60, 90 days, and safe period</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">8 Tables</p>
              <p className="mt-1 text-sm font-medium text-slate-700">Relational Architecture</p>
              <p className="mt-1 text-xs text-slate-500">Medicines, batches, suppliers, logs, alerts</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">0 Negatives</p>
              <p className="mt-1 text-sm font-medium text-slate-700">Transactional Stock Safety</p>
              <p className="mt-1 text-xs text-slate-500">Blocks expired dispenses &amp; over-issuing</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">CSV Ready</p>
              <p className="mt-1 text-sm font-medium text-slate-700">Audit Exports</p>
              <p className="mt-1 text-xs text-slate-500">Date-filtered reports &amp; movement logs</p>
            </div>
          </div>
        </section>

        {/* Dashboard Preview Section */}
        <section id="preview" className="scroll-mt-20 border-y border-slate-200/70 bg-white/70 py-18">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                Operational clarity at a glance
              </h2>
              <p className="mt-3 text-base text-slate-600">
                A structured clinical workspace built for pharmacists, storekeepers, and hospital
                administrators to spot risks before stock reaches the dispensing counter.
              </p>
            </div>

            <div className="glass-surface mt-10 overflow-hidden rounded-2xl">
              <div className="grid grid-cols-1 lg:grid-cols-12">
                {/* Preview Sidebar */}
                <div className="border-b border-slate-200/70 bg-slate-50/90 p-5 lg:col-span-3 lg:border-r lg:border-b-0">
                  <div className="font-display text-base font-bold text-slate-900 mb-6">
                    MediTrack
                  </div>
                  <div className="space-y-1.5 text-sm">
                    {[
                      { label: 'Dashboard', active: true },
                      { label: 'Medicines', active: false },
                      { label: 'Expiry Monitor', active: false },
                      { label: 'Stock Management', active: false },
                      { label: 'Smart Alerts', active: false },
                      { label: 'Suppliers', active: false },
                      { label: 'Reports & CSV', active: false },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className={`rounded-lg px-3 py-2 font-medium ${
                          item.active
                            ? 'bg-[#2563EB] text-white'
                            : 'text-slate-600'
                        }`}
                      >
                        {item.label}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preview Body */}
                <div className="p-6 lg:col-span-9">
                  <div className="grid grid-cols-2 gap-6 border-b border-slate-200/70 pb-5 sm:grid-cols-4">
                    {[
                      { label: 'Total Medicines', value: '12', accent: 'text-slate-900' },
                      { label: 'Stock Units', value: '2,611', accent: 'text-[#2563EB]' },
                      { label: 'Expiring Soon', value: '4', accent: 'text-amber-700' },
                      { label: 'Expired Blocked', value: '2', accent: 'text-red-700' },
                    ].map((stat) => (
                      <div key={stat.label}>
                        <p className="text-xs text-slate-500">{stat.label}</p>
                        <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${stat.accent}`}>
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200/80 bg-white">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600">
                          <th className="px-4 py-3">Medicine</th>
                          <th className="px-4 py-3">Batch</th>
                          <th className="px-4 py-3 text-right">Qty</th>
                          <th className="px-4 py-3">Expiry Classification</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr>
                          <td className="px-4 py-3 font-medium text-slate-900">Ceftriaxone 1g IV Vial</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">CFT-2488M</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">14</td>
                          <td className="px-4 py-3 text-xs font-semibold text-red-700">Expired · Dispense blocked</td>
                        </tr>
                        <tr>
                          <td className="px-4 py-3 font-medium text-slate-900">Insulin Glargine Pen</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">INS-2601C</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">18</td>
                          <td className="px-4 py-3 text-xs font-semibold text-rose-700">Expiring within 30 days</td>
                        </tr>
                        <tr>
                          <td className="px-4 py-3 font-medium text-slate-900">Ibuprofen 400mg</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">IBU-2571B</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">65</td>
                          <td className="px-4 py-3 text-xs font-semibold text-amber-700">Expiring within 60 days</td>
                        </tr>
                        <tr>
                          <td className="px-4 py-3 font-medium text-slate-900">Amoxicillin 500mg</td>
                          <td className="px-4 py-3 font-mono text-xs text-slate-600">AMX-2604A</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">420</td>
                          <td className="px-4 py-3 text-xs font-medium text-emerald-700">Safe expiry period</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-3 text-xs text-slate-500">
                    Illustrative preview layout. Sign in to view live inventory metrics computed from your PostgreSQL database.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Key Features */}
        <section id="features" className="scroll-mt-20 mx-auto max-w-7xl px-6 py-20">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
              Built around real pharmacy safeguards
            </h2>
            <p className="mt-3 text-base text-slate-600">
              Every module enforces operational discipline from intake to dispensing and disposal.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="glass-surface overflow-hidden rounded-2xl lg:col-span-7 flex flex-col">
              <div className="h-60 overflow-hidden bg-slate-100">
                {vialsImgFailed ? (
                  <div className="flex h-full items-center justify-center bg-gradient-to-br from-cyan-50 to-blue-50">
                    <Clock className="h-12 w-12 text-[#06B6D4]" />
                  </div>
                ) : (
                  <img
                    src="/src/assets/images/feature_medicine_vials_1798618778614.jpg"
                    alt="Organized clinical glass vials and pharmaceutical cartons"
                    referrerPolicy="no-referrer"
                    onError={() => setVialsImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="p-7 flex-1">
                <h3 className="font-display text-xl font-semibold text-slate-900">
                  Automatic Expiry Classification &amp; Dispensing Lock
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  MediTrack continuously evaluates every batch using UTC-safe date calculations.
                  Medicines are sorted into Expired, 30-day, 60-day, 90-day, and Safe windows, and
                  expired lots are strictly rejected by the stock-out transaction engine.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:col-span-5">
              <div className="glass-surface rounded-2xl p-6">
                <Activity className="h-6 w-6 text-[#2563EB]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                  Transactional Stock Ledger
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Record Stock-In, Stock-Out, and audited adjustments with database row locking to
                  prevent negative stock balances during concurrent updates.
                </p>
              </div>

              <div className="glass-surface rounded-2xl p-6">
                <AlertTriangle className="h-6 w-6 text-[#F59E0B]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                  Smart Alerts &amp; Notifications
                </h3>
                <p className="mt-2 text-sm text-slate-600">
                  Automatic alerts surface expired lots, approaching expiries, low-stock items, and
                  zero-quantity stockouts right inside the dashboard bell and alerts inbox.
                </p>
              </div>
            </div>

            <div className="glass-surface rounded-2xl p-6 lg:col-span-4">
              <BarChart3 className="h-6 w-6 text-[#06B6D4]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                Chart.js Analytics
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Interactive category distributions, monthly movement bars, expiry breakdowns, and
                inventory valuation views filtered by date range.
              </p>
            </div>

            <div className="glass-surface rounded-2xl p-6 lg:col-span-4">
              <FileSpreadsheet className="h-6 w-6 text-[#16A34A]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                One-Click CSV Reporting
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Export medicines, expiring lots, low-stock queues, and stock movement histories with
                spreadsheet formula-injection protection.
              </p>
            </div>

            <div className="glass-surface rounded-2xl p-6 lg:col-span-4">
              <Lock className="h-6 w-6 text-[#2563EB]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-lg font-semibold text-slate-900">
                Role-Based Admin Control
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                Manage admin, pharmacist, and staff permissions, maintain medicine categories and
                suppliers, and review immutable activity logs.
              </p>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="scroll-mt-20 border-t border-slate-200/70 bg-white/70 py-20">
          <div className="mx-auto max-w-7xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                How MediTrack works
              </h2>
              <p className="mt-3 text-base text-slate-600">
                A clear four-step workflow designed for daily clinical inventory operations.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  step: '01. Catalog Batches',
                  desc: 'Register medicine codes, manufacturers, suppliers, batch numbers, prices, and expiry dates.',
                  Icon: ClipboardCheck,
                },
                {
                  step: '02. Monitor Windows',
                  desc: 'Automatic calculations classify every lot into Safe, 90, 60, 30-day, or Expired tiers.',
                  Icon: Clock,
                },
                {
                  step: '03. Track Movements',
                  desc: 'Log every Stock-In and Stock-Out transaction with live low-stock threshold checks.',
                  Icon: SlidersHorizontal,
                },
                {
                  step: '04. Act & Export',
                  desc: 'Resolve smart alerts, quarantine expired lots, and export audit-ready CSV reports.',
                  Icon: CheckCircle2,
                },
              ].map(({ step, desc, Icon }) => (
                <div key={step} className="border-t-2 border-slate-200 pt-5">
                  <Icon className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                  <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">{step}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Benefits & CTA */}
        <section id="benefits" className="scroll-mt-20 mx-auto max-w-7xl px-6 py-20">
          <div className="glass-surface grid grid-cols-1 gap-10 rounded-2xl p-8 lg:grid-cols-12 lg:p-12">
            <div className="lg:col-span-7">
              <h2 className="font-display text-3xl font-bold tracking-tight text-slate-900">
                Ready to reduce waste and prevent expired dispensing?
              </h2>
              <p className="mt-3 max-w-xl text-base text-slate-600">
                Create your MediTrack account with a username and password to access the full
                workspace, pre-loaded with a starter pharmacy catalog stored in PostgreSQL.
              </p>
              <button
                type="button"
                onClick={onGetStarted}
                disabled={authLoading}
                className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
              >
                <span>Create Account</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-col justify-center gap-4 lg:col-span-5 lg:border-l lg:border-slate-200/80 lg:pl-10">
              {[
                'Zero manual spreadsheet tracking for batch expiry dates',
                'Immediate prevention of negative stock or expired dispensing',
                'Centralized supplier directory and purchase cost visibility',
                'Full activity audit trail for every inventory modification',
              ].map((benefit) => (
                <div key={benefit} className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
                  <span className="text-sm font-medium text-slate-700">{benefit}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200/80 bg-white/80 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-sm text-slate-500 sm:flex-row">
          <p className="font-display font-semibold text-slate-900">MediTrack</p>
          <p>© {new Date().getFullYear()} MediTrack Healthcare Inventory. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
}
