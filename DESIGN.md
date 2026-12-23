# Elsewhere Design System

## Visual direction

Elsewhere uses a warm editorial travel-journal style with a utilitarian booking platform. The interface should feel specific, calm, high-trust, and practical. Photography carries the destination identity. Text, borders, and compact controls carry the booking logic.

The page dial is `ENERGY 2 / RHYTHM 2 / MOTION 1`: restrained editorial character, consistent structure, and hover-only interaction motion.

## Color tokens

The global stylesheet defines Tailwind theme tokens and matching CSS variables.

| Role | CSS variable | Value |
| --- | --- | --- |
| Page and main background | `--bg-base` | `#FAF8F5` |
| White card and control surface | `--bg-surface` | `#FFFFFF` |
| Warm header, footer, and subtle sections | `--bg-subtle` | `#F2EFE9` |
| Soft divider and border | `--border-subtle` | `#E2DDD5` |
| Primary text | `--text-primary` | `#182226` |
| Muted text | `--text-muted` | `#5C666A` |
| Primary action and active state | `--accent-primary` | `#0F5C5C` |
| Limited availability and highlight | `--accent-warm` | `#C85A32` |
| Confirmed or available | `--status-confirmed` | `#1E6B4B` |
| Pending or limited | `--status-pending` | `#B45309` |
| Cancelled or sold out | `--status-cancelled` | `#B91C1C` |

The homepage uses warm off-white as the main page background. The header and footer use warm sand. Crisp white is reserved for cards and functional control surfaces.

## Typography

- Display and destination headings: `Fraunces`, with `weight 600`, tight `-0.02em` tracking, and `1.15` line height.
- Body and controls: `Plus Jakarta Sans`, weight `400` to `700`, `15px` body size, and `1.55` line height.
- Fallback display face: `Playfair Display`.
- Fallback UI sans: `Inter`.
- Dates, prices, capacities, and booking codes: `JetBrains Mono` or `tabular-nums`.

The root stylesheet exposes `--font-sans`, `--font-serif`, and `--font-mono`.

## Spacing and shape

Primary spacing tokens are `4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `40px`, and `48px`.

- Primary card and control radius: `6px` or `8px`.
- Auth and large content surfaces: `10px`.
- Status pills and navigation avatars may use rounded controls, but pill-shaped surfaces are not the default.
- Borders: `1px solid var(--border-subtle)`.
- Dropdown and sticky-card shadow: `0 4px 16px rgba(24, 34, 38, 0.06)`.
- Mobile layout: 20px side gutters, with 32px gutters at small tablet sizes.
- Desktop layout: 56px side gutters and a maximum content width of `1440px`.

## Brand mark

The Elsewhere brand mark is a custom SVG based on three curved white travel/wave lines inside a deep coastal-teal circle. The same `BrandMark` component is used in:

- Customer navbar
- Footer
- Administrator and operator sidebars
- Printable tickets
- Browser favicon

The old raster JPEG is retained only for legacy PDF compatibility; application UI uses the SVG mark.

## Shared components

### Navigation

- The customer navbar uses the warm-sand header surface and a four-link primary navigation.
- Primary links have a bottom active indicator.
- The mobile menu uses a full-width dropdown.
- Authenticated profile menus, notifications, logout, and account links remain route-driven with React Router.

### Hero

- The homepage hero uses a split desktop composition and a stacked mobile composition.
- The left area provides the page title and practical booking CTAs.
- The right area displays a real featured tour photo.
- A light border treatment separates the destination caption and `View tour` action.
- Hero controls use square, bordered previous/next buttons.

### Tour cards

- 16:10 photo ratio.
- `6px` image radius.
- Location, duration, departure, category, and pricing metadata.
- `tabular-nums` pricing.
- Details and Request Booking actions aligned at the bottom of every card.
- Image attribution appears over the image area when provided.

### Explore Trips

- A compact border-only search and filter bar.
- Search, destination, date range, and price range controls.
- Tour category pills.
- List and Map view controls.
- Leaflet/OpenStreetMap view with a Philippines viewport and package marker popups.
- Empty, loading, and no-match states use borders instead of nested cards.

### Tour details

- Full-width photo gallery with thumbnail navigation and fullscreen viewer.
- Destination title and operator information.
- Departure facts strip.
- Two-column desktop layout: itinerary and trip terms on the left, sticky booking summary on the right.
- Itinerary uses a vertical list and departure date block rather than icon tiles.
- Reviews use rating filters, distribution bars, and actual review records.

### Auth modal

- The modal surface matches the warm-sand header/footer color.
- Login and reset modes fit their content with a viewport cap.
- Signup retains a scrollable fixed-height panel at desktop size.
- Inputs stay crisp white and are grouped vertically.
- Close controls remain accessible while signup content scrolls.

### Footer

- Three-column desktop layout: brand/contact, Explore, and Support.
- Support email and Philippines location.
- Instagram and Facebook icon actions open external platform pages.
- Native hover labels identify icon actions.
- Bottom copyright: `© 2026 Elsewhere`.

### Admin and operator workspaces

- Fixed left sidebar navigation.
- Warm-sand sidebar/header surfaces.
- Off-white workspace background.
- White bordered panels.
- Flat green active states with no dashboard gradient treatment.
- React Router routes for package, booking, departure, operator, user, refund, review, and report screens.

## Interaction patterns

- All internal navigation uses React Router.
- Leaflet map interactions use package or destination coordinates.
- Modals use z-index `1000` or higher so they remain above Leaflet panes.
- Hover motion is restrained: border, text, and background transitions rather than floating or glowing effects.
- Native `title` labels provide hover descriptions for icon-only controls.
- Scrollbars remain stable through route transitions.

## Copy rules

- Lead with concrete logistics: destination, date, duration, capacity, inclusions, and cancellation terms.
- Avoid generic travel clichés such as "unforgettable journey", "hidden gem", "wanderlust", "seamless booking", "curated experiences", and "next memorable escape".
- Do not fabricate testimonials, counts, reviews, or platform claims.
