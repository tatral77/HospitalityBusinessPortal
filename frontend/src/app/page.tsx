'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  MapPin,
  Phone,
  Mail,
  ShieldCheck,
  ArrowRight,
  LogIn,
  UserPlus,
  CheckCircle2,
  AlertCircle,
  Utensils,
  Briefcase,
  Lock,
  Sparkles,
  GraduationCap,
  HeartHandshake,
} from 'lucide-react';
import { apiFetch, setToken, getToken } from '@/lib/api';

/** Today's opening hours from the store-hours table, e.g. "Open 24 hours" or "Open 6:00 AM – 11:00 PM". */
function todaysHours(hours: any[] | undefined): string {
  const today = (hours || []).find((h) => h.dayOfWeek === new Date().getDay());
  if (!today) return 'Open daily';
  if (today.closed) return 'Closed today';
  if (today.open24h) return 'Open 24 hours';
  const fmt = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    const hr = ((h + 11) % 12) + 1;
    return `${hr}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
  };
  return `Today ${fmt(today.opensAt)} – ${fmt(today.closesAt)}`;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Owner (All Stores, >$1,000 Approval)',
    email: 'owner@lonestarhospitality.com',
    roleBadge: 'OWNER',
  },
  {
    label: 'Director of Operations (All Stores, <=$1,000)',
    email: 'dirops@lonestarhospitality.com',
    roleBadge: 'DIR_OPS',
  },
  {
    label: 'Accountant (Financials, Pay & Book Expenses)',
    email: 'accountant@lonestarhospitality.com',
    roleBadge: 'ACCOUNTANT',
  },
  {
    label: 'Dual-Store GM (#7916 Brenham & #8615 Brookshire)',
    email: 'gm.brenham@lonestarhospitality.com',
    roleBadge: 'GM (2 Stores)',
  },
  {
    label: 'GM (#7631 College Station) + MUM (#8594 Tulsa)',
    email: 'gm.collegestation@lonestarhospitality.com',
    roleBadge: 'GM + MUM',
  },
  {
    label: 'Single-Store GM (#9318 Lake Charles, LA)',
    email: 'gm.lakecharles@lonestarhospitality.com',
    roleBadge: 'GM (1 Store)',
  },
  {
    label: 'Shift Manager (#7916 Brenham)',
    email: 'shift.brenham@lonestarhospitality.com',
    roleBadge: 'SHIFT_MGR',
  },
];

export default function HomePage() {
  const router = useRouter();
  const [stores, setStores] = useState<any[]>([]);
  const [authModal, setAuthModal] = useState<'NONE' | 'LOGIN' | 'SIGNUP'>('NONE');

  // Login state
  const [loginEmail, setLoginEmail] = useState('owner@lonestarhospitality.com');
  const [loginPassword, setLoginPassword] = useState('Dennys2026!');
  const [mfaCode, setMfaCode] = useState('123456');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Signup state (FR-1.21)
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupRole, setSignupRole] = useState('GM');
  const [signupStoreNo, setSignupStoreNo] = useState('7916');
  const [signupNotes, setSignupNotes] = useState('');
  const [signupSuccess, setSignupSuccess] = useState('');

  useEffect(() => {
    apiFetch('/master/public/stores')
      .then((data) => setStores(data))
      .catch(() => {});
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          mfaCode,
        }),
      });
      setToken(res.accessToken);
      localStorage.setItem('dennys_ops_user', JSON.stringify(res.user));
      router.push('/portal');
    } catch (err: any) {
      setAuthError(err.message || 'Sign in failed');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    setSignupSuccess('');
    setAuthLoading(true);
    try {
      const res = await apiFetch('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          name: signupName,
          email: signupEmail,
          password: signupPassword,
          requestedRole: signupRole,
          requestedStoreNo: signupStoreNo,
          notes: signupNotes,
        }),
      });
      setSignupSuccess(res.message);
      setSignupName('');
      setSignupEmail('');
      setSignupPassword('');
      setSignupNotes('');
    } catch (err: any) {
      setAuthError(err.message || 'Sign up failed');
    } finally {
      setAuthLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Navbar (FR-1.20) */}
      <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-400 text-red-700 font-black flex items-center justify-center text-lg shadow">
              LH
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight text-white">
                LoneStarHospitality.com
              </span>
              <span className="hidden sm:inline-block ml-2 text-xs px-2 py-0.5 rounded bg-red-600/90 text-white font-semibold">
                Denny&apos;s Franchise Portfolio
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
            <a href="#about" className="hover:text-amber-400 transition">
              Company
            </a>
            <a href="#stores" className="hover:text-amber-400 transition">
              Our Stores
            </a>
            <a href="#community" className="hover:text-amber-400 transition">
              Community
            </a>
            <a href="#careers" className="hover:text-amber-400 transition">
              Careers
            </a>
            <a href="#contact" className="hover:text-amber-400 transition">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3">
            {getToken() && (
              <button
                onClick={() => router.push('/portal')}
                className="text-xs sm:text-sm px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 transition"
              >
                Open Portal <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={() => {
                setAuthError('');
                setAuthModal('LOGIN');
              }}
              className="text-xs sm:text-sm px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold flex items-center gap-1.5 shadow transition"
            >
              <LogIn className="w-4 h-4" /> Log In
            </button>
            <button
              onClick={() => {
                setAuthError('');
                setSignupSuccess('');
                setAuthModal('SIGNUP');
              }}
              className="text-xs sm:text-sm px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold flex items-center gap-1.5 transition"
            >
              <UserPlus className="w-4 h-4" /> Sign Up
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section
        id="about"
        className="relative bg-gradient-to-br from-slate-900 via-slate-900 to-red-950 text-white py-16 lg:py-24 border-b border-slate-800"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Multi-Entity Hospitality Operations Platform (SRS v1.1)
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              America&apos;s Diner Operations across{' '}
              <span className="text-amber-400">Texas, Oklahoma &amp; Louisiana</span>
            </h1>
            <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
              Lone Star Hospitality operates 5 high-volume Denny&apos;s restaurants and 3 virtual
              kitchen brands (<strong className="text-white">The Burger Den</strong>,{' '}
              <strong className="text-white">The Meltdown</strong>, and{' '}
              <strong className="text-white">Banda Burrito</strong>) across 5 legal entities. Our
              unified Restaurant Portal connects weekly recaps, food cost, paid outs, expense
              approvals, and compliance into one real-time system.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <button
                onClick={() => setAuthModal('LOGIN')}
                className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm flex items-center gap-2 shadow-lg transition"
              >
                <LogIn className="w-4 h-4" /> Access Restaurant Portal
              </button>
              <button
                onClick={() => setAuthModal('SIGNUP')}
                className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold text-sm flex items-center gap-2 transition"
              >
                <UserPlus className="w-4 h-4" /> Request Staff Account
              </button>
            </div>
          </div>

          {/* Quick Role Preview Card */}
          <div className="lg:col-span-5 bg-slate-800/90 border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-700 pb-3">
              <div>
                <h2 className="font-bold text-base text-white">Quick Demo Sign-In</h2>
                <p className="text-xs text-slate-400">
                  Click any role below to launch the Restaurant Portal immediately
                </p>
              </div>
              <ShieldCheck className="w-6 h-6 text-amber-400" />
            </div>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  onClick={async () => {
                    setLoginEmail(acc.email);
                    setLoginPassword('Dennys2026!');
                    setAuthModal('LOGIN');
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-900 border border-slate-700/80 hover:border-amber-400/60 flex items-center justify-between transition group"
                >
                  <div>
                    <div className="text-xs font-semibold text-white group-hover:text-amber-300">
                      {acc.label}
                    </div>
                    <div className="text-[11px] text-slate-400">{acc.email}</div>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">
                    {acc.roleBadge}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Portfolio Stores Section (Section 2.1 & FR-1.20 & FR-1.26) */}
      <section id="stores" className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-red-600">
              Multi-Entity Portfolio
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
              Our Denny&apos;s Restaurant Locations
            </h2>
          </div>
          <div className="text-xs text-slate-600 bg-white px-4 py-2 rounded-lg border border-slate-200 shadow-sm">
            Denny&apos;s Operating Week: <strong>Thursday 7:00 AM to Thursday 7:00 AM Central</strong>
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {stores.map((s) => (
            <div
              key={s.id}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 font-black text-xs">
                    Store #{s.storeNo}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {s.entity?.legalName} ({s.state})
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900">{s.name}</h3>
                <p className="text-xs text-slate-500 mt-1">{s.notes}</p>

                <div className="mt-4 space-y-2 text-xs text-slate-700 border-t border-slate-100 pt-4">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span>{s.address}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>{s.phone}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>{s.email}</span>
                  </div>
                  {s.gmName && (
                    <div className="flex items-center gap-2 text-slate-600">
                      <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                      <span>
                        GM: <strong>{s.gmName}</strong>
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Hiring:{' '}
                  <strong className="text-slate-800">{s.hiringEmail || s.email}</strong>
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                  {todaysHours(s.hours)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Community Section */}
      <section id="community" className="bg-slate-900 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              In Our Communities
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold mt-1">
              Neighborhood restaurants, run by neighbors
            </h2>
            <p className="text-sm text-slate-300 mt-3 leading-relaxed">
              Every Lone Star Hospitality Denny&apos;s is a local gathering place — from Brenham and
              Brookshire to College Station, Tulsa and Lake Charles. Our managers live where they
              work, and each store supports the people and causes around it.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6 mt-10">
            <div className="p-6 rounded-2xl bg-slate-800/80 border border-slate-700 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center">
                <GraduationCap className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-lg">Schools &amp; Youth Teams</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Booster clubs, school groups and youth teams can host a fundraiser night at their
                local store. Ask the general manager or email the store to pick a date.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-slate-800/80 border border-slate-700 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-lg">Honoring Those Who Serve</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Military members, police officers and first responders are welcome around the clock,
                with service discounts available at participating stores — ask your server.
              </p>
            </div>
            <div className="p-6 rounded-2xl bg-slate-800/80 border border-slate-700 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center">
                <HeartHandshake className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-lg">Hiring From Our Hometowns</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                We build our crews locally and promote from within — many of our shift coordinators
                and managers started as servers, hosts and cooks in the same restaurant.
              </p>
              <a href="#careers" className="inline-block text-xs font-bold text-amber-400 hover:text-amber-300">
                See open roles →
              </a>
            </div>
          </div>

          <div className="mt-8 p-5 rounded-2xl bg-amber-400 text-slate-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-extrabold">Planning a community event?</div>
              <div className="text-sm">
                Reach the store closest to you using the contact details in{' '}
                <a href="#stores" className="underline font-bold">Our Stores</a>.
              </div>
            </div>
            <a
              href="#contact"
              className="text-xs font-bold px-4 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition text-center"
            >
              Contact the corporate office
            </a>
          </div>
        </div>
      </section>

      {/* Careers & Contact Section */}
      <section id="careers" className="bg-white border-t border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-2 gap-8">
          <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center">
              <Briefcase className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">Careers at Lone Star Hospitality</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              We are hiring Servers, Cooks, Shift Coordinators, and Restaurant Managers across
              Brenham, Brookshire, College Station, Tulsa, and Lake Charles. Newly hired managers
              and staff can click <strong>Sign Up</strong> above to request Restaurant Portal
              credentials.
            </p>
            <div className="pt-2">
              <button
                onClick={() => setAuthModal('SIGNUP')}
                className="text-xs font-bold px-4 py-2.5 rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition"
              >
                New Staff Portal Sign-Up (FR-1.21)
              </button>
            </div>
          </div>

          <div
            id="contact"
            className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
              <Utensils className="w-5 h-5" />
            </div>
            <h3 className="text-xl font-bold text-slate-900">
              Corporate Office &amp; Vendor Inquiries
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              For McLane Foodservice (DC 608 Lewisville), Brothers Produce, DFO Billing, or
              delivery-platform inquiries (DoorDash, Uber Eats, Grubhub, ezCater), our store master
              directory inside the portal serves as the single source of truth.
            </p>
            <div className="text-xs text-slate-700 space-y-1 pt-1">
              <div>
                <strong>Operations Desk:</strong> dirops@lonestarhospitality.com
              </div>
              <div>
                <strong>Accounting &amp; AP:</strong> accountant@lonestarhospitality.com
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto bg-slate-900 text-slate-400 text-xs py-6 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            &copy; 2026 Lone Star Hospitality Group (HRSA LLC · CAH Investments Inc · Buckwise LLC ·
            Buckwise Tulsa LLC · HNMM Investments LLC)
          </div>
          <div>SRS v1.1 Phase 1 Operations Platform</div>
        </div>
      </footer>

      {/* LOGIN / SIGNUP MODAL */}
      {authModal !== 'NONE' && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="w-5 h-5 text-red-600" />
                <h3 className="font-bold text-lg text-slate-900">
                  {authModal === 'LOGIN'
                    ? 'Sign In to Restaurant Portal'
                    : 'Request Portal Account (FR-1.21)'}
                </h3>
              </div>
              <button
                onClick={() => setAuthModal('NONE')}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold px-2 py-1"
              >
                ✕
              </button>
            </div>

            {authError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            {signupSuccess && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{signupSuccess}</span>
              </div>
            )}

            {authModal === 'LOGIN' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company Email (@lonestarhospitality.com)
                  </label>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password (Demo: Dennys2026!)
                  </label>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    MFA Code (Required for Owner, Director of Ops &amp; Accountant — FR-1.03)
                  </label>
                  <input
                    type="text"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="6-digit TOTP code (e.g. 123456)"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                  />
                </div>

                <div className="pt-1">
                  <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                    Quick Fill Role Account:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DEMO_ACCOUNTS.map((d) => (
                      <button
                        type="button"
                        key={d.email}
                        onClick={() => {
                          setLoginEmail(d.email);
                          setLoginPassword('Dennys2026!');
                        }}
                        className={`text-[11px] px-2 py-1 rounded border transition ${
                          loginEmail === d.email
                            ? 'bg-amber-400 border-amber-500 text-slate-950 font-bold'
                            : 'bg-slate-100 border-slate-200 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {d.roleBadge}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow transition"
                >
                  {authLoading ? 'Signing in...' : 'Sign In to Portal'}
                </button>

                <div className="text-center text-xs text-slate-500 pt-1">
                  Need an account?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthModal('SIGNUP');
                    }}
                    className="text-red-600 font-semibold hover:underline"
                  >
                    Request Sign Up
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="space-y-3.5">
                <p className="text-xs text-slate-500">
                  Per <strong>FR-1.21</strong>, Sign Up creates a pending request. The Owner or
                  Director of Operations will approve your request and assign your role and stores.
                </p>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={signupName}
                    onChange={(e) => setSignupName(e.target.value)}
                    placeholder="e.g. Jordan Taylor"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company Email
                  </label>
                  <input
                    type="email"
                    required
                    value={signupEmail}
                    onChange={(e) => setSignupEmail(e.target.value)}
                    placeholder="jordan.taylor@lonestarhospitality.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={signupPassword}
                    onChange={(e) => setSignupPassword(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Requested Role
                    </label>
                    <select
                      value={signupRole}
                      onChange={(e) => setSignupRole(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      <option value="GM">General Manager (GM)</option>
                      <option value="MUM">Multi-Unit Manager (MUM)</option>
                      <option value="SHIFT_MGR">Shift Manager</option>
                      <option value="ACCOUNTANT">Accountant</option>
                      <option value="VIEWER">Viewer (Lender/Auditor)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Home Store #
                    </label>
                    <select
                      value={signupStoreNo}
                      onChange={(e) => setSignupStoreNo(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
                    >
                      <option value="7916">#7916 - Brenham, TX</option>
                      <option value="8615">#8615 - Brookshire, TX</option>
                      <option value="7631">#7631 - College Station, TX</option>
                      <option value="8594">#8594 - Tulsa, OK</option>
                      <option value="9318">#9318 - Lake Charles, LA</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Notes for Admin
                  </label>
                  <input
                    type="text"
                    value={signupNotes}
                    onChange={(e) => setSignupNotes(e.target.value)}
                    placeholder="e.g. Covering weekend shifts at #7916"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm shadow transition"
                >
                  {authLoading ? 'Submitting...' : 'Submit Account Request'}
                </button>

                <div className="text-center text-xs text-slate-500 pt-1">
                  Already approved?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setAuthError('');
                      setAuthModal('LOGIN');
                    }}
                    className="text-red-600 font-semibold hover:underline"
                  >
                    Sign In
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

