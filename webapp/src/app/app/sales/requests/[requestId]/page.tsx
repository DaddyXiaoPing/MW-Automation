"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

type RequestRow = {
  id: string;
  lead_id: string;
  client_id: string;
  requested_by: string;
  status: "pending_time" | "time_selected" | "confirmed" | "cancelled" | "expired";
  proposed_dates: string[];
  client_selected_start_at: string | null;
  client_selected_end_at: string | null;
};

type VisitRow = {
  id: string;
  status: "tentative" | "scheduled" | "completed" | "cancelled" | "no_show";
  start_at: string;
  end_at: string;
};

type ProposedSlotRow = {
  id: string;
  start_at: string;
  end_at: string;
};

export default function ManagerRequestPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const { pushToast } = useToast();
  const { requestId } = React.use(params);
  const [request, setRequest] = useState<RequestRow | null>(null);
  const [visit, setVisit] = useState<VisitRow | null>(null);
  const [slots, setSlots] = useState<ProposedSlotRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [slotDate, setSlotDate] = useState("");
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("10:00");
  const [isUpdatingSlots, setIsUpdatingSlots] = useState(false);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    setError(null);

    (async () => {
      const { data, error } = await supabase
        .from("site_visit_requests")
        .select(
          "id,lead_id,client_id,requested_by,status,proposed_dates,client_selected_start_at,client_selected_end_at",
        )
        .eq("id", requestId)
        .single();

      if (!mounted) return;
      if (error) {
        setError(error.message);
        setIsLoading(false);
        return;
      }

      const req = data as RequestRow;
      setRequest(req);

      const { data: slotData } = await supabase
        .from("site_visit_request_slots")
        .select("id,start_at,end_at")
        .eq("request_id", req.id)
        .order("start_at", { ascending: true });
      setSlots((slotData as ProposedSlotRow[]) ?? []);

      const { data: visitData } = await supabase
        .from("site_visits")
        .select("id,status,start_at,end_at")
        .eq("request_id", req.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      setVisit((visitData as VisitRow) ?? null);
      setIsLoading(false);
    })().catch((e: unknown) => {
      if (!mounted) return;
      setError(e instanceof Error ? e.message : "Failed to load request");
      setIsLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [requestId, supabase]);

  useEffect(() => {
    if (error) pushToast(error, "error");
  }, [error, pushToast]);

  useEffect(() => {
    if (success) pushToast(success);
  }, [success, pushToast]);

  async function addSlot() {
    if (!request) return;
    setError(null);
    setSuccess(null);
    setIsUpdatingSlots(true);

    try {
      if (!slotDate || !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
        throw new Error("Slot date must be YYYY-MM-DD.");
      }
      if (slotEnd <= slotStart) {
        throw new Error("Slot end must be after start.");
      }

      const startLocal = `${slotDate}T${slotStart}:00+04:00`;
      const endLocal = `${slotDate}T${slotEnd}:00+04:00`;

      const { error: insErr } = await supabase
        .from("site_visit_request_slots")
        .insert({
          request_id: request.id,
          start_at: new Date(startLocal).toISOString(),
          end_at: new Date(endLocal).toISOString(),
        });
      if (insErr) throw insErr;

      const { data: slotData } = await supabase
        .from("site_visit_request_slots")
        .select("id,start_at,end_at")
        .eq("request_id", request.id)
        .order("start_at", { ascending: true });
      setSlots((slotData as ProposedSlotRow[]) ?? []);
      setSuccess("Slot added.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to add slot");
    } finally {
      setIsUpdatingSlots(false);
    }
  }

  async function removeSlot(slotId: string) {
    if (!request) return;
    setError(null);
    setSuccess(null);
    setIsUpdatingSlots(true);
    try {
      const { error: delErr } = await supabase
        .from("site_visit_request_slots")
        .delete()
        .eq("id", slotId);
      if (delErr) throw delErr;

      const { data: slotData } = await supabase
        .from("site_visit_request_slots")
        .select("id,start_at,end_at")
        .eq("request_id", request.id)
        .order("start_at", { ascending: true });
      setSlots((slotData as ProposedSlotRow[]) ?? []);
      setSuccess("Slot removed.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to remove slot");
    } finally {
      setIsUpdatingSlots(false);
    }
  }

  async function onCancel() {
    if (!request) return;
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    try {
      const { error: reqErr } = await supabase
        .from("site_visit_requests")
        .update({ status: "cancelled" })
        .eq("id", request.id);
      if (reqErr) throw reqErr;

      await supabase
        .from("site_visits")
        .update({ status: "cancelled" })
        .eq("request_id", request.id);

      if (request.status === "confirmed" || request.status === "time_selected") {
        await supabase.from("notifications").insert({
          user_id: request.client_id,
          type: "site_visit_cancelled",
          title: "Site visit cancelled",
          body: "Your site visit has been cancelled by the sales manager.",
          data: { request_id: request.id, lead_id: request.lead_id },
        });
      }

      setRequest({ ...request, status: "cancelled" });
      setSuccess("Request cancelled.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to cancel request");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onReschedule() {
    if (!request) return;
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    try {
      const { error: reqErr } = await supabase
        .from("site_visit_requests")
        .update({
          is_rescheduled: true,
          status: "pending_time",
          client_selected_start_at: null,
          client_selected_end_at: null,
        })
        .eq("id", request.id);
      if (reqErr) throw reqErr;

      await supabase
        .from("site_visits")
        .update({ status: "cancelled" })
        .eq("request_id", request.id);

      if (request.status === "confirmed") {
        await supabase.from("notifications").insert({
          user_id: request.client_id,
          type: "site_visit_rescheduled",
          title: "Site visit rescheduled",
          body: "Your site visit has been rescheduled. Please choose a new time.",
          data: { request_id: request.id, lead_id: request.lead_id },
        });
      }

      setRequest({
        ...request,
        status: "pending_time",
        client_selected_start_at: null,
        client_selected_end_at: null,
      });
      setSuccess("Rescheduled. Add new slots for the client to pick.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to reschedule request");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onConfirm() {
    if (!request || !visit) return;
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    try {
      const { error: updateVisitError } = await supabase
        .from("site_visits")
        .update({ status: "scheduled" })
        .eq("id", visit.id);
      if (updateVisitError) throw updateVisitError;

      const { error: updateReqError } = await supabase
        .from("site_visit_requests")
        .update({ status: "confirmed" })
        .eq("id", request.id);
      if (updateReqError) throw updateReqError;

      setSuccess("Confirmed. Visit is now scheduled.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to confirm");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Confirm request
            </h1>
            <p className="text-sm text-white/60 mt-1">
              Sales manager view
              {request ? <span className="text-white/40"> • {request.status}</span> : null}
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/app/requests">Close</Link>
          </Button>
        </div>

        <Card className="p-6 space-y-4">
          {error ? (
            <div className="text-sm text-red-300 border border-red-500/20 bg-red-500/10 rounded-xl px-3 py-2">
              {error}
            </div>
          ) : null}
          {success ? (
            <div className="text-sm text-emerald-300 border border-emerald-500/20 bg-emerald-500/10 rounded-xl px-3 py-2">
              {success}
            </div>
          ) : null}

          {isLoading ? (
            <div className="text-sm text-white/70">Loading…</div>
          ) : request ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Badge>
                  {request.status === "pending_time"
                    ? "choose time"
                    : request.status === "confirmed"
                      ? "confirmed"
                      : request.status}
                </Badge>
              </div>

              <div className="text-sm text-white/70">
                Proposed dates:{" "}
                <span className="text-white/50">
                  {request.proposed_dates.join(", ")}
                </span>
              </div>
              <div className="text-sm text-white/70">
                Client selection:{" "}
                <span className="text-white/50">
                  {request.client_selected_start_at
                    ? new Date(request.client_selected_start_at).toLocaleString()
                    : "—"}
                </span>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                <div className="text-sm text-white/70">
                  Tentative visit:
                </div>
                <div className="text-sm text-white/50 mt-1">
                  {visit
                    ? `${new Date(visit.start_at).toLocaleString()} → ${new Date(visit.end_at).toLocaleString()} (${visit.status})`
                    : "No tentative visit found yet."}
                </div>
              </div>

              <Card className="rounded-xl border-white/10 bg-black/40 p-4 space-y-3">
                <div className="text-sm text-white/70">Proposed slots</div>
                {slots.length ? (
                  <ul className="space-y-2">
                    {slots.map((s) => (
                      <li
                        key={s.id}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="text-sm text-white/60">
                          {new Date(s.start_at).toLocaleString()} →{" "}
                          {new Date(s.end_at).toLocaleTimeString()}
                        </div>
                        <button
                          type="button"
                          className="text-xs text-red-200 border border-red-500/30 bg-red-500/10 rounded-lg px-2 py-1"
                          onClick={() => removeSlot(s.id)}
                          disabled={isUpdatingSlots}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="text-sm text-white/50">No slots yet.</div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Input
                    value={slotDate}
                    onChange={(e) => setSlotDate(e.target.value)}
                    placeholder="YYYY-MM-DD"
                  />
                  <Input
                    type="time"
                    step={900}
                    value={slotStart}
                    onChange={(e) => setSlotStart(e.target.value)}
                  />
                  <Input
                    type="time"
                    step={900}
                    value={slotEnd}
                    onChange={(e) => setSlotEnd(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={addSlot}
                  disabled={isUpdatingSlots}
                >
                  {isUpdatingSlots ? "Updating…" : "Add slot"}
                </Button>
              </Card>

              <Button
                className="w-full"
                onClick={onConfirm}
                disabled={
                  isSubmitting ||
                  request.status !== "time_selected" ||
                  !visit ||
                  visit.status !== "tentative"
                }
              >
                {request.status !== "time_selected"
                  ? "Waiting for client to select time"
                  : isSubmitting
                    ? "Confirming…"
                    : "Confirm and schedule"}
              </Button>

              <div className="flex gap-2">
                <Button
                  type="button"
                  className="flex-1"
                  variant="destructive"
                  onClick={onCancel}
                  disabled={isSubmitting || request.status === "cancelled"}
                >
                  Cancel request
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  variant="outline"
                  onClick={onReschedule}
                  disabled={isSubmitting}
                >
                  Reschedule
                </Button>
              </div>
            </>
          ) : (
            <div className="text-sm text-white/70">Not found.</div>
          )}
        </Card>
      </div>
    </div>
  );
}

