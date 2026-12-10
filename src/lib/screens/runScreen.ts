import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  Feature,
  FeatureCollection,
  GeoJsonProperties,
  Geometry,
  MultiPolygon,
  Point,
  Polygon,
} from "geojson";
import * as turf from "@turf/turf";

import { fetchParcelFeaturesAround } from "@/lib/landrecords/fetchParcelFeaturesAround";
import { canonicalParcelId } from "@/lib/landrecords/parcelPropertyMap";
import type { SubstationProperties } from "@/lib/types";

import {
  featureCentroid,
  isNoBuildingParcel,
  parcelAcres,
  parcelDisplayAddress,
  parcelLrid,
} from "./parcelRules";
import {
  HOST_NEAREST_FALLBACK_METERS,
  MAX_SCREEN_SITES,
  SCREEN_TOUCH_BUFFER_METERS,
  type ScreenCriteria,
  type ScreenListItem,
  type ScreenParcelCriteria,
  type ScreenRunDiagnostics,
  type ScreenSiteDiagnostics,
  type ScreenSubstationCriteria,
} from "./types";

type SubFC = FeatureCollection<Point, SubstationProperties>;

function clampMaxSites(n: unknown): number {
  const v =
    typeof n === "number" && Number.isFinite(n) ? Math.floor(n) : MAX_SCREEN_SITES;
  return Math.min(MAX_SCREEN_SITES, Math.max(1, v));
}

function clampOffset(n: unknown): number {
  if (typeof n !== "number" || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
}

export function rankSubstationsForScreen(
  features: Feature<Point, SubstationProperties>[]
): Feature<Point, SubstationProperties>[] {
  return [...features].sort((a, b) => {
    const scoreA = a.properties.opportunityScore ?? 0;
    const scoreB = b.properties.opportunityScore ?? 0;
    if (scoreB !== scoreA) return scoreB - scoreA;
    const idA = String(a.properties.id ?? "");
    const idB = String(b.properties.id ?? "");
    return idA.localeCompare(idB);
  });
}

function normKey(s: string): string {
  return s.trim().toLowerCase();
}

export function filterSubstationsForScreen(
  features: Feature<Point, SubstationProperties>[],
  criteria: ScreenSubstationCriteria
): Feature<Point, SubstationProperties>[] {
  const minVoltage = criteria.minVoltage ?? 0;
  const minScore = criteria.minScore ?? 0;
  const maxQueued =
    criteria.maxQueuedMw5mi != null && Number.isFinite(criteria.maxQueuedMw5mi)
      ? criteria.maxQueuedMw5mi
      : Number.POSITIVE_INFINITY;
  const states =
    criteria.states?.map((s) => normKey(s)).filter(Boolean) ?? [];
  const counties =
    criteria.counties?.map((c) => normKey(c)).filter(Boolean) ?? [];

  return features.filter((f) => {
    const p = f.properties;
    if (p.maxVolt > 0 && p.maxVolt < minVoltage) return false;
    if (p.opportunityScore < minScore) return false;
    if (p.queuedMw5mi > maxQueued) return false;
    if (states.length && !states.includes(normKey(p.state || ""))) return false;
    if (counties.length) {
      const labeled = normKey(`${p.county} (${p.state})`);
      const bare = normKey(p.county);
      if (
        !counties.some((c) => c === labeled || c === bare || c.startsWith(`${bare} (`))
      ) {
        return false;
      }
    }
    return true;
  });
}

function findHostParcel(
  features: Feature<Geometry, GeoJsonProperties>[],
  lng: number,
  lat: number
): Feature<Geometry, GeoJsonProperties> | null {
  const pt = turf.point([lng, lat]);
  const containing: Feature<Geometry, GeoJsonProperties>[] = [];
  for (const f of features) {
    if (!f.geometry) continue;
    try {
      if (
        turf.booleanPointInPolygon(
          pt,
          f as Feature<Polygon | MultiPolygon, GeoJsonProperties>
        )
      ) {
        containing.push(f);
      }
    } catch {
      /* skip bad geometry */
    }
  }
  if (containing.length) {
    containing.sort(
      (a, b) =>
        turf.area(a as Feature<Polygon | MultiPolygon>) -
        turf.area(b as Feature<Polygon | MultiPolygon>)
    );
    return containing[0]!;
  }

  let best: Feature<Geometry, GeoJsonProperties> | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const f of features) {
    const c = featureCentroid(f);
    if (!c) continue;
    const dist = turf.distance(pt, turf.point([c.lng, c.lat]), { units: "meters" });
    if (dist < bestDist) {
      bestDist = dist;
      best = f;
    }
  }
  if (best && bestDist <= HOST_NEAREST_FALLBACK_METERS) return best;
  return null;
}

