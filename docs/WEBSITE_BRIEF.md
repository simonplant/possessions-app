# Possessions.app — Website Design & Briefing Document

**Version**: 1.2
**Created**: 2026-01-24
**Updated**: 2026-01-24
**Purpose**: Design and content brief for the public marketing website

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Technical Architecture Decision](#2-technical-architecture-decision)
3. [Visitor Intelligence & Analytics](#3-visitor-intelligence--analytics)
4. [Strategic Positioning](#4-strategic-positioning)
5. [Target Audiences](#5-target-audiences)
6. [Value Propositions](#6-value-propositions)
7. [Feature Highlights](#7-feature-highlights)
8. [Competitive Differentiation](#8-competitive-differentiation)
9. [Pricing Strategy](#9-pricing-strategy)
10. [Website Architecture](#10-website-architecture)
11. [Page-by-Page Specifications](#11-page-by-page-specifications)
12. [Messaging & Copy Guidelines](#12-messaging--copy-guidelines)
13. [Visual Design Direction](#13-visual-design-direction)
14. [Trust & Credibility Elements](#14-trust--credibility-elements)
15. [Technical Requirements](#15-technical-requirements)
16. [Success Metrics](#16-success-metrics)

---

## 1. Executive Summary

### What We're Building

A public-facing marketing website for Possessions.app — an AI-powered personal inventory management application that helps people track their belongings across locations, moves, and life transitions.

### MVP Scope: Static Website with AI Demo

For this initial launch, we're building a **static marketing website** focused on:

1. **Demonstrating AI-driven value** — Interactive demo of core AI capture flow
2. **Communicating the value proposition** — Clear, compelling messaging
3. **Driving sign-ups** — Funnel visitors to the app (hosted separately on GCP)
4. **Minimal infrastructure** — Static hosting for speed and reliability

This is **not** a full-featured marketing site with blog, knowledge base, etc. Those come later.

### Primary Goals

1. **Demo the AI magic** — Show photo → AI recognition → saved item in <10 seconds
2. **Communicate value quickly** — "Aha" moment within 10 seconds
3. **Convert visitors to sign-ups** — Drive free tier registrations
4. **Differentiate from competitors** — AI-first, one-time pricing, hardware integration
5. **Build trust** — Privacy-first messaging, data portability, no lock-in

### The One-Sentence Pitch

> **Snap a photo. AI does the rest. Know where everything is.**

---

## 2. Technical Architecture Decision

### Context

The Possessions.app application is hosted on **Google Cloud Platform (GCP)**. Digital Ocean was evaluated but proved too flaky and slow for production use.

### Decision: Separate Website Repository

The marketing website will be developed in a **separate repository** from the main application codebase.

**Rationale**:
- **Independent deployment** — Website changes don't require app deployment
- **Different tech requirements** — Static site vs full-stack Next.js app
- **Simpler CI/CD** — Lightweight pipeline for static assets
- **Team separation** — Marketing/design can iterate without touching app code
- **Performance** — Static hosting is faster and cheaper than SSR

### Hosting Options

| Option | Pros | Cons | Recommendation |
|--------|------|------|----------------|
| **GCP Cloud Storage + CDN** | Same platform as app, integrated billing, Cloud CDN | Slightly more setup | **Primary choice** |
| **GitHub Pages** | Free, simple, automatic from repo | Limited customization, no server-side anything | Backup option |
| **Firebase Hosting** | Part of GCP, easy SSL, good CDN | Another service to manage | Alternative |

**Recommended**: GCP Cloud Storage with Cloud CDN for consistency with app infrastructure.

### Repository Structure

```
possessions-website/           # NEW REPO
├── src/
│   ├── pages/                 # Static pages (HTML or Astro/11ty)
│   ├── components/            # Reusable UI components
│   ├── assets/                # Images, icons, fonts
│   └── demos/                 # Interactive AI demo components
├── public/                    # Static assets
├── scripts/                   # Build scripts
└── README.md
```

### Tech Stack Options for Static Site

| Option | Description | Recommendation |
|--------|-------------|----------------|
| **Astro** | Modern static site generator, partial hydration | **Recommended** — best for static + interactive islands |
| **Next.js Static Export** | Familiar stack, but heavier | Good if sharing components with app |
| **11ty (Eleventy)** | Simple, fast, flexible | Good for pure content sites |
| **Plain HTML/CSS/JS** | Maximum simplicity | Fine for MVP if time-constrained |

**Recommended**: Astro for clean static output with interactive demo components where needed.

### AI Demo Integration

The website needs to showcase AI capabilities without running a full backend:

| Approach | Description | Pros | Cons |
|----------|-------------|------|------|
| **Pre-recorded demo video** | Animated GIF or video of capture flow | Simple, no API needed | Not interactive |
| **Interactive sandbox** | Client-side demo with mock responses | Engaging, "try it" feel | Requires demo mode API |
| **Live API call** | Actually call Claude Vision | Real magic | Costs money, rate limits, auth complexity |

**Recommended for MVP**: Pre-recorded demo video/animation + "Try Free" CTA to app.

**Future enhancement**: Interactive sandbox with demo mode API endpoint.

### Domain & Routing

| URL | Destination |
|-----|-------------|
| `possessions.app` | Marketing website (static) |
| `app.possessions.app` | Main application (GCP Cloud Run) |
| `api.possessions.app` | API (GCP Cloud Run) |

### Deployment Pipeline

```
GitHub (website repo)
    ↓ (push to main)
GitHub Actions
    ↓ (build static site)
GCP Cloud Storage
    ↓ (CDN invalidation)
Cloud CDN → Users
```

---

## 3. Visitor Intelligence & Analytics

### Decision: Build Our Own Stack (Not HubSpot)

**The Question**: Should we use HubSpot or similar marketing automation platform?

**The Answer**: No. Build a composable stack using PostHog + free tools.

### Cost Comparison

| Approach | Year 1 | Year 2 | 2-Year Total |
|----------|--------|--------|--------------|
| HubSpot Professional | $10,680 | $10,680 | **$21,360** |
| DIY Stack (PostHog + free tools) | $0-240 | $240-600 | **$240-840** |
| **Savings** | | | **$20,500+** |

HubSpot's useful features (visitor profiling, lead scoring, behavioral tracking) require Professional tier at $890/month. That's $10,680/year — overkill for our stage.

### Recommended Stack

| Capability | Tool | Cost | Why |
|------------|------|------|-----|
| **Analytics** | PostHog | $0 | 1M events/mo free, self-hostable |
| **Session Recording** | PostHog | Included | Watch real visitor behavior |
| **A/B Testing** | PostHog | Included | Test headlines, CTAs, layouts |
| **Feature Flags** | PostHog | Included | Personalize by behavior |
| **Funnels** | PostHog | Included | Track conversion paths |
| **Live Chat** | Crisp | $0 | 2 seats free, chatbot included |
| **Email** | Resend | $0 | 3K emails/mo free |
| **Forms** | Native | $0 | Built into static site |
| **CRM** | Notion/Airtable | $0-10 | Simple lead tracking |

**Total: $0-20/month**

### Why PostHog is the Centerpiece

PostHog provides 80% of HubSpot Professional's value:

| HubSpot Feature ($890/mo) | PostHog Equivalent ($0) |
|---------------------------|-------------------------|
| Contact tracking | User identification |
| Behavioral analytics | Event tracking + funnels |
| Lead scoring | Custom properties + cohorts |
| A/B testing | Experiments + feature flags |
| Attribution | UTM tracking + sessions |
| Session replay | Session recordings |

### Visitor Intent Scoring Model

Build a simple client-side scoring system:

**Intent Signals & Weights**:

| Signal | Points | Rationale |
|--------|--------|-----------|
| Viewed pricing page | +20 | High purchase intent |
| Watched demo video | +25 | Engaged with value prop |
| Clicked "Get Started" | +50 | Conversion intent |
| Scrolled past 50% | +5 | Content engagement |
| Time on site (per minute) | +1 (max 10) | Sustained interest |
| Return visitor | +15 | Remembered us |
| Multiple page views | +10 | Exploring |
| Opened chat | +15 | Seeking help/info |

**Lead Scoring Tiers**:

| Score | Intent Level | Behavior | Automated Response |
|-------|--------------|----------|-------------------|
| 0-20 | **Browsing** | Landed, looked around | Standard experience |
| 21-50 | **Interested** | Engaged with content | Soft email capture prompt |
| 51-80 | **Evaluating** | Viewed pricing, watched demo | Show social proof, case studies |
| 81+ | **Ready** | Clicked CTA, return visit | Direct conversion CTA, chat prompt |

### Personalization with Feature Flags

Use PostHog feature flags to adapt the experience:

```javascript
// Personalize CTA based on intent score
if (intentScore > 50) {
  // High intent: direct CTA
  showCTA("Start Free — No Credit Card Required");
  showElement("social-proof-banner");
} else {
  // Lower intent: softer approach
  showCTA("See How It Works");
  showElement("demo-video");
}

// Return visitor recognition
if (posthog.isFeatureEnabled('return-visitor')) {
  showMessage("Welcome back! Ready to get started?");
}
```

### Event Tracking Plan

**Page Events** (automatic):
- `$pageview` — Every page load
- `$pageleave` — Time on page

**Custom Events** (implement these):

| Event | Trigger | Properties |
|-------|---------|------------|
| `demo_video_started` | Video play clicked | `video_id`, `page` |
| `demo_video_completed` | Video finished | `video_id`, `watch_time` |
| `pricing_viewed` | Pricing section in viewport | `scroll_depth` |
| `cta_clicked` | Any CTA button | `cta_text`, `cta_location`, `intent_score` |
| `chat_opened` | Crisp chat opened | `page`, `intent_score` |
| `email_captured` | Form submitted | `source`, `intent_score` |
| `signup_started` | Redirected to app signup | `intent_score`, `session_pages` |

### Funnel Definition

**Primary Conversion Funnel**:
```
Homepage Visit
    ↓ (target: 60% continue)
Engaged (scroll >50% OR watch demo OR view pricing)
    ↓ (target: 40% of engaged)
CTA Clicked
    ↓ (target: 70% complete signup)
App Signup Started
    ↓ (measured in app)
First Item Created
```

### Implementation Phases

**Phase 1: MVP Launch**
- [ ] PostHog snippet installed
- [ ] Basic page view tracking
- [ ] UTM parameter capture
- [ ] Simple contact form → Notion
- [ ] Funnel: homepage → pricing → signup click

**Phase 2: Intelligence (Week 2-4)**
- [ ] Custom event tracking (demo video, CTA clicks)
- [ ] Intent scoring implementation
- [ ] Session recording review workflow
- [ ] A/B test: headline variations
- [ ] Crisp chat integration

**Phase 3: Optimization (Month 2+)**
- [ ] Feature flag personalization
- [ ] Email capture for high-intent visitors
- [ ] Behavioral cohorts
- [ ] Automated Slack alerts for high-intent visitors
- [ ] Weekly analytics review ritual

### Dashboard & Reporting

**Weekly Metrics to Track**:

| Metric | Target | Tool |
|--------|--------|------|
| Unique visitors | Growth trend | PostHog |
| Avg session duration | >2 min | PostHog |
| Pricing page views | >30% of visitors | PostHog |
| Demo video completion | >50% of starts | PostHog |
| CTA click rate | >5% | PostHog |
| Signup conversion | >3% of visitors | PostHog + App |
| High-intent visitors (score 50+) | Track trend | PostHog |

### When to Upgrade to HubSpot

Graduate to paid tools **only when**:
- ARR exceeds $100K
- You hire a dedicated marketing person
- DIY stack becomes a productivity bottleneck
- You need B2B features (company identification, sales handoff)

**Until then**: PostHog + free tools gives you enterprise-grade intelligence at indie-hacker prices.

---

## 4. Strategic Positioning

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

## 5. Target Audiences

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

## 6. Value Propositions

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

## 7. Feature Highlights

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

## 8. Competitive Differentiation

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

## 11. Page-by-Page Specifications

### Homepage

**Purpose**: Convert visitors to sign-ups in <60 seconds

**Structure**:

1. **Hero Section** (Above the fold)
   - Headline: "Know what you own. Know where it is."
   - Subhead: "AI-powered inventory that actually works. Snap a photo, AI fills the details, find anything in seconds."
   - CTA: "Get Started Free" + "Watch Demo"
   - Visual: Animated demo of photo → AI recognition → saved item

2. **Problem/Solution**
   - "Spreadsheets fail. Note apps fail. We don't."
   - Three pain points with solutions

3. **How It Works**
   - Step 1: Snap a photo (or batch scan)
   - Step 2: AI identifies and fills details
   - Step 3: Search naturally, find instantly

4. **Key Features** (3-4 cards)
   - AI Capture
   - Moving Workflow
   - Hardware Integration
   - Insurance Documentation

5. **Social Proof** (When available)
   - User testimonials
   - Usage stats ("10,000+ items tracked")
   - Press mentions

6. **Pricing Preview**
   - "One price. Yours forever."
   - Quick tier comparison
   - Link to full pricing page

7. **Final CTA**
   - "Ready to take control of your stuff?"
   - "Get Started Free — No credit card required"

---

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
- Voice entry
- Barcode scanning
- "10 seconds per item" benchmark

**Visuals**:
- Video demo of capture flow
- Before/after (manual entry vs AI)
- Accuracy metrics

---

### /features/moving

**Purpose**: Capture the moving audience

**Key Points**:
- Packing workflow with checklists
- Container tracking (QR codes)
- "Essentials Box" feature
- Loading/unloading verification
- Post-move reconciliation

**Visuals**:
- Moving workflow diagram
- Progress tracker screenshot
- "Move with confidence" messaging

---

### /features/storage

**Purpose**: Capture the storage audience

**Key Points**:
- Unit structure (zones, shelves)
- Deposit/retrieve workflows
- Verification prompts
- "68% forget contents after 3 months"

**Visuals**:
- Storage unit visualization
- Search → find → retrieve flow

---

### /features/insurance

**Purpose**: High-value documentation use case

**Key Points**:
- One-click PDF reports
- Photos, values, serial numbers
- Coverage gap detection
- "Be prepared before you need to be"

**Visuals**:
- Sample report preview
- Claim packet example

---

### /features/hardware

**Purpose**: Showcase physical-digital integration

**Key Points**:
- QR code labels (print and scan)
- NFC tag support (tap to identify)
- Bluetooth trackers (AirTag, Tile)
- Label printers (Brother, DYMO)
- Offline mode

**Visuals**:
- Hardware ecosystem diagram
- Scanning demo video

---

### /pricing

**Purpose**: Clear comparison, drive conversion

**Structure**:
1. Headline: "One price. Yours forever."
2. Comparison callout vs subscription competitors
3. Tier cards (Free → Personal → Premium → Family)
4. Feature comparison table
5. FAQ about pricing
6. Money-back guarantee (if applicable)

**Key Messages**:
- No monthly fees
- No feature gating (just quantity limits on Free)
- Upgrade when you need it

---

### /download

**Purpose**: App store links and platform guidance

**Structure**:
1. Platform options (iOS, Android, Web)
2. App store badges
3. System requirements
4. PWA installation instructions
5. "Works everywhere" messaging

---

### /about

**Purpose**: Build trust, tell the story

**Structure**:
1. Mission: "We believe your stuff shouldn't stress you out"
2. Origin story (solo founder, AI-assisted development)
3. Values: Privacy, simplicity, longevity
4. "Built to last generations"

**Key Messages**:
- Not a VC-funded growth machine
- Designed for decade-long relationships
- Your data stays yours

---

### /support

**Purpose**: Help existing users, reduce support burden

**Structure**:
1. Search box (knowledge base)
2. Popular articles
3. Category navigation
4. Contact options (email, form)
5. System status link

---

### /support/faq

**Purpose**: Pre-answer common questions

**Categories**:
- Getting Started
- Features & How-To
- Pricing & Billing
- Privacy & Security
- Technical/Troubleshooting

**Sample FAQs**:
- "How accurate is the AI recognition?"
- "Does it work offline?"
- "How do I export my data?"
- "What happens if I cancel?"
- "Is my data private?"

---

### /privacy

**Purpose**: Clear, trustworthy privacy communication

**Key Points**:
- You own your data
- We don't sell data
- Export anytime
- Delete account = data deleted
- Location data: real-time only, not stored

---

### /security

**Purpose**: Technical trust for power users

**Key Points**:
- Encryption (at rest and in transit)
- Authentication (biometric, 2FA future)
- Infrastructure (where data is hosted)
- Compliance (GDPR if applicable)

---

## 12. Messaging & Copy Guidelines

### Voice & Tone

| Attribute | Description |
|-----------|-------------|
| **Clear** | No jargon, no buzzwords, plain language |
| **Confident** | We solve a real problem well |
| **Calm** | Reduce anxiety, don't create it |
| **Helpful** | User-focused, not feature-focused |
| **Honest** | No false promises, realistic expectations |

### Do's and Don'ts

**Do**:
- Focus on outcomes ("Find anything in seconds")
- Use specific numbers ("10 seconds per item")
- Acknowledge the problem directly
- Show, don't just tell

**Don't**:
- Use "revolutionary," "game-changing," etc.
- Overpromise AI capabilities
- Hide limitations
- Use enterprise-speak

### Key Phrases to Use

- "Know what you own. Know where it is."
- "All your stuff, managed — without the chaos."
- "AI does the tedious work; you make fast decisions."
- "Pay once, own forever."
- "Your data stays yours."
- "Works when WiFi doesn't."
- "Move with confidence, not chaos."
- "Be prepared before you need to be."

### Key Phrases to Avoid

- "Revolutionary"
- "Game-changing"
- "World's best"
- "Cutting-edge"
- "Seamless" (overused)
- "Leverage" (corporate)

---

## 13. Visual Design Direction

### Brand Colors

| Color | Use | Hex (Current) |
|-------|-----|---------------|
| Primary (Warm Amber) | CTAs, accents, brand identity | #b86b3a |
| Background | Page backgrounds | #ffffff / #1a1a1a |
| Foreground | Text | Context-dependent |
| Muted | Secondary text, borders | Context-dependent |

### Typography

| Element | Font | Weight |
|---------|------|--------|
| Display/Headlines | DM Serif Display | 400 |
| Body/UI | Geist Sans | 400-600 |
| Code/Mono | Geist Mono | 400 |

### Visual Style

- **Clean and calm** — Reduce visual noise, generous whitespace
- **Photo-forward** — Show real inventory photos, not stock imagery
- **Mobile-first** — Design for phone screens first
- **Illustration style** — Simple, warm, approachable (not corporate/cold)

### Photography Direction

- Real items, not stock photos
- Authentic home environments
- Moving scenes (boxes, labels)
- Happy resolution (organized, found items)

### Iconography

- Lucide React icons (consistent with app)
- Simple line style
- Consistent sizing

---

## 14. Trust & Credibility Elements

### Social Proof (Build Over Time)

- User testimonials
- Usage statistics ("X items tracked")
- Time saved metrics
- App store ratings

### Trust Badges

- "No credit card required for free tier"
- "Export your data anytime"
- "One-time payment — no subscription"
- "Works offline"
- "Privacy-first"

### Guarantees

- "Your data stays yours"
- "Export anytime, no lock-in"
- Money-back guarantee (consider offering)

### Transparency Elements

- Clear pricing (no hidden fees)
- Feature comparison honesty
- Limitations acknowledged
- Privacy policy in plain language

### Security Indicators

- HTTPS everywhere
- Data encryption messaging
- Biometric authentication support

---

## 15. Technical Requirements

### Platform (Static Site)

See [Section 2: Technical Architecture Decision](#2-technical-architecture-decision) for full context.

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

- Google Analytics 4 or Plausible (privacy-friendly)
- Conversion tracking (CTA clicks, sign-up redirects)
- Basic funnel: Homepage → Pricing → App signup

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

## 16. Success Metrics

### Primary KPIs

| Metric | Target | Measurement |
|--------|--------|-------------|
| Visitor → Sign-up conversion | > 5% | Analytics |
| Free → Paid conversion | > 10% | Product analytics |
| Time to first sign-up | < 60 seconds | Session recording |
| Bounce rate | < 40% | Analytics |

### Secondary KPIs

| Metric | Target |
|--------|--------|
| Average session duration | > 2 minutes |
| Pages per session | > 2 |
| Download page visits | > 20% of visitors |
| Support article helpfulness | > 80% positive |

### Qualitative Goals

- "Aha moment" within 10 seconds of landing
- Clear understanding of value prop
- No confusion about pricing
- Trust established before sign-up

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

### Pre-Launch (MVP)

- [ ] Homepage with AI demo video/animation
- [ ] Pricing page
- [ ] Privacy policy page
- [ ] Terms of service page
- [ ] All copy reviewed and finalized
- [ ] SEO meta tags in place
- [ ] Analytics installed (GA4 or Plausible)
- [ ] Mobile testing complete (iOS Safari, Chrome)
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

*Document maintained by: Product Team*
*Last updated: 2026-01-24*
