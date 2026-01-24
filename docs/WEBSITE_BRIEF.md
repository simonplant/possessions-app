# Possessions.app — Website Design & Briefing Document

**Version**: 2.0
**Created**: 2026-01-24
**Updated**: 2026-01-24
**Purpose**: Design and content brief for the public marketing website

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Strategic Positioning](#2-strategic-positioning)
3. [Target Audiences](#3-target-audiences)
4. [Value Propositions](#4-value-propositions)
5. [Feature Highlights](#5-feature-highlights)
6. [Competitive Differentiation](#6-competitive-differentiation)
7. [Technical Architecture](#7-technical-architecture)
8. [Analytics & Visitor Intelligence](#8-analytics--visitor-intelligence)
9. [Pricing Strategy](#9-pricing-strategy)
10. [Website Architecture](#10-website-architecture)
11. [MVP Page Specifications](#11-mvp-page-specifications)
12. [Visual Design & Mobile UX](#12-visual-design--mobile-ux)
13. [Technical Requirements](#13-technical-requirements)
14. [Success Metrics](#14-success-metrics)

**Appendices**:
- [Appendix A](#appendix-a-competitor-messaging-analysis) — Competitor analysis
- [Appendix B](#appendix-b-seo-keyword-targets) — SEO keywords
- [Appendix C](#appendix-c-launch-checklist) — Launch checklist
- [Appendix D](#appendix-d-technical-setup-guide) — GCP/GitHub setup
- [Appendix E](#appendix-e-post-mvp-page-specifications) — Post-MVP page specs

**Related Documents** (to be created):
- `ANALYTICS_IMPLEMENTATION.md` — Detailed PostHog setup and intent scoring
- `WEBSITE_COPY.md` — Finalized copy for all pages

---

## 1. Executive Summary

### What We're Building

A public-facing marketing website for Possessions.app — an AI-powered personal inventory management application that helps people track their belongings across locations, moves, and life transitions.

### Phased MVP Approach

| Phase | Timeline | Scope | Goal |
|-------|----------|-------|------|
| **MVP v0** | Week 1 | 4 pages, basic tracking | Ship and learn |
| **MVP v1** | Week 2-4 | + Chat, email capture | Capture leads |
| **Phase 2** | Month 2+ | + Personalization, A/B testing | Optimize conversion |

**MVP v0 Scope** (Ship This First):
- Homepage (hero + demo video + single CTA)
- Pricing page
- Privacy policy
- Terms of service
- PostHog basic tracking (page views, CTA clicks)

**Not in MVP v0** (Explicitly Deferred):
- Intent scoring and personalization
- A/B testing
- Live chat (Crisp)
- Email capture forms
- Feature sub-pages
- Blog, support pages, etc.

### Primary Goals

1. **Communicate value quickly** — Visitor understands value prop within 10 seconds
2. **Show the AI in action** — Demo video demonstrates photo → AI → saved item
3. **Drive sign-ups** — Convert visitors to free tier registrations
4. **Differentiate** — AI-first, one-time pricing, no subscription trap

### Approved Messaging (Use These Exactly)

| Element | Copy |
|---------|------|
| **Hero Headline** | Know what you own. Know where it is. |
| **Hero Subhead** | Snap a photo. AI fills the details. Find anything in seconds. |
| **Tagline** | All your stuff, managed — without the chaos. |
| **Primary CTA** | Get Started Free |
| **Secondary CTA** | Watch Demo |

---

## 2. Strategic Positioning

### Brand Positioning Statement

**For** people who lose track of their belongings during moves, storage, and life transitions,
**Possessions.app is** an AI-powered personal inventory system
**that** captures items in seconds, tracks locations with proof, and guides you through stressful life events
**unlike** spreadsheets, note apps, and subscription-based inventory tools,
**we** use AI to eliminate data entry, work offline, integrate with physical hardware (QR/NFC/Bluetooth), and charge once instead of monthly.

### Core Brand Promise

**"All your stuff, managed — without the chaos."**

### Emotional Benefit

Replace anxiety and uncertainty with clarity and control — especially during life's most stressful moments (moving, insurance claims, estate planning).

### Functional Benefit

- Find anything in seconds with photo proof
- Add items in <10 seconds with AI
- Never lose track during moves
- Be prepared for insurance claims before you need them

---

## 3. Target Audiences

### Primary: Movers (Acquisition)

**Profile**: People who have moved 2+ times in the past 5 years, or are planning a move.

| Attribute | Detail |
|-----------|--------|
| Pain | Chaos, lost items, duplicate purchases, "box amnesia" |
| Trigger | Upcoming move, recent move frustration |
| Win | Immediate clarity, post-move confidence |
| Willingness to pay | $50-100 one-time |
| Channels | Moving-related searches, social media, referrals |

**Key Messages**:
- "Never lose a box again"
- "Know exactly what's in every container"
- "Move with confidence, not chaos"

### Primary: Storage Users (Retention)

**Profile**: 33% of Americans rent storage; 68% can't remember contents after 3 months.

| Attribute | Detail |
|-----------|--------|
| Pain | "Stuff disappears into storage" |
| Trigger | Paying for storage they can't access mentally |
| Win | Instant retrieval confidence |
| Willingness to pay | $50-100 one-time |
| Channels | Storage facility partnerships, search |

**Key Messages**:
- "Stop paying to store things you've forgotten"
- "Know exactly what's in your unit — from anywhere"
- "Find the right box on the first try"

### High-Value: Life Administrators

**Profile**: People responsible for insurance, estate planning, or high-value documentation.

| Attribute | Detail |
|-----------|--------|
| Pain | Scrambling after loss events, estate complexity |
| Trigger | Insurance requirement, estate planning, loss event |
| Win | Authoritative proof without panic |
| Willingness to pay | $100+ one-time |
| Channels | Insurance/estate content, professional referrals |

**Key Messages**:
- "Insurance-ready documentation in one click"
- "Be prepared before you need to be"
- "Your executor will thank you"

### High-Value: Multi-Generational Families

**Profile**: Extended families coordinating possessions across households.

| Attribute | Detail |
|-----------|--------|
| Pain | No unified view, disputes, items lost in transitions |
| Trigger | Aging parents, inheritance planning, family coordination |
| Win | Single source of truth spanning generations |
| Willingness to pay | $150 one-time (Family tier) |
| Channels | Family/estate planning content, word of mouth |

**Key Messages**:
- "One family inventory, multiple households"
- "Know what grandma has — before it's too late"
- "Smooth generational transitions"

### Secondary: Organized Optimizers

**Profile**: People who value organization but hate busywork.

| Attribute | Detail |
|-----------|--------|
| Pain | Wants control without maintenance burden |
| Trigger | Life transition, organizational reset |
| Win | Order that maintains itself |
| Willingness to pay | $50-100 one-time |
| Channels | Productivity content, organization communities |

**Key Messages**:
- "Organization without the busywork"
- "AI maintains it so you don't have to"
- "Low maintenance between life events"

---

## 4. Value Propositions

### Primary Value Proposition

> **Know what you own. Know where it is. Get it back when you need it.**

### Supporting Value Props (Feature-Benefit)

| Feature | Benefit | One-liner |
|---------|---------|-----------|
| AI-powered capture | No manual data entry | "Snap a photo, AI fills the rest" |
| Conversational search | Instant answers | "Just ask: 'Where's my passport?'" |
| Multi-location tracking | Complete visibility | "Every home, unit, and box — one view" |
| QR/NFC/Bluetooth | Physical-digital bridge | "Scan the box, see the contents" |
| Moving workflow | Guided peace of mind | "Move with confidence, not chaos" |
| Insurance reports | Instant documentation | "Insurance-ready in one click" |
| Offline mode | Works when WiFi doesn't | "Full access during the move" |
| One-time pricing | No subscription fatigue | "Pay once, own forever" |
| Data export | No lock-in | "Your data stays yours" |

### The "Why Now" Argument

1. **AI is finally good enough** — Claude Vision accurately identifies items from photos
2. **Subscription fatigue is real** — 57% canceled subscriptions in 2024; one-time purchase is differentiating
3. **Hardware is ready** — AirTags sold 100M+ units; people expect physical-digital integration
4. **Life is mobile** — Average American moves 11.7 times; possessions need to follow

---

## 5. Feature Highlights

### Tier 1: Hero Features (Homepage prominence)

#### 1. AI-First Capture
- Photo → AI fills details → Confirm in <10 seconds
- Batch mode: 25 items in 15 minutes
- Voice entry for hands-free addition
- Barcode scanning for instant product lookup

**Visual**: Split screen showing photo capture → populated item card

#### 2. Conversational Search
- "Where's my passport?"
- "What's in my storage unit?"
- "Show me electronics worth over $500"
- Answers with photo proof

**Visual**: Chat interface with item result cards + photos

#### 3. Moving Workflow
- Packing checklists
- Container tracking with QR codes
- "Essentials Box" designation
- Post-move verification

**Visual**: Moving progress tracker with packed/unpacked states

### Tier 2: Supporting Features (Feature page)

| Feature | Description |
|---------|-------------|
| Location Hierarchy | Homes → Rooms → Containers → Items |
| Container Management | First-class objects with QR codes and contents tracking |
| QR Code Labels | Print labels, scan to see contents instantly |
| NFC Tag Support | Tap container to identify (read and write) |
| Bluetooth Trackers | AirTag/Tile proximity for high-value items |
| Label Printing | Brother/DYMO Bluetooth printer support |
| Offline Mode | Full functionality without WiFi |
| Insurance Reports | PDF with photos, values, serial numbers |
| Multi-User Households | Share inventory with family members |
| Scoped Sharing | Share by location, collection, or single item |
| Local Backup | Full backup to device with restore |
| Data Export | CSV, PDF, JSON — always free |

### Tier 3: Advanced Features (For power users)

| Feature | Description |
|---------|-------------|
| Loan Tracking | "Lent drill to Mike" with return reminders |
| Selling Workflow | Generate marketplace listings |
| Donation Tracking | Archive with receipt generation |
| Estate Planning | Heir assignments, executor access |
| API Access | Personal tokens for automation |
| AI Agent Integration | Query via Claude, GPT, future assistants |
| Data Currency Scoring | Staleness detection, verification prompts |
| Value Tracking | Depreciation monitoring over time |

---

## 6. Competitive Differentiation

### Competitive Landscape

| Competitor | Model | Weakness |
|------------|-------|----------|
| Sortly | $74+/month subscription | Expensive, no AI, limited hardware |
| Home Inventory Apps | Free with limits | Basic, no AI, poor multi-location |
| Encircle | Insurance-focused | Not for daily use, enterprise feel |
| Spreadsheets | Free | Tedious, no photos, falls out of date |
| Note apps | Free | Unstructured, unsearchable, no workflows |

### Our Differentiation

| Capability | Possessions.app | Sortly | Generic Apps |
|------------|-----------------|--------|--------------|
| **Pricing** | One-time $50-150 | $74+/month | Free (limited) |
| **AI Recognition** | Core feature | No | No |
| **Natural Language Search** | Yes | Basic | No |
| **Moving Workflow** | Purpose-built | Generic | No |
| **NFC/Bluetooth Hardware** | Yes | No | No |
| **Offline Mode** | Full | Limited | Varies |
| **Data Export** | Always free | Paid tier | Varies |

### Key Differentiators to Emphasize

1. **AI-First** — "The first inventory app where AI does the work"
2. **One-Time Pricing** — "Pay once, not $74/month forever"
3. **Hardware Integration** — "Scan QR codes, tap NFC tags, track with AirTags"
4. **Purpose-Built for Moving** — "Not adapted for moving — designed for it"
5. **Your Data, Forever** — "Export anytime, no lock-in, we earn retention through value"

### What Competitors Do Well (Learn From)

| Competitor | Strength | Our Response |
|------------|----------|--------------|
| Sortly | Clean, visual UI | Match or exceed visual polish |
| Encircle | Insurance industry trust | Build insurance partnerships |
| Apple Notes | Zero friction capture | One-tap AI capture must be equally fast |
| Spreadsheets | Flexibility, familiarity | Easy import, familiar list views |

---

## 7. Technical Architecture

### Decision: Separate Website Repository

The marketing website will be developed in a **separate repository** from the main application codebase.

**Rationale**:
- **Independent deployment** — Website changes don't require app deployment
- **Different tech requirements** — Static site vs full-stack Next.js app
- **Simpler CI/CD** — Lightweight pipeline for static assets
- **Performance** — Static hosting is faster and cheaper than SSR

### Hosting

| Component | Platform | URL |
|-----------|----------|-----|
| Marketing website | GCP Cloud Storage + CDN | `possessions.app` |
| Application | GCP Cloud Run | `app.possessions.app` |
| API | GCP Cloud Run | `api.possessions.app` |

### Tech Stack

| Layer | Choice | Rationale |
|-------|--------|-----------|
| Framework | **Astro** | Best for static + interactive islands |
| Styling | Tailwind CSS | Consistent with app |
| Hosting | GCP Cloud Storage | Same platform as app |
| CDN | Cloud CDN | Integrated with GCP |
| CI/CD | GitHub Actions | Simple, free |

### AI Demo Approach

**MVP v0**: Pre-recorded demo video (not interactive)

**Demo Video Production Spec**:
| Aspect | Specification |
|--------|---------------|
| Source device | iPhone (actual app recording) |
| Flow to capture | Open app → Tap camera → Photo of item → AI fills details → Confirm → Done |
| Duration | 12 seconds max |
| Format | MP4 (H.264) primary, WebM backup |
| Poster frame | First frame showing app home screen |
| Hosting | Same GCP bucket as website |
| Fallback | Static 3-panel image (before/during/after) if video fails to load |
| Behavior | Autoplay on scroll (muted), play/pause controls visible |

**Future (MVP v1+)**: Interactive sandbox with demo API endpoint.

### Repository Structure

```
possessions-website/
├── src/
│   ├── pages/           # Astro pages
│   ├── components/      # Reusable components
│   ├── layouts/         # Page layouts
│   └── assets/          # Images, videos, fonts
├── public/              # Static assets (favicon, etc.)
└── astro.config.mjs
```

---

## 8. Analytics & Visitor Intelligence

### Decision: PostHog (Not HubSpot)

**Cost comparison**:
| Approach | Year 1 | Year 2 | 2-Year Total |
|----------|--------|--------|--------------|
| HubSpot Professional | $10,680 | $10,680 | $21,360 |
| PostHog + free tools | $0-240 | $240-600 | $240-840 |
| **Savings** | | | **$20,500+** |

### Analytics Stack

| Capability | Tool | Cost |
|------------|------|------|
| Analytics & Funnels | PostHog | $0 (1M events/mo free) |
| Session Recording | PostHog | Included |
| A/B Testing | PostHog | Included (MVP v1+) |
| Live Chat | Crisp | $0 (MVP v1+) |
| Email | Resend | $0 (MVP v1+) |

### MVP v0 Tracking (Ship This)

**Events to track**:
| Event | Trigger |
|-------|---------|
| `$pageview` | Page load (automatic) |
| `demo_video_started` | Video play clicked |
| `demo_video_completed` | Video finished |
| `cta_clicked` | Any CTA button click |
| `signup_started` | Redirect to app signup |

**That's it for MVP v0.** No intent scoring, no personalization, no A/B testing yet.

### MVP v1+ Enhancements (Week 2-4)

- Intent scoring model
- Feature flag personalization
- Crisp chat integration
- Email capture for high-intent visitors
- A/B test headline variations

See `ANALYTICS_IMPLEMENTATION.md` for detailed intent scoring model and implementation guide.

---

## 9. Pricing Strategy

### Tier Structure

| Tier | Price | Limits | Target User |
|------|-------|--------|-------------|
| **Free** | $0 | 50 items, 1 location | Try before buy |
| **Personal** | $49.99 one-time | Unlimited items, 3 locations | Individual |
| **Premium** | $99.99 one-time | Unlimited everything, hardware features, API | Power user |
| **Family** | $149.99 one-time | 5 users, unlimited locations | Families |

### Pricing Page Messaging

**Headline**: "One price. Yours forever."

**Subhead**: "No monthly fees. No surprise charges. Just the inventory app you need."

**Comparison callout**:
> "Sortly charges $74/month. That's $888/year. Possessions is $49.99 once — forever."

### Free Tier Strategy

- Generous enough to demonstrate value (50 items covers a room)
- Restrictive enough to encourage upgrade (multi-location triggers upgrade)
- No time limit — builds trust
- Full feature set — just quantity limited

---

## 10. Website Architecture

### MVP Site Map (Launch)

```
possessions.app/
├── / (Homepage with AI demo)
├── /pricing
├── /privacy
└── /terms
```

### Full Site Map (Post-MVP)

```
possessions.app/
├── / (Homepage)
├── /features
│   ├── /ai-capture
│   ├── /moving
│   ├── /storage
│   ├── /insurance
│   └── /hardware
├── /pricing
├── /about
├── /download
│   ├── /ios
│   └── /android
├── /support
│   ├── /help (Knowledge base)
│   ├── /contact
│   └── /faq
├── /blog (Future)
├── /privacy
├── /terms
├── /security
└── /api-docs (For developers)
```

### MVP Navigation Structure

**Primary Nav** (Simple for MVP):
- Pricing
- Sign In (right-aligned, links to app)
- **Get Started Free** (CTA button, right-aligned, links to app)

**Footer** (MVP):
- Privacy | Terms
- © 2026 Possessions.app

### Full Navigation Structure (Post-MVP)

**Primary Nav** (Always visible):
- Features (dropdown with sub-items)
- Pricing
- Download
- Support (dropdown)
- Sign In (right-aligned)
- **Get Started Free** (CTA button, right-aligned)

**Footer**:
- Product: Features, Pricing, Download, What's New
- Support: Help Center, Contact, FAQ, Status
- Company: About, Blog, Careers, Press
- Legal: Privacy, Terms, Security

---

## 11. MVP Page Specifications

> **Note**: This section covers MVP v0 pages only. Post-MVP page specs are in [Appendix E](#appendix-e-post-mvp-page-specifications).

### Homepage (`/`)

**Purpose**: Convert visitors to sign-ups in <60 seconds

**Structure**:

1. **Hero Section** (Above the fold)
   - Headline: "Know what you own. Know where it is."
   - Subhead: "Snap a photo. AI fills the details. Find anything in seconds."
   - CTA: "Get Started Free" + "Watch Demo"
   - Visual: Demo video (see Section 7 for production spec)

2. **Problem/Solution**
   - "Spreadsheets fail. Note apps fail. We don't."
   - Three pain points with solutions

3. **How It Works**
   - Step 1: Snap a photo
   - Step 2: AI fills the details
   - Step 3: Find anything in seconds

4. **Pricing Preview**
   - "One price. Yours forever."
   - Quick tier comparison
   - Link to /pricing

5. **Final CTA**
   - "Get Started Free — No credit card required"

---

### Pricing Page (`/pricing`)

**Purpose**: Clear comparison, drive conversion

**Structure**:
1. Headline: "One price. Yours forever."
2. Comparison callout: "Sortly charges $74/month. We charge $49.99 once."
3. Tier cards (Free → Personal → Premium → Family)
4. Feature comparison table
5. FAQ (3-4 common pricing questions)

---

### Privacy Policy (`/privacy`)

**Purpose**: Required legal page, builds trust

**Key Points**:
- You own your data
- We don't sell data
- Export anytime
- Delete account = data deleted
- GDPR compliance statement

---

### Terms of Service (`/terms`)

**Purpose**: Required legal page

**Key Points**:
- Standard SaaS terms
- Clear limitation of liability
- Data processing agreement reference
- Governing law

---

## 12. Visual Design & Mobile UX

### Brand Colors

| Color | Use | Hex |
|-------|-----|-----|
| Primary (Warm Amber) | CTAs, accents, brand identity | #b86b3a |
| Background | Page backgrounds | #ffffff / #1a1a1a |
| Foreground | Text | Theme-dependent |
| Muted | Secondary text, borders | Theme-dependent |

### Typography

| Element | Font | Weight |
|---------|------|--------|
| Display/Headlines | DM Serif Display | 400 |
| Body/UI | Geist Sans | 400-600 |
| Code/Mono | Geist Mono | 400 |

### Visual Style

- **Clean and calm** — Generous whitespace, reduce visual noise
- **Photo-forward** — Real inventory photos, not stock imagery
- **Mobile-first** — Design for phone screens first
- **Warm and approachable** — Not corporate or cold

### Mobile UX Requirements

| Requirement | Specification |
|-------------|---------------|
| **Touch targets** | Minimum 44×44px for all interactive elements |
| **CTA visibility** | Primary CTA visible without scrolling on 375px viewport |
| **Video behavior** | Autoplay muted, tap to unmute, visible controls |
| **Navigation** | Hamburger menu on mobile, sticky header |
| **Form inputs** | Full-width on mobile, proper input types (email, tel) |
| **Scroll depth** | Key content in first 2 screen-heights |
| **Loading states** | Skeleton loaders, not spinners |

### Breakpoints

| Breakpoint | Width | Layout |
|------------|-------|--------|
| Mobile | < 640px | Single column, stacked |
| Tablet | 640-1024px | 2 columns where appropriate |
| Desktop | > 1024px | Full layout, max-width container |

### Iconography

- Lucide React icons (consistent with app)
- Simple line style
- 24px default, 20px for inline

---

## 13. Technical Requirements

### Platform (Static Site)

See [Section 7: Technical Architecture](#7-technical-architecture) for full context.

**Summary**:
- **Repository**: Separate from main app (`possessions-website`)
- **Framework**: Astro (recommended) or static HTML
- **Hosting**: GCP Cloud Storage + Cloud CDN (primary) or GitHub Pages (backup)
- **Build**: Static site generation — no server-side rendering

### MVP Page Scope

For initial launch, focus on these pages only:

| Page | Priority | Content |
|------|----------|---------|
| **Homepage** | P0 | Hero, AI demo, value prop, CTA |
| **/pricing** | P0 | Tier comparison, "pay once" messaging |
| **/privacy** | P0 | Required legal page |
| **/terms** | P0 | Required legal page |
| **/download** | P1 | App store links (can be section on homepage initially) |

**Deferred to post-MVP**:
- /features/* sub-pages
- /about
- /support, /faq, /help
- /blog
- /api-docs

### AI Demo Requirements

The homepage must demonstrate AI-powered capture:

**MVP Approach** (Pre-recorded):
- High-quality screen recording or animated sequence
- Shows: photo capture → AI processing → item details populated
- Duration: 10-15 seconds
- Format: WebM/MP4 with GIF fallback
- Autoplay on scroll (muted), with play/pause controls

**Future Enhancement** (Interactive):
- Embedded demo component
- User uploads/takes photo
- Calls demo API endpoint (rate-limited, no auth)
- Shows real AI response
- Clear "Try the full app" CTA

### Performance Targets

Static hosting should easily exceed these:

| Metric | Target |
|--------|--------|
| First Contentful Paint | < 1.0s |
| Largest Contentful Paint | < 1.5s |
| Time to Interactive | < 2.0s |
| Cumulative Layout Shift | < 0.1 |
| PageSpeed Score | > 95 |

### SEO Requirements

- Proper meta tags on all pages
- Structured data (Organization, Product, FAQ)
- XML sitemap
- robots.txt
- Open Graph / Twitter cards
- Alt text on all images

### Analytics

- **PostHog** (see Section 8 for full spec)
- Conversion tracking (CTA clicks, sign-up redirects)
- Basic funnel: Homepage → Pricing → App signup

### GDPR & Cookie Consent

| Requirement | Implementation |
|-------------|----------------|
| Cookie banner | Show on first visit, remember preference |
| Essential only | Analytics requires opt-in for EU visitors |
| Privacy link | Always visible in banner |
| Preference storage | LocalStorage, expires 1 year |
| No tracking before consent | PostHog initialized only after opt-in |

**MVP approach**: Simple accept/reject banner. No granular preferences until Phase 2.

### Accessibility

- WCAG 2.1 AA compliance
- Screen reader compatible
- Keyboard navigable
- Sufficient color contrast
- Reduced motion support for animations

### Integration with App

| Touchpoint | Implementation |
|------------|----------------|
| "Get Started" CTA | Links to `app.possessions.app/auth/signup` |
| "Sign In" link | Links to `app.possessions.app/auth/signin` |
| App Store links | Direct to iOS App Store / Google Play |
| Demo → Full app | Deep link with UTM tracking |

---

## 14. Success Metrics

### Primary KPIs

| Metric | Target | Stretch | Measurement |
|--------|--------|---------|-------------|
| Visitor → Sign-up conversion | 2% | 5% | PostHog funnel |
| Demo video completion | 50% | 70% | PostHog event |
| Bounce rate | < 60% | < 40% | PostHog |
| Mobile conversion | 1.5% | 3% | PostHog (mobile segment) |

> **Note**: Industry average for SaaS landing pages is 2-3%. Target 2% initially, optimize toward 5%.

### Secondary KPIs (MVP v1+)

| Metric | Target |
|--------|--------|
| Average session duration | > 45 seconds |
| Pricing page visits | > 30% of homepage visitors |
| CTA click rate | > 8% |

### Qualitative Goals

- Value prop understood within 10 seconds
- No confusion about pricing
- Demo video clearly shows AI capability

---

## Appendix A: Competitor Messaging Analysis

### Sortly

**Headline**: "The easiest way to organize, track, and manage your stuff"
**Weakness**: Generic, doesn't highlight specific value
**Opportunity**: Be more specific about AI and one-time pricing

### Encircle

**Headline**: "Home inventory made simple"
**Weakness**: Insurance-focused, enterprise feel
**Opportunity**: Consumer-friendly, daily use positioning

### Generic Apps

**Weakness**: "Home inventory" is boring, sounds like chores
**Opportunity**: Position around outcomes (finding things, moving confidently)

---

## Appendix B: SEO Keyword Targets

### Primary Keywords

- personal inventory app
- home inventory software
- AI inventory management
- moving box tracker
- storage unit inventory

### Long-tail Keywords

- "how to inventory my house for insurance"
- "track what's in moving boxes"
- "app to find things in storage"
- "best home inventory app [year]"
- "inventory app with QR codes"

### Content Opportunities

- Moving guides
- Insurance preparation checklists
- Storage organization tips
- Estate planning for possessions

---

## Appendix C: Launch Checklist

### Repository Setup

- [ ] Create `possessions-website` repository
- [ ] Initialize Astro (or chosen framework)
- [ ] Configure GitHub Actions for build
- [ ] Set up GCP Cloud Storage bucket
- [ ] Configure Cloud CDN
- [ ] Set up staging environment

### Legal Review Gate

- [ ] Privacy policy reviewed by legal counsel (or template service)
- [ ] Terms of service reviewed by legal counsel (or template service)
- [ ] GDPR compliance verified for EU visitors
- [ ] Cookie consent implementation reviewed
- [ ] Data processing documentation in place

### Pre-Launch (MVP)

- [ ] Homepage with AI demo video
- [ ] Pricing page
- [ ] Privacy policy page (legal-approved)
- [ ] Terms of service page (legal-approved)
- [ ] Cookie consent banner functional
- [ ] All copy finalized (use Section 1 approved messaging)
- [ ] SEO meta tags in place
- [ ] PostHog analytics installed
- [ ] Mobile testing complete (iOS Safari, Android Chrome)
- [ ] Cross-browser testing (Chrome, Safari, Firefox, Edge)
- [ ] Performance audit (PageSpeed > 95)
- [ ] Accessibility audit (WCAG 2.1 AA)

### Launch

- [ ] DNS configured (`possessions.app` → Cloud Storage/CDN)
- [ ] SSL certificate active (managed by GCP or Let's Encrypt)
- [ ] App subdomain configured (`app.possessions.app` → Cloud Run)
- [ ] Analytics verified (test events firing)
- [ ] All CTAs linking to correct app URLs
- [ ] 404 page configured

### Post-Launch

- [ ] Monitor conversion rates (homepage → app signup)
- [ ] Collect user feedback
- [ ] A/B test headlines (if traffic supports)
- [ ] Plan Phase 2 pages (/features, /about, /support)

---

## Appendix D: Technical Setup Guide

### GCP Cloud Storage Hosting

```bash
# Create bucket for static hosting
gcloud storage buckets create gs://possessions-website \
  --location=us-central1 \
  --uniform-bucket-level-access

# Enable website hosting
gcloud storage buckets update gs://possessions-website \
  --web-main-page-suffix=index.html \
  --web-not-found-page=404.html

# Make bucket public
gcloud storage buckets add-iam-policy-binding gs://possessions-website \
  --member=allUsers \
  --role=roles/storage.objectViewer
```

### GitHub Actions Deployment

```yaml
# .github/workflows/deploy.yml
name: Deploy to GCP
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
      - run: npm ci
      - run: npm run build
      - uses: google-github-actions/auth@v2
        with:
          credentials_json: ${{ secrets.GCP_SA_KEY }}
      - uses: google-github-actions/upload-cloud-storage@v2
        with:
          path: dist
          destination: possessions-website
          parent: false
```

### Alternative: GitHub Pages

```yaml
# .github/workflows/deploy-gh-pages.yml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    permissions:
      pages: write
      id-token: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
      - run: npm ci && npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - uses: actions/deploy-pages@v4
```

---

## Appendix E: Post-MVP Page Specifications

These pages are deferred to Phase 2 (Month 2+). Specs provided for planning purposes.

### /features (Main features page)

**Purpose**: Deep dive for evaluating visitors

**Structure**:
- Hero: "Everything you need to track everything you own"
- Feature grid with expandable sections
- Links to individual feature pages

---

### /features/ai-capture

**Purpose**: Showcase the AI advantage

**Key Points**:
- Photo recognition accuracy
- Batch mode efficiency
- Voice entry, barcode scanning
- "10 seconds per item" benchmark

---

### /features/moving

**Purpose**: Capture the moving audience

**Key Points**:
- Packing workflow with checklists
- Container tracking (QR codes)
- "Essentials Box" feature
- Post-move reconciliation

---

### /features/storage

**Purpose**: Capture the storage audience

**Key Points**:
- Unit structure (zones, shelves)
- Deposit/retrieve workflows
- "68% forget contents after 3 months"

---

### /features/insurance

**Purpose**: High-value documentation use case

**Key Points**:
- One-click PDF reports
- Photos, values, serial numbers
- Coverage gap detection

---

### /features/hardware

**Purpose**: Showcase physical-digital integration

**Key Points**:
- QR code labels, NFC tags
- Bluetooth trackers (AirTag, Tile)
- Label printers, offline mode

---

### /download

**Purpose**: App store links and platform guidance

**Structure**:
- Platform options (iOS, Android, Web)
- App store badges
- PWA installation instructions

---

### /about

**Purpose**: Build trust, tell the story

**Key Messages**:
- Mission: "Your stuff shouldn't stress you out"
- Solo founder, AI-assisted development
- Not a VC-funded growth machine
- Designed for decade-long relationships

---

### /support

**Purpose**: Help existing users

**Structure**:
- Knowledge base search
- Popular articles
- Contact options

---

### /support/faq

**Purpose**: Pre-answer common questions

**Categories**:
- Getting Started
- Features & How-To
- Pricing & Billing
- Privacy & Security

---

### /security

**Purpose**: Technical trust for power users

**Key Points**:
- Encryption (at rest and in transit)
- Authentication methods
- Infrastructure and compliance

---

*Document maintained by: Product Team*
*Last updated: 2026-01-24*
