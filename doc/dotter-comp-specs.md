# Dotter Component Specifications

**Status:** Draft production specification

**Scope:** Dotter feed ingestion, Turbo configuration, Dotter Gallery execution, publishing, runtime rendering and tracking

**Audience:** Data Feed, Turbo, Studio, creative engineering, trafficking and operations teams

## 1. Overview

Dotter is implemented as an external product-feed integration for Turbo. Dotter supplies a locale-specific JSON feed; the Data Feed System polls and transforms that feed into tokenized data consumed by the Turbo Dotter Gallery component. Turbo associates the feed with a brand and component, passes the feed identifier through publishing metadata, and renders products, retailers, prices, availability and clickout URLs at runtime.

The available internal documentation defines the feed schema, component behavior and user workflow, but does not define every production API contract. Fields and behaviors marked **TBD** must be confirmed from the implementation or service owner before building a wire-compatible replacement.

## 2. Architecture

```text
Dotter JSON Feed
      |
      v
Data Feed System
  - register source
  - poll source
  - validate JSON
  - normalize data
  - publish token output
      |
      v
Turbo / VDX Studio
  - store brand and feed
  - pair feed with component
  - configure gallery
      |
      v
Publish / CCRV Metadata
  - pass feed or asset-map identifier
      |
      v
Runtime Dotter Gallery
  - resolve token output
  - render products and retailers
  - execute navigation and clickouts
```

### Components

- **Dotter:** External provider of product, retailer and offer data.
- **Data Feed System:** Stores, polls and transforms third-party feeds.
- **Turbo / VDX Studio:** Stores feed configuration and pairs feeds with components.
- **Dotter Gallery:** Renders product slides and retailer offers.
- **Publish / CCRV:** Carries the selected feed identifier into published metadata.
- **Runtime:** Resolves feed data and renders the gallery.

## 3. External feed contract

### 3.1 Feed URL

```text
https://feeds.dotter.me/2/{dotter_feed_id}/{locale}.json
```

Example:

```text
https://feeds.dotter.me/2/647f231d9857ae3214367897/en_us.json
```

### 3.2 Top-level JSON

```json
{
  "version": 2,
  "db": "_",
  "id": "67e31ec01538c9e0c0038307",
  "locale": "en_us",
  "currency": "USD",
  "retailers": {},
  "products": []
}
```

Required fields:

- `version`
- `id`
- `locale`
- `currency`
- `retailers`
- `products`

The `db` field is optional.

### 3.3 Retailers

`retailers` is an object keyed by retailer ID.

```json
{
  "retailers": {
    "walmart.com": {
      "xRank": 3,
      "vRank": 3,
      "feedRank": 1,
      "id": "walmart.com",
      "name": "Walmart",
      "desktopLogoURL": "https://image.dotter.me/retailer/1/walmart.com?width=200",
      "mobileLogoURL": "https://image.dotter.me/retailer/1/walmart.com?width=200",
      "locale": "en_us",
      "licensed": "true",
      "regions": [
        {
          "regionCode": "US-CA",
          "regionName": "California",
          "restricted": false
        }
      ]
    }
  }
}
```

Observed fields:

- `id`
- `name`
- `xRank`
- `vRank`
- `feedRank`
- `desktopLogoURL`
- `mobileLogoURL`
- `locale`
- `licensed`
- `regions`

`regions` is optional. Each region may contain `regionCode`, `regionName` and `restricted`. Consumers must tolerate incomplete optional retailer metadata.

### 3.4 Products

```json
{
  "id": "c84a8d76-b3cc-47cc-8b4e-cc9f4e389db1",
  "name": "Centrum Silver Multivitamin for Men 50 Plus 200 count",
  "brand": "Centrum",
  "brandId": "67d01eaacb058e473334d412",
  "subbrand": "Centrum",
  "rating": 4.7975,
  "reviewCount": 29108,
  "skus": [],
  "images": [],
  "attributes": {},
  "displayBrand": "Centrum",
  "xRank": 1,
  "vRank": 1,
  "dtrRating": null,
  "dtrReviewCount": 0
}
```

Observed fields:

- `id`
- `name`
- `brand`
- `brandId`
- `subbrand`
- `rating`
- `reviewCount`
- `skus`
- `images`
- `attributes`
- `displayBrand`
- `xRank`
- `vRank`
- `dtrRating`
- `dtrReviewCount`

`attributes` is extensible and must not be implemented as a fixed schema.

### 3.5 Product attributes

