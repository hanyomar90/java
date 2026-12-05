# 03 · White-label design system

The portal's UI is built from one themable Angular component library (`frontend/src/app/ds/`). GoTandem Technologies is
the default theme; a bank that licenses the portal swaps the theme file and every screen follows. Nothing brand-specific
is compiled in.

Live showcase: **`/design-system`** (public, no sign-in; also linked from the sign-in screen and the side bar).

## How theming works

1. At start-up the app calls `GET /api/branding` (public, ETag-cached) and writes the colours and fonts into CSS
   variables on `<html>` (`--brand-navy`, `--brand-primary`, `--brand-primary-soft`, `--brand-accent`, `--brand-ground`,
   `--brand-font-latin`, `--brand-font-arabic`). It also sets the tab icon, the tab title suffix and `theme-color`.
2. If the server is not reached within 4 seconds the bundled GoTandem theme is used.
3. `GET /api/branding/clock` gives the server time; every rate countdown runs on server time, not the PC clock.
4. Status colours (green `#2E7D32`, amber `#9A5B00`, red `#B42318`) are **not** brand tokens: they mean the same in every bank.

### Supplying a bank theme

Set `trade.branding.dir` (or env `TRADE_BRANDING_DIR`) to a folder with `branding.json` and the image files it names.
Files in that folder are served from `/api/branding/assets/<file>`.

```json
{
  "name": "Example Bank Trade Desk", "shortName": "Example Bank",
  "nameAr": "مكتب التجارة - البنك المثال", "shortNameAr": "البنك المثال",
  "tagline": "…", "taglineAr": "…",
  "logo": "/api/branding/assets/logo.svg", "logoOnDark": "/api/branding/assets/logo-dark.svg",
  "mark": "/api/branding/assets/mark.svg",
  "colors": { "navy": "#3B0D2B", "primary": "#8A1C4A", "primarySoft": "#F6E6EE", "accent": "#D4A017", "ground": "#F7F4F6" },
  "fonts": { "latin": "Inter", "arabic": "IBM Plex Sans Arabic", "stylesheet": "/api/branding/assets/fonts.css" },
  "digits": "latn", "slipFooter": "Licence line on customer slips", "smsSender": "EXAMPLEBNK"
}
```

The theme is **refused** (and the default used, with the reasons logged) when:
white text on primary or navy is below 4.5:1, primary as link text on white is below 4.5:1, navy on the ground is below
4.5:1, or primary is within CIE76 distance 20 of a status colour. `POST /api/branding/check` returns the same verdict for
a candidate file without applying it; the showcase's "Try your colours" uses it.

Inter and IBM Plex Sans Arabic are bundled (`@fontsource`), so the portal works on a closed bank network.

## Components

| Component | Selector | Notes |
|---|---|---|
| Button | `button[gtButton]`, `a[gtButton]` | primary, secondary, accent, ghost, danger; `size="sm"`; `loading` (spinner, aria-busy); 44px |
| Field | `gt-field` + `[gtInput]` | label, hint, error, required; wires `for`, `aria-describedby`, `aria-invalid` |
| Select | `gt-select` | native select, ControlValueAccessor |
| Amount | `gt-amount-input` | currency code in front, currency decimals (KWD 3, JPY 0), "250k"/"1.5m", Arabic-Indic digits, always LTR |
| Rate | `gt-rate` | "1 USD = 48.6898 EGP", 4 decimals, tabular figures |
| Countdown | `gt-countdown` | green > 2:00, amber ≤ 2:00, red ≤ 0:30; announced at 2:00, 1:00, 0:30, 0:00; `(expired)` |
| Waiting clock | `gt-waiting-clock` | queue rows: green < 4:00, amber to 6:00, red after |
| Chip | `gt-chip` | tones good, warn, bad, info, muted, brand, accent; always with words |
| Stepper | `gt-stepper` | FX six stops by default; done, current, stopped, skipped (`startAt="price"` for linked tickets) |
| Card, Note | `gt-card`, `gt-note` | highlight (needs action), accent (customer figures); notes in 4 tones |
| Table | `gt-table` + `ng-template gtCell` | sortable, keyboard-clickable rows, empty state, stacked on phones |
| Dialog | `gt-dialog` | native `<dialog>`, focus trap, Escape, danger tone |
| Toasts | `gt-toast-host` + `ToastService` | good, info, warn, bad (bad is role=alert) |
| Empty / error | `gt-empty-state`, `gt-error-state` | error carries a reference and a retry |
| Checklist | `gt-checklist` | system lines ticked; amber lines need "I have read this"; `(allRead)` |
| FX ticket | `gt-fx-ticket` | navy header, gold edge, pays → gets, rate, clock; at 0:00 actions **removed**, `[ticketExpired]` shown |
| Lockup | `gt-brand-lockup` | logo image or mark + name, light/dark |
| Language | `gt-lang-switch` | English / Arabic; Arabic sets `dir="rtl"` on `<html>` |
| Page shell | `gt-page-shell` | navy side bar, lockup, nav, top bar slots, skip link, phone menu |

Services: `ThemeService` (load, preview, reset), `LocaleService` (lang, dir, component words), `ServerClock`,
`BrandTitleStrategy` (tab titles end with the bank's portal name).

## Right-to-left

All component CSS uses logical properties (inline-start/end), so Arabic mirrors layout, stepper, ticket legs and the side
bar. Amounts, rates, account numbers and codes stay left-to-right in Western digits; `digits: "arab"` switches amounts on
the ticket to Arabic-Indic. In this release only the design-system components, the shell and the brand name are
translated; the pages' own copy is still English (follow-up).

## Tests

- `frontend`: `npx ng test --watch=false` (formatting, colour rules, clock tones, stepper, amount input, ticket expiry, theme variables, RTL).
- `backend`: `BrandingValidatorTest`, `BrandingApiTest` (public theme, 304, clock no-store, asset path safety, check endpoint).
- `e2e/walkthrough.cjs` still passes end to end with the new shell.

## Screenshots

`docs/screenshots/design-system/`: showcase (GoTandem, Example Bank, refused custom colours), FX ticket in Arabic,
expired ticket, dialog, branded sign-in and dashboard, phone table.
