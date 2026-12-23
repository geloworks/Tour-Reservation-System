# DESIGN.md — Tour & Travel Reservation System

## 1. Visual Direction
* **Aesthetic:** Warm editorial travel journal meets utilitarian booking platform. Inspired by boutique hospitality sites and modern flight/stay search engines—clean, structured, and high-trust.
* **Dial:** ENERGY 2 / RHYTHM 2 / MOTION 1. Editorial typography adds character, while booking controls remain compact and predictable.
* **Density:** Balanced. Let destination photography breathe in hero and gallery sections, while keeping search bars, itinerary timelines, date pickers, and checkout summaries compact and scannable.
* **Alignment:** Left-aligned by default for destination titles, itinerary details, policies, and pricing breakdowns.

## 2. Color Palette (CSS Variables)
Strictly use this warm, sunlit-paper and deep-ocean palette. **Ban** generic purple/blue SaaS gradients, neon accents, and dark-mode-only travel tropes.

* **Background (`--bg-base`):** `#FAF8F5` *(Warm alabaster / sunlit paper)*
* **Surface / Cards (`--bg-surface`):** `#FFFFFF` *(Crisp white for booking widgets and cards)*
* **Secondary Surface (`--bg-subtle`):** `#F2EFE9` *(Warm sand for itinerary blocks, tags, and filter pills)*
* **Border (`--border-subtle`):** `#E2DDD5` *(Soft stone `1px` dividers)*
* **Text Primary (`--text-primary`):** `#182226` *(Deep charcoal-slate)*
* **Text Muted (`--text-muted`):** `#5C666A` *(Muted slate for subtitles, durations, and metadata)*
* **Primary Accent (`--accent-primary`):** `#0F5C5C` *(Deep coastal teal — primary CTAs, active dates, selected tabs)*
* **Secondary Accent (`--accent-warm`):** `#C85A32` *(Terracotta — limited-slot badges, price alerts, highlights)*
* **Semantic Status:**
  * Confirmed / Available: `#1E6B4B`
  * Pending / Limited: `#B45309`
  * Cancelled / Sold Out: `#B91C1C`

## 3. Typography
* **Display & Destination Headings:** `Fraunces` or `Playfair Display` (editorial serif) — weight `600`, tight letter-spacing (`-0.02em`), line-height `1.15`. Gives destinations an authentic publication feel.
* **UI, Body & Controls:** `Plus Jakarta Sans` or `Inter` — weight `400`/`500`, size `15px`, line-height `1.55`.
* **Prices, Dates, Durations & Booking Codes:** `JetBrains Mono` or `tabular-nums` on UI sans — ensures alignment in price breakdowns, departure times, and guest counts.

## 4. Layout & Travel-Specific Components
* **Tour Cards:** Photo-first (`4:3` or `16:10` aspect ratio) with a `1px solid var(--border-subtle)` frame, `10px` border-radius, subtle zoom on hover, duration/location eyebrow tag, clear price-per-person (`tabular-nums`), and **no** floating glassmorphism overlays over images.
* **Search & Filter Bar:** Single-row horizontal bar on desktop (Destination, Date Range, Guests, Search CTA) with crisp vertical `1px` dividers—stacks cleanly on mobile.
* **Booking & Checkout Widget:** Sticky right-hand summary card on tour detail pages showing itemized base price, taxes/fees, selected date, guest count, cancellation policy summary, and primary CTA.
* **Itinerary Layout:** Vertical timeline with day markers (`Day 01`, `Day 02`), clear departure/arrival times, and concise activity descriptions—never generic 3-column icon grids.
* **Borders over shadows:** Use `1px solid var(--border-subtle)` for structure. Reserve soft shadows (`0 4px 16px rgba(24, 34, 38, 0.06)`) strictly for dropdown date pickers and sticky booking cards.

## 5. Copy & Content Rules
* **Specific & practical:** Lead with concrete travel details (e.g., *"3 Days / 2 Nights · Departs 07:00 AM · Free cancellation up to 48h prior"*).
* **Ban travel & AI clichés:** Never use *"Unforgettable journey," "Hidden gem," "Wanderlust," "Seamless booking," "Elevate your travel,"* or *"Curated experiences."*
* **No fake social proof:** Do not generate placeholder reviews like *"Sarah M. — Best trip ever! 5/5"* or fake counters like *"50,000+ happy travelers."* Use realistic sample tour metadata (e.g., max group size, language, difficulty level, included items).

## 7. Avoidance
* Avoid repeating the same full-width hero, card, and three-step-section pattern on every page.
* Use section rhythm with one focal surface: a photograph, an itinerary, or a filter, not all three at once.
* Use real product actions and metadata. Do not create decorative badges, fabricated statistics, or sample testimonials.
* Use the Elsewhere wave mark consistently for the favicon and brand surfaces.

## 6. Verification Checklist
- [ ] Zero generic SaaS gradients or purple/indigo accents.
- [ ] All prices, dates, and guest totals use `tabular-nums` and clear currency formatting.
- [ ] Booking flow clearly displays total cost, inclusions/exclusions, and cancellation terms before checkout.
- [ ] Copy describes real logistics rather than generic marketing hype.