function touchingNeighbors(
  host: Feature<Geometry, GeoJsonProperties>,
  features: Feature<Geometry, GeoJsonProperties>[],
  hostLrid: string | undefined,
  bufferMeters: number
): Feature<Geometry, GeoJsonProperties>[] {
  let zone: Feature<Polygon | MultiPolygon, GeoJsonProperties> | null = null;
  try {
    zone = turf.buffer(
      host as Feature<Polygon | MultiPolygon, GeoJsonProperties>,
      bufferMeters,
      { units: "meters" }
    ) as Feature<Polygon | MultiPolygon, GeoJsonProperties>;
  } catch {
    return [];
  }
  if (!zone) return [];

  const out: Feature<Geometry, GeoJsonProperties>[] = [];
  for (const f of features) {
    if (f === host || !f.geometry) continue;
    const lrid = parcelLrid((f.properties ?? {}) as Record<string, unknown>);
    if (hostLrid && lrid && normKey(lrid) === normKey(hostLrid)) continue;
    try {
      if (
        turf.booleanIntersects(
          zone,
          f as Feature<Polygon | MultiPolygon, GeoJsonProperties>
        )
      ) {
        out.push(f);
      }
    } catch {
      /* skip */
    }
  }
  return out;
}

function passesParcelRules(
  props: Record<string, unknown>,
  rules: ScreenParcelCriteria
): { ok: boolean; drop?: "acres" | "building" } {
  if (rules.noBuilding !== false) {
    const vacant = isNoBuildingParcel(props);
    if (vacant === false) return { ok: false, drop: "building" };
    if (vacant === null) return { ok: false, drop: "building" };
  }

  const acres = parcelAcres(props);
  if (rules.minAcres != null && Number.isFinite(rules.minAcres)) {
    if (acres == null || acres < rules.minAcres) return { ok: false, drop: "acres" };
  }
  if (rules.maxAcres != null && Number.isFinite(rules.maxAcres)) {
    if (acres == null || acres > rules.maxAcres) return { ok: false, drop: "acres" };
  }

  return { ok: true };
}

let substationsCache: SubFC | null = null;

async function loadSubstations(): Promise<SubFC> {
  if (substationsCache) return substationsCache;
  const filePath = path.join(process.cwd(), "public/data/substations.geojson");
  const raw = await readFile(filePath, "utf8");
  substationsCache = JSON.parse(raw) as SubFC;
  return substationsCache;
}

export function parseScreenRequestBody(body: unknown): {
  name?: string;
  listId?: string;
  criteria: ScreenCriteria;
} | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const listId = b.listId != null ? String(b.listId).trim() : "";
  const name = b.name != null ? String(b.name).trim() : "";
  const criteria = b.criteria;
  if (!criteria || typeof criteria !== "object") return null;
  if (!listId && !name) return null;
  const c = criteria as Record<string, unknown>;
  if (!c.substations || typeof c.substations !== "object") return null;
  if (!c.parcels || typeof c.parcels !== "object") return null;
  const substations = c.substations as ScreenSubstationCriteria;
  return {
    name: name || undefined,
    listId: listId || undefined,
    criteria: {
      substations: {
        ...substations,
        offset: clampOffset(substations.offset),
      },
      parcels: c.parcels as ScreenParcelCriteria,
    },
  };
}

export type RunScreenResult = {
  matchCount: number;
  offset: number;
  nextOffset: number | null;
  sitesChecked: number;
  truncated: boolean;
  items: ScreenListItem[];
  diagnostics: ScreenRunDiagnostics;
  siteDiagnostics: ScreenSiteDiagnostics[];
};

