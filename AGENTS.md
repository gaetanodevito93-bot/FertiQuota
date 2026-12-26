# AGENTS.md — FertiQuota Architecture & State Machine Guide

Guidance for coding agents and browser automation agents working in this repository.

## Core Architecture Constraints

- **Single-file, zero-build, zero-runtime-dependency app:** CSS, HTML, and vanilla JS live together in `index.html`. Do not introduce bundlers, frameworks, or external runtime dependencies.
- **Offline-first & `file://` safe:** Must work both over HTTP(S) (PWA via `sw.js`) and opened directly via `file://`. Self-hosted fonts live in `fonts/`.
- **Strict GDPR Consent Mode v2:** Zero external network requests before explicit user consent. Analytics/ads stay blocked until granted.
- **Immutable defaults:** Never mutate `SALI_DEFAULT` or `PIANTE_BUILTIN`; calculation pipelines operate on copies.

## Formal State Machine Registry (`window.FCState`)

All 12 application state machines are formalized declaratively in `window.FCState` (inside `index.html`). State is **derived live** from existing globals and DOM so backward compatibility with legacy functions and Playwright tests is 100% preserved.

| Machine ID | Root `<html>` Attribute | Declared States | `localStorage` Keys |
|---|---|---|---|
| `splash` | `data-fc-splash` | `animating`, `reduced_wait`, `fading`, `removed` | `fc_lang` |
| `router` | `data-fc-tab` | `guide`, `acqua`, `ricette`, `calcola`, `catalogo`, `attrezzatura`, `dati` | — |
| `flow` | `data-fc-flow` | `idle`, `step_1_water`, `step_2_recipes`, `step_3_calc`, `step_4_weighing`, `batch_logged` | `fc_last_calc`, `fc_hide_last_shortcut` |
| `water` | `data-fc-water` | `unset`, `preset_ottima`, `preset_media`, `preset_dura`, `preset_osmosi`, `preset_piovana`, `saved_profile`, `custom` | `fc_acqua`, `fc_acqua_profili` |
| `calc` | `data-fc-calc` | `empty`, `validation_error`, `rendered_fresh`, `rendered_stale`, `balancing_preview`, `auto_balanced` | `fc_last_calc`, `fc_use_calcinit` |
| `tankC` | `data-fc-tank-c` | `auto_off`, `auto_on`, `manual_off`, `manual_on` | — |
| `acid` | `data-fc-acid` | `auto_cisterna`, `auto_serbA`, `mix_cisterna`, `mix_serbA`, `manual_cisterna`, `manual_serbA`, `none` | `fc_acido`, `fc_acido_modo` |
| `recipes` | `data-fc-recipes` | `browsing_none`, `browsing_builtin`, `browsing_custom`, `creating`, `editing` | `fc_ricette` |
| `catalog` | `data-fc-catalog` | `browsing_all`, `browsing_in`, `browsing_out`, `creating_elemental`, `creating_oxide`, `editing_elemental`, `editing_oxide` | `fc_catalogo`, `fc_catalogo_v`, `fc_scorta` |
| `overlays` | `data-fc-modal` | `none`, `custom_modal`, `native_dialog`, `confirm_delete` | — |
| `pesata` | `data-fc-pesata` | `closed_idle`, `open_idle`, `open_in_progress`, `open_timer_running`, `open_complete`, `batch_logged` | `fc_lotti` |
| `gdpr_pwa` | `data-fc-gdpr` | `pending`, `rejected`, `analytics_only`, `ads_only`, `all_granted` | `fc_gdpr_consent` |

### Agent & Developer Introspection API

- `window.FCState.describe()` — Serializable schema of all 12 machines (`id`, `label`, `initial`, `states`, `domAttr`, `storageKeys`, `transitions`).
- `window.FCState.snapshot()` — Current `{ ts, lang, states, contexts, historyLen }`.
- `window.FCState.get(id)` — `{ id, state, context }` for one machine.
- `window.FCState.history` — Bounded ring buffer (60 entries) of `{ seq, ts, machine, event, from, to, detail }`.
- `window.addEventListener('fc:transition', (e) => ...)` — Live event stream for transitions.
- `window.FCState.assertInvariants()` — Returns `{ ok, violations }` checking 10 structural invariants (declared states, `data-fc-*` DOM sync, single active tab/panel, `inert` consistency, stale `_pendingDelete`, `#gf-step-4` exclusivity, `#calc-stale-bar` visibility, `#chk-serbC`, `#ing-density.disabled`, GDPR GA4 disable flag, `html[lang]`).

### Browser Automation Tips

- Wait on `html[data-fc-tab="calcola"]`, `html[data-fc-calc="rendered_fresh"]`, `html[data-fc-modal="none"]`, etc., instead of brittle CSS classes or arbitrary delays.
- Keep `#calc-stale-bar` as a sibling **before** `#calc-out` (never inside `#risultato-stampa`).
- Keep `.modal-bg` custom modals with `role="dialog"`, `aria-modal="true"`, `setBackgroundInert`, and explicit `z-index` (verified by `S41.3`).
- In `eseguiElimina()`, always capture and clear `window._pendingDelete` **before** calling `closeModal('modal-del')`.
- Do not modify splash screen animation durations or timeout values (verified by `S33`).

## Pre-Commit & Verification Checklist

1. Maintain **100% key parity** between `TRANSLATIONS.it` and `TRANSLATIONS.en`, and ensure every `data-i18n*` attribute exists in both (`S40.3`).
2. Add explicit `type="..."` on every `<button>` (`S42.5`), keep exactly one `<h1>` (`S40.2`), and avoid duplicate `[id]` attributes (`S40.4`).
3. Whenever `index.html` changes, bump `CACHE_VERSION` in `sw.js` and keep the matching reference in `README.md` (in backticks, e.g. `` `v1.0.6` ``) and `MANUALE_TECNICO.md` (in single quotes, e.g. `'v1.0.6'`) (`S45.6`).
4. Run the full Playwright suite (`S1–S46`) and require exit code `0`:
   ```bash
   node tests/run-tests.js
   ```
   (Use `PLAYWRIGHT_PATH` / `CHROMIUM_PATH` if Playwright or Chromium is installed outside the default path.)
