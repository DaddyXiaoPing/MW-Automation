"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type ProfileOption = {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: "sales_manager" | "client";
};

function parseCoordinate(input: string, kind: "lat" | "lng"): number {
  const raw = input.trim();
  if (!raw) throw new Error("Coordinate is empty.");

  // 1) Decimal degrees (fast path)
  // Allow comma decimal separators by normalizing to "."
  const normalized = raw.replace(",", ".");
  const decimal = Number(normalized);
  if (!Number.isNaN(decimal) && /[0-9]/.test(normalized)) {
    validateCoordinate(decimal, kind);
    return decimal;
  }

  // 2) DMS formats like:
  //  - 20°10'30"S
  //  - 20 10 30 S
  //  - 20° 10.5' S
  //  - 57° 30' 0\" E
  //
  // Strategy: extract direction (N/S/E/W) then extract 1-3 numbers.
  const dirMatch = raw.match(/[NSEW]/i);
  const dir = dirMatch ? dirMatch[0].toUpperCase() : null;

  const nums = raw
    .replace(/[NSEW]/gi, " ")
    .replace(/[°ºd]/gi, " ")
    .replace(/[′’']/g, " ")
    .replace(/[″”"]/g, " ")
    .replace(/,/g, ".")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => Number(p));

  if (nums.length < 1 || nums.some((n) => Number.isNaN(n))) {
    throw new Error(
      "Invalid coordinate. Use decimal degrees (e.g., -20.12345) or DMS (e.g., 20°10'30\"S).",
    );
  }

  const deg = nums[0] ?? 0;
  const min = nums[1] ?? 0;
  const sec = nums[2] ?? 0;

  if (min < 0 || min >= 60 || sec < 0 || sec >= 60) {
    throw new Error("Invalid DMS: minutes/seconds must be within 0–59.");
  }

  let value = Math.abs(deg) + min / 60 + sec / 3600;

  // Determine sign:
  // - explicit hemisphere overrides sign
  // - otherwise, use sign of degrees if negative
  const signFromDeg = deg < 0 ? -1 : 1;
  if (dir) {
    if (kind === "lat" && !["N", "S"].includes(dir)) {
      throw new Error("Latitude DMS must use N or S.");
    }
    if (kind === "lng" && !["E", "W"].includes(dir)) {
      throw new Error("Longitude DMS must use E or W.");
    }
    const hemiSign = dir === "S" || dir === "W" ? -1 : 1;
    value *= hemiSign;
  } else {
    value *= signFromDeg;
  }

  validateCoordinate(value, kind);
  return value;
}

function validateCoordinate(value: number, kind: "lat" | "lng") {
  if (kind === "lat" && (value < -90 || value > 90)) {
    throw new Error("Latitude must be between -90 and 90.");
  }
  if (kind === "lng" && (value < -180 || value > 180)) {
    throw new Error("Longitude must be between -180 and 180.");
  }
}

export default function NewLeadPage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [projectName, setProjectName] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [assignedClientId, setAssignedClientId] = useState<string>("");

  const [clients, setClients] = useState<ProfileOption[]>([]);
  const [isLoadingClients, setIsLoadingClients] = useState(true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    (async () => {
      setIsLoadingClients(true);
      const { data, error } = await supabase
        .from("profiles")
        .select("id, email, full_name, phone, role")
        .eq("role", "client")
        .order("created_at", { ascending: false });

      if (!mounted) return;
      if (!error) setClients((data as ProfileOption[]) ?? []);
      setIsLoadingClients(false);
    })().catch(() => {
      if (!mounted) return;
      setIsLoadingClients(false);
    });

    return () => {
      mounted = false;
    };
  }, [supabase]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setError("Not signed in.");
      setIsSubmitting(false);
      return;
    }

    let site_lat: number | null = null;
    let site_lng: number | null = null;

    try {
      site_lat = lat.trim() ? parseCoordinate(lat, "lat") : null;
      site_lng = lng.trim() ? parseCoordinate(lng, "lng") : null;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Invalid coordinates.");
      setIsSubmitting(false);
      return;
    }

    const { error: insertError } = await supabase.from("leads").insert({
      created_by: user.id,
      assigned_client_id: assignedClientId || null,
      name: name.trim(),
      phone: phone.trim() || null,
      project_name: projectName.trim() || null,
      site_lat,
      site_lng,
      status: "active",
    });

    setIsSubmitting(false);

    if (insertError) {
      setError(insertError.message);
      return;
    }

    setSuccess("Lead created.");
    setName("");
    setPhone("");
    setProjectName("");
    setLat("");
    setLng("");
    setAssignedClientId("");
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-6 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">New lead</h1>
          <p className="text-sm text-white/60">
            Sales manager only. If you get an RLS error, your account isn’t a
            sales manager yet.
          </p>
        </div>

        <Card className="p-6">
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="text-sm text-white/70" htmlFor="name">
                Lead name
              </label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm text-white/70" htmlFor="phone">
                  Phone (optional)
                </label>
                <Input
                  id="phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>

              <div className="space-y-1">
                <label className="text-sm text-white/70" htmlFor="project">
                  Project (optional)
                </label>
                <Input
                  id="project"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-sm text-white/70" htmlFor="lat">
                  Latitude (optional)
                </label>
                <Input
                  id="lat"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder={'-20.12345 or 20°10\'30"S'}
                />
              </div>
              <div className="space-y-1">
                <label className="text-sm text-white/70" htmlFor="lng">
                  Longitude (optional)
                </label>
                <Input
                  id="lng"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder={'57.50123 or 57°30\'0"E'}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-sm text-white/70" htmlFor="assignedClient">
                Assign to client (optional)
              </label>
              <Select
                id="assignedClient"
                value={assignedClientId}
                onChange={(e) => setAssignedClientId(e.target.value)}
                disabled={isLoadingClients}
              >
                <option value="">
                  {isLoadingClients ? "Loading clients…" : "Unassigned"}
                </option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.email ?? c.full_name ?? c.phone ?? c.id}
                  </option>
                ))}
              </Select>
              <p className="text-xs text-white/40">
                This list is visible only to sales managers (RLS).
              </p>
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
              {isSubmitting ? "Saving…" : "Create lead"}
            </Button>
          </form>
        </Card>

        <div className="text-sm flex gap-4">
          <Button asChild variant="ghost" className="px-0 text-indigo-300 hover:text-indigo-200">
            <Link href="/app/leads">← Leads</Link>
          </Button>
          <Button asChild variant="ghost" className="px-0 text-indigo-300 hover:text-indigo-200">
            <Link href="/app">App home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