export async function runScreen(
  criteria: ScreenCriteria,
  opts: { apiKey: string }
): Promise<RunScreenResult> {
  const subs = await loadSubstations();
  const matched = filterSubstationsForScreen(subs.features, criteria.substations);
  const ranked = rankSubstationsForScreen(matched);
  const maxSites = clampMaxSites(criteria.substations.maxSites);
  const offset = clampOffset(criteria.substations.offset);
  const toCheck = ranked.slice(offset, offset + maxSites);
  const nextOffset =
    offset + toCheck.length < ranked.length ? offset + toCheck.length : null;

  const items: ScreenListItem[] = [];
  const siteDiagnostics: ScreenSiteDiagnostics[] = [];
  const diagnostics: ScreenRunDiagnostics = {
    sitesWithParcelTiles: 0,
    sitesWithHostParcel: 0,
    neighborsConsidered: 0,
    rejectedNoBuilding: 0,
    rejectedUnknownBuilding: 0,
    rejectedAcres: 0,
    accepted: 0,
  };

  const seenParcel = new Set<string>();

  for (const f of toCheck) {
    const p = f.properties;
    const lat = p.latitude;
    const lng = p.longitude;
    const siteDiag: ScreenSiteDiagnostics = {
      substationId: p.id,
      substationName: p.name,
      tilesFetched: 0,
      hostFound: false,
      neighborsFound: 0,
      droppedBy: { acres: 0, building: 0 },
    };

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      siteDiagnostics.push(siteDiag);
      continue;
    }

    const { tilesFetched, features } = await fetchParcelFeaturesAround(
      lat,
      lng,
      opts.apiKey
    );
    siteDiag.tilesFetched = tilesFetched;
    if (tilesFetched > 0) diagnostics.sitesWithParcelTiles += 1;

    const host = findHostParcel(features, lng, lat);
    if (!host) {
      siteDiagnostics.push(siteDiag);
      continue;
    }
    siteDiag.hostFound = true;
    diagnostics.sitesWithHostParcel += 1;

    const hostProps = (host.properties ?? {}) as Record<string, unknown>;
    const hostLrid = parcelLrid(hostProps);
    const neighbors = touchingNeighbors(
      host,
      features,
      hostLrid,
      SCREEN_TOUCH_BUFFER_METERS
    );
    siteDiag.neighborsFound = neighbors.length;
    diagnostics.neighborsConsidered += neighbors.length;

    for (const parcel of neighbors) {
      const props = (parcel.properties ?? {}) as Record<string, unknown>;
      const check = passesParcelRules(props, criteria.parcels);
      if (!check.ok) {
        if (check.drop === "acres") {
          siteDiag.droppedBy.acres += 1;
          diagnostics.rejectedAcres += 1;
        } else if (check.drop === "building") {
          siteDiag.droppedBy.building += 1;
          const vacant = isNoBuildingParcel(props);
          if (vacant === false) diagnostics.rejectedNoBuilding += 1;
          else diagnostics.rejectedUnknownBuilding += 1;
        }
        continue;
      }

      const id =
        parcelLrid(props) ||
        canonicalParcelId(props) ||
        `parcel-${p.id}-${siteDiag.neighborsFound}`;
      const key = normKey(id);
      if (seenParcel.has(key)) continue;
      seenParcel.add(key);

      const centroid = featureCentroid(parcel);
      const acres = parcelAcres(props);
      items.push({
        parcelId: id,
        lrid: parcelLrid(props),
        address: parcelDisplayAddress(props),
        acres,
        latitude: centroid?.lat ?? lat,
        longitude: centroid?.lng ?? lng,
        substationId: p.id,
        substationName: p.name,
      });
      diagnostics.accepted += 1;
    }

    siteDiagnostics.push(siteDiag);
  }

  return {
    matchCount: ranked.length,
    offset,
    nextOffset,
    sitesChecked: toCheck.length,
    truncated: nextOffset != null,
    items,
    diagnostics,
    siteDiagnostics,
  };
}

export function dedupeScreenItems(
  existing: ScreenListItem[],
  added: ScreenListItem[]
): ScreenListItem[] {
  const keys = new Set(
    existing.map((i) => normKey(i.lrid || i.parcelId))
  );
  const out = [...existing];
  for (const item of added) {
    const key = normKey(item.lrid || item.parcelId);
    if (keys.has(key)) continue;
    keys.add(key);
    out.push(item);
  }
  return out;
}
