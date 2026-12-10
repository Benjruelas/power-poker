"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BriefcaseBusiness, Download, Loader2, Trash2 } from "lucide-react";
import { patchScreenListVisible } from "@/components/lists/ScreenListsSync";
import {
  NO_PARCEL_LIST_ID,
  YES_PARCEL_LIST_ID,
} from "@/lib/lists/parcelReview";
import {
  NO_SUBSTATION_LIST_ID,
  YES_SUBSTATION_LIST_ID,
} from "@/lib/lists/substationReview";
import { useAppStore } from "@/lib/store";
import {
  exportParcelListCsv,
  exportShortlistCsv,
  formatMw,
  formatUsd,
} from "@/lib/geo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

type ListKind = "sites" | "parcels" | "screens";
type SiteSortKey = "score" | "name" | "county" | "queued";
type ParcelSortKey = "address" | "owner" | "county" | "acres";

export function ShortlistPanel() {
  const [kind, setKind] = useState<ListKind>("sites");
  const listsStatus = useAppStore((s) => s.listsStatus);
  const listsSyncing = useAppStore((s) => s.listsSyncing);
  const listsError = useAppStore((s) => s.listsError);
  const screensStatus = useAppStore((s) => s.screensStatus);
  const screensSyncing = useAppStore((s) => s.screensSyncing);
  const screensError = useAppStore((s) => s.screensError);

  const syncLabel =
    kind === "screens"
      ? screensStatus === "loading"
        ? "Loading agent screens…"
        : screensSyncing
          ? "Updating map…"
          : screensStatus === "error"
            ? screensError || "Sync error"
            : "Team-wide agent screens"
      : listsStatus === "loading"
        ? "Loading shared lists…"
        : listsSyncing
          ? "Saving to team…"
          : listsStatus === "error"
            ? listsError || "Sync error"
            : "Shared with team";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 gap-0.5 border-b px-2 pt-2">
        {(
          [
            ["sites", "Sites"],
            ["parcels", "Parcels"],
            ["screens", "Screens"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setKind(id)}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-xs font-medium transition-colors",
              kind === id
                ? "border-emerald-600 text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <p
        className={cn(
          "shrink-0 border-b px-4 py-1.5 text-[11px]",
          (kind === "screens" ? screensStatus : listsStatus) === "error"
            ? "bg-amber-50 text-amber-800"
            : "text-muted-foreground"
        )}
      >
        {syncLabel}
      </p>
      {kind === "sites" ? (
        <SiteListsSection />
      ) : kind === "parcels" ? (
        <ParcelListsSection />
      ) : (
        <ScreenListsSection />
      )}
    </div>
  );
}

function SiteListsSection() {
  const shortlists = useAppStore((s) => s.shortlists);
  const activeListId = useAppStore((s) => s.activeListId);
  const setActiveListId = useAppStore((s) => s.setActiveListId);
  const updateNote = useAppStore((s) => s.updateNote);
  const removeFromList = useAppStore((s) => s.removeFromList);
  const setPanelTab = useAppStore((s) => s.setPanelTab);

  const [sortKey, setSortKey] = useState<SiteSortKey>("score");

  const yesList = shortlists.find((l) => l.id === YES_SUBSTATION_LIST_ID);
  const noList = shortlists.find((l) => l.id === NO_SUBSTATION_LIST_ID);
  const active =
    shortlists.find((l) => l.id === activeListId) ?? yesList ?? null;
  const isYes = active?.id === YES_SUBSTATION_LIST_ID;

  const items = useMemo(() => {
    const list = [...(active?.items ?? [])];
    list.sort((a, b) => {
      if (sortKey === "score") return b.score - a.score;
      if (sortKey === "queued") return a.queuedMw5mi - b.queuedMw5mi;
      if (sortKey === "county") return a.county.localeCompare(b.county);
      return a.name.localeCompare(b.name);
    });
    return list;
  }, [active?.items, sortKey]);

  const onExport = () => {
    if (!active) return;
    downloadCsv(exportShortlistCsv(items), active.name);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Site review</h2>
        <p className="text-xs text-muted-foreground">
          Shared Yes / No lists. Reviewed substations are removed from the map.
        </p>
        <div className="flex gap-1 rounded-lg bg-muted/60 p-0.5">
          <button
            type="button"
            onClick={() => setActiveListId(YES_SUBSTATION_LIST_ID)}
            className={cn(
              "flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
              isYes
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Yes ({yesList?.items.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveListId(NO_SUBSTATION_LIST_ID)}
            className={cn(
              "flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
              !isYes
                ? "bg-red-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            No ({noList?.items.length ?? 0})
          </button>
        </div>
      </div>

      {!active ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground">
          Loading review lists…
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2">
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">Sort</Label>
              <Select
                value={sortKey}
                onValueChange={(v) => setSortKey((v as SiteSortKey) ?? "score")}
              >
                <SelectTrigger size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="score">Score</SelectItem>
                  <SelectItem value="name">Name</SelectItem>
                  <SelectItem value="county">County</SelectItem>
                  <SelectItem value="queued">Queued MW</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={onExport}
              disabled={!items.length}
            >
              <Download className="size-3.5" />
              CSV
            </Button>
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <ul className="space-y-2 px-4 py-3">
              {items.length === 0 && (
                <li className="text-sm text-muted-foreground">
                  No sites yet. Open a substation and mark Yes or No.
                </li>
              )}
              {items.map((item) => (
                <li
                  key={item.substationId}
                  className={cn(
                    "rounded-lg border p-3",
                    isYes
                      ? "border-emerald-200 bg-emerald-500/5"
                      : "border-red-200 bg-red-500/5"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      className="min-w-0 text-left"
                      onClick={() => {
                        setPanelTab("details");
                        window.dispatchEvent(
                          new CustomEvent("bess:select-substation", {
                            detail: item.substationId,
                          })
                        );
                      }}
                    >
                      <div className="truncate text-sm font-semibold">
                        {item.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.county} · score {item.score} ·{" "}
                        {item.maxVolt || "?"} kV · {formatMw(item.queuedMw5mi)}{" "}
                        queued
                      </div>
                    </button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      title="Clear review — show on map"
                      onClick={() =>
                        removeFromList(active.id, item.substationId)
                      }
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                  <Input
                    className="mt-2 h-7 text-xs"
                    placeholder="Notes…"
                    value={item.note}
                    onChange={(e) =>
                      updateNote(active.id, item.substationId, e.target.value)
                    }
                  />
                </li>
              ))}
            </ul>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

function ParcelListsSection() {
  const parcelLists = useAppStore((s) => s.parcelLists);
  const activeParcelListId = useAppStore((s) => s.activeParcelListId);
  const setActiveParcelListId = useAppStore((s) => s.setActiveParcelListId);
  const updateParcelNote = useAppStore((s) => s.updateParcelNote);
  const removeParcelFromList = useAppStore((s) => s.removeParcelFromList);
  const setParcelPopup = useAppStore((s) => s.setParcelPopup);
  const openParcelDetails = useAppStore((s) => s.openParcelDetails);

  const [sortKey, setSortKey] = useState<ParcelSortKey>("address");

  const yesList = parcelLists.find((l) => l.id === YES_PARCEL_LIST_ID);
  const noList = parcelLists.find((l) => l.id === NO_PARCEL_LIST_ID);
  const active =
    parcelLists.find((l) => l.id === activeParcelListId) ?? yesList ?? null;
  const isYes = active?.id === YES_PARCEL_LIST_ID;

  const items = useMemo(() => {
    const list = [...(active?.items ?? [])];
    list.sort((a, b) => {
      if (sortKey === "acres") return (b.acres ?? -1) - (a.acres ?? -1);
      if (sortKey === "owner")
        return a.ownerName.localeCompare(b.ownerName);
      if (sortKey === "county") return a.county.localeCompare(b.county);
      return a.address.localeCompare(b.address);
    });
    return list;
  }, [active?.items, sortKey]);

  const onExport = () => {
    if (!active) return;
    downloadCsv(exportParcelListCsv(items), active.name);
  };

  const openItem = (item: (typeof items)[number]) => {
    const focus = {
      id: item.parcelId,
      lrid: item.lrid,
      lat: item.latitude,
      lng: item.longitude,
      address: item.address,
      properties: {
        PROP_ID: item.parcelId,
        OWNER_NAME: item.ownerName,
        COUNTY: item.county,
        SITUS_ADDR: item.address,
        LL_GIS_ACRES: item.acres ?? "",
        MKT_VAL: item.marketValue ?? "",
        LATITUDE: item.latitude,
        LONGITUDE: item.longitude,
      },
    };
    setParcelPopup(null, focus);
    openParcelDetails();
    window.dispatchEvent(
      new CustomEvent("bess:fly-to", {
        detail: {
          lng: item.longitude,
          lat: item.latitude,
          zoom: 16,
          ...(item.lrid ? { lrid: item.lrid } : {}),
        },
      })
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-3 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">Parcel review</h2>
        <p className="text-xs text-muted-foreground">
          Shared Yes / No lists. Yes parcels also enter the CRM pipeline.
        </p>
        <div className="flex gap-1 rounded-lg bg-muted/60 p-0.5">
          <button
            type="button"
            onClick={() => setActiveParcelListId(YES_PARCEL_LIST_ID)}
            className={cn(
              "flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
              isYes
                ? "bg-emerald-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            Yes ({yesList?.items.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveParcelListId(NO_PARCEL_LIST_ID)}
            className={cn(
              "flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors",
              !isYes
                ? "bg-red-600 text-white shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            No ({noList?.items.length ?? 0})
          </button>
        </div>
        {isYes && (
          <Link
            href="/crm"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-500/20"
          >
            <BriefcaseBusiness className="size-3.5" />
            Open in CRM ({yesList?.items.length ?? 0})
          </Link>
        )}
      </div>

      {!active ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground">
          Loading review lists…
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2">
            <div className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">Sort</Label>
              <Select
                value={sortKey}
                onValueChange={(v) =>
                  setSortKey((v as ParcelSortKey) ?? "address")
                }
              >
                <SelectTrigger size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="address">Address</SelectItem>
                  <SelectItem value="owner">Owner</SelectItem>
                  <SelectItem value="county">County</SelectItem>
                  <SelectItem value="acres">Acres</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={onExport}
              disabled={!items.length}
            >
              <Download className="size-3.5" />
              CSV
            </Button>
          </div>
          <ScrollArea className="min-h-0 flex-1">
            <ul className="space-y-2 px-4 py-3">
              {items.length === 0 && (
                <li className="text-sm text-muted-foreground">
                  No parcels yet. Open a parcel and mark Yes or No.
                </li>
              )}
              {items.map((item) => (
                <li
                  key={item.parcelId}
                  className={cn(
                    "rounded-lg border p-3",
                    isYes
                      ? "border-emerald-200 bg-emerald-500/5"
                      : "border-red-200 bg-red-500/5"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      className="min-w-0 text-left"
                      onClick={() => openItem(item)}
                    >
                      <div className="truncate text-sm font-semibold">
                        {item.address}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {[
                          item.ownerName || null,
                          item.county ? `${item.county} Co.` : null,
                          item.acres != null
                            ? `${item.acres.toLocaleString(undefined, { maximumFractionDigits: 2 })} ac`
                            : null,
                          item.marketValue != null
                            ? formatUsd(item.marketValue)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    </button>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      title="Clear review"
                      onClick={() =>
                        removeParcelFromList(active.id, item.parcelId)
                      }
                    >
                      <Trash2 className="size-3" />
                    </Button>
                  </div>
                  <Input
                    className="mt-2 h-7 text-xs"
                    placeholder="Notes…"
                    value={item.note}
                    onChange={(e) =>
                      updateParcelNote(active.id, item.parcelId, e.target.value)
                    }
                  />
                </li>
              ))}
            </ul>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}

function ScreenListsSection() {
  const screenLists = useAppStore((s) => s.screenLists);
  const screensHydrated = useAppStore((s) => s.screensHydrated);
  const setParcelPopup = useAppStore((s) => s.setParcelPopup);
  const setPanelTab = useAppStore((s) => s.setPanelTab);
  const [pendingId, setPendingId] = useState<string | null>(null);

  const sorted = useMemo(() => {
    const lists = [...screenLists];
    lists.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    return lists;
  }, [screenLists]);

  const onToggleVisible = async (id: string, visible: boolean) => {
    const prev = useAppStore.getState().screenLists;
    useAppStore.setState({
      screensSyncing: true,
      screenLists: prev.map((l) => (l.id === id ? { ...l, visible } : l)),
    });
    setPendingId(id);
    try {
      const doc = await patchScreenListVisible(id, visible);
      useAppStore.setState({
        screenLists: doc.lists,
        screensVersion: doc.version,
        screensUpdatedAt: doc.updatedAt,
        screensSyncing: false,
        screensStatus: "live",
        screensError: "",
      });
    } catch (e) {
      useAppStore.setState({
        screenLists: prev,
        screensSyncing: false,
        screensStatus: "error",
        screensError:
          e instanceof Error ? e.message : "Failed to update screen list",
      });
    } finally {
      setPendingId(null);
    }
  };

  const openOnMap = (item: (typeof screenLists)[0]["items"][0]) => {
    const focus = {
      id: item.parcelId,
      lrid: item.lrid,
      lat: item.latitude,
      lng: item.longitude,
      address: item.address,
      properties: {
        PROP_ID: item.parcelId,
        OWNER_NAME: "",
        COUNTY: "",
        SITUS_ADDR: item.address,
        LL_GIS_ACRES: item.acres ?? "",
        MKT_VAL: "",
        LATITUDE: item.latitude,
        LONGITUDE: item.longitude,
      },
    };
    setParcelPopup(null, focus);
    setPanelTab("lists");
    window.dispatchEvent(
      new CustomEvent("bess:fly-to", {
        detail: {
          lng: item.longitude,
          lat: item.latitude,
          zoom: 16,
          ...(item.lrid ? { lrid: item.lrid } : {}),
        },
      })
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="shrink-0 border-b px-4 py-2 text-xs leading-snug text-muted-foreground">
        Turn a screen on to highlight its parcels in{" "}
        <span className="font-medium text-amber-800">amber</span> on the map.
        Large lists use parcel centroids until you zoom in.
      </p>
      {!screensHydrated ? (
        <div className="flex flex-1 items-center justify-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading screens…
        </div>
      ) : sorted.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          No agent screens yet. Grey Spear can create them via{" "}
          <code className="text-xs">POST /api/agent/screens</code>.
        </p>
      ) : (
        <ScrollArea className="min-h-0 flex-1">
          <ul className="space-y-2 p-3">
            {sorted.map((list) => {
              const busy = pendingId === list.id;
              return (
                <li
                  key={list.id}
                  className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold leading-snug">
                        {list.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {list.items.length.toLocaleString()} parcels
                        {list.truncated ? " · more available via agent" : ""}
                        {list.sitesChecked > 0
                          ? ` · ${list.sitesChecked.toLocaleString()} subs checked`
                          : ""}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-muted-foreground/80">
                        {list.id}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={list.visible}
                      disabled={busy}
                      title={list.visible ? "Hide on map" : "Show on map"}
                      onClick={() => onToggleVisible(list.id, !list.visible)}
                      className={cn(
                        "relative mt-0.5 inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 disabled:opacity-60",
                        list.visible
                          ? "border-amber-600 bg-amber-500"
                          : "border-slate-300 bg-slate-200"
                      )}
                    >
                      <span
                        className={cn(
                          "pointer-events-none absolute top-0.5 size-6 rounded-full bg-white shadow transition-transform",
                          list.visible ? "translate-x-[22px]" : "translate-x-0.5"
                        )}
                      />
                    </button>
                  </div>
                  {list.visible && list.items.length > 0 && (
                    <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto border-t border-amber-200/60 pt-2">
                      {list.items.slice(0, 40).map((item) => (
                        <li key={`${list.id}-${item.parcelId}`}>
                          <button
                            type="button"
                            className="w-full truncate text-left text-[11px] text-amber-950 hover:underline"
                            onClick={() => openOnMap(item)}
                          >
                            {item.address || item.parcelId}
                          </button>
                        </li>
                      ))}
                      {list.items.length > 40 && (
                        <li className="text-[10px] text-muted-foreground">
                          +{(list.items.length - 40).toLocaleString()} more on
                          map
                        </li>
                      )}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </ScrollArea>
      )}
    </div>
  );
}

function downloadCsv(csv: string, name: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name.replace(/\s+/g, "_").toLowerCase()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
