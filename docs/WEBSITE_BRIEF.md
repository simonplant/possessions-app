# Possessions.app — Website Brief

> Superseded: describes the pre-MCP product; `docs/PRODUCT.md` is current, and the owner rewrites this brief.

Brief for the public marketing site at `possessions.app`. The site lives in its own repo,
`simonplant/possessions-www`, which owns all implementation. This file owns what the site says
and why.

## Purpose

Marketing site for Possessions.app, an AI-powered personal inventory app for tracking belongings
across locations, moves, and life transitions.

Goals:

1. Visitor understands the value prop within 10 seconds.
2. Demo video shows the AI in action: photo → AI → saved item.
3. Convert visitors to free-tier sign-ups.
4. Differentiate: AI-first, no subscription trap.

## Approved Messaging (Use These Exactly)

| Element           | Copy                                                          |
| ----------------- | ------------------------------------------------------------- |
| **Hero Headline** | Know what you own. Know where it is.                          |
| **Hero Subhead**  | Snap a photo. AI fills the details. Find anything in seconds. |
| **Tagline**       | All your stuff, managed — without the chaos.                  |
| **Primary CTA**   | Get Started Free                                              |
| **Secondary CTA** | Watch Demo                                                    |

### Brand Positioning Statement

**For** people who lose track of their belongings during moves, storage, and life transitions,
**Possessions.app is** an AI-powered personal inventory system
**that** captures items in seconds, tracks locations with proof, and guides you through stressful life events
**unlike** spreadsheets, note apps, and subscription-based inventory tools,
**we** use AI to eliminate data entry, work offline, integrate with physical hardware (QR/NFC/Bluetooth), and charge once instead of monthly.

### Core Brand Promise

**"All your stuff, managed — without the chaos."**

### Benefits

- **Emotional:** Replace anxiety and uncertainty with clarity and control — especially during
  life's most stressful moments (moving, insurance claims, estate planning).
- **Functional:** Find anything in seconds with photo proof; add items in <10 seconds with AI;
  never lose track during moves; be prepared for insurance claims before you need them.

## Pricing — Open Conflict

The brief's pricing and the app's billing disagree. Resolve before the pricing page ships.

|          | Brief                                      | App (`src/services/stripe/index.ts`)                                                |
| -------- | ------------------------------------------ | ----------------------------------------------------------------------------------- |
| Billing  | One-time purchase                          | Stripe `mode: 'subscription'`, priced yearly                                        |
| Free     | $0 — 50 items, 1 location                  | $0 — 50 items, 1 property                                                           |
| Personal | $49.99 — unlimited items, 3 locations      | $49.99/yr — 500 items, 3 properties                                                 |
| Premium  | $99.99 — unlimited, hardware features, API | $99.99/yr — unlimited; insurance reports, valuation, family sharing, CSV/PDF export |
| Family   | $149.99 — 5 users, unlimited locations     | Not built                                                                           |

Copy that depends on one-time pricing ("charge once" in the positioning statement, "Pay once",
the Sortly comparison, the pricing page headline, "export always free") is only true once the app
matches the brief.

Brief's pricing page copy:

- **Headline:** "One price. Yours forever."
- **Subhead:** "No monthly fees. No surprise charges. Just the inventory app you need."
- **Comparison callout:** "Sortly charges $74/month. That's $888/year. Possessions is $49.99 once — forever."

Free tier intent: enough to show value (50 items covers a room), multi-location triggers upgrade,
no time limit.

## Audiences

| Audience                                                                                                           | Pain                                                  | Trigger                                            | Win                                       | Key messages                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- | -------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| **Movers** (primary, acquisition) — moved 2+ times in 5 years or planning a move                                   | Chaos, lost items, duplicate purchases, "box amnesia" | Upcoming or recent move                            | Immediate clarity, post-move confidence   | "Never lose a box again" · "Know exactly what's in every container" · "Move with confidence, not chaos"                                     |
| **Storage users** (primary, retention) — 33% of Americans rent storage; 68% can't remember contents after 3 months | "Stuff disappears into storage"                       | Paying for storage they can't access mentally      | Instant retrieval confidence              | "Stop paying to store things you've forgotten" · "Know exactly what's in your unit — from anywhere" · "Find the right box on the first try" |
| **Life administrators** (high-value) — insurance, estate, high-value documentation                                 | Scrambling after loss events, estate complexity       | Insurance requirement, estate planning, loss event | Authoritative proof without panic         | "Insurance-ready documentation in one click" · "Be prepared before you need to be" · "Your executor will thank you"                         |
| **Multi-generational families** (high-value)                                                                       | No unified view, disputes, items lost in transitions  | Aging parents, inheritance, family coordination    | Single source of truth across generations | "One family inventory, multiple households" · "Know what grandma has — before it's too late" · "Smooth generational transitions"            |
| **Organized optimizers** (secondary)                                                                               | Wants control without maintenance                     | Life transition, organizational reset              | Order that maintains itself               | "Organization without the busywork" · "AI maintains it so you don't have to" · "Low maintenance between life events"                        |

