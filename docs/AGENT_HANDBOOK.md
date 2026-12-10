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

## Create a screen

`POST /api/agent/screens`

Body:

```json
{
  "name": "TX substations: vacant adjacent lots 2+ acres",
  "criteria": {
    "substations": {
      "states": ["TX"],
      "maxSites": 10
    },
    "parcels": {
      "noBuilding": true,
      "minAcres": 2
    }
  }
}
```

Response (`201`) includes `matchCount`, `sitesChecked`, `truncated`, `items`, aggregate `diagnostics`, and per-site `siteDiagnostics` (`tilesFetched`, `hostFound`, `neighborsFound`, `droppedBy.acres` / `droppedBy.building`).

---

## Human map workflow

After creating a list, tell the operator to open **Lists → Screens** on the map, toggle the list on, and zoom to amber highlights.