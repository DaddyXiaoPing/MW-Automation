"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";

export default function Home() {
  const { user, isLoading } = useAuth();

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white">
      <div className="mx-auto max-w-md px-6 py-16 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 grid place-items-center font-semibold">
              MW
            </div>
            <div>
              <div className="text-lg font-semibold leading-tight">MW Kitchen Design</div>
              <div className="text-sm text-white/60">CRM + Site Visits</div>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur">
          {isLoading ? (
            <p className="text-sm text-white/70">Loading session…</p>
          ) : user ? (
            <div className="space-y-3">
              <p className="text-sm text-white/70">Signed in as</p>
              <p className="font-medium break-all">{user.email}</p>
              <div className="flex gap-3 pt-2">
                <Link
                  href="/app"
                  className="inline-flex items-center justify-center rounded-xl bg-white text-black px-4 py-2 text-sm font-medium"
                >
                  Open app
                </Link>
                <Link
                  href="/profile"
                  className="inline-flex items-center justify-center rounded-xl border border-white/10 px-4 py-2 text-sm font-medium"
                >
                  Profile
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-white/70">
                Sign in to access your leads, site visits, agenda, and map.
              </p>
              <div className="flex gap-3">
                <Link
                  href="/login"
                  className="inline-flex items-center justify-center rounded-xl bg-white text-black px-4 py-2 text-sm font-medium"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex items-center justify-center rounded-xl border border-white/10 px-4 py-2 text-sm font-medium"
                >
                  Sign up
                </Link>
              </div>
            </div>
          )}
        </div>

        <p className="text-xs text-white/50">
          Dev-only environment. Do not use real customer data yet.
        </p>
      </div>
    </div>
  );
}
