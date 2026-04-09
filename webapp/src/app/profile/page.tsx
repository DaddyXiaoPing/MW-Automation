"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { RequireAuth } from "@/lib/require-auth";
import { useAuth } from "@/lib/auth";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type ProfileRow = {
  id: string;
  role: "sales_manager" | "client";
  full_name: string | null;
  phone: string | null;
};

export default function ProfilePage() {
  return (
    <RequireAuth>
      <ProfileInner />
    </RequireAuth>
  );
}

function ProfileInner() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const { user } = useAuth();
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let mounted = true;

    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, role, full_name, phone")
        .eq("id", user.id)
        .single();

      if (!mounted) return;
      if (error) {
        setError(error.message);
        return;
      }
      setProfile(data as ProfileRow);
    })().catch((e: unknown) => {
      if (!mounted) return;
      setError(e instanceof Error ? e.message : "Failed to load profile");
    });

    return () => {
      mounted = false;
    };
  }, [supabase, user]);

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Profile</h1>
            <p className="text-sm text-gray-400 mt-1">
              Signed in as <span className="text-gray-200">{user?.email}</span>
            </p>
          </div>

          <Button asChild>
            <Link href="/logout">Log out</Link>
          </Button>
        </div>

        <Card className="mt-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Account details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
          {error ? (
            <div className="text-sm text-red-300 border border-red-500/20 bg-red-500/10 rounded-xl px-3 py-2">
              {error}
            </div>
          ) : null}

          <div className="text-sm text-gray-300">
            <span className="text-gray-400">Role:</span>{" "}
            <span className="font-medium text-gray-100">
              {profile?.role ?? "loading…"}
            </span>
          </div>

          <div className="text-sm text-gray-300">
            <span className="text-gray-400">User ID:</span>{" "}
            <span className="font-mono text-xs text-gray-200">
              {user?.id}
            </span>
          </div>

          <div className="pt-2">
            <Button asChild variant="ghost" className="px-0 text-indigo-300 hover:text-indigo-200">
              <Link href="/app">Go to app</Link>
            </Button>
          </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

