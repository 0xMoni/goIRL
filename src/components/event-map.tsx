"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import type { TechEvent } from "@/types/event";
import { coordsFor } from "@/data/city-coords";
import {
  dateParts,
  isSoloFriendly,
  whenBucket,
  whenLabel,
  type WhenBucket,
} from "@/lib/event-display";

type Range = "week" | "month" | "all";

const RANGES: { id: Range; label: string }[] = [
  { id: "week", label: "This week" },
  { id: "month", label: "This month" },
  { id: "all", label: "Everything" },
];

// Pin colour encodes how soon an event is. Same scale as the card "when" line.
const BUCKET_COLOR: Record<WhenBucket, string> = {
  now: "#e11d48",
  week: "#c026d3",
  month: "#7c3aed",
  later: "#8b8794",
};

const BUCKET_LABEL: Record<WhenBucket, string> = {
  now: "Today",
  week: "This week",
  month: "This month",
  later: "Later",
};

// OpenFreeMap: free vector basemaps with matching light and dark styles, no API key.
const styleUrl = (dark: boolean) =>
  `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;

const OUR_LAYERS = ["clusters", "cluster-count", "points"];

/** Keep pins out from under the panel: left sidebar on desktop, bottom sheet on phones. */
function framePadding(extra = 0) {
  const desktop = typeof window !== "undefined" && window.innerWidth >= 1024;
  return desktop
    ? { top: 60 + extra, bottom: 60 + extra, left: 410 + extra, right: 60 + extra }
    : { top: 40 + extra, bottom: 210 + extra, left: 30 + extra, right: 30 + extra };
}

function panelOffset(): [number, number] {
  const desktop = typeof window !== "undefined" && window.innerWidth >= 1024;
  return desktop ? [190, 0] : [0, -90];
}

type Pin = { event: TechEvent; lng: number; lat: number; bucket: WhenBucket };

function useIsDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const html = document.documentElement;
    const read = () => setDark(html.classList.contains("dark"));
    read();
    const mo = new MutationObserver(read);
    mo.observe(html, { attributes: true, attributeFilter: ["class"] });
    return () => mo.disconnect();
  }, []);
  return dark;
}

export function EventMap({ events }: { events: TechEvent[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const hoveredRef = useRef<string | null>(null);
  const meMarkerRef = useRef<maplibregl.Marker | null>(null);
  const styleDarkRef = useRef<boolean | null>(null);

  const dark = useIsDark();
  const [range, setRange] = useState<Range>("all");
  const [visibleIds, setVisibleIds] = useState<Set<string> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locating, setLocating] = useState<"idle" | "busy" | "denied">("idle");
  const [sheetOpen, setSheetOpen] = useState(false);

  const allPins = useMemo<Pin[]>(
    () =>
      events
        .filter((e) => !e.isVirtual && e.city)
        .flatMap((event) => {
          const c = coordsFor(event);
          return c ? [{ event, lng: c.lng, lat: c.lat, bucket: whenBucket(event) }] : [];
        }),
    [events],
  );

  const pins = useMemo(
    () =>
      allPins.filter((p) =>
        range === "all"
          ? true
          : range === "week"
            ? p.bucket === "now" || p.bucket === "week"
            : p.bucket !== "later",
      ),
    [allPins, range],
  );

  const onlineCount = events.filter((e) => e.isVirtual).length;

  const cities = useMemo((): [string, Pin[]][] => {
    const m = new Map<string, Pin[]>();
    for (const p of pins) {
      const c = p.event.city!;
      m.set(c, [...(m.get(c) ?? []), p]);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [pins]);

  const listed = useMemo(
    () => (visibleIds ? pins.filter((p) => visibleIds.has(p.event.id)) : pins),
    [pins, visibleIds],
  );
  const selected = pins.find((p) => p.event.id === selectedId) ?? null;

  const geojson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(
    () => ({
      type: "FeatureCollection",
      features: pins.map((p) => ({
        type: "Feature",
        properties: { id: p.event.id, bucket: p.bucket },
        geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      })),
    }),
    [pins],
  );

  const refreshVisible = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const b = map.getBounds();
    setVisibleIds(
      new Set(pins.filter((p) => b.contains([p.lng, p.lat])).map((p) => p.event.id)),
    );
  }, [pins]);

  const setHover = useCallback((id: string | null) => {
    const map = mapRef.current;
    if (!map || !map.getSource("events")) return;
    if (hoveredRef.current) map.setFeatureState({ source: "events", id: hoveredRef.current }, { hover: false });
    hoveredRef.current = id;
    if (id) map.setFeatureState({ source: "events", id }, { hover: true });
  }, []);

  // Create the map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const isDark = document.documentElement.classList.contains("dark");
    styleDarkRef.current = isDark;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl(isDark),
      center: [78.9629, 21.5],
      zoom: 4,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    mapRef.current = map;

    map.on("load", () => {
      map.addSource("events", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
        cluster: true,
        clusterRadius: 42,
        clusterMaxZoom: 13,
        promoteId: "id",
      });

      map.addLayer({
        id: "clusters",
        type: "circle",
        source: "events",
        filter: ["has", "point_count"],
        paint: {
          "circle-color": "#7c3aed",
          "circle-opacity": 0.92,
          "circle-radius": ["step", ["get", "point_count"], 16, 5, 20, 15, 26, 40, 32],
          "circle-stroke-width": 4,
          "circle-stroke-color": "rgba(192, 38, 211, 0.35)",
        },
      });
      map.addLayer({
        id: "cluster-count",
        type: "symbol",
        source: "events",
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 13,
          "text-allow-overlap": true,
        },
        paint: { "text-color": "#ffffff" },
      });
      map.addLayer({
        id: "points",
        type: "circle",
        source: "events",
        filter: ["!", ["has", "point_count"]],
        paint: {
          "circle-color": [
            "match",
            ["get", "bucket"],
            "now", BUCKET_COLOR.now,
            "week", BUCKET_COLOR.week,
            "month", BUCKET_COLOR.month,
            BUCKET_COLOR.later,
          ],
          "circle-radius": ["case", ["any", ["boolean", ["feature-state", "hover"], false], ["boolean", ["feature-state", "selected"], false]], 11, 7],
          "circle-stroke-width": ["case", ["any", ["boolean", ["feature-state", "hover"], false], ["boolean", ["feature-state", "selected"], false]], 4, 2],
          "circle-stroke-color": "#ffffff",
        },
      });

      map.on("click", "clusters", async (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const src = map.getSource("events") as maplibregl.GeoJSONSource;
        const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id);
        map.easeTo({ center: (f.geometry as GeoJSON.Point).coordinates as [number, number], zoom });
      });
      map.on("click", "points", (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (id) setSelectedId(id);
      });
      map.on("click", (e) => {
        if (!map.queryRenderedFeatures(e.point, { layers: ["points", "clusters"] }).length) {
          setSelectedId(null);
        }
      });
      for (const layer of ["clusters", "points"]) {
        map.on("mouseenter", layer, () => (map.getCanvas().style.cursor = "pointer"));
        map.on("mouseleave", layer, () => (map.getCanvas().style.cursor = ""));
      }
      map.on("mousemove", "points", (e) => setHover((e.features?.[0]?.id as string) ?? null));
      map.on("mouseleave", "points", () => setHover(null));

      map.fire("goirl:ready");
    });

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [setHover]);

  // Push data whenever the filtered pins change, then frame them.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const apply = () => {
      (map.getSource("events") as maplibregl.GeoJSONSource).setData(geojson);
      if (pins.length) {
        const b = new maplibregl.LngLatBounds();
        for (const p of pins) b.extend([p.lng, p.lat]);
        map.fitBounds(b, { padding: framePadding(), maxZoom: 11, duration: 600 });
      }
      refreshVisible();
    };
    if (map.getSource("events")) apply();
    else map.once("goirl:ready", apply);
  }, [geojson, pins, refreshVisible]);

  // Keep the list in sync with what is on screen.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.on("moveend", refreshVisible);
    return () => {
      map.off("moveend", refreshVisible);
    };
  }, [refreshVisible]);

  // Follow the site's light / dark toggle, carrying our event layers across.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleDarkRef.current === null || styleDarkRef.current === dark) return;
    styleDarkRef.current = dark;
    map.setStyle(styleUrl(dark), {
      transformStyle: (prev, next) =>
        prev?.sources.events
          ? {
              ...next,
              sources: { ...next.sources, events: prev.sources.events },
              layers: [...next.layers, ...prev.layers.filter((l: { id: string }) => OUR_LAYERS.includes(l.id))],
            }
          : next,
    });
  }, [dark]);

  // Selecting a pin enlarges it and scrolls its row into view.
  useEffect(() => {
    const map = mapRef.current;
    if (!selectedId || !map?.getSource("events")) return;
    map.setFeatureState({ source: "events", id: selectedId }, { selected: true });
    return () => {
      if (map.getSource("events")) {
        map.setFeatureState({ source: "events", id: selectedId }, { selected: false });
      }
    };
  }, [selectedId]);

  useEffect(() => {
    if (!selectedId) return;
    listRef.current
      ?.querySelector(`[data-id="${CSS.escape(selectedId)}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  function focusPin(p: Pin) {
    setSelectedId(p.event.id);
    // On phones, drop the sheet so the pin and its preview are visible.
    if (window.innerWidth < 1024) setSheetOpen(false);
    mapRef.current?.flyTo({ center: [p.lng, p.lat], zoom: Math.max(mapRef.current.getZoom(), 12), duration: 800, offset: panelOffset() });
  }

  function flyToCity(cityPins: Pin[]) {
    const map = mapRef.current;
    if (!map) return;
    const b = new maplibregl.LngLatBounds();
    for (const p of cityPins) b.extend([p.lng, p.lat]);
    map.fitBounds(b, { padding: framePadding(20), maxZoom: 12, duration: 900 });
  }

  function locateMe() {
    if (!navigator.geolocation) return setLocating("denied");
    setLocating("busy");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const map = mapRef.current;
        if (!map) return;
        setLocating("idle");
        meMarkerRef.current?.remove();
        const dot = document.createElement("div");
        dot.setAttribute("aria-label", "Your location");
        dot.style.cssText =
          "width:16px;height:16px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgba(37,99,235,.25)";
        meMarkerRef.current = new maplibregl.Marker({ element: dot })
          .setLngLat([coords.longitude, coords.latitude])
          .addTo(map);
        map.flyTo({ center: [coords.longitude, coords.latitude], zoom: 11, duration: 1200, offset: panelOffset() });
      },
      () => setLocating("denied"),
      { timeout: 10000 },
    );
  }

  const inPersonCount = allPins.length;

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Map fills the whole page */}
      {/* maplibre forces position:relative on its container, so size it from a wrapper */}
      <div className="absolute inset-0">
        <div ref={containerRef} className="h-full w-full" />
      </div>

      {/* Map controls, top right, under the zoom buttons */}
      <div className="absolute right-[10px] top-[86px] z-10 lg:top-[84px]">
        <button
          type="button"
          onClick={locateMe}
          disabled={locating === "busy"}
          title={locating === "denied" ? "Location is blocked in your browser" : "Show events near me"}
          aria-label={locating === "denied" ? "Location blocked" : "Show events near me"}
          className={`flex h-[29px] w-[29px] items-center justify-center rounded-[4px] bg-white text-neutral-800 shadow-[0_0_0_2px_rgba(0,0,0,0.1)] hover:bg-neutral-100 disabled:cursor-wait ${
            locating === "denied" ? "text-rose-600" : ""
          }`}
        >
          {locating === "busy" ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-800 motion-reduce:animate-none" />
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" aria-hidden>
              <circle cx="12" cy="12" r="3.5" />
              <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
            </svg>
          )}
        </button>
      </div>

      {/* Selected event preview */}
      {selected && (
        <div className="absolute inset-x-3 top-3 z-20 lg:inset-x-auto lg:bottom-10 lg:right-4 lg:top-auto lg:w-80">
          <MapPreview pin={selected} onClose={() => setSelectedId(null)} />
        </div>
      )}

      {/* Panel: floating sidebar on desktop, bottom sheet on phones */}
      <aside
        aria-label="Events on the map"
        className={`absolute inset-x-0 bottom-0 z-10 flex flex-col rounded-t-[26px] border-t border-[var(--border)] bg-[var(--background)]/95 shadow-[0_-12px_40px_-12px_rgba(0,0,0,0.35)] backdrop-blur-xl transition-[height] duration-300 ease-out motion-reduce:transition-none lg:inset-y-4 lg:left-4 lg:right-auto lg:h-auto lg:w-[372px] lg:rounded-[24px] lg:border lg:shadow-[0_20px_60px_-20px_rgba(0,0,0,0.5)] ${
          sheetOpen ? "h-[78%]" : "h-[188px]"
        }`}
      >
        {/* Sheet handle (phones only) */}
        <button
          type="button"
          onClick={() => setSheetOpen((o) => !o)}
          aria-expanded={sheetOpen}
          aria-label={sheetOpen ? "Show more of the map" : "Show the event list"}
          className="mx-auto mt-2 flex h-6 w-full items-center justify-center lg:hidden"
        >
          <span className="h-1.5 w-10 rounded-full bg-[var(--foreground)]/20" />
        </button>

        <div className="px-4 pb-3 lg:px-5 lg:pt-5">
          <div className="flex items-baseline justify-between gap-3">
            <h1 className="text-[19px] font-bold tracking-tight text-[var(--foreground)]" aria-live="polite">
              {listed.length} {listed.length === 1 ? "event" : "events"} in view
            </h1>
            <span className="shrink-0 text-xs text-[var(--muted)]">
              of {inPersonCount} in person
            </span>
          </div>

          {/* When: doubles as the colour key for the pins */}
          <div
            role="radiogroup"
            aria-label="When"
            className="mt-3 grid grid-cols-3 rounded-full bg-[var(--foreground)]/[0.06] p-1 text-[12.5px]"
          >
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                role="radio"
                aria-checked={range === r.id}
                onClick={() => {
                  setRange(r.id);
                  setSelectedId(null);
                }}
                className={`rounded-full px-2 py-1.5 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-purple-500 ${
                  range === r.id
                    ? "bg-[var(--card)] text-[var(--foreground)] shadow-sm"
                    : "text-[var(--foreground)]/65 hover:text-[var(--foreground)]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Cities: one scrolling row, never wraps */}
          <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_85%,transparent)] [scrollbar-width:none] lg:-mx-5 lg:px-5">
            {cities.map(([city, cityPins]) => (
              <button
                key={city}
                type="button"
                onClick={() => {
                  flyToCity(cityPins);
                  setSheetOpen(true);
                }}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3 py-1 text-xs font-medium text-[var(--foreground)]/85 transition-colors hover:border-purple-500/60 focus-visible:outline-2 focus-visible:outline-purple-500"
              >
                {city}
                <span className="tabular-nums text-[var(--muted)]">{cityPins.length}</span>
              </button>
            ))}
          </div>
        </div>

        <ol
          ref={listRef}
          className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto border-t border-[var(--border)] px-2 py-2"
          onMouseLeave={() => setHover(null)}
        >
          {listed.length === 0 && (
            <li className="m-2 rounded-2xl border border-dashed border-[var(--border-strong)] p-6 text-center text-sm text-[var(--muted)]">
              No events in this part of the map. Zoom out, or switch to “Everything”.
            </li>
          )}
          {listed.map((p) => (
            <MapListRow
              key={p.event.id}
              pin={p}
              active={p.event.id === selectedId}
              onHover={() => setHover(p.event.id)}
              onSelect={() => focusPin(p)}
            />
          ))}
        </ol>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--border)] px-5 py-2.5 text-[11px] text-[var(--muted)]">
          {(Object.keys(BUCKET_LABEL) as WhenBucket[]).map((b) => (
            <span key={b} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: BUCKET_COLOR[b] }} aria-hidden />
              {BUCKET_LABEL[b]}
            </span>
          ))}
          {onlineCount > 0 && (
            <Link
              href="/dashboard?mode=virtual"
              className="ml-auto font-medium text-purple-700 underline-offset-2 hover:underline dark:text-purple-300"
            >
              {onlineCount} online
            </Link>
          )}
        </div>
      </aside>
    </div>
  );
}

function MapListRow({
  pin,
  active,
  onHover,
  onSelect,
}: {
  pin: Pin;
  active: boolean;
  onHover: () => void;
  onSelect: () => void;
}) {
  const { event, bucket } = pin;
  const { day, month } = dateParts(event);
  return (
    <li data-id={event.id}>
      <button
        type="button"
        onMouseEnter={onHover}
        onFocus={onHover}
        onClick={onSelect}
        className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-purple-500 ${
          active ? "bg-purple-500/10 ring-1 ring-purple-500/40" : "hover:bg-[var(--foreground)]/[0.04]"
        }`}
      >
        <span
          className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-white"
          style={{ background: BUCKET_COLOR[bucket] }}
          suppressHydrationWarning
        >
          <span className="text-lg font-black leading-none tabular-nums">{day}</span>
          <span className="text-[10px] font-semibold leading-none opacity-85">{month}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-[var(--foreground)]">{event.title}</span>
          <span className="block truncate text-xs text-[var(--muted)]" suppressHydrationWarning>
            {whenLabel(event)} <span className="opacity-50">/</span> {event.venue ?? event.city}
          </span>
        </span>
        {isSoloFriendly(event) && (
          <span title="Fine to go solo" className="h-2 w-2 shrink-0 rounded-full bg-sky-500" aria-label="Fine to go solo" />
        )}
      </button>
    </li>
  );
}

function MapPreview({ pin, onClose }: { pin: Pin; onClose: () => void }) {
  const { event } = pin;
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-raised)] shadow-[0_12px_40px_-12px_rgba(0,0,0,0.45)]">
      <div className="flex gap-3 p-3">
        {event.coverImage && (
          <img src={event.coverImage} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-fuchsia-700 dark:text-fuchsia-300" suppressHydrationWarning>
            {whenLabel(event)}
          </p>
          <p className="line-clamp-2 text-sm font-bold leading-snug text-[var(--foreground)]">{event.title}</p>
          <p className="mt-0.5 truncate text-xs text-[var(--muted)]">{event.venue ?? event.city}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close preview"
          className="-mr-1 -mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[var(--foreground)]/[0.06]"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
      </div>
      <Link
        href={`/events/${event.id}`}
        className="block border-t border-[var(--border)] px-3 py-2.5 text-center text-sm font-semibold text-purple-700 hover:bg-purple-500/5 dark:text-purple-300"
      >
        See event details
      </Link>
    </div>
  );
}
