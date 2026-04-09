"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type RequestRow = {
  id: string;
  status: "pending_time" | "time_selected" | "confirmed" | "cancelled" | "expired";
  is_rescheduled?: boolean;
  proposed_dates: string[];
  lead_id: string;
  client_id?: string;
  created_at: string;
};

type LeadRow = {
  id: string;
  name: string;
  project_name: string | null;
  site_lat?: number | null;
  site_lng?: number | null;
};

type VisitRow = {
  id: string;
  request_id: string;
  status: "tentative" | "scheduled" | "completed" | "cancelled" | "no_show";
  start_at: string;
  end_at: string;
  notes?: string | null;
  created_at: string;
};

function ordinal(n: number) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}st`;
  if (mod10 === 2) return `${n}nd`;
  if (mod10 === 3) return `${n}rd`;
  return `${n}th`;
}

function formatConfirmedRange(startIso: string, endIso: string) {
  const start = new Date(startIso);
  const end = new Date(endIso);

  const weekday = start.toLocaleDateString(undefined, { weekday: "long" });
  const month = start.toLocaleDateString(undefined, { month: "long" });
  const day = start.getDate();

  const startTime = start.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  const endTime = end.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  return `${weekday}, ${ordinal(day)} ${month} at ${startTime} to ${endTime}`;
}

function timeUntilLabel(msUntil: number) {
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (msUntil <= 0) return "Site visit is now";

  if (msUntil > day) {
    const days = Math.round(msUntil / day);
    return `Site visit in ${days} day${days === 1 ? "" : "s"}`;
  }

  if (msUntil > 2 * hour) {
    const hours = Math.round(msUntil / hour);
    return `Site visit in ${hours} hour${hours === 1 ? "" : "s"}`;
  }

  if (msUntil > 15 * minute) {
    const totalMinutes = msUntil / minute;
    const roundedMinutes = Math.max(15, Math.round(totalMinutes / 15) * 15);
    const h = Math.floor(roundedMinutes / 60);
    const m = roundedMinutes % 60;
    if (h > 0 && m > 0) return `Site visit in ${h}h ${m}m`;
    if (h > 0) return `Site visit in ${h}h`;
    return `Site visit in ${m}m`;
  }

  const minutes = Math.max(1, Math.round(msUntil / minute));
  return `Site visit in ${minutes} min`;
}

export default function RequestsPage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [role, setRole] = useState<"sales_manager" | "client" | null>(null);
  const [rows, setRows] = useState<
    Array<{ request: RequestRow; lead: LeadRow | null; visit: VisitRow | null }>
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    setError(null);

    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted) return;

      if (user) {
        const { data: profileData } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();
        if (mounted) setRole((profileData?.role as "sales_manager" | "client") ?? null);
      }

      const { data, error } = await supabase
        .from("site_visit_requests")
        .select("id,status,is_rescheduled,proposed_dates,lead_id,client_id,created_at")
        .order("created_at", { ascending: false });

      if (!mounted) return;

        if (!mounted) return;
        if (error) {
          setError(error.message);
          setIsLoading(false);
          return;
        }

        const requests = ((data as RequestRow[]) ?? []).slice(0, 100);
        const leadIds = Array.from(new Set(requests.map((r) => r.lead_id)));
        const requestIds = Array.from(new Set(requests.map((r) => r.id)));

        const { data: leadsData } = await supabase
          .from("leads")
          .select("id,name,project_name,site_lat,site_lng")
          .in("id", leadIds);

        const leadMap = new Map<string, LeadRow>();
        ((leadsData as LeadRow[]) ?? []).forEach((l) => leadMap.set(l.id, l));

        const { data: visitsData } = await supabase
          .from("site_visits")
          .select("id,request_id,status,start_at,end_at,notes,created_at")
          .in("request_id", requestIds)
          .order("created_at", { ascending: false });

        const visitMap = new Map<string, VisitRow>();
        ((visitsData as VisitRow[]) ?? []).forEach((v) => {
          if (!visitMap.has(v.request_id)) visitMap.set(v.request_id, v);
        });

        setRows(
          requests.map((r) => ({
            request: r,
            lead: leadMap.get(r.lead_id) ?? null,
            visit: visitMap.get(r.id) ?? null,
          })),
        );
        setIsLoading(false);
    })().catch((e: unknown) => {
        if (!mounted) return;
        setError(e instanceof Error ? e.message : "Failed to load requests");
        setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [supabase]);

  function renderPills(r: RequestRow) {
    // computed pill based on latest visit (for confirmed rows)
    const v = rows.find((x) => x.request.id === r.id)?.visit ?? null;

    if (v?.status === "completed") {
      return (
        <div className="flex flex-wrap gap-2 pt-2">
          <Badge>completed</Badge>
        </div>
      );
    }

    const pills: Array<{ label: string; kind: "neutral" | "warn" | "good" | "bad" }> = [];
    if (r.status === "cancelled") pills.push({ label: "cancelled", kind: "bad" });
    if (r.is_rescheduled) pills.push({ label: "rescheduled", kind: "warn" });
    if (r.status === "confirmed") pills.push({ label: "confirmed", kind: "good" });
    if (r.status === "pending_time") pills.push({ label: "choose time", kind: "warn" });
    if (r.status === "time_selected") pills.push({ label: "time selected", kind: "neutral" });
    if (r.status === "confirmed" && v?.start_at) {
      pills.push({
        label: timeUntilLabel(new Date(v.start_at).getTime() - nowMs),
        kind: "neutral",
      });
    }
    return (
      <div className="flex flex-wrap gap-2 pt-2">
        {pills.map((p) => (
          <Badge
            key={p.label}
            variant={
              p.kind === "good"
                ? "good"
                : p.kind === "warn"
                  ? "warn"
                  : p.kind === "bad"
                    ? "bad"
                    : "default"
            }
          >
            {p.label}
          </Badge>
        ))}
      </div>
    );
  }

  async function cancelRequest(r: RequestRow) {
    if (role !== "sales_manager") return;
    setActionError(null);
    setActionSuccess(null);

    try {
      // Cancel request
      const { error: reqErr } = await supabase
        .from("site_visit_requests")
        .update({ status: "cancelled" })
        .eq("id", r.id);
      if (reqErr) throw reqErr;

      // Cancel related visits
      await supabase
        .from("site_visits")
        .update({ status: "cancelled" })
        .eq("request_id", r.id);

      // Notify client only if they already interacted (time selected / confirmed)
      if (r.client_id && (r.status === "time_selected" || r.status === "confirmed")) {
        await supabase.from("notifications").insert({
          user_id: r.client_id,
          type: "site_visit_cancelled",
          title: "Site visit cancelled",
          body: "Your site visit has been cancelled by the sales manager.",
          data: { request_id: r.id, lead_id: r.lead_id },
        });
      }

      setActionSuccess("Request cancelled.");
      // Refresh list
      const { data } = await supabase
        .from("site_visit_requests")
        .select("id,status,is_rescheduled,proposed_dates,lead_id,client_id,created_at")
        .order("created_at", { ascending: false });
      const requests = ((data as RequestRow[]) ?? []).slice(0, 100);
      setRows((prev) =>
        prev.map((row) => {
          const updated = requests.find((x) => x.id === row.request.id);
          return updated ? { ...row, request: updated } : row;
        }),
      );
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Failed to cancel request");
    }
  }

  async function rescheduleRequest(r: RequestRow) {
    if (role !== "sales_manager") return;
    setActionError(null);
    setActionSuccess(null);

    try {
      // Mark as rescheduled and reset to choose-time
      const { error: reqErr } = await supabase
        .from("site_visit_requests")
        .update({
          is_rescheduled: true,
          status: "pending_time",
          client_selected_start_at: null,
          client_selected_end_at: null,
        })
        .eq("id", r.id);
      if (reqErr) throw reqErr;

      // Cancel any existing tentative/scheduled visits tied to this request
      await supabase
        .from("site_visits")
        .update({ status: "cancelled" })
        .eq("request_id", r.id);

      // Notify client if previously confirmed
      if (r.client_id && r.status === "confirmed") {
        await supabase.from("notifications").insert({
          user_id: r.client_id,
          type: "site_visit_rescheduled",
          title: "Site visit rescheduled",
          body: "Your site visit has been rescheduled. Please choose a new time.",
          data: { request_id: r.id, lead_id: r.lead_id },
        });
      }

      // Open manager page for new slots (as requested)
      window.location.href = `/app/sales/requests/${r.id}`;
    } catch (e: unknown) {
      setActionError(e instanceof Error ? e.message : "Failed to reschedule request");
    }
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Site visit requests
            </h1>
            <p className="text-sm text-white/60 mt-1">
              Requests assigned to you (or created by you if you’re a manager).
            </p>
          </div>
          {role === "sales_manager" ? (
            <Button asChild>
              <Link href="/app/sales/requests/new">+ New request</Link>
            </Button>
          ) : null}
        </div>

        <Card className="overflow-hidden">
          {error ? (
            <div className="p-4 text-sm text-red-300 border-b border-white/10 bg-red-500/10">
              {error}
            </div>
          ) : null}
          {actionError ? (
            <div className="p-4 text-sm text-red-300 border-b border-white/10 bg-red-500/10">
              {actionError}
            </div>
          ) : null}
          {actionSuccess ? (
            <div className="p-4 text-sm text-emerald-300 border-b border-white/10 bg-emerald-500/10">
              {actionSuccess}
            </div>
          ) : null}

          {isLoading ? (
            <div className="p-6 text-sm text-white/70">Loading…</div>
          ) : rows.length === 0 ? (
            <div className="p-6 text-sm text-white/70 space-y-3">
              <div>No requests yet.</div>
              <div className="text-white/50">
                A lead being assigned to you does not automatically create a site
                visit request. A sales manager must create the request first.
              </div>
              <div>
                <Button asChild variant="ghost" className="px-0 text-indigo-300 hover:text-indigo-200">
                  <Link href="/app/leads">View your leads →</Link>
                </Button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-white/10">
              {rows.map(({ request, lead, visit }) => (
                <li
                  key={request.id}
                  className={[
                    "p-4 hover:bg-white/5",
                    visit?.status === "completed" ? "opacity-60" : "",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium break-words">
                        {lead?.name ?? "Lead"}{" "}
                        <span className="text-white/50 font-normal">•</span>
                      </div>
                      <div className="text-sm text-white/60 break-words">
                        {(lead?.project_name ?? "No project")} • site visit
                      </div>
                      <div className="text-xs text-white/40 mt-1">
                        {lead?.site_lat != null && lead?.site_lng != null
                          ? `Location: (${lead.site_lat.toFixed(5)}, ${lead.site_lng.toFixed(5)})`
                          : "Location: —"}
                      </div>

                      {request.status === "confirmed" && visit ? (
                        <div className="text-xs text-white/40 mt-1">
                          Confirmed: {formatConfirmedRange(visit.start_at, visit.end_at)}
                        </div>
                      ) : null}

                      {visit?.status === "completed" && visit.notes?.trim() ? (
                        <div className="text-xs text-white/40 mt-1 break-words">
                          Notes: {visit.notes}
                        </div>
                      ) : null}
                      {renderPills(request)}
                    </div>

                    <div className="shrink-0 flex flex-col items-end gap-2">
                      <Link
                        href={`/app/requests/${request.id}`}
                        className="text-sm text-indigo-300 hover:text-indigo-200"
                      >
                        Open
                      </Link>

                      {role === "sales_manager" ? (
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="destructive"
                            size="sm"
                            onClick={() => cancelRequest(request)}
                            disabled={request.status === "cancelled"}
                          >
                            Cancel request
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => rescheduleRequest(request)}
                          >
                            Reschedule
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="text-sm">
          <Link className="text-indigo-300 hover:text-indigo-200" href="/app">
            ← Back to app
          </Link>
        </div>
      </div>
    </div>
  );
}

