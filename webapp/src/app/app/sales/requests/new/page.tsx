"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

type LeadOption = {
  id: string;
  name: string;
  project_name: string | null;
};

type ClientOption = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: "sales_manager" | "client";
};

type ProposedSlot = {
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
};

export default function NewRequestPage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const [leads, setLeads] = useState<LeadOption[]>([]);
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const [leadId, setLeadId] = useState("");
  const [clientId, setClientId] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [datesRaw, setDatesRaw] = useState("");
  const [slots, setSlots] = useState<ProposedSlot[]>([]);
  const [slotDate, setSlotDate] = useState("");
  const [slotStart, setSlotStart] = useState("09:00");
  const [slotEnd, setSlotEnd] = useState("10:00");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      setIsLoading(true);
      const [leadsRes, clientsRes] = await Promise.all([
      supabase
        .from("leads")
        .select("id,name,project_name")
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("id,email,full_name,phone,role")
        .eq("role", "client")
        .order("created_at", { ascending: false }),
      ]);
        if (!mounted) return;
        setLeads((leadsRes.data as LeadOption[]) ?? []);
        setClients((clientsRes.data as ClientOption[]) ?? []);
        setIsLoading(false);
    })().catch(() => {
        if (!mounted) return;
        setIsLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [supabase]);

  function parseDates(raw: string): string[] {
    const parts = raw
      .split(/[,\n]/g)
      .map((s) => s.trim())
      .filter(Boolean);
    // Keep only YYYY-MM-DD strings
    const dates = parts.filter((p) => /^\d{4}-\d{2}-\d{2}$/.test(p));
    return Array.from(new Set(dates));
  }

  function addSlot() {
    setError(null);
    setSuccess(null);

    if (!slotDate || !/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
      setError("Slot date must be YYYY-MM-DD.");
      return;
    }
    if (!slotStart || !slotEnd) {
      setError("Slot start/end time required.");
      return;
    }
    if (slotEnd <= slotStart) {
      setError("Slot end must be after start.");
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

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    const proposed_dates = parseDates(datesRaw);
    if (!leadId) {
      setError("Select a lead.");
      setIsSubmitting(false);
      return;
    }
    if (!clientId) {
      setError("Select a client.");
      setIsSubmitting(false);
      return;
    }
    if (proposed_dates.length === 0) {
      setError("Enter at least one proposed date (YYYY-MM-DD).");
      setIsSubmitting(false);
      return;
    }

    if (slots.length === 0) {
      setError("Add at least one proposed time slot.");
      setIsSubmitting(false);
      return;
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setError("Not signed in.");
      setIsSubmitting(false);
      return;
    }

    const { data: inserted, error: insertError } = await supabase
      .from("site_visit_requests")
      .insert({
      lead_id: leadId,
      requested_by: user.id,
      client_id: clientId,
      status: "pending_time",
      proposed_dates,
      additional_notes: additionalNotes.trim() || null,
      })
      .select("id")
      .single();

    setIsSubmitting(false);
    if (insertError) {
      setError(insertError.message);
      return;
    }

    const requestId = inserted?.id as string | undefined;
    if (!requestId) {
      setError("Request created but could not fetch its ID.");
      return;
    }

    // Insert proposed slots (times are in GMT+4; stored as UTC)
    const slotRows = slots.map((s) => {
      const startLocal = `${s.date}T${s.startTime}:00+04:00`;
      const endLocal = `${s.date}T${s.endTime}:00+04:00`;
      return {
        request_id: requestId,
        start_at: new Date(startLocal).toISOString(),
        end_at: new Date(endLocal).toISOString(),
      };
    });

    const { error: slotsError } = await supabase
      .from("site_visit_request_slots")
      .insert(slotRows);
    if (slotsError) {
      setError(slotsError.message);
      return;
    }

    setSuccess("Request created with proposed time slots.");
    setLeadId("");
    setClientId("");
    setAdditionalNotes("");
    setDatesRaw("");
    setSlots([]);
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">New request</h1>
          <p className="text-sm text-white/60">
            Sales manager only. Create a request with 1+ proposed dates.
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm text-white/70" htmlFor="lead">
                Lead
              </label>
              <Select
                id="lead"
                value={leadId}
                onChange={(e) => setLeadId(e.target.value)}
                disabled={isLoading}
              >
                <option value="">{isLoading ? "Loading…" : "Select lead"}</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} {l.project_name ? `• ${l.project_name}` : ""}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-sm text-white/70" htmlFor="client">
                Client
              </label>
              <Select
                id="client"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                disabled={isLoading}
              >
                <option value="">{isLoading ? "Loading…" : "Select client"}</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.email ?? c.full_name ?? c.phone ?? c.id}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1">
              <label className="text-sm text-white/70" htmlFor="dates">
                Proposed dates (YYYY-MM-DD)
              </label>
              <Textarea
                id="dates"
                value={datesRaw}
                onChange={(e) => setDatesRaw(e.target.value)}
                placeholder={"2026-04-10, 2026-04-11\n2026-04-12"}
              />
              <p className="text-xs text-white/40">
                Separate dates by commas or new lines. Client will pick a time on one
                of these dates.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-sm text-white/70" htmlFor="notes">
                Additional notes (optional)
              </label>
              <Textarea
                id="notes"
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder="Extra context for the client (e.g. what to bring, what to check on site)…"
              />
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
                />
                <Input
                  type="time"
                  value={slotEnd}
                  onChange={(e) => setSlotEnd(e.target.value)}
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

            <Button
              className="w-full"
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Saving…" : "Create request"}
            </Button>
          </form>
        </Card>

        <div className="text-sm flex gap-4">
          <Button asChild variant="ghost" className="px-0 text-indigo-300 hover:text-indigo-200">
            <Link href="/app/requests">← Requests</Link>
          </Button>
          <Button asChild variant="ghost" className="px-0 text-indigo-300 hover:text-indigo-200">
            <Link href="/app">App home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