```json
{
  "attributes": {
    "name": {
      "type": "TEXT",
      "value": "Centrum Silver Men 50+ Multivitamins"
    },
    "packsize": {
      "type": "TEXT",
      "value": "200 count"
    },
    "description": {
      "type": "HTML",
      "value": null
    }
  }
}
```

Supported types observed in the documentation:

- `TEXT`
- `HTML`

Attribute values may be `null`.

### 3.6 Product images

Preferred current representation:

```json
{
  "images": [
    {
      "url": "https://cdn.dotter.me/productImages/{product_id}/en_us/{image_id}.png",
      "use": "main",
      "alt": ""
    }
  ]
}
```

Legacy representation:

```json
{
  "imageUrl": "https://cdn.dotter.me/productImages/{product_id}/en_us/{image_id}.png"
}
```

Normalization order:

1. Use `images[].url` when available.
2. Fall back to `imageUrl`.
3. Treat a missing image as valid product data.

### 3.7 Retailer offers / SKUs

```json
{
  "retailerId": "walmart.com",
  "productURL": "https://exit.dotter.me/exitToRetailer?...",
  "minPrice": 1397,
  "maxPrice": 1397,
  "price": 1397,
  "wasPrice": 3231,
  "formattedPrice": "$13.97",
  "formattedWasPrice": "$32.31",
  "availability": "in-stock",
  "restrictedRegions": [],
  "offer": "Was $32.31, now $13.97",
  "rating": 4.8,
  "reviewCount": 4055,
  "formattedFbPrice": "13.97 USD",
  "xRank": 1,
  "vRank": 1
}
```

Offer fields:

- `retailerId`
- `productURL`
- `minPrice`
- `maxPrice`
- `price`
- `wasPrice`
- `formattedPrice`
- `formattedWasPrice`
- `availability`
- `restrictedRegions`
- `offer`
- `rating`
- `reviewCount`
- `formattedFbPrice`
- `xRank`
- `vRank`

Rules:

- Resolve `retailerId` against the top-level retailer map.
- Price fields may be numbers, strings or `null`.
- Prefer `formattedPrice` for display.
- An offer may have a clickout URL but no price.
- `availability` may be `in-stock`, `out-of-stock` or `null`.
- Retailer-level ratings are distinct from product-level ratings.

## 4. Data Feed System

### Responsibilities

1. Store configured third-party feed sources.
2. Support URL, FTP and SFTP sources.
3. Support multiple streams per source.
4. Poll each source on its configured schedule.
5. Validate and transform source data.
6. Generate display token files.
7. Generate VAST token files where video output is required.
8. Expose configured feeds to downstream systems.

### Documented endpoint

```http
GET /api/v1/data-feeds
Accept: application/json
```

This endpoint lists configured third-party feeds.

### Required logical API surface

The Turbo workflow requires operations equivalent to:

```text
GET    /api/v1/data-feeds
POST   /api/v1/data-feeds
GET    /api/v1/data-feeds/{feedId}
PATCH  /api/v1/data-feeds/{feedId}
DELETE /api/v1/data-feeds/{feedId}
```

The exact production paths, methods, request schemas, response schemas and status codes for create, update and delete are **TBD**.

## 5. Feed lifecycle

### 5.1 Creation

A user creates a Dotter feed under a brand with:

- Brand
- Descriptive feed name
- Dotter feed URL
- Enabled feature fields

Duplicate URLs are rejected within the same brand.

Documented error:

```text
Feed with this URL already exists in brand {Brand_Name}
```

### 5.2 Processing

1. Register the feed.
2. Poll the Dotter URL.
3. Validate the response.
4. Normalize products, retailers and offers.
5. Generate tokenized output.
6. Make the feed available for pairing.
7. Update output on subsequent successful polls.

### 5.3 Enablement and deletion

The behavior of already-published creatives when a feed is disabled or deleted is **TBD**. Production must explicitly define whether runtime uses:

- Last-known-good data
- Empty gallery
- Error state
- Creative suppression
- Another fallback

## 6. Identifier model

Documentation uses multiple names:

- Dotter Feed ID
- Dotter ID
- Stream ID
- `dotterAssetMapID`
- Token-file ID
- Feed ID

The canonical relationship is not formally defined. The implementation must determine whether these are the same identifier or separate identifiers linked by the feed registry.

A stable identifier is required by:

- Turbo feed configuration
- Component pairing
- Token-file resolution
- Publishing metadata
- Runtime lookup
- Support tooling

Documented Turbo URL pattern:

```text
https://studio.vdx.tv/home/dotter/feed/{DotterID}
```

## 7. Dotter Gallery component

### 7.1 Layer structure

