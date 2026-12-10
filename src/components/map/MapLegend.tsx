"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";

import { FUEL_COLORS } from "@/lib/types";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function MapLegend({
  substationCount,
  projectCount,
}: {
  substationCount?: number;
  projectCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const screenHighlightCount = useAppStore((s) =>
    s.screenLists.reduce(
      (n, l) => (l.visible ? n + l.items.length : n),
      0
    )
  );

  // Desktop: start expanded; mobile: start collapsed
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const apply = () => setOpen(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  return (
    <div className="pointer-events-auto absolute bottom-[calc(var(--mobile-tab-bar-offset)+0.5rem)] left-3 z-30 max-w-[240px] rounded-lg border border-slate-200 bg-white text-xs text-slate-900 shadow-lg md:bottom-3 md:z-50">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm font-semibold touch-manipulation md:min-h-0 md:py-2 md:text-xs",
          open && "border-b border-slate-100"
        )}
        aria-expanded={open}
        aria-controls="map-legend-body"
      >
        <span>Legend</span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-slate-500 transition-transform",
            open && "rotate-180"
          )}
        />
      </button>

      {open && (
        <div id="map-legend-body" className="px-3 pb-3 pt-2">
          {(substationCount != null || projectCount != null) && (
            <p className="mb-2 text-[10px] text-slate-500">
              {substationCount != null && (
                <span>{substationCount.toLocaleString()} substations</span>
              )}
              {substationCount != null && projectCount != null && " · "}
              {projectCount != null && (
                <span>{projectCount.toLocaleString()} projects</span>
              )}
            </p>
          )}
          <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">
            Substation score
          </div>
          <div
            className="mb-2 h-2.5 rounded-full"
            style={{
              background:
                "linear-gradient(90deg,#ef4444,#f59e0b,#84cc16,#22c55e,#0d9488)",
            }}
          />
          <div className="mb-1 flex justify-between text-[10px] text-slate-500">
            <span>Low</span>
            <span>High</span>
          </div>
          <p className="mb-3 text-[10px] leading-snug text-slate-500">
            Yes/No reviewed sites are hidden from the map.
          </p>
          <div className="mb-1 text-[10px] uppercase tracking-wide text-slate-500">
            Queue projects
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-slate-800">
            {(
              [
                ["BAT", "Battery"],
                ["SOL", "Solar"],
                ["WIN", "Wind"],
                ["GAS", "Gas"],
                ["OTH", "Other"],
              ] as const
            ).map(([id, label]) => (
              <span key={id} className="inline-flex items-center gap-1.5">
                <span
                  className="size-2.5 shrink-0 rounded-full border border-slate-300"
                  style={{ background: FUEL_COLORS[id] }}
                />
                {label}
              </span>
            ))}
          </div>
          <div className="mt-3 mb-1 text-[10px] uppercase tracking-wide text-slate-500">
            Parcels
          </div>
          <div className="mb-1 flex flex-wrap gap-x-3 gap-y-1 text-slate-800">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block size-2.5 shrink-0 rounded-[2px] border-2 border-[#2563eb] bg-transparent"
                aria-hidden
              />
              Outline
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block size-2.5 shrink-0 rounded-[2px] border border-[#15803d] bg-[#16a34a]/70"
                aria-hidden
              />
              Yes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block size-2.5 shrink-0 rounded-[2px] border border-[#b91c1c] bg-[#dc2626]/70"
                aria-hidden
              />
              No
            </span>
            {screenHighlightCount > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="inline-block size-2.5 shrink-0 rounded-full border border-[#d97706] bg-[#f59e0b]"
                  aria-hidden
                />
                Screen ({screenHighlightCount.toLocaleString()})
              </span>
            )}
          </div>
          <p className="text-[10px] leading-snug text-slate-500">
            Outlines at zoom 15+. Reviewed parcels stay green (Yes) or red (No).
            {screenHighlightCount > 0
              ? " Agent screens show amber dots and parcel fill when zoomed in."
              : null}
          </p>
          <div className="mt-3 mb-1 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-slate-500">
            <span
              className="inline-block size-2.5 shrink-0 rounded-[2px] border border-[#0f766e] bg-[#0d9488]/40"
              aria-hidden
            />
            Fiber service areas
          </div>
          <p className="text-[10px] leading-snug text-slate-500">
            Teal fill · FCC fiber (zoom in for parcel-scale)
          </p>
          <p className="mt-2 text-[10px] leading-snug text-slate-500">
            Rings: 1 mi parcel search · 5 mi queue proximity
          </p>
        </div>
      )}
    </div>
  );
}