## Value Propositions

Primary:

> **Know what you own. Know where it is. Get it back when you need it.**

| Feature                 | Benefit                 | One-liner                                      |
| ----------------------- | ----------------------- | ---------------------------------------------- |
| AI-powered capture      | No manual data entry    | "Snap a photo, AI fills the rest"              |
| Conversational search   | Instant answers         | "Just ask: 'Where's my passport?'"             |
| Multi-location tracking | Complete visibility     | "Every home, unit, and box — one view"         |
| QR/NFC/Bluetooth        | Physical-digital bridge | "Scan the box, see the contents"               |
| Moving workflow         | Guided peace of mind    | "Move with confidence, not chaos"              |
| Insurance reports       | Instant documentation   | "Insurance-ready in one click"                 |
| Offline mode            | Works when WiFi doesn't | "Full access during the move"                  |
| One-time pricing        | No subscription fatigue | "Pay once, own forever" (see pricing conflict) |
| Data export             | No lock-in              | "Your data stays yours"                        |

Why now:

1. AI is good enough — Claude Vision identifies items from photos.
2. Subscription fatigue — one-time purchase differentiates.
3. Hardware is ready — AirTag-class trackers are mainstream.
4. Life is mobile — people move often; possessions need to follow.

## Features

Claims checked against `src/`. Anything marked **not built** must not appear on the site.

### Hero features (homepage)

1. **AI-first capture** — photo → AI fills details → confirm. Batch capture mode, voice entry,
   barcode product lookup. _Visual: split screen, photo capture → populated item card._
2. **Conversational search** — "Where's my passport?", "What's in my storage unit?", "Show me
   electronics worth over $500"; answers with photo proof. _Visual: chat with item result cards._
3. **Moving workflow** — move projects with packing tasks (incl. essentials bag), QR-coded
   container tracking, move-day checklist, loading and arrival verification.
   _Visual: progress tracker with packed/unpacked states._

### Supporting features (features page)

| Feature               | Description                                                     | Status                                               |
| --------------------- | --------------------------------------------------------------- | ---------------------------------------------------- |
| Location hierarchy    | Locations → Areas (rooms, zones, shelves) → Containers → Items  | Built                                                |
| Container management  | First-class objects with QR codes and contents                  | Built                                                |
| QR labels             | Print labels, scan to see contents                              | Built                                                |
| NFC tags              | Tap container to identify; read and write                       | Built                                                |
| Bluetooth trackers    | AirTag and Tile for high-value items                            | Built                                                |
| Label printing        | Brother/DYMO Bluetooth printers                                 | Built                                                |
| Offline mode          | PWA with offline sync                                           | Built, behind `NEXT_PUBLIC_OFFLINE_MODE`             |
| Insurance reports     | PDF with photos, values, serial numbers; coverage gap detection | Built                                                |
| Multi-user households | Share inventory with household members                          | Built                                                |
| Scoped sharing        | Share by location, collection, or item                          | Built                                                |
| Local backup          | Full backup to device with restore                              | Built                                                |
| Data export           | CSV, PDF, JSON                                                  | Built (CSV/PDF listed as Premium in app tier config) |

### Advanced features

| Feature               | Description                                           | Status                                              |
| --------------------- | ----------------------------------------------------- | --------------------------------------------------- |
| Loan tracking         | "Lent drill to Mike" with expected return date        | Built                                               |
| Selling               | Track listed/sold items and prices                    | Built; marketplace listing generation **not built** |
| Donation tracking     | Mark items donated                                    | Built; receipt generation **not built**             |
| Estate planning       | Heir assignments, executor access                     | **Not built**                                       |
| API access            | Personal API keys, public `/api/v1` with OpenAPI spec | Built                                               |
| AI agent integration  | MCP server for assistants to query inventory          | Built                                               |
| Data currency scoring | Staleness detection, verification prompts             | Built                                               |
| Value tracking        | Valuation history and depreciation rate               | Built                                               |

## Competitive Differentiation

| Competitor          | Model                   | Weakness                                 |
| ------------------- | ----------------------- | ---------------------------------------- |
| Sortly              | $74+/month subscription | Expensive, no AI, limited hardware       |
| Home inventory apps | Free with limits        | Basic, no AI, poor multi-location        |
| Encircle            | Insurance-focused       | Not for daily use, enterprise feel       |
| Spreadsheets        | Free                    | Tedious, no photos, falls out of date    |
| Note apps           | Free                    | Unstructured, unsearchable, no workflows |

