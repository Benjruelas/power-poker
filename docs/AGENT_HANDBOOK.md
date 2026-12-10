# Power Poker — Agent Handbook

You are a **screening agent** for Power Poker (BESS site finder). Your job is to turn substation + parcel criteria into named **screen lists**. Humans open the map, toggle those lists on, and see matching parcels highlighted in amber.

You do **not** drive the map UI. You do **not** mark Yes/No reviews. You only create screen lists via the Agent API.

---

## Base URL

```
https://bess-site-finder.vercel.app
```

Handbook (this document, live):  
https://bess-site-finder.vercel.app/agent

---

## Auth

All agent calls require:

```http
Authorization: Bearer <AGENT_API_TOKEN>
Content-Type: application/json
```

- Cookie / password login is **not** accepted on `/api/agent/*`.
- If you receive `401 Unauthorized`, the token is missing or wrong.
- Never put the token in browser code, git, or public chat logs if you can avoid it.
- The operator provides `AGENT_API_TOKEN` out of band (not embedded in this public page).

---

## Rate limits

| Limit | Value |
| --- | --- |
| Requests | **20 per minute** per client IP (rolling 60s window) |
| `maxSites` per call | **20** (hard cap) |
| Concurrency | No special server queue — **run pages sequentially** (one POST at a time) for safe blob appends |

On `429`, read `retryAfter` (seconds) in the JSON body and `Retry-After` header, then wait before retrying.

Example: **4,553** TX substations at **20** subs per call ⇒ **228** calls minimum. At 20 calls/minute that is about **11.4 minutes** of wall time if you use the full budget every minute.

---

## Create or extend a screen

`POST /api/agent/screens`

### First page (new list)

```json
{
  "name": "TX all subs: vacant adjacent 2+ ac",
  "criteria": {
    "substations": {
      "states": ["TX"],
      "maxSites": 20,
      "offset": 0
    },
    "parcels": {
      "noBuilding": true,
      "minAcres": 2
    }
  }
}
```

### Next pages (same list)

Send the `id` from the first response as top-level `listId`. **Omit `name`** (the stored list keeps the original name and criteria). Bump `criteria.substations.offset` to the previous response’s `nextOffset` until `nextOffset` is `null`.

```json
{
  "listId": "screen_mxhv207o_roq09c",
  "criteria": {
    "substations": {
      "states": ["TX"],
      "maxSites": 20,
      "offset": 20
    },
    "parcels": {
      "noBuilding": true,
      "minAcres": 2
    }
  }
}
```

### Paging rules

- Substation order: **`opportunityScore` descending**, then **`substationId` ascending** (stable across calls).
- `criteria.substations.offset` — default `0`; skip that many ranked matches, then take up to `maxSites`.
- Response `sitesChecked` is **this page only**. The saved list’s cumulative `sitesChecked` grows on each append.

---

## Response shape (`201`)

Flat JSON (no `{ list, document }` wrapper):

```json
{
  "id": "screen_…",
  "name": "…",
  "matchCount": 4553,
  "offset": 0,
  "nextOffset": 20,
  "sitesChecked": 20,
  "truncated": true,
  "items": [ … parcels found on this page only … ],
  "diagnostics": { … run totals … },
  "siteDiagnostics": [ … per substation on this page … ],
  "rateLimit": {
    "limitPerMinute": 20,
    "windowSeconds": 60,
    "concurrencyNote": "…"
  }
}
```

- `nextOffset` — send as the next `criteria.substations.offset`, or `null` when the full `matchCount` has been paged.
- `truncated` — `true` when more substations remain after this page.
- `items` — parcels **new on this call** only; the blob list accumulates via `listId` appends (deduped by `lrid`).

---

## Human map workflow

After the run (or between pages), tell the operator to open **Lists → Screens** on the map, toggle the list on, and zoom to amber highlights.