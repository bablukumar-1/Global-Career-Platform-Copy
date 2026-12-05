# Global Location Architecture

## 1. Core Requirement

The platform must support **multiple countries from Day 1** across both the Government Portal and Private Jobs Portal **without enforcing a single rigid location hierarchy** on every country.

For example:
- **India (`IN`):** `State → District → City → Locality` (4 levels)
- **Russia (`RU`):** `Federal District → Region → City` (3 levels)
- **UAE (`AE`):** `Emirate → City → Area` (3 levels)
- **USA (`US`):** `State → County → City` (3 levels)
- **UK (`GB`):** `Region/County → Town/City` (2 levels)

## 2. Configuration-Driven Hierarchy Schema

Instead of hardcoding `stateId`, `districtId`, `cityId` columns in job or government post documents, the platform separates **Country Hierarchy Definitions** (stored in `settings` under `location_hierarchies`) from **Location Tree Nodes** (stored in the `locations` collection).

### Example Hierarchy Configuration (`settings.key = "location_hierarchies"`)

```json
{
  "IN": {
    "countryName": "India",
    "levels": [
      { "depth": 1, "key": "state", "label": "State / UT" },
      { "depth": 2, "key": "district", "label": "District" },
      { "depth": 3, "key": "city", "label": "City / Town" },
      { "depth": 4, "key": "locality", "label": "Locality / Area" }
    ]
  },
  "RU": {
    "countryName": "Russia",
    "levels": [
      { "depth": 1, "key": "federal_district", "label": "Federal District" },
      { "depth": 2, "key": "region", "label": "Region (Oblast / Krai / Republic)" },
      { "depth": 3, "key": "city", "label": "City" }
    ]
  },
  "AE": {
    "countryName": "United Arab Emirates",
    "levels": [
      { "depth": 1, "key": "emirate", "label": "Emirate" },
      { "depth": 2, "key": "city", "label": "City" },
      { "depth": 3, "key": "area", "label": "Area / District" }
    ]
  },
  "US": {
    "countryName": "United States",
    "levels": [
      { "depth": 1, "key": "state", "label": "State" },
      { "depth": 2, "key": "county", "label": "County" },
      { "depth": 3, "key": "city", "label": "City" }
    ]
  },
  "GB": {
    "countryName": "United Kingdom",
    "levels": [
      { "depth": 1, "key": "region_county", "label": "Region / County" },
      { "depth": 2, "key": "town_city", "label": "Town / City" }
    ]
  }
}
```

## 3. Tree Storage & Fast Subtree Queries

Each node in the `locations` collection stores:
- `countryCode` (e.g., `"IN"`)
- `levelDepth` (`1`, `2`, `3`, ...)
- `levelKey` (must match the country's configured `levels[depth-1].key`)
- `parentId` (`ObjectId` of parent node, or `null` for depth `1`)
- `ancestorIds` (array of ancestor `ObjectId`s from depth `1` down to `parentId`)

### Why `ancestorIds`?
When a user filters Government Jobs in **Maharashtra (State)**, the backend queries:
`{ countryCode: "IN", $or: [{ locationIds: maharashtraId }, { locationIds: { $in: childIds } }] }`
Or, even simpler, listings store `locationId` (or `locationIds[]`) and we query `locations` where `ancestorIds: maharashtraId` (indexed!), returning all jobs in Maharashtra's districts, cities, and localities in a single fast index scan.

## 4. Dynamic UI Rendering

1. The frontend fetches `/api/v1/locations/countries` (cached).
2. When the user selects a country (e.g., `AE`), the UI reads the country's `levels` array (`Emirate → City → Area`) and dynamically renders the exact number of cascading dropdowns with the country-appropriate labels.
3. Selecting an Emirate fetches `/api/v1/locations/AE/nodes?parentId=<emirateId>`, populating the City dropdown, and so on.
4. Adding a new country in the future requires **zero code changes** and **zero database migrations**—the Owner simply adds the country's hierarchy definition in `/admin/locations`.
