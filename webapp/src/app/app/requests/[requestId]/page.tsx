"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";

type RequestRow = {
  id: string;
  lead_id: string;
  client_id: string;
  requested_by: string;
  status: "pending_time" | "time_selected" | "confirmed" | "cancelled" | "expired";
  proposed_dates: string[];
  additional_notes?: string | null;
  client_selected_start_at: string | null;
  client_selected_end_at: string | null;
};

type LeadRow = {
  id: string;
  name: string;
  phone: string | null;
  project_name: string | null;
  site_lat: number | null;
  site_lng: number | null;
  notes?: string | null;
};

type ProposedSlotRow = {
  id: string;
  start_at: string;
  end_at: string;
};

type VisitRow = {
  id: string;
  status: "tentative" | "scheduled" | "completed" | "cancelled" | "no_show";
  start_at: string;
  end_at: string;
  notes?: string | null;
  completed_at?: string | null;
};

function canClientCompleteVisit(
  requestStatus: RequestRow["status"] | null,
  visit: VisitRow | null,
) {
  if (requestStatus !== "confirmed") return false;
  if (!visit) return false;
  if (visit.status === "completed") return false;
  if (visit.status === "cancelled" || visit.status === "no_show") return false;
  // Allow completion even if manager hasn't flipped tentative -> scheduled yet.
  return visit.status === "scheduled" || visit.status === "tentative";
}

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

function weekStartMonday(d: Date) {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  const day = (date.getDay() + 6) % 7; // Mon=0 ... Sun=6
  date.setDate(date.getDate() - day);
  return date;
}

function slotLabel(startAtIso: string, endAtIso: string) {
  const start = new Date(startAtIso);
  const end = new Date(endAtIso);

  const now = new Date();
  const thisWeek = weekStartMonday(now).getTime();
  const nextWeek = new Date(thisWeek);
  nextWeek.setDate(nextWeek.getDate() + 7);

  const startWeek = weekStartMonday(start).getTime();
  const weekTag =
    startWeek === thisWeek
      ? "this week"
      : startWeek === nextWeek.getTime()
        ? "next week"
        : null;

  const weekday = start.toLocaleDateString(undefined, { weekday: "long" });
  const date = start.toLocaleDateString(undefined);
  const startTime = start.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  const endTime = end.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  return `${weekday}${weekTag ? ` (${weekTag})` : ""} • ${date}, ${startTime} → ${endTime}`;
}

function mapsDirectionsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    `${lat},${lng}`,
  )}`;
}

export default function RequestDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const router = useRouter();
  const { pushToast } = useToast();
  const { requestId } = React.use(params);

  const [request, setRequest] = useState<RequestRow | null>(null);
  const [lead, setLead] = useState<LeadRow | null>(null);
  const [slots, setSlots] = useState<ProposedSlotRow[]>([]);
  const [visit, setVisit] = useState<VisitRow | null>(null);
  const [role, setRole] = useState<"sales_manager" | "client" | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);

  const [completionNotes, setCompletionNotes] = useState("");
  const [isCompleting, setIsCompleting] = useState(false);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [isReadRequestNotesOpen, setIsReadRequestNotesOpen] = useState(false);
  const [isReadCompletionNotesOpen, setIsReadCompletionNotesOpen] = useState(false);
  const [isAddMoreNotesOpen, setIsAddMoreNotesOpen] = useState(false);
  const [moreNotes, setMoreNotes] = useState("");
  const [isAppendingLeadNotes, setIsAppendingLeadNotes] = useState(false);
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
        const { data: p } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .single();
        if (mounted) setRole((p?.role as "sales_manager" | "client") ?? null);
      }

      const { data, error } = await supabase
        .from("site_visit_requests")
        .select(
          "id,lead_id,client_id,requested_by,status,proposed_dates,additional_notes,client_selected_start_at,client_selected_end_at",
        )
        .eq("id", requestId)
        .single();

      if (!mounted) return;
        if (!mounted) return;
        if (error) {
          setError(error.message);
          setIsLoading(false);
          return;
        }

        const req = data as RequestRow;
        setRequest(req);
        setSelectedSlotId("");
      setVisit(null);

        const { data: leadData, error: leadError } = await supabase
          .from("leads")
          .select("id,name,phone,project_name,site_lat,site_lng,notes")
          .eq("id", req.lead_id)
          .single();

        if (!leadError) setLead(leadData as LeadRow);

        const { data: slotData } = await supabase
          .from("site_visit_request_slots")
          .select("id,start_at,end_at")
          .eq("request_id", req.id)
          .order("start_at", { ascending: true });
        setSlots((slotData as ProposedSlotRow[]) ?? []);

      const { data: visitsData, error: visitError } = await supabase
        .from("site_visits")
        .select("id,status,start_at,end_at,notes,completed_at,created_at")
        .eq("request_id", req.id)
        .order("created_at", { ascending: false })
        .limit(1);

      if (visitError) throw visitError;
      const first = ((visitsData as VisitRow[]) ?? [])[0] ?? null;
      setVisit(first);

        setIsLoading(false);
    })().catch((e: unknown) => {
        if (!mounted) return;
        const msg =
          e instanceof Error
            ? e.message
            : typeof e === "object" && e && "message" in e
              ? String((e as { message?: unknown }).message)
              : "Failed to load request";
        setError(msg);
        setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [requestId, supabase]);

  useEffect(() => {
    if (role === "sales_manager") {
      router.replace(`/app/sales/requests/${requestId}`);
    }
  }, [role, router, requestId]);

  useEffect(() => {
    if (error) pushToast(error, "error");
  }, [error, pushToast]);

  useEffect(() => {
    if (success) pushToast(success);
  }, [success, pushToast]);

  async function onSelectTime(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    if (!request) {
      setError("Request not loaded.");
      setIsSubmitting(false);
      return;
    }

    if (!selectedSlotId) {
      setError("Choose one proposed time slot.");
      setIsSubmitting(false);
      return;
    }

    const chosen = slots.find((s) => s.id === selectedSlotId);
    if (!chosen) {
      setError("Selected slot not found.");
      setIsSubmitting(false);
      return;
    }

    const startIso = chosen.start_at;
    const endIso = chosen.end_at;

    try {
      // 1) Update request to store chosen time and mark time_selected
      const { error: updateError } = await supabase
        .from("site_visit_requests")
        .update({
          status: "time_selected",
          client_selected_start_at: startIso,
          client_selected_end_at: endIso,
        })
        .eq("id", request.id);

      if (updateError) throw updateError;

      // 2) Create tentative visit (DB exclusion constraint prevents overlaps)
      const { error: insertVisitError } = await supabase.from("site_visits").insert({
        lead_id: request.lead_id,
        request_id: request.id,
        sales_manager_id: request.requested_by,
        client_id: request.client_id,
        status: "tentative",
        start_at: startIso,
        end_at: endIso,
        lat: lead?.site_lat ?? null,
        lng: lead?.site_lng ?? null,
      });

      if (insertVisitError) throw insertVisitError;

      setSuccess("Time selected. Waiting for sales manager confirmation.");
      router.refresh();
    } catch (e: unknown) {
      const message =
        e instanceof Error ? e.message : "Failed to select time. Try again.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function onCompleteVisit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsCompleting(true);

    try {
      if (!request || !visit) throw new Error("Visit not loaded.");
      if (request.status !== "confirmed") throw new Error("Visit not confirmed yet.");
      if (visit.status !== "scheduled" && visit.status !== "tentative") {
        throw new Error("Visit is not available for completion.");
      }

      const notes = completionNotes.trim();
      if (!notes) throw new Error("Please enter site visit notes.");

      const { error: updErr } = await supabase
        .from("site_visits")
        .update({
          status: "completed",
          notes,
          completed_at: new Date().toISOString(),
        })
        .eq("id", visit.id);
      if (updErr) throw updErr;

      // Append into lead.notes without deleting existing
      if (lead?.id) {
        const stamp = new Date().toLocaleString();
        const prefix = `\n\n[Site visit completed • ${stamp}]\n`;
        const nextNotes = `${(lead.notes ?? "").trim()}${prefix}${notes}`.trim();
        const { data: updatedLead } = await supabase
          .from("leads")
          .update({ notes: nextNotes })
          .eq("id", lead.id)
          .select("id,notes")
          .single();
        if (updatedLead) {
          setLead((prev) => (prev ? { ...prev, notes: (updatedLead as { notes: string | null }).notes } : prev));
        }
      }

      setSuccess("Marked as completed.");
      setVisit({
        ...visit,
        status: "completed",
        notes,
        completed_at: new Date().toISOString(),
      });
      setIsCompleteModalOpen(false);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to complete visit");
    } finally {
      setIsCompleting(false);
    }
  }

  async function onAppendLeadNotes(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsAppendingLeadNotes(true);

    try {
      if (!lead?.id) throw new Error("Lead not loaded.");
      const note = moreNotes.trim();
      if (!note) throw new Error("Please enter notes.");

      const stamp = new Date().toLocaleString();
      const prefix = `\n\n[Note • ${stamp}]\n`;
      const nextNotes = `${(lead.notes ?? "").trim()}${prefix}${note}`.trim();

      const { data: updatedLead, error: updErr } = await supabase
        .from("leads")
        .update({ notes: nextNotes })
        .eq("id", lead.id)
        .select("id,notes")
        .single();
      if (updErr) throw updErr;

      setLead((prev) =>
        prev
          ? { ...prev, notes: (updatedLead as { notes: string | null }).notes }
          : prev,
      );
      setMoreNotes("");
      setIsAddMoreNotesOpen(false);
      setSuccess("Notes added.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to add notes");
    } finally {
      setIsAppendingLeadNotes(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Request
            </h1>
            <p className="text-sm text-white/60 mt-1">
              {lead?.name ?? "Lead"}{" "}
              {request ? (
                <span className="text-white/40">• {request.status}</span>
              ) : null}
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
              {request.status === "pending_time" ? (
                <form onSubmit={onSelectTime} className="space-y-3 pt-2">
                  <div className="space-y-1">
                    <label className="text-sm text-white/70" htmlFor="slot">
                      Choose a proposed time slot (displayed in your local time)
                    </label>
                    <Select
                      id="slot"
                      value={selectedSlotId}
                      onChange={(e) => setSelectedSlotId(e.target.value)}
                      required
                    >
                      <option value="">Select slot</option>
                      {slots.map((s) => (
                        <option key={s.id} value={s.id}>
                          {slotLabel(s.start_at, s.end_at)}
                        </option>
                      ))}
                    </Select>
                    <p className="text-xs text-white/40 mt-1">
                      Conflicts are enforced by the database. If you pick a taken
                      slot, you’ll be asked to choose another.
                    </p>
                  </div>

                  <Button
                    className="w-full"
                    type="submit"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving…" : "Select slot"}
                  </Button>
                </form>
              ) : request.status === "time_selected" ? (
                <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                  <div className="text-sm text-white/70">
                    Time selected. Waiting for sales manager confirmation.
                  </div>
                </div>
              ) : request.status === "confirmed" ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-2">
                    <div className="text-sm text-white/70">Lead</div>
                    <div className="text-lg font-medium">{lead?.name ?? "—"}</div>
                    <div className="text-sm text-white/60">
                      <span className="text-white/70">Project:</span>{" "}
                      {lead?.project_name ?? "—"}
                    </div>
                    <div className="text-sm text-white/60">
                      <span className="text-white/70">Phone:</span>{" "}
                      {lead?.phone ?? "—"}
                    </div>
                    <div className="pt-1 space-y-2">
                      <div className="text-base text-white/80">
                        <span className="text-white/70">Additional notes:</span>{" "}
                        {request.additional_notes?.trim()
                          ? request.additional_notes
                          : "—"}
                      </div>
                      {request.additional_notes?.trim() ? (
                        <button
                          type="button"
                          className="text-sm text-indigo-300 hover:text-indigo-200"
                          onClick={() => setIsReadRequestNotesOpen(true)}
                        >
                          Read Notes
                        </button>
                      ) : null}
                    </div>
                    {visit ? (
                      <div className="pt-2 space-y-1">
                        <div className="text-sm text-white/60">
                          <span className="text-white/70">Confirmed time:</span>{" "}
                          {formatConfirmedRange(visit.start_at, visit.end_at)}
                        </div>
                        <div className="text-sm text-white/60">
                          <span className="text-white/70">Time until:</span>{" "}
                          {timeUntilLabel(new Date(visit.start_at).getTime() - nowMs)}
                        </div>
                      </div>
                    ) : null}

                    <div className="flex flex-col sm:flex-row gap-2 pt-3">
                      <Button
                        className="flex-1"
                        variant="outline"
                        asChild
                      >
                        <a
                          href={lead?.phone ? `tel:${lead.phone}` : "#"}
                          aria-disabled={!lead?.phone}
                          onClick={(e) => {
                            if (!lead?.phone) e.preventDefault();
                          }}
                        >
                          Call lead
                        </a>
                      </Button>
                      <Button
                        className="flex-1"
                        asChild
                      >
                        <a
                          href={
                            lead?.site_lat != null && lead?.site_lng != null
                              ? mapsDirectionsUrl(lead.site_lat, lead.site_lng)
                              : "#"
                          }
                          target="_blank"
                          rel="noreferrer"
                          aria-disabled={!(lead?.site_lat != null && lead?.site_lng != null)}
                          onClick={(e) => {
                            if (!(lead?.site_lat != null && lead?.site_lng != null))
                              e.preventDefault();
                          }}
                        >
                          Get directions
                        </a>
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-white/5 backdrop-blur-xl p-6 space-y-3">
                    {visit?.status === "completed" ? (
                      <div className="space-y-2">
                        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
                          Completed. Thanks!
                        </div>

                        {visit.notes?.trim() ? (
                          <>
                            <div className="rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-sm text-white/70">
                              {visit.notes.length > 140
                                ? `${visit.notes.slice(0, 140)}…`
                                : visit.notes}
                            </div>
                            {visit.notes.length > 140 ? (
                              <button
                                type="button"
                                className="text-sm text-indigo-300 hover:text-indigo-200"
                                onClick={() => setIsReadCompletionNotesOpen(true)}
                              >
                                Read Completion Notes
                              </button>
                            ) : null}
                          </>
                        ) : null}

                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setIsAddMoreNotesOpen(true)}
                        >
                          Add more notes
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="text-lg font-medium">Site visit completed</div>
                        <Button
                          type="button"
                          className="w-full"
                          onClick={() => setIsCompleteModalOpen(true)}
                          disabled={!canClientCompleteVisit(request.status, visit)}
                        >
                          {canClientCompleteVisit(request.status, visit)
                            ? "Mark As Complete"
                            : "Not available"}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-white/10 bg-black/40 p-4">
                  <div className="text-sm text-white/70">
                    This request is {request.status}.
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-white/70">Not found.</div>
          )}
        </Card>
      </div>

      <Dialog open={isCompleteModalOpen} onOpenChange={setIsCompleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark site visit complete</DialogTitle>
            <DialogDescription>Please input the details of the site visit.</DialogDescription>
          </DialogHeader>

            <form onSubmit={onCompleteVisit} className="mt-4 space-y-3">
              <Textarea
                className="min-h-[140px]"
                value={completionNotes}
                onChange={(e) => setCompletionNotes(e.target.value)}
                placeholder="Write your notes…"
                required
              />
              <Button
                className="w-full"
                type="submit"
                disabled={isCompleting || !completionNotes.trim() || !canClientCompleteVisit(request?.status ?? null, visit)}
              >
                {isCompleting ? "Saving…" : "Mark As Complete"}
              </Button>
              <DialogClose asChild>
                <Button type="button" variant="outline" className="w-full">
                  Close
                </Button>
              </DialogClose>
            </form>
        </DialogContent>
      </Dialog>

      <Dialog open={isReadRequestNotesOpen} onOpenChange={setIsReadRequestNotesOpen}>
        <DialogContent className="bg-white/5 backdrop-blur-xl p-0 overflow-hidden">
            <div className="sticky top-0 bg-[#0A0A0B]/70 backdrop-blur-xl border-b border-white/10 px-6 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <DialogHeader className="space-y-1 p-0">
                  <DialogTitle className="truncate text-lg font-medium">
                    {lead?.name ?? "Lead"}
                  </DialogTitle>
                  <DialogDescription>Notes</DialogDescription>
                </DialogHeader>
              </div>
              <DialogClose asChild>
                <Button type="button" variant="outline" size="sm">Close notes</Button>
              </DialogClose>
            </div>

            <div className="max-h-[60vh] overflow-y-auto px-6 py-4">
              <div className="text-sm text-white/80 whitespace-pre-wrap">
                {request?.additional_notes?.trim()
                  ? request.additional_notes
                  : "—"}
              </div>
            </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isReadCompletionNotesOpen} onOpenChange={setIsReadCompletionNotesOpen}>
        <DialogContent className="bg-white/5 backdrop-blur-xl p-0 overflow-hidden">
            <div className="sticky top-0 bg-[#0A0A0B]/70 backdrop-blur-xl border-b border-white/10 px-6 py-4 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <DialogHeader className="space-y-1 p-0">
                  <DialogTitle className="truncate text-lg font-medium">
                    {lead?.name ?? "Lead"}
                  </DialogTitle>
                  <DialogDescription>Completion notes</DialogDescription>
                </DialogHeader>
              </div>
              <DialogClose asChild>
                <Button type="button" variant="outline" size="sm">Close notes</Button>
              </DialogClose>
            </div>

            <div className="max-h-[60vh] overflow-y-auto px-6 py-4">
              <div className="text-sm text-white/80 whitespace-pre-wrap">
                {visit?.notes?.trim() ? visit.notes : "—"}
              </div>
            </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isAddMoreNotesOpen} onOpenChange={setIsAddMoreNotesOpen}>
        <DialogContent className="bg-white/5 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <DialogHeader className="space-y-1 p-0">
                  <DialogTitle className="truncate text-lg font-medium">
                    {lead?.name ?? "Lead"}
                  </DialogTitle>
                  <DialogDescription>
                    Add more notes (will be appended, not replaced).
                  </DialogDescription>
                </DialogHeader>
              </div>
              <DialogClose asChild>
                <Button type="button" variant="outline" size="sm">Close</Button>
              </DialogClose>
            </div>

            <form onSubmit={onAppendLeadNotes} className="mt-4 space-y-3">
              <Textarea
                className="min-h-[140px]"
                value={moreNotes}
                onChange={(e) => setMoreNotes(e.target.value)}
                placeholder="Write additional notes…"
                required
              />
              <Button
                className="w-full"
                type="submit"
                disabled={isAppendingLeadNotes || !moreNotes.trim()}
              >
                {isAppendingLeadNotes ? "Saving…" : "Add notes"}
              </Button>
            </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

