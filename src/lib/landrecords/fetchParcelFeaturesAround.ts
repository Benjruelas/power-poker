import type { Feature, GeoJsonProperties, Geometry } from "geojson";

import {
  fillSparseParcelTile,
  mvtToLayeredFeatures,
} from "./composeParcelTile";
import {
  DEFAULT_LANDRECORDS_TMS_URL,
  landRecordsFetch,
  originParcelTileUrls,
} from "./landRecordsAuth";
import { PARCEL_SOURCE_LAYERS } from "./parcelTiles";

export type ParcelFeature = Feature<Geometry, GeoJsonProperties>;

function lngLatToTile(lng: number, lat: number, z: number) {
  const latRad = (lat * Math.PI) / 180;
  const n = 2 ** z;
  const x = Math.floor(((lng + 180) / 360) * n);
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );
  return { z, x, y };
}

async function fetchTilePbfExact(
  z: number,
  x: number,
  y: number,
  apiKey: string
): Promise<Buffer | null> {
  const urls = originParcelTileUrls(
    z,
    x,
    y,
    process.env.LANDRECORDS_TILE_URL || DEFAULT_LANDRECORDS_TMS_URL
  );
  for (const url of urls) {
    try {
      const res = await landRecordsFetch(url, {
        apiKey,
        signal: AbortSignal.timeout(12_000),
      });
      if (res.status === 404 || res.status === 204 || !res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length) return buf;
    } catch {
      /* next url */
    }
  }
  return null;
}

async function fetchTilePbf(
  z: number,
  x: number,
  y: number,
  apiKey: string
): Promise<Buffer | null> {
  const exact = await fetchTilePbfExact(z, x, y, apiKey);
  if (exact) return exact;
  return fillSparseParcelTile(z, x, y, (cz, cx, cy) =>
    fetchTilePbfExact(cz, cx, cy, apiKey)
  );
}

function dedupeFeatures(features: ParcelFeature[]): ParcelFeature[] {
  const byKey = new Map<string, ParcelFeature>();
  for (const f of features) {
    const props = (f.properties ?? {}) as Record<string, unknown>;
    const lrid = props.lrid ?? props.LRID;
    const key =
      lrid != null && String(lrid).trim()
        ? String(lrid).trim().toLowerCase()
        : `geom:${JSON.stringify(f.geometry).slice(0, 80)}`;
    if (!byKey.has(key)) byKey.set(key, f);
  }
  return [...byKey.values()];
}

export type FetchParcelFeaturesAroundResult = {
  tilesFetched: number;
  features: ParcelFeature[];
};

/**
 * Load parcel polygons from LandRecords vector tiles around a lon/lat.
 * Uses sparse-pyramid gap-fill (same as /api/tiles) so Texas coverage matches the map.
 */
export async function fetchParcelFeaturesAround(
  lat: number,
  lng: number,
  apiKey: string,
  opts?: { tileRadius?: number; zooms?: number[] }
): Promise<FetchParcelFeaturesAroundResult> {
  const tileRadius = opts?.tileRadius ?? 1;
  const zooms = opts?.zooms ?? [17, 16, 15, 14];

  const features: ParcelFeature[] = [];
  let tilesFetched = 0;

  for (const z of zooms) {
    const { x: cx, y: cy } = lngLatToTile(lng, lat, z);
    for (let dx = -tileRadius; dx <= tileRadius; dx++) {
      for (let dy = -tileRadius; dy <= tileRadius; dy++) {
        const x = cx + dx;
        const y = cy + dy;
        const buf = await fetchTilePbf(z, x, y, apiKey);
        if (!buf) continue;
        tilesFetched += 1;
        const byLayer = mvtToLayeredFeatures(buf, z, x, y);
        for (const layerName of PARCEL_SOURCE_LAYERS) {
          const layerFeats = byLayer.get(layerName) ?? [];
          for (const f of layerFeats) {
            if (f.geometry) features.push(f as ParcelFeature);
          }
        }
      }
    }
    if (features.length > 0) break;
  }

  return { tilesFetched, features: dedupeFeatures(features) };
}