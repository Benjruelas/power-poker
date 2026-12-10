import type { Feature, Geometry, GeoJsonProperties } from "geojson";
import * as turf from "@turf/turf";

import {
  canonicalParcelId,
  mapProperties,
  resolveParcelDisplayAddress,
} from "@/lib/landrecords/parcelPropertyMap";

/** Square meters per acre (international). */
export const SQM_PER_ACRE = 4046.8564224;

function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n =
    typeof v === "number" ? v : parseFloat(String(v).replace(/[$,]/g, ""));
  return Number.isFinite(n) ? n : null;
}

function hasBuildingSignal(props: Record<string, unknown>): boolean | null {
  const impr = numOrNull(props.imprvalue);
  const bldgSqft = numOrNull(props.bldgsqft);
  const yearBuilt = numOrNull(props.yearbuilt);
  const bldgCount = numOrNull(props.ll_bldg_count ?? props.numbldgs);
  const footprint = numOrNull(props.ll_bldg_footprint_sqft);

  const anyPresent =
    impr != null ||
    bldgSqft != null ||
    yearBuilt != null ||
    bldgCount != null ||
    footprint != null;

  if (!anyPresent) return null;

  const hasBuilding =
    (impr != null && impr > 0) ||
    (bldgSqft != null && bldgSqft > 0) ||
    (yearBuilt != null && yearBuilt > 0) ||
    (bldgCount != null && bldgCount > 0) ||
    (footprint != null && footprint > 0);

  return hasBuilding;
}

/** True when the lot has no building; false if built; null if unknown. */
export function isNoBuildingParcel(
  props: Record<string, unknown> | null | undefined
): boolean | null {
  if (!props) return null;
  const built = hasBuildingSignal(props);
  if (built === null) return null;
  return !built;
}

/** Parcel acres from raw tile fields (GIS acres preferred, then calc area). */
export function parcelAcres(
  props: Record<string, unknown> | null | undefined
): number | null {
  if (!props) return null;
  const gis =
    numOrNull(props.ll_gisacre) ??
    numOrNull(props.taxacres) ??
    numOrNull(props.assdacres);
  if (gis != null && gis > 0) return gis;
  const sqm = numOrNull(props.calcarea);
  if (sqm != null && sqm > 0) return sqm / SQM_PER_ACRE;
  const sqft = numOrNull(props.ll_gissqft);
  if (sqft != null && sqft > 0) return sqft / 43560;
  return null;
}

export function parcelLrid(
  props: Record<string, unknown> | null | undefined
): string | undefined {
  const id = canonicalParcelId(props);
  return id || undefined;
}

export function parcelDisplayAddress(
  props: Record<string, unknown> | null | undefined
): string {
  if (!props) return "";
  const mapped = mapProperties(props);
  const { title, subtitle } = resolveParcelDisplayAddress(mapped);
  if (title && title !== "No street address") return title;
  return subtitle || title || canonicalParcelId(props) || "Parcel";
}

export function featureCentroid(
  feature: Feature<Geometry, GeoJsonProperties>
): { lat: number; lng: number } | null {
  try {
    const c = turf.centroid(feature);
    const [lng, lat] = c.geometry.coordinates;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng };
  } catch {
    return null;
  }
}