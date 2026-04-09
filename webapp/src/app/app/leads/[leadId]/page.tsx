"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type LeadRow = {
  id: string;
  name: string;
  phone: string | null;
  project_name: string | null;
  site_lat: number | null;
  site_lng: number | null;
  notes?: string | null;
  assigned_client_id?: string | null;
  created_by?: string | null;
  created_at: string;
};

type ClientOption = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
};

type ProposedSlot = {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
};

function PillInput({
  label,
  value,
  onChange,
  placeholder,
  required,
  inputMode,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  return (
    <label className="inline-flex flex-col gap-1 w-full sm:w-auto">
      <span className="text-xs text-white/50">{label}</span>
      <Input
        className="h-10 w-full sm:w-[260px] rounded-full"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        inputMode={inputMode}
      />
    </label>
  );
}

function mapsDirectionsUrl(lat: number, lng: number) {
  // Uses Google Maps universal directions URL
  const dest = encodeURIComponent(`${lat},${lng}`);
  return `https://www.google.com/maps/dir/?api=1&destination=${dest}`;
}

export default function LeadDetailPage({
  params,
}: {
  params: Promise<{ leadId: string }>;
}) {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const { leadId } = React.use(params);
  const [lead, setLead] = useState<LeadRow | null>(null);
  const [role, setRole] = useState<"sales_manager" | "client" | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [draft, setDraft] = useState<{
    name: string;
    phone: string;
    project_name: string;
    site_lat: string;
    site_lng: string;
  }>({
    name: "",
    phone: "",
    project_name: "",
    site_lat: "",
    site_lng: "",
  });

  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [newNote, setNewNote] = useState("");
  const [isAppendingNote, setIsAppendingNote] = useState(false);

  // Sales-manager request creation (per-lead)
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [isLoadingClients, setIsLoadingClients] = useState(false);
  const [requestClientId, setRequestClientId] = useState("");
  const [requestAdditionalNotes, setRequestAdditionalNotes] = useState("");
  const [slots, setSlots] = useState<ProposedSlot[]>([]);
  const [slotDate, setSlotDate] = useState("");
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("10:00");
  const [requestError, setRequestError] = useState<string | null>(null);
  const [requestSuccess, setRequestSuccess] = useState<string | null>(null);
  const [isCreatingRequest, setIsCreatingRequest] = useState(false);

  useEffect(() => {
    let mounted = true;
    setIsLoading(true);
    setError(null);

    (async () => {
      const { data, error } = await supabase
        .from("leads")
        .select(
          "id,name,phone,project_name,site_lat,site_lng,notes,created_at,assigned_client_id,created_by",
        )
        .eq("id", leadId)
        .single();

      if (!mounted) return;
      if (error) {
        setError(error.message);
        setIsLoading(false);
        return;
      }
      const row = data as LeadRow;
      setLead(row);
      setDraft({
        name: row.name ?? "",
        phone: row.phone ?? "",
        project_name: row.project_name ?? "",
        site_lat: row.site_lat == null ? "" : String(row.site_lat),
        site_lng: row.site_lng == null ? "" : String(row.site_lng),
      });
      setIsLoading(false);
    })().catch((e: unknown) => {
      if (!mounted) return;
      setError(e instanceof Error ? e.message : "Failed to load lead");
      setIsLoading(false);
    });

    return () => {
      mounted = false;
    };
  }, [leadId, supabase]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!mounted || !user) return;

      const { data: p } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (!mounted) return;
      setRole((p?.role as "sales_manager" | "client") ?? null);
    })().catch(() => {});

    return () => {
      mounted = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (role !== "sales_manager") return;
    let mounted = true;
    setIsLoadingClients(true);

    (async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id,email,full_name,phone,role")
        .eq("role", "client")
        .order("created_at", { ascending: false });

      if (!mounted) return;
      if (!error) setClients((data as ClientOption[]) ?? []);
      setIsLoadingClients(false);
    })().catch(() => {
      if (!mounted) return;
      setIsLoadingClients(false);
    });

    return () => {
      mounted = false;
    };
  }, [role, supabase]);

  function addSlot() {
    setRequestError(null);
    setRequestSuccess(null);
    if (!slotDate || !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      setRequestError("Slot date must be YYYY-MM-DD.");
      return;
    }
    if (!slotStart || !slotEnd) {
      setRequestError("Slot start/end time required.");
      return;
    }
    if (slotEnd <= slotStart) {
      setRequestError("Slot end must be after start.");
      return;
    }
    setSlots((prev) => [
      ...prev,
      { date: slotDate, startTime: slotStart, endTime: slotEnd },
    ]);
  }

  function removeSlot(idx: number) {
    setSlots((prev) => prev.filter((_, i) => i !== idx));
  }

  async function onCreateSiteVisitRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!lead) return;

    setRequestError(null);
    setRequestSuccess(null);
    setIsCreatingRequest(true);

    try {
      if (!requestClientId) {
        setRequestError("Select a client for this site visit request.");
        return;
      }
      if (slots.length === 0) {
        setRequestError("Add at least one proposed time slot.");
        return;
      }

      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user) {
        setRequestError("Not signed in.");
        return;
      }

      const proposed_dates = Array.from(new Set(slots.map((s) => s.date)));

      const { data: inserted, error: reqErr } = await supabase
        .from("site_visit_requests")
        .insert({
          lead_id: lead.id,
          requested_by: user.id,
          client_id: requestClientId,
          status: "pending_time",
          proposed_dates,
          additional_notes: requestAdditionalNotes.trim() || null,
        })
        .select("id")
        .single();

      if (reqErr) throw reqErr;

      const requestId = inserted?.id as string | undefined;
      if (!requestId) {
        setRequestError("Request created but could not fetch its ID.");
        return;
      }

      const slotRows = slots.map((s) => {
        // Input is GMT+4; store UTC.
        const startLocal = `${s.date}T${s.startTime}:00+04:00`;
        const endLocal = `${s.date}T${s.endTime}:00+04:00`;
        return {
          request_id: requestId,
          start_at: new Date(startLocal).toISOString(),
          end_at: new Date(endLocal).toISOString(),
        };
      });

      const { error: slotsErr } = await supabase
        .from("site_visit_request_slots")
        .insert(slotRows);
      if (slotsErr) throw slotsErr;

      setRequestSuccess("Site visit request created.");
      setRequestClientId("");
      setRequestAdditionalNotes("");
      setSlots([]);

      // Optionally jump to manager confirm page
      window.location.href = `/app/sales/requests/${requestId}`;
    } catch (err: unknown) {
      setRequestError(err instanceof Error ? err.message : "Failed to create request.");
    } finally {
      setIsCreatingRequest(false);
    }
  }

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    if (!lead) return;
    setError(null);
    setSuccess(null);
    setIsSaving(true);

    const site_lat =
      draft.site_lat.trim() === "" ? null : Number(draft.site_lat.trim());
    const site_lng =
      draft.site_lng.trim() === "" ? null : Number(draft.site_lng.trim());

    if (site_lat != null && Number.isNaN(site_lat)) {
      setError("Latitude must be a number.");
      setIsSaving(false);
      return;
    }
    if (site_lng != null && Number.isNaN(site_lng)) {
      setError("Longitude must be a number.");
      setIsSaving(false);
      return;
    }

    const { data, error: updateError } = await supabase
      .from("leads")
      .update({
        name: draft.name.trim(),
        phone: draft.phone.trim() || null,
        project_name: draft.project_name.trim() || null,
        site_lat,
        site_lng,
      })
      .eq("id", lead.id)
      .select(
        "id,name,phone,project_name,site_lat,site_lng,notes,created_at,assigned_client_id,created_by",
      )
      .single();

    setIsSaving(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    const row = data as LeadRow;
    setLead(row);
    setSuccess("Saved.");
  }

  async function appendNote() {
    if (!lead) return;
    const note = newNote.trim();
    if (!note) return;

    setIsAppendingNote(true);
    setError(null);
    setSuccess(null);
    try {
      const stamp = new Date().toLocaleString();
      const prefix = `\n\n[Note • ${stamp}]\n`;
      const nextNotes = `${(lead.notes ?? "").trim()}${prefix}${note}`.trim();
      const { data, error } = await supabase
        .from("leads")
        .update({ notes: nextNotes })
        .eq("id", lead.id)
        .select("id,notes")
        .single();
      if (error) throw error;
      setLead((prev) => (prev ? { ...prev, notes: (data as { notes: string | null }).notes } : prev));
      setNewNote("");
      setSuccess("Note added.");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to add note.");
    } finally {
      setIsAppendingNote(false);
    }
  }

  async function onDelete() {
    if (!lead) return;
    setError(null);
    setSuccess(null);
    setIsDeleting(true);

    const { error: delError } = await supabase
      .from("leads")
      .delete()
      .eq("id", lead.id);

    setIsDeleting(false);
    if (delError) {
      setError(delError.message);
      return;
    }

    // Return to leads list after delete
    window.location.href = "/app/leads";
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {lead?.name ?? "Lead"}
            </h1>
            <p className="text-sm text-white/60 mt-1">
              Stored lead data (v1 modal route placeholder).
            </p>
          </div>
          <Button asChild variant="outline">
            <Link href="/app/leads">Close</Link>
          </Button>
        </div>

        <Card className="p-6 space-y-3">
          {error ? (
            <div className="text-sm text-red-300 border border-red-500/20 bg-red-500/10 rounded-xl px-3 py-2">
              {error}
            </div>
          ) : null}

          {isLoading ? (
            <div className="text-sm text-white/70">Loading…</div>
          ) : lead ? (
            <>
              <form onSubmit={onSave} className="space-y-4">
                {success ? (
                  <div className="text-sm text-emerald-300 border border-emerald-500/20 bg-emerald-500/10 rounded-xl px-3 py-2">
                    {success}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <PillInput
                    label="Lead name"
                    value={draft.name}
                    onChange={(v) => setDraft((d) => ({ ...d, name: v }))}
                    required
                  />
                  <PillInput
                    label="Phone"
                    value={draft.phone}
                    onChange={(v) => setDraft((d) => ({ ...d, phone: v }))}
                    placeholder="e.g. 57123456"
                  />
                  <PillInput
                    label="Project"
                    value={draft.project_name}
                    onChange={(v) => setDraft((d) => ({ ...d, project_name: v }))}
                    placeholder="e.g. Kitchen"
                  />
                  <PillInput
                    label="Latitude"
                    value={draft.site_lat}
                    onChange={(v) => setDraft((d) => ({ ...d, site_lat: v }))}
                    placeholder="-20.12345"
                    inputMode="decimal"
                  />
                  <PillInput
                    label="Longitude"
                    value={draft.site_lng}
                    onChange={(v) => setDraft((d) => ({ ...d, site_lng: v }))}
                    placeholder="57.12345"
                    inputMode="decimal"
                  />
                </div>

                <div className="pt-2 space-y-2">
                  <div className="text-sm text-white/70">Lead notes</div>
                  <div className="rounded-2xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white/70 whitespace-pre-wrap">
                    {lead.notes?.trim() ? lead.notes : "—"}
                  </div>

                  <div className="space-y-2">
                    <Textarea
                      className="min-h-24 rounded-2xl px-4 py-3"
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="Add a new note… (will be appended)"
                    />
                    <Button
                      type="button"
                      onClick={appendNote}
                      disabled={isAppendingNote || !newNote.trim()}
                    >
                      {isAppendingNote ? "Saving…" : "Add note"}
                    </Button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  {lead.site_lat != null && lead.site_lng != null ? (
                    <Button asChild>
                      <a
                      href={mapsDirectionsUrl(lead.site_lat, lead.site_lng)}
                      target="_blank"
                      rel="noreferrer"
                      >
                        Show Directions
                      </a>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      disabled
                    >
                      Show Directions
                    </Button>
                  )}

                  {lead.phone ? (
                    <Button asChild variant="outline">
                      <a href={`tel:${lead.phone}`}>Call Lead</a>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      disabled
                    >
                      Call Lead
                    </Button>
                  )}

                  <Button
                    type="submit"
                    disabled={isSaving}
                  >
                    {isSaving ? "Saving…" : "Save"}
                  </Button>

                  {role === "sales_manager" ? (
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={onDelete}
                      disabled={isDeleting}
                    >
                      {isDeleting ? "Deleting…" : "Delete lead"}
                    </Button>
                  ) : null}
                </div>

                <div className="text-xs text-white/40">
                  Created: {new Date(lead.created_at).toLocaleString()}
                </div>
              </form>

              {role === "sales_manager" ? (
                <Card className="mt-6 p-6 space-y-4">
                  <div>
                    <div className="text-lg font-medium">Create site visit request</div>
                    <div className="text-sm text-white/60 mt-1">
                      Propose one or more date/time windows (15-min increments recommended). The client will receive the request and choose a slot.
                    </div>
                  </div>

                  <form onSubmit={onCreateSiteVisitRequest} className="space-y-4">
                    <div className="space-y-1">
                      <label className="text-sm text-white/70" htmlFor="requestClient">
                        Assign preferred client
                      </label>
                      <Select
                        id="requestClient"
                        value={requestClientId}
                        onChange={(e) => setRequestClientId(e.target.value)}
                        disabled={isLoadingClients}
                        required
                      >
                        <option value="">
                          {isLoadingClients ? "Loading clients…" : "Select client"}
                        </option>
                        {clients.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.email ?? c.full_name ?? c.phone ?? c.id}
                          </option>
                        ))}
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <div className="text-sm text-white/70">Proposed time slots (MVP)</div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <Input
                          value={slotDate}
                          onChange={(e) => setSlotDate(e.target.value)}
                          placeholder="YYYY-MM-DD"
                        />
                        <Input
                          type="time"
                          value={slotStart}
                          onChange={(e) => setSlotStart(e.target.value)}
                          step={900}
                        />
                        <Input
                          type="time"
                          value={slotEnd}
                          onChange={(e) => setSlotEnd(e.target.value)}
                          step={900}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={addSlot}
                      >
                        Add slot
                      </Button>

                      {slots.length ? (
                        <ul className="space-y-2 pt-2">
                          {slots.map((s, idx) => (
                            <li
                              key={`${s.date}-${s.startTime}-${idx}`}
                              className="rounded-xl border border-white/10 bg-black/30 px-3 py-2 flex items-center justify-between"
                            >
                              <div className="text-sm text-white/70">
                                {s.date} • {s.startTime}–{s.endTime} (GMT+4)
                              </div>
                              <button
                                type="button"
                                className="text-sm text-red-300 hover:text-red-200"
                                onClick={() => removeSlot(idx)}
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="text-xs text-white/40">
                          Add 1+ time slots. Later we’ll replace this with calendar + drag-to-select grid.
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="text-sm text-white/70" htmlFor="reqNotes">
                        Additional notes (optional)
                      </label>
                      <Textarea
                        id="reqNotes"
                        className="min-h-24"
                        value={requestAdditionalNotes}
                        onChange={(e) => setRequestAdditionalNotes(e.target.value)}
                        placeholder="Extra context for the client (e.g. what to check on site)…"
                      />
                    </div>

                    {requestError ? (
                      <div className="text-sm text-red-300 border border-red-500/20 bg-red-500/10 rounded-xl px-3 py-2">
                        {requestError}
                      </div>
                    ) : null}
                    {requestSuccess ? (
                      <div className="text-sm text-emerald-300 border border-emerald-500/20 bg-emerald-500/10 rounded-xl px-3 py-2">
                        {requestSuccess}
                      </div>
                    ) : null}

                    <Button
                      className="w-full"
                      type="submit"
                      disabled={isCreatingRequest}
                    >
                      {isCreatingRequest ? "Creating…" : "Create site visit request"}
                    </Button>
                  </form>
                </Card>
              ) : null}

              <div className="pt-3 text-sm text-white/50">
                Site visit history will appear here in the next milestones.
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