| Capability              | Possessions.app                         | Sortly     | Generic apps   |
| ----------------------- | --------------------------------------- | ---------- | -------------- |
| Pricing                 | One-time $50–150 (see pricing conflict) | $74+/month | Free (limited) |
| AI recognition          | Core feature                            | No         | No             |
| Natural language search | Yes                                     | Basic      | No             |
| Moving workflow         | Purpose-built                           | Generic    | No             |
| NFC/Bluetooth hardware  | Yes                                     | No         | No             |
| Offline mode            | Full                                    | Limited    | Varies         |
| Data export             | Always free                             | Paid tier  | Varies         |

Differentiators to emphasize:

1. **AI-First** — "The first inventory app where AI does the work"
2. **One-Time Pricing** — "Pay once, not $74/month forever"
3. **Hardware Integration** — "Scan QR codes, tap NFC tags, track with AirTags"
4. **Purpose-Built for Moving** — "Not adapted for moving — designed for it"
5. **Your Data, Forever** — "Export anytime, no lock-in, we earn retention through value"

Competitor messaging to beat:

- Sortly ("The easiest way to organize, track, and manage your stuff") — generic; be specific
  about AI and pricing. Match its visual polish.
- Encircle ("Home inventory made simple") — insurance/enterprise; position consumer and daily use.
- "Home inventory" sounds like chores — position around outcomes (finding things, moving confidently).
- Capture must feel as frictionless as Apple Notes; offer easy import and familiar list views
  for spreadsheet users.

## Sitemap

**Launch:**

```
possessions.app/
├── /          Homepage with demo video
├── /pricing
├── /privacy
└── /terms
```

`/download` (app store links) is P1; can start as a homepage section.

**Deferred:** `/features` (+ `/ai-capture`, `/moving`, `/storage`, `/insurance`, `/hardware`),
`/about`, `/download` (`/ios`, `/android`), `/support` (`/help`, `/contact`, `/faq`), `/blog`,
`/security`, `/api-docs`.

### Navigation

- **Launch header:** Pricing · Sign In (right) · **Get Started Free** button (right). Hamburger
  on mobile, sticky.
- **Launch footer:** Privacy | Terms · © Possessions.app
- **Full header:** Features (dropdown) · Pricing · Download · Support (dropdown) · Sign In ·
  **Get Started Free**
- **Full footer:** Product (Features, Pricing, Download, What's New) · Support (Help Center,
  Contact, FAQ, Status) · Company (About, Blog, Careers, Press) · Legal (Privacy, Terms, Security)

## Launch Pages

### Homepage `/` — convert in <60 seconds

1. **Hero** — approved headline, subhead, both CTAs; demo video.
2. **Problem/solution** — "Spreadsheets fail. Note apps fail. We don't." Three pain points with solutions.
3. **How it works** — Snap a photo → AI fills the details → Find anything in seconds.
4. **Pricing preview** — "One price. Yours forever." Quick tier comparison, link to `/pricing`.
5. **Final CTA** — "Get Started Free — No credit card required"

### Pricing `/pricing`

Headline, comparison callout, tier cards (Free → Personal → Premium → Family), feature
comparison table, 3–4 pricing FAQs. Blocked on the pricing conflict.

### Privacy `/privacy`

You own your data · we don't sell data · export anytime · account deletion deletes data · GDPR
statement. Legal review required before launch.

### Terms `/terms`

Standard SaaS terms · limitation of liability · data processing agreement reference · governing
law. Legal review required before launch.

### Deferred page intents

| Page                   | Content                                                                                                                                  |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `/features`            | "Everything you need to track everything you own"; feature grid linking to sub-pages                                                     |
| `/features/ai-capture` | Recognition, batch mode, voice, barcode, "10 seconds per item"                                                                           |
| `/features/moving`     | Packing workflow, QR container tracking, essentials, post-move reconciliation                                                            |
| `/features/storage`    | Unit structure (zones, shelves), deposit/retrieve, "68% forget contents after 3 months"                                                  |
| `/features/insurance`  | PDF reports with photos, values, serials; coverage gap detection                                                                         |
| `/features/hardware`   | QR labels, NFC, AirTag/Tile, label printers, offline                                                                                     |
| `/download`            | iOS, Android, Web; store badges; PWA install instructions                                                                                |
| `/about`               | Mission "Your stuff shouldn't stress you out"; solo founder, AI-assisted development; not VC-funded; built for decade-long relationships |
| `/support`             | Knowledge base search, popular articles, contact                                                                                         |
| `/support/faq`         | Getting Started · Features & How-To · Pricing & Billing · Privacy & Security                                                             |
| `/security`            | Encryption at rest and in transit, authentication, infrastructure and compliance                                                         |

## Demo Video

Pre-recorded; an interactive demo (rate-limited, unauthenticated demo API) is deferred.

