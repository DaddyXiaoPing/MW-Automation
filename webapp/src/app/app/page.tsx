"use client";

import { useAuth } from "@/lib/auth";
import Link from "next/link";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import { GoogleMap, Marker, useJsApiLoader } from "@react-google-maps/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Calendar } from "@/components/ui/calendar";

type FilterKey = "today" | "tomorrow" | "this_week" | "custom_date";

type ScheduledVisit = {
  id: string;
  lead_id: string;
  start_at: string;
  end_at: string;
  lat: number | null;
  lng: number | null;
  leads:
    | {
        id: string;
        name: string;
        project_name: string | null;
        site_lat: number | null;
        site_lng: number | null;
      }[]
    | null;
};

function leadFromRow(v: ScheduledVisit) {
  return Array.isArray(v.leads) ? (v.leads[0] ?? null) : null;
}

const MAURITIUS_CENTER = { lat: -20.348404, lng: 57.552152 };
const CUSTOM_RED_PIN_ICON =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="0 0 24 24"><path fill="#dc2626" stroke="#ffffff" stroke-width="1.6" d="M12 2C8.13 2 5 5.13 5 9c0 5.02 7 13 7 13s7-7.98 7-13c0-3.87-3.13-7-7-7Zm0 9.5a2.5 2.5 0 1 1 0-5a2.5 2.5 0 0 1 0 5Z"/></svg>`,
  );

function toIsoLocalDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function ordinal(n: number) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}TH`;
  const mod10 = n % 10;
  if (mod10 === 1) return `${n}ST`;
  if (mod10 === 2) return `${n}ND`;
  if (mod10 === 3) return `${n}RD`;
  return `${n}TH`;
}

function mauritiusDayBounds(dateYYYYMMDD: string) {
  const start = new Date(`${dateYYYYMMDD}T00:00:00+04:00`).toISOString();
  const end = new Date(`${dateYYYYMMDD}T23:59:59.999+04:00`).toISOString();
  return { start, end };
}

function mauritiusWeekBoundsFrom(dateYYYYMMDD: string) {
  const startDate = new Date(`${dateYYYYMMDD}T00:00:00+04:00`);
  const jsDay = startDate.getDay();
  const diffToSunday = (7 - jsDay) % 7;
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + diffToSunday);
  const start = new Date(`${dateYYYYMMDD}T00:00:00+04:00`).toISOString();
  const end = new Date(
    `${toIsoLocalDate(endDate)}T23:59:59.999+04:00`,
  ).toISOString();
  return { start, end };
}

function formatUpperDateLabel(dateYYYYMMDD: string) {
  const d = new Date(`${dateYYYYMMDD}T00:00:00+04:00`);
  const weekday = d.toLocaleDateString(undefined, { weekday: "long" }).toUpperCase();
  const month = d.toLocaleDateString(undefined, { month: "long" }).toUpperCase();
  return `${weekday}, ${ordinal(d.getDate())} ${month} ${d.getFullYear()}`;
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
    const rounded = Math.max(15, Math.round(msUntil / minute / 15) * 15);
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    if (h > 0 && m > 0) return `Site visit in ${h}h ${m}m`;
    if (h > 0) return `Site visit in ${h}h`;
    return `Site visit in ${m}m`;
  }
  const minutes = Math.max(1, Math.round(msUntil / minute));
  return `Site visit in ${minutes} min`;
}