```text
dotterGallery{unique identifier}
├── frame
├── background
├── productTemplate
│   ├── static layers
│   ├── {text}
│   ├── {image_as_property_name}
│   ├── frame
│   └── background
├── arrows
│   ├── right
│   └── left
├── dots
│   ├── frame
│   ├── normal
│   └── active
└── slideProgress
    ├── circularBar
    │   ├── frame
    │   ├── indicator
    │   ├── playIcon
    │   └── muteIcon
    └── progressBar
        ├── background
        ├── indicator
        └── playIcon
```

### 7.2 Dynamic layer conventions

- `{text}` receives dynamic text.
- `{image_as_property_name}` receives the corresponding dynamic image.
- Static text, images, smart objects and shapes remain unchanged.
- `frame` defines position and size.
- `background` is optional.

### 7.3 Rendered data

The gallery can render:

- Product image
- Product name
- Product brand
- Product attributes
- Product rating and review count
- Retailer list
- Retailer logo
- Retailer price and previous price
- Offer text
- Availability
- Retailer rating and review count
- Retailer clickout URL

Retailer lists automatically scroll to the end so users can see that additional retailers exist. During retailer-list auto-scroll, the product slide does not advance.

## 8. Component properties

### Slides

- Loop slides
- Clip slide overflows
- Gap between slides

### Autoplay

- Autoplay
- Still duration
- Resume duration
- Video freeze duration

### Transitions

- `None`
- `Filmstrip`
- `Fade`
- `Crossfade`
- Transition duration

### Navigation

- Arrows
- Swipe: `Off`, `On`, `Auto`
- Dots
- Dot alignment: `Left`, `Center`, `Right`
- Dot overflow: `None`, `Clip`, `Scale`, `Fade`

## 9. Product grouping

The feed setup includes an **Enable Groups** option.

### Simple product list

- Products are independent.
- No pack-size sub-navigation.

### Grouped product list

- Products may be grouped.
- Sub-navigation is available for variants such as pack sizes.

The exact grouping key and algorithm are **TBD**. `packsize` appears in documented product attributes, but it has not been confirmed as the authoritative grouping field.

## 10. Feed pairing workflow

1. Open the Studio project.
2. Switch to the **Mainunit** view.
3. Select the Dotter Gallery component.
4. Open the **Data** property group.
5. Set the data source to **Dotter Feed ID**.
6. Enter the feed ID.
7. Select **Pair feed**.

Pairing performs the following documented actions:

- Updates the gallery data source.
- Synchronizes design-element selection state.
- Rebuilds product tracking names.

## 11. Publishing and runtime metadata

The publish pipeline must pass the selected feed or asset-map identifier through CCRV metadata.

Documented target field:

```json
{
  "dotterAssetMapID": "<feed-or-map-id>"
}
```

The following are **TBD**:

- Exact CCRV nesting
- Whether the value is a feed ID or asset-map ID
- Revision behavior
- Runtime resolver endpoint
- Invalid-identifier behavior
- Disabled-feed behavior
- Missing-token behavior

Publishing must preserve the identifier across creative revisions unless the component is explicitly re-paired.

## 12. Tracking

### 12.1 Tracker naming

Default tracker naming:

```text
{product_name}.{retailer_name}
```

Tracker names retain Latin characters and numbers only.

Example:

```text
ProductName100mg.Walmart
```

A separate tracker is generated for each product-retailer pair.

### 12.2 Tracker workflow

1. Enable **Defined tracker names**.
2. Expand the pixel-name list.
3. Select **Rebuild** when trackers must be regenerated.
4. Review generated tracker names.
5. Keep **Multi tracker** disabled by default.

Enable multi-tracking only for campaigns requiring dynamic tracking.

### 12.3 Tracking gaps

The following are **TBD**:

- Event names
- Impression versus click firing behavior
- Pixel URL format
- Runtime event payload
- Dotter tracking endpoint
- Deduplication behavior
- Collision handling for normalized names

## 13. Recommended normalized model

```json
{
  "feedId": "internal-feed-id",
  "source": {
    "provider": "dotter",
    "url": "https://feeds.dotter.me/2/example/en_us.json"
  },
  "version": 2,
  "locale": "en_us",
  "currency": "USD",
  "retailers": [
    {
      "id": "walmart.com",
      "name": "Walmart",
      "logoUrl": "https://image.dotter.me/retailer/1/walmart.com?width=200",
      "regions": []
    }
  ],
  "products": [
    {
      "id": "product-id",
      "name": "Example product",
      "brand": "Example brand",
      "displayBrand": "Example brand",
      "rating": 4.8,
      "reviewCount": 1000,
      "attributes": {},
      "imageUrl": "https://cdn.dotter.me/productImages/example.png",
      "offers": [
        {
          "retailerId": "walmart.com",
          "retailerName": "Walmart",
          "clickoutUrl": "https://exit.dotter.me/exitToRetailer?...",
          "price": 13.97,
          "formattedPrice": "$13.97",
          "availability": "in-stock",
          "rating": 4.8,
          "reviewCount": 1000
        }
      ]
    }
  ]
}
```

