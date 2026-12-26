<div align="center">

# 🌿 FertiQuota

**Calcolatore professionale per la fertirrigazione in coco coir**

*Dalla ricetta nutritiva alle soluzioni madri concentrate — con motore chimico-termodinamico quantitativo (Davies/SIT, speciazione accoppiata), compatibilità serbatoi A/B/C e scheda operativa stampabile.*

[![Version](https://img.shields.io/badge/versione-v1.0-2d5a3d)](index.html)
[![License: Proprietaria](https://img.shields.io/badge/licenza-proprietaria%20%C2%B7%20tutti%20i%20diritti%20riservati-b03a2e)](LICENSE)
[![Made with](https://img.shields.io/badge/stack-HTML%20%C2%B7%20CSS%20%C2%B7%20Vanilla%20JS-f8f6f1)](index.html)
[![No backend](https://img.shields.io/badge/backend-nessuno-4a8c5e)](#-privacy-e-sicurezza)
[![Tests](https://img.shields.io/badge/test-Playwright%20%C2%B7%20S1%E2%80%93S46-2471a3)](tests)
[![i18n](https://img.shields.io/badge/lingue-IT%20%C2%B7%20EN-d4660a)](#-internazionalizzazione)

[Funzionalità](#-funzionalità) · [Come si usa](#-come-si-usa) · [Struttura](#-struttura-del-progetto) · [Test](#-test) · [Documentazione](MANUALE_TECNICO.md)

</div>

---

## Che cos'è

**FertiQuota** trasforma una ricetta nutritiva — espressa come dosi di sali o come target di elementi in mg/L — nelle **soluzioni madri concentrate** da preparare nei serbatoi A, B ed eventualmente C. Scegli la tua acqua direttamente nella schermata iniziale per essere guidato subito in **Ricette → Calcola → Pesata**, sfruttando un **motore chimico-termodinamico quantitativo** (speciazione accoppiata con 12 coppie ioniche bivalenti, attività dipendente da temperatura `Davies` → `SIT`, indici di saturazione `CaSO₄`, `CaHPO₄`, `CaCO₃`, struvite, `ACP`, `OCP` e brucite `Mg(OH)₂`, bilancio protonico nei serbatoi, solubilità a ione comune e stabilità competitiva `Ca²⁺↔Fe³⁺` sui chelati) e un **sistema di auto-risoluzione** che sposta i sali tra serbatoi, gestisce acido automatico, **mix a due acidi (`H₃PO₄ + HNO₃`)** e **9 gradazioni acide** (`HNO₃ 38/53/60%`, `H₃PO₄ 75/85%`, `H₂SO₄ 38/50%`), adotta modalità substrato/clima VPD e ribilancia le dosi per riportare la soluzione in zona sicura.

Il tutto in **un unico file HTML** — nessuna installazione, nessun backend, nessun account, nessun tracciamento senza consenso (GDPR Consent Mode v2 + EU-US DPF Art. 45). Si apre con un doppio clic in qualsiasi browser moderno, su desktop e mobile.

Il calcolo tiene conto di:

- 💧 l'**acqua di partenza** — i minerali già presenti (inclusi micro `B/Mn/Zn/Cu`) vengono sottratti dai target;
- ⚗️ la **compatibilità chimica** tra i sali — cosa può convivere nello stesso serbatoio senza precipitare;
- 🧪 il **fattore di diluizione** (simmetrico o asimmetrico per serbatoio A/B/C) — quanto è concentrata la madre rispetto alla soluzione finale;
- 📉 il **pH della soluzione finale** — che governa la solubilità dei fosfati di calcio e la stabilità dei chelati;
- 📦 la **disponibilità reale in magazzino** degli ingredienti (incluso nitrato di calcio agricolo Calcinit).

---

## ✨ Funzionalità

| Area | Cosa fa |
|---|---|
| **Motore chimico** | Speciazione accoppiata (`speciateFull`) con 12 coppie ioniche Ca/Mg/SO₄/PO₄/CO₃, indici di saturazione termodinamici (`CaSO₄`, `CaHPO₄`, `CaCO₃`, struvite, `ACP`, `OCP`, brucite `Mg(OH)₂`), modello ibrido `Davies` → `SIT` dipendente da T (`debyeHuckelA(T)`), `pKa(T)`, stima EC e bilancio in meq/L. |
| **Solver a target (NNLS)** | Raggiunge i target in mg/L con minimi quadrati non negativi (Lawson-Hanson), pesi relativi di varianza, cap NH₄ adattivo per substrato/clima (coco 10%, lana di roccia 12%, hydro 15%, estate 5%), toggle **Calcinit agricolo**, `MixNoFe` + chelati dedicati a pH alto e sola scorta disponibile. |
| **Compatibilità serbatoi** | Matrice di incompatibilità, assegnazione A/B/C, risolutore protonico di pH (con verifica chelati in Serb. A `< pH 2.5`), diluizioni asimmetriche A/B/C, solubilità estesa + split nitrati a freddo 10 °C e activatione automatica del Serbatoio C. |
| **Auto-risoluzione & Substrato/VPD** | Sposta i sali, sceglie l'acido migliore (`Automatico`), gestisce **Mix 2 acidi**, **9 acidi** fino al 60%/85%/50%, tampone **KHCO₃** per osmosi, profilo substrato/clima e modulo interattivo **Drenaggio & Ricircolo** (`runoff %`, `ΔEC`). |
| **Verifica di sicurezza** | Controlla precipitazioni, rapporti antagonisti, soglie NH₄/Na/Cl, degradazione acida chelati in Serb. A, eccesso Boro nell'acqua e rischi agronomici, visualizzando **3 grafici SVG** interattivi in Info tecniche. |
| **Catalogo ingredienti** | **36 sali predefiniti** (Macro, Micro, Chelati Mn/Zn/Cu, pH/Tampone) + convertitore etichette **Ossidi (`P₂O₅/K₂O/CaO/MgO/SO₃`)**, badge normativi **Reg. 2019/1148** e **CLP**, prezzi e scorta in magazzino. |
| **Ricette & UX Guidata** | Selettore rapido acqua in Guida con salto immediato a Ricette e barra percorso a 4 passi, **11 colture builtin** (35 fasi) con editor custom/target, **«Riprendi ultima ricetta»** e condivisione link `#r=` con **QR Code SVG offline**. |
| **Output operativo & Pesata** | Scheda A4/PDF White-Label (intestazione Studio), avviso **Reg. UE 2019/1148** + DPI, displacement volumi `0.55 L/kg` e **Modalità Pesata Guidata** con timer e **Registro Lotti CSV**. |
| **Backup dati v2** | Export/import JSON (`schemaVersion: 2`) con catalogo, scorta, ricette, profili acqua, acido/Calcinit, lotti e intestazione studio; reset di fabbrica con doppia conferma. |
| **Bilingue** | Interfaccia completa italiano/inglese, commutabile a runtime senza ricaricare. |
| **Stato formale (`FCState`)** | Registro dichiarativo `window.FCState` per le 12 macchine a stati dell'app, con attributi `data-fc-*` su `<html>`, cronologia transizioni (`fc:transition`) e verifica invarianti (`FCState.assertInvariants()`). |
| **App installabile (PWA)** | Quando è servita online, si installa sul dispositivo (desktop/mobile) e funziona **offline** grazie al service worker (`v1.0.6`). |

---

## 🚀 Come si usa

Nessuna build, nessuna dipendenza per l'uso quotidiano.

1. Scarica o clona il repository.
2. Apri **[`index.html`](index.html)** con un doppio clic nel tuo browser.
3. Scegli la tua acqua dalla **barra rapida nella scheda Guide** (o segui la barra percorso passo-passo):

```
① 📖 GUIDE (scelta acqua rapida) → ② 🌿 RICETTE → ③ ⚗️ CALCOLA → ④ ⚖️ PESATA / 🖨️ STAMPA · (💧 Acqua · 📦 Catalogo · 🛒 Attrezzatura · 💾 Dati)
```

- **Guide** — Selettore acqua one-click (ti porta subito alle Ricette), ripresa ultima ricetta e 5 guide tecniche passo-passo.
- **Acqua** — Analisi dettagliata (16 parametri inclusi `B, Mn, Zn, Cu`), preset rapidi, riepilogo live e pulsante guidato *Conferma Acqua e vai alle Ricette →*.
- **Ricette** — Scegli coltura e fase, oppure crea/clona una ricetta tua, poi premi *→ Usa questa ricetta*.
- **Calcola** — Imposta volumi/diluizioni (rapidi o asimmetrici A/B/C), acidi, substrato/clima, toggle Calcinit; premi *Calcola Dosaggi* e apri **Modalità Pesata**, **Grafici SVG**, **Modulo Drenaggio**, link/QR `#r=` o stampa White-Label.
- **Catalogo** — 36 fertilizzanti predefiniti + custom con convertitore Ossidi, badge Reg. 2019/1148 / CLP, prezzi, riordino e scorta.
- **Attrezzatura** — Strumenti consigliati (`#pubblicità`/`#ad`) per pH/EC, bilance di precisione, serbatoi HDPE, miscelatori e DPI.
- **Dati** — Registro lotti CSV, Intestazione Studio PDF, export/import JSON v2 e reset di fabbrica.

> 💡 L'app funziona al 100% anche **offline**: i font tipografici (*Inter* e *JetBrains Mono*, licenza [SIL OFL 1.1](fonts/OFL.txt)) sono inclusi in locale nella cartella [`fonts/`](fonts) (zero chiamate esterne).

### 📲 Installazione come app (PWA)

FertiQuota è anche una **Progressive Web App**. Quando è **servita via HTTPS** (es. GitHub Pages o qualsiasi hosting statico), il browser propone di **installarla** come app: icona sul dispositivo, avvio a tutto schermo e **funzionamento offline** (l'app viene messa in cache da un service worker).

- I service worker richiedono un contesto sicuro (`https://` o `localhost`): aperta con doppio clic da `file://` l'app resta pienamente funzionante, ma **non** installabile.
- File a supporto della PWA (accanto all'app): [`manifest.webmanifest`](manifest.webmanifest), [`sw.js`](sw.js), [`icons/`](icons), [`fonts/`](fonts). Sono opzionali: non influiscono sull'uso da `file://`.
- Percorsi relativi → la PWA funziona anche servita da una sottocartella. Dopo un aggiornamento dell'app, incrementa `CACHE_VERSION` in `sw.js` per propagare la nuova versione.

---

## 🗂 Struttura del progetto

```
├── index.html              # L'applicazione completa (CSS + markup + JS in un solo file)
├── manifest.webmanifest    # Metadati PWA installabile
├── sw.js                   # Service worker offline-first (cache shell + font locali)
├── robots.txt              # Direttive crawler SEO
├── sitemap.xml             # Mappa URL per i motori di ricerca
├── LICENSE                 # Licenza proprietaria + note componenti terze parti (OFL 1.1)
├── CONTRIBUTING.md         # Linee guida sviluppo e workflow test
├── AGENTS.md               # Guida architetturale e macchine a stati (FCState) per agenti AI
├── MANUALE_TECNICO.md      # Manuale tecnico: architettura, motore chimico, solver, sicurezza
├── fonts/                  # Font WOFF2 self-hosted (Inter & JetBrains Mono) + OFL.txt
├── icons/                  # Icone PWA (192/512/maskable/apple-touch) + og-card.png (1200×630)
└── tests/
    ├── run-tests.js        # Suite Playwright (S1–S46) sull'app reale in Chromium headless
    ├── hooks/pre-commit    # Esegue la suite a ogni commit che tocca app o test
    └── README.md           # Cosa copre ogni sezione di test
.github/workflows/test.yml  # Stessa suite su GitHub Actions a ogni push/PR
```

---

## 🔒 Privacy e sicurezza

- **Zero backend, privacy by default (GDPR)**: nessun server e nessun account; i dati di calcolo restano nel `localStorage` del browser. Font ospitati in locale (zero Google Fonts). Statistiche aggregate (GA4) ed eventuali annunci sono bloccati preventivamente tramite Google Consent Mode v2 finché l'utente non presta consenso esplicito.
- **Codice difensivo**: ogni lettura da `localStorage` passa per `safeParse` (un dato corrotto degrada ai default invece di bloccare l'app); ogni testo salvato o importato è sanificato (`stripTags`, `esc`, validazione di nomi e ID) contro l'injection HTML.
- **Input immutabili**: la pipeline di calcolo lavora sempre su copie — premere *Calcola* N volte non altera mai i dati inseriti.

---

## 🌍 Internazionalizzazione

Interfaccia completa **italiano / inglese** con architettura a tre livelli: markup statico (`data-i18n`), stringhe generate da JS (`t()`, `TT()`) e traduzioni dei dati **solo in visualizzazione** (i dati salvati dall'utente restano in italiano e non vengono migrati). La lingua persiste tra le sessioni.

---

## 🧪 Test

La suite esegue l'**app reale** in Chromium headless (Playwright) e verifica motore chimico, solver, sicurezza, persistenza, GDPR/SEO/CRO, accessibilità, conformità legale, macchine a stati (`FCState`) e UI — 46 sezioni (S1–S46) che includono benchmark termodinamici PHREEQC/Visual MINTEQ, golden test sul bilancio ionico e sull'EC, invarianti e **fedeltà al profilo** su tutte le fasi builtin, condizioni KKT del solver NNLS, regressioni per ogni bug del motore corretto, stress test, round-trip di persistenza e fuzzing dell'import. Gira a ogni commit (hook) e a ogni push (GitHub Actions).

```bash
# Requisiti: Node.js ≥ 18
npm install playwright
npx playwright install chromium

# Esecuzione
node tests/run-tests.js
```

Exit code `0` = tutti i test passati · `1` = almeno un fallimento · `2` = errore della suite.

Per eseguirla automaticamente a ogni commit che tocca l'app: `git config core.hooksPath tests/hooks`.
Dettagli in **[`tests/README.md`](tests/README.md)**.

---

## 📖 Documentazione

Il **[Manuale Tecnico](MANUALE_TECNICO.md)** (17 capitoli) documenta in dettaglio filosofia di progetto, organizzazione del file, motore chimico, solver NNLS, sistema di compatibilità, verifica di sicurezza, persistenza, i18n, limiti/assunzioni e un glossario dei termini agronomici e chimici.

---

## ⚠️ Avvertenze

- Le soglie e le ricette sono calibrate per la coltivazione in **coco coir**; per NFT, lana di roccia o suolo i profili vanno adattati.
- L'EC è **stimata**: va sempre verificata col conduttimetro. Il motore verifica la chimica della soluzione, **non** sostituisce il giudizio agronomico.
- Acidi e basi (`HNO₃`, `H₃PO₄`, `H₂SO₄`, `KOH`) e acido borico (`H₃BO₃`) richiedono DPI e verifica delle normative applicabili (**Reg. UE 2019/1148** sui precursori di esplosivi, **CLP/REACH**); vedere la sezione *Termini & Disclaimer* nel footer dell'app.
- **Trasparenza commerciale:** in qualità di Affiliato Amazon, FertiQuota riceve un guadagno dagli acquisti idonei effettuati tramite i link con tag `aitane93-21` (senza costi aggiuntivi per l'utente).

---

## 🛠️ Sviluppo

Progetto proprietario: non si accettano contributi esterni, fork o redistribuzioni senza autorizzazione scritta. Le linee guida di sviluppo interne (test, convenzioni) sono in **[CONTRIBUTING.md](CONTRIBUTING.md)**.

---

## 📄 Licenza

© 2026 Gaetano De Vito — **Tutti i diritti riservati.** Agli utenti finali è consentito esclusivamente l'uso diretto (personale, agricolo o professionale interno) dell'applicazione web pubblicata dal Titolare; copia, modifica, mirroring, sublicenza, rivendita e redistribuzione sono vietati senza autorizzazione scritta. Vedi [LICENSE](LICENSE). Le versioni precedenti erano rilasciate con licenza MIT.

---

<div align="center">

<sub>Un progetto per chi prepara soluzioni nutritive con precisione. 🌱</sub>

</div>

---

<details>
<summary>🇬🇧 <b>English summary</b></summary>

<br>

**FertiQuota** is a professional fertigation calculator for **coco coir, rockwool and hydroponics**. Pick your water quality right on the landing guide and follow the guided pipeline directly into **Recipes → Calculate → Weighing**, turning any nutrient recipe into precipitation-free stock tanks A, B and optionally C.

Beyond simple dose calculators, it includes a **quantitative thermodynamic chemistry engine** (coupled ionic speciation with 12 ion pairs, temperature-dependent Davies → SIT activity model, saturation indices for `CaSO₄`, `CaHPO₄`, `CaCO₃`, struvite, `ACP`, `OCP` and brucite, proton-balance tank pH, common-ion & 10 °C cold-night solubility checks with auto A↔B nitrate split, competitive `Ca²⁺↔Fe³⁺` chelate stability + Tank A pH < 2.5 warning, EC estimation, meq/L ion balance), an **NNLS target solver**, **36 default fertilizers** (incl. Calcinit `CaNAgr`, `CaNLiq`, `(NH₄)₂SO₄`, `CuSO₄`, `Cu/Mn/Zn-EDTA`, `MixNoFe`, `KHCO₃` RO buffer and 9 acid strengths), an oxide label converter (`P₂O₅/K₂O/CaO/MgO/SO₃`), substrate/climate VPD modes, asymmetric tank dilutions, interactive SVG charts, drainage/runoff analyzer, offline SVG QR recipe sharing (`#r=`), Guided Weighing modal with batch CSV logging, White-Label A4 printable sheets with EU Reg. 2019/1148 compliance notices, and a declarative **`window.FCState`** state-machine registry covering all 12 app state machines with `data-fc-*` DOM mirrors and runtime invariants.

Everything lives in **a single HTML file** — no install, no backend, no account, strict opt-in analytics only (GDPR Consent Mode v2 + EU-US DPF Art. 45 GDPR notice, local self-hosted fonts). All user data stays in the browser's `localStorage` with schema v2 JSON backup. The full UI is available in **Italian and English**, switchable at runtime.

**Usage:** open [`index.html`](index.html) in any modern browser and pick water directly from the **Guides** quick-selector to jump into **Recipes → Calculate → Weighing** (with **Catalog**, **Gear & Tools** and **Data** as support).

**Tests:** a Playwright suite (S1–S46) runs the real app in headless Chromium, on every commit (pre-commit hook) and every push (GitHub Actions):

```bash
npm install playwright && npx playwright install chromium
node tests/run-tests.js
```

See the [Technical Manual](MANUALE_TECNICO.md) (Italian) for full documentation. Proprietary software — © 2026 Gaetano De Vito, all rights reserved. See [LICENSE](LICENSE).

</details>