export default function AppHome() {
  const { user } = useAuth();
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const [leadCount, setLeadCount] = useState<number | null>(null);
  const [pendingSiteVisitCount, setPendingSiteVisitCount] = useState<number | null>(null);
  const [newRequestCount, setNewRequestCount] = useState<number | null>(null);
  const [filter, setFilter] = useState<FilterKey>("today");
  const [customDate, setCustomDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return toIsoLocalDate(d);
  });
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const [visits, setVisits] = useState<ScheduledVisit[]>([]);
  const [mapError, setMapError] = useState<string | null>(null);
  const [isLoadingVisits, setIsLoadingVisits] = useState(true);
  const [selectedVisit, setSelectedVisit] = useState<ScheduledVisit | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const mapRef = useRef<google.maps.Map | null>(null);

  const mapsApiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
  const { isLoaded: isMapLoaded, loadError: mapLoadError } = useJsApiLoader({
    id: "mw-site-visits-map",
    googleMapsApiKey: mapsApiKey,
  });

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [{ count: leads }, { count: pendingVisits }, { count: newRequests }] =
        await Promise.all([
          supabase.from("leads").select("id", { count: "exact", head: true }),
          supabase
            .from("site_visit_requests")
            .select("id", { count: "exact", head: true })
            .eq("status", "confirmed"),
          supabase
            .from("site_visit_requests")
            .select("id", { count: "exact", head: true })
            .in("status", ["pending_time", "time_selected"]),
        ]);

      if (!mounted) return;
      setLeadCount(leads ?? 0);
      setPendingSiteVisitCount(pendingVisits ?? 0);
      setNewRequestCount(newRequests ?? 0);
    })().catch(() => {
      if (!mounted) return;
      setLeadCount(null);
      setPendingSiteVisitCount(null);
      setNewRequestCount(null);
    });

    return () => {
      mounted = false;
    };
  }, [supabase]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      setIsLoadingVisits(true);
      setMapError(null);
      const today = new Date();
      const tomorrow = new Date();
      tomorrow.setDate(today.getDate() + 1);

      const day =
        filter === "today"
          ? toIsoLocalDate(today)
          : filter === "tomorrow"
            ? toIsoLocalDate(tomorrow)
            : customDate;

      const { start, end } =
        filter === "this_week"
          ? mauritiusWeekBoundsFrom(toIsoLocalDate(today))
          : mauritiusDayBounds(day);
      const { data, error } = await supabase
        .from("site_visits")
        .select(
          "id,lead_id,start_at,end_at,lat,lng,leads(id,name,project_name,site_lat,site_lng)",
        )
        .eq("status", "scheduled")
        .gte("start_at", start)
        .lte("start_at", end)
        .order("start_at", { ascending: true });

      if (!mounted) return;
      if (error) {
        setMapError(error.message);
        setIsLoadingVisits(false);
        return;
      }

      const rows = ((data as ScheduledVisit[]) ?? []).filter((v) => {
        const lead = leadFromRow(v);
        const lat = v.lat ?? lead?.site_lat ?? null;
        const lng = v.lng ?? lead?.site_lng ?? null;
        return lat != null && lng != null;
      });
      setVisits(rows);
      setIsLoadingVisits(false);
    })().catch((e: unknown) => {
      if (!mounted) return;
      setMapError(e instanceof Error ? e.message : "Failed to load map visits.");
      setIsLoadingVisits(false);
    });

    return () => {
      mounted = false;
    };
  }, [filter, customDate, supabase]);

  useEffect(() => {
    if (!mapRef.current || visits.length === 0) return;
    const bounds = new google.maps.LatLngBounds();
    visits.forEach((v) => {
      const lead = leadFromRow(v);
      const lat = v.lat ?? lead?.site_lat ?? null;
      const lng = v.lng ?? lead?.site_lng ?? null;
      if (lat != null && lng != null) bounds.extend({ lat, lng });
    });
    if (!bounds.isEmpty()) {
      mapRef.current.fitBounds(bounds);
    }
  }, [visits]);

  const markerCountLabel =
    filter === "today"
      ? `${visits.length} SITE VISITS FOR TODAY`
      : filter === "tomorrow"
        ? `${visits.length} SITE VISITS FOR TOMORROW`
        : filter === "this_week"
          ? `${visits.length} SITE VISITS FOR THIS WEEK`
          : `${visits.length} SITE VISITS FOR ${formatUpperDateLabel(customDate)}`;
  const emptyCountLabel =
    filter === "today"
      ? "NO SITE VISITS FOR TODAY"
      : filter === "tomorrow"
        ? "NO SITE VISITS FOR TOMORROW"
        : filter === "this_week"
          ? "NO SITE VISITS FOR THIS WEEK"
          : `NO SITE VISITS FOR ${formatUpperDateLabel(customDate)}`;
  const dropdownLabel =
    filter === "today"
      ? "TODAY'S"
      : filter === "tomorrow"
        ? "TOMORROW'S"
        : filter === "this_week"
          ? "THIS WEEK"
          : new Date(`${customDate}T00:00:00+04:00`).toLocaleDateString();

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white px-4 sm:px-6 py-8 sm:py-10">
      <div className="max-w-2xl mx-auto space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">App</h1>
            <p className="text-sm text-gray-400 mt-1 break-words">
              You’re signed in as{" "}
              <span className="text-gray-200">{user?.email}</span>.
            </p>
          </div>
          <div className="shrink-0 flex items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/profile">Profile</Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/logout">Log out</Link>
            </Button>
          </div>
        </div>

        <Card className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-nowrap items-center gap-3">
            <div className="relative shrink-0">
              <button
                type="button"
                className="rounded-2xl border border-white/20 bg-[#6b7280]/65 px-[20px] py-[20px] text-xl sm:text-4xl font-extrabold uppercase tracking-tight text-white leading-none flex items-center gap-3"
                onClick={() => setIsFilterMenuOpen((v) => !v)}
              >
                <span>{dropdownLabel}</span>
                <span
                  aria-hidden
                  className="inline-flex h-[1em] items-center justify-center leading-none"
                >
                  ⌄
                </span>
              </button>

              {isFilterMenuOpen ? (
                <div className="absolute z-40 mt-2 w-full min-w-[240px] rounded-xl border border-white/10 bg-[#0A0A0B]/95 backdrop-blur-xl p-2 space-y-1 shadow-2xl">
                  <button
                    type="button"
                    className="w-full text-left rounded-lg px-3 py-2 text-sm hover:bg-white/10"
                    onClick={() => {
                      setFilter("today");
                      setIsFilterMenuOpen(false);
                    }}
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    className="w-full text-left rounded-lg px-3 py-2 text-sm hover:bg-white/10"
                    onClick={() => {
                      setFilter("tomorrow");
                      setIsFilterMenuOpen(false);
                    }}
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    className="w-full text-left rounded-lg px-3 py-2 text-sm hover:bg-white/10"
                    onClick={() => {
                      setFilter("this_week");
                      setIsFilterMenuOpen(false);
                    }}
                  >
                    This Week
                  </button>
                  <button
                    type="button"
                    className="w-full text-left rounded-lg px-3 py-2 text-sm hover:bg-white/10"
                    onClick={() => setFilter("custom_date")}
                  >
                    Choose Date
                  </button>
                  {filter === "custom_date" ? (
                    <div className="pt-2">
                      <Calendar
                        className="w-full rounded-lg border-white/30 bg-black/60"
                        value={customDate}
                        onChange={(e) => {
                          setCustomDate(e.target.value);
                          if (e.target.value) setIsFilterMenuOpen(false);
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="whitespace-nowrap text-3xl sm:text-5xl font-extrabold tracking-tight uppercase">
              AGENDA
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-black/40 overflow-hidden">
            {!mapsApiKey ? (
              <div className="h-[360px] p-4 text-sm text-amber-200">
                Missing `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in `.env.local`.
              </div>
            ) : mapLoadError ? (
              <div className="h-[360px] p-4 text-sm text-red-200">
                Failed to load Google Maps script.
              </div>
            ) : !isMapLoaded ? (
              <div className="h-[360px] p-4 text-sm text-white/70">Loading map…</div>
            ) : (
              <GoogleMap
                mapContainerStyle={{ width: "100%", height: "360px" }}
                center={MAURITIUS_CENTER}
                zoom={10}
                onLoad={(map) => {
                  mapRef.current = map;
                }}
                options={{
                  disableDefaultUI: true,
                  zoomControl: true,
                  mapTypeControl: false,
                  streetViewControl: false,
                  fullscreenControl: false,
                }}
              >
                {visits.map((v) => {
                  const lead = leadFromRow(v);
                  const lat = v.lat ?? lead?.site_lat ?? null;
                  const lng = v.lng ?? lead?.site_lng ?? null;
                  if (lat == null || lng == null) return null;
                  return (
                    <Marker
                      key={v.id}
                      position={{ lat, lng }}
                      icon={CUSTOM_RED_PIN_ICON}
                      onClick={() => setSelectedVisit(v)}
                    />
                  );
                })}
              </GoogleMap>
            )}
          </div>

          {mapError ? (
            <div className="text-sm text-red-300 border border-red-500/20 bg-red-500/10 rounded-xl px-3 py-2">
              {mapError}
            </div>
          ) : null}
          {isLoadingVisits ? (
            <div className="text-sm text-white/60">Loading visits…</div>
          ) : (
            <div className="text-xl sm:text-4xl font-extrabold tracking-tight uppercase">
              {visits.length === 0 ? emptyCountLabel : markerCountLabel}
            </div>
          )}
        </Card>

        <Card className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <div className="text-lg font-medium">Site Visits</div>
            <div className="text-sm text-white/60">
              View confirmed site visits, timings, and completion notes.
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-white/60">
              <span className="text-white/80 font-medium">
                {pendingSiteVisitCount == null ? "—" : pendingSiteVisitCount}
              </span>{" "}
              pending •{" "}
              <span className="text-white/80 font-medium">
                {newRequestCount == null ? "—" : newRequestCount}
              </span>{" "}
              requests
            </div>
            <Button asChild>
              <Link href="/app/requests">View Site Visits</Link>
            </Button>
          </div>
        </Card>

        <Card className="p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <div className="text-lg font-medium">Leads</div>
            <div className="text-sm text-white/60">
              View lead details, location pins, and assigned projects.
            </div>
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="text-sm text-white/60">
              <span className="text-white/80 font-medium">
                {leadCount == null ? "—" : leadCount}
              </span>{" "}
              leads
            </div>
            <Button asChild variant="outline">
              <Link href="/app/leads">View Leads</Link>
            </Button>
          </div>
        </Card>

        <div className="text-sm text-gray-400 break-words">
          Next step: we’ll replace this placeholder with the dashboard (Agenda + Map) once
          leads/visits UI is implemented.
        </div>
      </div>

      <Dialog open={!!selectedVisit} onOpenChange={(open) => !open && setSelectedVisit(null)}>
        <DialogContent className="bg-white/5 backdrop-blur-xl">
          {selectedVisit ? (
            <>
            <div className="flex items-start justify-between gap-4">
              <div>
                <DialogHeader className="space-y-0">
                  <DialogTitle>{leadFromRow(selectedVisit)?.name ?? "Lead"}</DialogTitle>
                </DialogHeader>
                <div className="text-sm text-white/60">
                  {leadFromRow(selectedVisit)?.project_name ?? "Site visit"}
                </div>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setSelectedVisit(null)}>
                Close
              </Button>
            </div>

            <div className="mt-4 space-y-2 text-sm text-white/70">
              <div>
                <span className="text-white/80">Time until:</span>{" "}
                {timeUntilLabel(new Date(selectedVisit.start_at).getTime() - nowMs)}
              </div>
              <div>
                <span className="text-white/80">Time:</span>{" "}
                {new Date(selectedVisit.start_at).toLocaleString()} →{" "}
                {new Date(selectedVisit.end_at).toLocaleTimeString()}
              </div>
              <div>
                <span className="text-white/80">Location:</span>{" "}
                ({(selectedVisit.lat ?? leadFromRow(selectedVisit)?.site_lat ?? 0).toFixed(5)},{" "}
                {(selectedVisit.lng ?? leadFromRow(selectedVisit)?.site_lng ?? 0).toFixed(5)})
              </div>
            </div>

            <div className="mt-4">
              <Button asChild>
                <Link href={`/app/leads/${selectedVisit.lead_id}`}>View lead</Link>
              </Button>
            </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