| Aspect   | Spec                                                                      |
| -------- | ------------------------------------------------------------------------- |
| Source   | iPhone recording of the real app                                          |
| Flow     | Open app → tap camera → photo of item → AI fills details → confirm → done |
| Duration | 12 seconds max                                                            |
| Format   | MP4 (H.264) primary, WebM backup                                          |
| Poster   | First frame, app home screen                                              |
| Hosting  | Same bucket as the site                                                   |
| Fallback | Static 3-panel image (before/during/after)                                |
| Behavior | Autoplay muted on scroll, tap to unmute, play/pause visible               |

## Brand & Design

| Token                                | Value                                          |
| ------------------------------------ | ---------------------------------------------- |
| Primary (warm amber) — CTAs, accents | `#b86b3a`                                      |
| Background                           | `#ffffff` light / `#1a1a1a` dark               |
| Foreground, muted                    | Theme-dependent, matching the app              |
| Display/headlines                    | DM Serif Display 400                           |
| Body/UI                              | Geist Sans 400–600                             |
| Mono                                 | Geist Mono 400                                 |
| Icons                                | Lucide, line style, 24px default / 20px inline |

Style: clean and calm (generous whitespace), photo-forward (real inventory photos, no stock),
mobile-first, warm and approachable.

Mobile:

- Touch targets ≥ 44×44px.
- Primary CTA visible without scrolling at 375px.
- Key content within the first 2 screen-heights.
- Full-width form inputs with proper input types.
- Skeleton loaders, not spinners.
- Breakpoints: <640px single column · 640–1024px two columns where useful · >1024px full layout, max-width container.

## Technical Decisions

- **Separate repo** (`simonplant/possessions-www`): independent deploys, static site vs the
  full-stack Next.js app, lighter CI, cheaper and faster hosting.
- **Stack:** Astro, Tailwind CSS, static generation only (no SSR), GitHub Actions CI/CD.
- **Hosting:** GCP Cloud Storage + Cloud CDN (GitHub Pages as backup).

| Host                  | Serves          |
| --------------------- | --------------- |
| `possessions.app`     | Marketing site  |
| `app.possessions.app` | App (Cloud Run) |
| `api.possessions.app` | API (Cloud Run) |

**App touchpoints:**

| Link            | Target                            |
| --------------- | --------------------------------- |
| Get Started     | `app.possessions.app/auth/signup` |
| Sign In         | `app.possessions.app/auth/signin` |
| App store links | iOS App Store / Google Play       |
| Demo → app      | Deep link with UTM params         |

**Analytics:** PostHog (not HubSpot). Launch events only — no intent scoring, personalization,
or A/B tests:

| Event                  | Trigger                |
| ---------------------- | ---------------------- |
| `$pageview`            | Page load              |
| `demo_video_started`   | Video play             |
| `demo_video_completed` | Video finished         |
| `cta_clicked`          | Any CTA click          |
| `signup_started`       | Redirect to app signup |

Funnel: Homepage → Pricing → App signup. Deferred: intent scoring, feature-flag personalization,
headline A/B tests, Crisp chat, Resend email capture.

**Consent (GDPR):** simple accept/reject banner on first visit; PostHog initializes only after
opt-in for EU visitors; privacy link in banner; preference in localStorage for 1 year. Granular
preferences deferred.

**Performance:** FCP < 1.0s · LCP < 1.5s · TTI < 2.0s · CLS < 0.1 · PageSpeed > 95.

**SEO:** meta tags on every page; structured data (Organization, Product, FAQ); XML sitemap;
robots.txt; Open Graph/Twitter cards; alt text on all images; 404 page.

- Primary keywords: personal inventory app · home inventory software · AI inventory management ·
  moving box tracker · storage unit inventory
- Long-tail: "how to inventory my house for insurance" · "track what's in moving boxes" · "app to
  find things in storage" · "best home inventory app [year]" · "inventory app with QR codes"
- Content opportunities: moving guides, insurance checklists, storage tips, estate planning for possessions

**Accessibility:** WCAG 2.1 AA, screen reader and keyboard support, sufficient contrast,
reduced-motion support.

**Launch QA:** iOS Safari, Android Chrome; Chrome, Safari, Firefox, Edge; performance and
accessibility audits; analytics events verified; all CTAs hit correct app URLs.

## Success Metrics

| Metric                | Target                     | Stretch |
| --------------------- | -------------------------- | ------- |
| Visitor → sign-up     | 2%                         | 5%      |
| Demo video completion | 50%                        | 70%     |
| Bounce rate           | < 60%                      | < 40%   |
| Mobile conversion     | 1.5%                       | 3%      |
| Avg session duration  | > 45s                      | —       |
| Pricing page visits   | > 30% of homepage visitors | —       |
| CTA click rate        | > 8%                       | —       |

Qualitative: value prop understood in 10 seconds; no pricing confusion; demo clearly shows the AI.
