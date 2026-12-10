/** Agent-built screens: substation + parcel criteria → named parcel lists. */

export type ScreenSubstationCriteria = {
  minVoltage?: number;
  minScore?: number;
  maxQueuedMw5mi?: number;
  counties?: string[];
  states?: string[];
  /** Hard capped at {@link MAX_SCREEN_SITES}. */
  maxSites?: number;
  /**
   * Skip this many score-ranked substations before taking `maxSites`.
   * Sort: `opportunityScore` desc, then `substationId` asc (stable pages).
   */
  offset?: number;
};

export type ScreenParcelCriteria = {
  /** Improvement value / building size / year built blank or 0. Default true. */
  noBuilding?: boolean;
  minAcres?: number;
  maxAcres?: number;
};

export type ScreenCriteria = {
  substations: ScreenSubstationCriteria;
  parcels: ScreenParcelCriteria;
};

export type ScreenListItem = {
  parcelId: string;
  lrid?: string;
  address: string;
  acres: number | null;
  latitude: number;
  longitude: number;
  substationId: string;
  substationName: string;
};

export type ScreenList = {
  id: string;
  name: string;
  createdAt: string;
  criteria: ScreenCriteria;
  /** User toggle — when true, map highlights these parcels. */
  visible: boolean;
  sitesChecked: number;
  truncated: boolean;
  items: ScreenListItem[];
};

export type ScreenListsDocument = {
  version: number;
  updatedAt: string;
  lists: ScreenList[];
};

/** Aggregate counters for a screen run. */
export type ScreenRunDiagnostics = {
  sitesWithParcelTiles: number;
  sitesWithHostParcel: number;
  neighborsConsidered: number;
  rejectedNoBuilding: number;
  rejectedUnknownBuilding: number;
  rejectedAcres: number;
  accepted: number;
};

/** Per-substation breakdown for agent debugging. */
export type ScreenSiteDiagnostics = {
  substationId: string;
  substationName: string;
  tilesFetched: number;
  hostFound: boolean;
  neighborsFound: number;
  droppedBy: {
    acres: number;
    building: number;
  };
};

export const MAX_SCREEN_SITES = 20;

/** `POST /api/agent/screens` — per client IP, fixed 60s window. */
export const AGENT_SCREENS_RATE_LIMIT_PER_MINUTE = 20;
export const SCREEN_TOUCH_BUFFER_METERS = 3;
/** When the sub point misses polygon bounds (sparse geometry), pick nearest parcel within this. */
export const HOST_NEAREST_FALLBACK_METERS = 40;