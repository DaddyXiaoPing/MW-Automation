"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type LeadRow = {
  id: string;
  name: string;
  phone: string | null;
  project_name: string | null;
  site_lat: number | null;
  site_lng: number | null;
  created_at: string;
};

export default function LeadsPage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      setIsLoading(true);
      setError(null);
      const { data, error } = await supabase
        .from("leads")
        .select("id,name,phone,project_name,site_lat,site_lng,created_at")
        .order("created_at", { ascending: false });

      if (!mounted) return;
      if (error) {
        setError(error.message);
        setIsLoading(false);
        return;
      }
      setLeads((data as LeadRow[]) ?? []);
      setIsLoading(false);
    })().catch((e: unknown) => {
      if (!mounted) return;
      setError(e instanceof Error ? e.message : "Failed to load leads");
      setIsLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [supabase]);

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Leads</h1>
            <p className="text-sm text-white/60 mt-1">
              Leads you have access to (client: assigned, manager: created).
            </p>
          </div>

          <Button asChild>
            <Link href="/app/sales/leads/new">+ New lead</Link>
          </Button>
        </div>

        <Card className="overflow-hidden">
          {error ? (
            <div className="p-4 text-sm text-red-300 border-b border-white/10 bg-red-500/10">
              {error}
            </div>
          ) : null}

          {isLoading ? (
            <div className="p-6 text-sm text-white/70">Loading…</div>
          ) : leads.length === 0 ? (
            <div className="p-6 text-sm text-white/70">No leads yet.</div>
          ) : (
            <ul className="divide-y divide-white/10">
              {leads.map((lead) => (
                <li key={lead.id} className="p-4 hover:bg-white/5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium break-words">{lead.name}</div>
                      <div className="text-sm text-white/60 break-words">
                        {lead.project_name ?? "No project name"}{" "}
                        {lead.phone ? `• ${lead.phone}` : ""}
                      </div>
                      <div className="text-xs text-white/40 mt-1">
                        {lead.site_lat != null && lead.site_lng != null
                          ? `(${lead.site_lat.toFixed(5)}, ${lead.site_lng.toFixed(5)})`
                          : "No coordinates"}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <Link
                        href={`/app/leads/${lead.id}`}
                        className="text-sm text-indigo-300 hover:text-indigo-200"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="text-sm">
          <Button asChild variant="ghost" className="px-0 text-indigo-300 hover:text-indigo-200">
            <Link href="/app">← Back to app</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