This is a recommended internal model, not a confirmed production persistence schema.

## 14. Validation requirements

Validate:

- HTTP response status
- Content type
- JSON parseability
- Top-level object shape
- Presence of `products`
- Product IDs
- Product names
- SKU arrays
- Retailer references
- Clickout URLs
- Image URLs
- Availability values
- Price type and nullability
- Locale and currency consistency

### Fatal errors

- Invalid JSON
- Missing product list
- Missing usable feed identity
- Malformed required product structure

### Non-fatal warnings

- Missing optional image
- Missing price
- Missing retailer logo
- Null rating
- Unknown optional attribute

A malformed refresh must not replace the last-known-good token output.

## 15. Operational requirements

The service should expose or record:

- Per-feed health status
- Last attempted fetch time
- Last successful fetch time
- Last successful transformation time
- Current feed version
- Product count
- Retailer count
- Validation warnings
- Fetch errors
- Transformation errors
- Poll duration
- Token publication status
- Last-known-good version
- Rollback status

The implementation must define:

- Request timeout
- Retry count
- Retry backoff
- Maximum response size
- Polling frequency
- Concurrent-feed limit
- Rate limiting
- Authentication requirements
- Cache behavior
- Alerting thresholds

These values are not defined in the available specification.

## 16. Production readiness checklist

### Feed configuration

- [ ] Brand exists.
- [ ] Dotter URL is validated.
- [ ] Feed name is descriptive.
- [ ] Duplicate URL check passes.
- [ ] Required feature fields are enabled.
- [ ] Feed is enabled.

### Data processing

- [ ] Feed fetch succeeds.
- [ ] JSON validation passes.
- [ ] Retailer references resolve.
- [ ] Product images resolve where available.
- [ ] Offer clickout URLs are present.
- [ ] Token output is generated.
- [ ] Last-known-good output is available.

### Studio integration

- [ ] Dotter Gallery exists.
- [ ] Correct product-list mode is selected.
- [ ] Feed ID is entered.
- [ ] Pairing succeeds.
- [ ] Dynamic layers render correctly.
- [ ] Retailer list renders correctly.
- [ ] Navigation and autoplay are verified.

### Publishing

- [ ] Feed identifier is present in publish metadata.
- [ ] CCRV metadata is correctly populated.
- [ ] Runtime resolves the identifier.
- [ ] Published creative renders current feed data.
- [ ] Disabled-feed behavior is understood.

### Tracking

- [ ] Defined tracker names are enabled.
- [ ] Trackers are rebuilt.
- [ ] One tracker exists per product-retailer pair.
- [ ] Tracker names are normalized.
- [ ] Multi-tracking is disabled unless required.
- [ ] Clickout events are verified.

## 17. Open implementation questions

- What are the exact create, update and delete API contracts?
- What is the canonical identifier: feed ID, stream ID, asset-map ID or token-file ID?
- What database entities and relationships store brands, feeds and streams?
- What is the polling schedule?
- What retry and timeout policy is used?
- How are feed versions published and rolled back?
- What happens when a feed is disabled or deleted?
- What is the exact CCRV metadata schema?
- What runtime endpoint resolves the feed?
- What is the product-grouping algorithm?
- What are the product, retailer and payload-size limits?
- What is the tracking event and pixel contract?
- How are duplicate tracker names handled?
- What metrics, logs and alerts are required?

Until these questions are resolved from the implementation or service owner, this document is the approved functional and integration specification, not a complete wire-level API specification.

## 18. Source documentation

- [Dotter Feed](https://wiki.exponential.com/spaces/DTPL/pages/371659532/Dotter+Feed) — updated 2026-07-13.
- [Data Feed System](https://wiki.exponential.com/spaces/DTPL/pages/371659528/Data+Feed+System) — updated 2026-07-13.
- [Dotter feed integration](https://wiki.exponential.com/spaces/VTApp/pages/382483608/Dotter+feed+integration) — updated 2026-03-05.
- [Dotter Gallery Specification](https://wiki.exponential.com/spaces/VDXStudioTurbo/pages/364390461) — updated 2025-12-05.
