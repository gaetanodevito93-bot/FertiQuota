# FertiQuota — Manuale Tecnico

**Versione applicazione:** v1.0
**File:** `index.html`

Questo documento spiega com'è pensato FertiQuota, come è costruito e quali funzionalità offre. È rivolto a chi riceve il file e vuole capirne la logica interna: utenti avanzati, sviluppatori e chiunque voglia modificarlo o estenderlo.

---

## Indice

1. [Che cos'è FertiQuota](#capitolo-1--che-cosè-fertiquota)
2. [Filosofia di progetto e architettura](#capitolo-2--filosofia-di-progetto-e-architettura)
3. [Flusso di lavoro e interfaccia](#capitolo-3--flusso-di-lavoro-e-interfaccia)
4. [Scheda Acqua — l'acqua di partenza](#capitolo-4--scheda-acqua)
5. [Scheda Ricette — colture, fasi e ricette personalizzate](#capitolo-5--scheda-ricette)
6. [Scheda Calcola — il cuore operativo](#capitolo-6--scheda-calcola)
7. [Il motore chimico](#capitolo-7--il-motore-chimico)
8. [Automatismi: serbatoi, incompatibilità e auto-risoluzione](#capitolo-8--automatismi)
9. [Il solver a target (NNLS)](#capitolo-9--il-solver-a-target-nnls)
10. [La verifica di sicurezza](#capitolo-10--la-verifica-di-sicurezza)
11. [Scheda Catalogo — ingredienti e scorta](#capitolo-11--scheda-catalogo)
12. [Scheda Dati — backup, import e reset](#capitolo-12--scheda-dati)
13. [Stampa e output operativi](#capitolo-13--stampa-e-output-operativi)
14. [Persistenza dati e sicurezza del codice](#capitolo-14--persistenza-dati-e-sicurezza-del-codice)
15. [Internazionalizzazione (IT/EN)](#capitolo-15--internazionalizzazione)
16. [Limiti, assunzioni e avvertenze](#capitolo-16--limiti-assunzioni-e-avvertenze)
17. [Glossario](#capitolo-17--glossario)

---

## Capitolo 1 — Che cos'è FertiQuota

FertiQuota è un **calcolatore professionale per la fertirrigazione** orientato alla coltivazione in **coco coir** (fibra di cocco). Il suo compito è trasformare una ricetta nutritiva (espressa come dosi di sali o come target di elementi in mg/L) nelle **soluzioni madri concentrate** da preparare nei serbatoi A, B ed eventualmente C, tenendo conto:

- dell'**acqua di partenza** (i minerali già presenti vengono sottratti);
- della **compatibilità chimica** tra i sali (cosa può stare nello stesso serbatoio senza precipitare);
- del **fattore di diluizione** (quanto è concentrata la soluzione madre rispetto a quella finale);
- del **pH della soluzione finale** (che governa la solubilità dei fosfati di calcio);
- della **disponibilità reale in magazzino** degli ingredienti.

Il risultato è una scheda operativa completa: grammi di ogni sale per serbatoio, EC e pH attesi, bilancio ionico, costi, avvisi di precipitazione e procedura di preparazione passo-passo stampabile.

A differenza dei semplici calcolatori di dosi, FertiQuota include un **motore chimico quantitativo** (indici di saturazione, speciazione ionica, correzione di attività) e un **sistema di auto-risoluzione** che sposta i sali tra serbatoi, suggerisce correzioni acide per i bicarbonati e, se necessario, ribilancia automaticamente le dosi per riportare la soluzione in zona sicura.

---

## Capitolo 2 — Filosofia di progetto e architettura

### 2.1 Un solo file, nessuna dipendenza

L'intera applicazione vive in **un unico file HTML** (~10.700 righe) che contiene CSS, markup e JavaScript. Le scelte che ne derivano:

- **Zero installazione**: si apre con un doppio clic in qualsiasi browser moderno, su desktop e mobile.
- **Zero backend**: nessun server, nessun account, nessuna trasmissione di dati senza consenso esplicito. Tutto gira in locale.
- **Zero build**: niente bundler, framework o transpiler. Il codice è JavaScript "vanilla" leggibile direttamente nel file.
- **Portabilità totale**: il file si può inviare via mail o chiavetta; i dati personali restano nel browser di chi lo usa (vedi Capitolo 14).
- **Zero chiamate esterne obbligatorie**: i font *Inter* e *JetBrains Mono* (licenza open source **SIL OFL 1.1**, vedi `fonts/OFL.txt`) sono inclusi in locale nella cartella `fonts/`.

Il singolo file resta il cuore dell'app; accanto ad esso vivono i file **PWA / SEO / Asset** (`manifest.webmanifest`, `sw.js`, `icons/`, `fonts/`, `robots.txt`, `sitemap.xml`). Sono inerti se l'app è aperta da `file://` e non intaccano la portabilità: entrano in gioco solo quando l'app è servita via HTTP(S) (vedi §2.4).

### 2.2 Organizzazione interna del file

Il file è ordinato in blocchi riconoscibili:

| Sezione | Contenuto | Zona indicativa |
|---|---|---|
| `<head>` + `<style>` | Meta SEO, `<meta>` CSP (`object-src`/`base-uri`/`form-action`), JSON-LD `WebApplication`/`FAQPage`, favicon, CSS unificato (flow bar, quickstart acqua, popover toast, SVG charts, drenaggio, modal pesata, stampa) | righe 1–764 |
| Markup | Header, splash screen, barra tab (7 schede), `#guided-flow-bar`, pannelli (`Guide`, `Acqua`, `Ricette`, `Calcola` + moduli Drenaggio/Substrato/Asimmetrico, `Catalogo`, `Attrezzatura`, `Dati` + `#card-lotti`/`#card-studio`), footer, modali inclusa `#modal-pesata` e `<dialog>` GDPR/Termini | righe 765–1863 |
| i18n | Dizionari `TRANSLATIONS.it`/`en` (470 chiavi pari) e funzioni `t()`, `setLang()`, `applyLang()`, `TT()` | righe 1864–2901 |
| Costanti & Motore chimico | Masse molari `MM`, `LAMBDA`, `debyeHuckelA(T)`, `vantHoffPka`/`LogK`, Ksp, `speciate`/`speciateFull` (12 coppie ioniche), `SIT_EPS`/`gammaIon`, EC, `ACID_SPECS` (9 gradazioni acidi + Mix), `stimaPhSerbatoio` (con `KHCO₃` e acido concentrato), `SOLUBILITA_G_L` + 10 °C | righe 2902–3608 |
| Dati di fabbrica & routing | `SALI_DEFAULT` (36 sali, `CATALOG_VERSION = 6`), `mergeCatalogoDefaults`, `PIANTE_BUILTIN`, `localStorage`, traduzioni dati, `showTab` & routing `#tab`/`#guida-1..5`/`#r=` | righe 3609–4526 |
| UI Ricette & editor | `initPiante`, selezione pianta/fase, `#ricetta-gear-bar`, editor custom/target, `renderCalcTabella`, `updateRicalcolaBar` + strip riordino | righe 4527–5185 |
| Solver | `gaussSolve`, `lsq`, `nnls` (Lawson-Hanson), `risolviMacro` (varianza `pow075`), `valutaStabilitaChelatoFe`, `risolviMicro` (incl. `MixNoFe`), `solverTarget`, `ricalcolaConDisponibili` | righe 5186–5712 |
| Compatibilità & Verifica | `EC_COEFF_GLOBAL`, gruppi ionici, `INCOMPAT_MATRIX`, `assegnaSerbatoi`, `getAgroConfig`, `getTankDilutions`, `preferCalcinit`, `autoRisolvi` (incl. split nitrati 10 °C e Serb. A `< pH 2.5`), `verificaSicurezza`, `validaInput` | righe 5713–6728 |
| Calcolo & Rendering | `calcola()` e rendering risultati (`#risultato-stampa`, displacement `0.55 L/kg`, `KHCO₃` RO prompt, grafici SVG in `#info-tecniche`, snapshot per Pesata/QR, `#calc-gear-strip`) | righe 6729–7662 |
| Stampa, Catalogo & Backup v2 | `stampaMiscela`, `stampaMiscelaDaRisultato` (White-Label Studio + QR SVG + Reg. 2019/1148), `stampaCatalogo`, `renderCatalogo` (`Reg. 2019/1148`/`CLP`), CRUD + convertitore Ossidi, `esportaDati`/`importaDati` v2, `eseguiReset` | righe 7663–8811 |
| Monetizzazione, Guide EN & GDPR | `PRIVACY_CONFIG`, `AFFILIATE_CONFIG`, `buildAmazonUrl` (`aitane93-21`), `ATTREZZATURA_ITEMS`, `GUIDES_EN_HTML`, Consent Mode v2, GA4/AdSense, Privacy (**Art. 45 DPF**) & Termini | righe 8812–9957 |
| UX Guidata, Grafici, QR, Pesata & SW | `selectWaterFromGuide`, `updateGuidedFlowBar`, `repeatLastCalc`, `calcolaDrenaggio`, `renderCalcSvgCharts` (3 SVG), encoder QR SVG offline (`renderQrSvg`), `#r=` share, `#modal-pesata`, `fc_lotti` CSV, `fc_studio`, `OXIDE_FACTORS` e bootstrap SW | righe 9958–10705 |

### 2.3 Convenzioni

- **Unità dosi**: internamente ogni dose è espressa in **g/1000 L di soluzione finale** (equivale a mg/L di prodotto). La conversione a grammi reali nel serbatoio è `dose × volume_serbatoio × diluizione / 1000` (funzione `grConc`, con diluizioni individuali `dilsMap` A/B/C in modalità asimmetrica).
- **Identificatori sali**: ogni sale ha un `id` corto stabile (`CaN`, `CaNAgr`, `CaNLiq`, `KNO3`, `KH2PO4`, `MixCh`, `MixNoFe`, `KHCO3`…) usato come chiave in tutte le matrici di compatibilità e nei profili delle ricette.
- **Stile difensivo**: ogni lettura da `localStorage` passa per `safeParse` (un dato corrotto non blocca l'app); ogni testo salvato passa per `stripTags` contro l'injection HTML; il calcolo lavora sempre su una **copia** delle dosi inserite (premere "Calcola" N volte non altera mai gli input).

### 2.4 Progressive Web App

Servita via HTTP(S), FertiQuota è installabile e utilizzabile offline. I pezzi:

| File | Ruolo |
|---|---|
| `manifest.webmanifest` | Metadati d'installazione: nome, `display: standalone`, `theme_color`, icone. `start_url` e `scope` sono **relativi**, così la PWA funziona anche da una sottocartella (es. GitHub Pages). |
| `sw.js` | Service worker (`CACHE_VERSION = 'v1.0.6'`). **Install**: precache dell'app shell (HTML, manifest, icone, 4 font WOFF2 locali). **Activate**: pulizia delle cache vecchie. **Fetch**: *network-first* per l'HTML (prende l'ultima versione se online, altrimenti la cache) e *cache-first* per gli asset statici inclusi i font self-hosted. |
| `icons/` | Icone PNG 192/512, una **maskable** 512, apple-touch-icon 180 e card social `og-card.png` (1200×630). |
| `fonts/` | Font locali WOFF2 (*Inter* e *JetBrains Mono*) con licenza `OFL.txt` (SIL Open Font License 1.1). |

Nell'`<head>` ci sono `<link rel="manifest">`, l'apple-touch-icon e i meta Apple; a fine `<body>` uno script registra il service worker **solo se `location.protocol`** inizia con `http` — da `file://` non fa nulla. Un pulsante flottante "Installa app" compare quando il browser emette `beforeinstallprompt` e sparisce dopo l'installazione.

Regola operativa: **a ogni modifica dell'app, incrementa `CACHE_VERSION` in `sw.js`** per invalidare la cache e propagare la nuova versione ai dispositivi che l'hanno installata.

### 2.5 Macchine a stati esplicite e registro `window.FCState`

Senza introdurre librerie esterne né build step, l'applicazione espone il registro dichiarativo `window.FCState` che formalizza **12 macchine a stati** prima implicite:

| ID macchina | Attributo DOM (`<html>`) | Stati principali |
|---|---|---|
| `splash` | `data-fc-splash` | `animating`, `reduced_wait`, `fading`, `removed` |
| `router` | `data-fc-tab` | `guide`, `acqua`, `ricette`, `calcola`, `catalogo`, `attrezzatura`, `dati` |
| `flow` | `data-fc-flow` | `idle`, `step_1_water`, `step_2_recipes`, `step_3_calc`, `step_4_weighing`, `batch_logged` |
| `water` | `data-fc-water` | `unset`, `preset_ottima`, `preset_media`, `preset_dura`, `preset_osmosi`, `preset_piovana`, `saved_profile`, `custom` |
| `calc` | `data-fc-calc` | `empty`, `validation_error`, `rendered_fresh`, `rendered_stale`, `balancing_preview`, `auto_balanced` |
| `tankC` | `data-fc-tank-c` | `auto_off`, `auto_on`, `manual_off`, `manual_on` |
| `acid` | `data-fc-acid` | `auto_cisterna`, `auto_serbA`, `mix_cisterna`, `mix_serbA`, `manual_cisterna`, `manual_serbA`, `none` |
| `recipes` | `data-fc-recipes` | `browsing_none`, `browsing_builtin`, `browsing_custom`, `creating`, `editing` |
| `catalog` | `data-fc-catalog` | `browsing_all`, `browsing_in`, `browsing_out`, `creating_elemental`, `creating_oxide`, `editing_elemental`, `editing_oxide` |
| `overlays` | `data-fc-modal` | `none`, `custom_modal`, `native_dialog`, `confirm_delete` |
| `pesata` | `data-fc-pesata` | `closed_idle`, `open_idle`, `open_in_progress`, `open_timer_running`, `open_complete`, `batch_logged` |
| `gdpr_pwa` | `data-fc-gdpr` | `pending`, `rejected`, `analytics_only`, `ads_only`, `all_granted` |

API di introspezione per sviluppatori e agenti automatici:

- `FCState.describe()` — restituisce lo schema dichiarativo di tutte le 12 macchine (stati ammessi, transizioni, attributo DOM, chiavi `localStorage`).
- `FCState.snapshot()` — fotografa stato e contesto correnti di ogni macchina.
- `FCState.get(id)` — stato e contesto della singola macchina.
- `FCState.history` e `CustomEvent('fc:transition')` su `window` — buffer circolare delle ultime 60 transizioni (`{ seq, ts, machine, event, from, to, detail }`).
- `FCState.assertInvariants()` — verifica in runtime 10 invarianti strutturali (stati validi, unica tab/pannello attivo, coerenza `inert`, pulizia `_pendingDelete`, esclusività `#gf-step-4`, visibilità `#calc-stale-bar`, `#chk-serbC`, `#ing-density`, blocco GA4 senza consenso e `html[lang]`).

I valori live sono sempre derivati dalle variabili e dal DOM esistenti: la retrocompatibilità con il codice storico e la suite Playwright resta totale.

---

## Capitolo 3 — Flusso di lavoro e interfaccia

L'interfaccia è una SPA a **7 schede (tab)** sincronizzate con l'hash URL (`#guide`, `#acqua`, `#ricette`, `#calcola`, `#catalogo`, `#attrezzatura`, `#dati`, oltre a `#r=<base64>` per condividere una formulazione esatta). Il flusso pensato è **guidato passo-passo**:

```
① 📖 GUIDE (scelta acqua rapida) → ② 🌿 RICETTE → ③ ⚗️ CALCOLA → ④ ⚖️ PESATA / 🖨️ STAMPA · (💧 Acqua · 📦 Catalogo · 🛒 Attrezzatura · 💾 Dati)
```

1. **Guide** — Selettore rapido dell'acqua (`#guide-water-quickstart`) con salto immediato in **Ricette**, scorciatoia *Riprendi ultima ricetta* e 5 guide tecniche passo-passo con box strumenti contestuali.
2. **Acqua** — Analisi completa dell'acqua di partenza (preset rapidi in testa, 16 parametri con micro `B/Mn/Zn/Cu`, pill riepilogo live e pulsante guidato *Conferma Acqua e vai alle Ricette →*).
3. **Ricette** — Scegli una coltura e la fase di crescita, oppure crea/clona una ricetta tua; premi "→ Usa questa ricetta" per caricarla.
4. **Calcola** — Barra percorso guidata `#guided-flow-bar`, chip rapidi volumi/diluizione, 9 acidi + modalità `Cisterna finali` vs `Serbatoio A`, toggle Calcinit agricolo, opzioni avanzate Substrato/Clima/Diluizione asimmetrica, modulo Drenaggio & Ricircolo; premi "Calcola Dosaggi" e ottieni dosi, 3 grafici SVG (in Info tecniche), Modalità Pesata Guidata, link QR `#r=` e stampa White-Label.
5. **Catalogo** — Gestisci **36 fertilizzanti** default + custom (convertitore Ossidi, badge `Reg. 2019/1148` e `CLP`, prezzi, riordino e **scorta**).
6. **Attrezzatura** — Vetrina strumenti fertirrigazione (19 schede con filtri, Starter Kit e link affiliati Amazon `#ad`).
7. **Dati** — **Registro Lotti CSV**, **Intestazione Studio PDF**, esporta/importa backup JSON `schemaVersion: 2`, ripristino di fabbrica e statistiche.

Elementi trasversali dell'interfaccia:

- **Barra percorso guidata (`#guided-flow-bar`)** nelle fasi operative (`Acqua → Ricette → Calcola → Pesata`).
- **Selettore lingua IT/EN** nell'header (persistito in `fc_lang`).
- **Tooltip informativi** (icona ⓘ) sui parametri delicati come diluizione e pH finale.
- **Toast** di conferma/errore per le operazioni di salvataggio.
- **Modali** per ingredienti, ricette, **Modalità Pesata Guidata** e conferme eliminazione.
- Accessibilità: ruoli ARIA su tab e modali, navigazione da tastiera sulle tab, `aria-label` sui pulsanti icona.

---

## Capitolo 4 — Scheda Acqua

### 4.1 Cosa si inserisce

L'analisi dell'acqua di partenza (acquedotto, pozzo, osmosi):

- **EC** (mS/cm), **pH** e **temperatura** (°C, default 20);
- ioni in mg/L: **Ca²⁺, Mg²⁺, K⁺, Na⁺, SO₄²⁻, Cl⁻, HCO₃⁻, NO₃⁻, Fe**, più i micronutrienti opzionali disciolti (**B, Mn, Zn, Cu**).

### 4.2 Preset rapidi e profili personali

Sei preset precompilati: **Ottima (EC 0.1)**, **Acquedotto medio**, **Acqua dura**, **Osmosi inversa**, **Piovana** e **Personalizzata** — selezionabili anche one-click dalla scheda *Guide* per entrare direttamente in *Ricette*. Accanto ai preset generici, l'utente può salvare le proprie analisi con un nome (`fc_acqua_profili`) e richiamarle con un click.

### 4.3 Come viene usata l'acqua nel calcolo

L'acqua non è un semplice dato informativo — entra in cinque punti del motore:

1. **Ribilanciamento sul profilo della ricetta** (`correggiDosi` in modalità grammi, oppure direttamente nei target nel solver): la ricetta definisce un *profilo* in mg/L pensato per acqua pura. Le dosi dei sali macro e dei relativi micro vengono **ri-risolte** (vedi `risolviMacro`, Capitolo 9) perché *sali + acqua + acido* riproducano quel profilo. I solfati e i nitrati dell'acqua sono convertiti in unità elementari (SO₄→S con `MM.S/96.06`, NO₃→N con `MM.N/62.00`), mentre eventuali Fe/B/Mn/Zn/Cu disciolti riducono i relativi sali mono-elemento (incluso `FeSO4`). Se la ricetta usa un mix multi-micro (`MixCh`/`MixNoFe`) e l'acqua porta già un micro oltre il target (es. Boro), il mix viene ridotto in base all'elemento più vincolante e gli altri micro vengono reintegrati con sali singoli in scorta (chelati Fe/Mn/Zn/Cu, `H3BO3`, `NaMoO4`); se un elemento non è reintegrabile la riduzione si ferma mantenendolo ≥ 75% del target, e resta l'avviso di sicurezza (Boro > 0.5 mg/L). In modalità grammi `correggiDosi` applica anche lo scaling **Clima/VPD** (`ecScale`, `caBoost`, `bBoost` su target, dosi iniziali e micro) e lo scambio **Calcinit** `CaN → CaNAgr` a parità di Ca, anche senza analisi dell'acqua. La tabella **"Fedeltà alla ricetta"** mostra elemento per elemento ricetta (scalata) → ottenuto.
2. **Neutralizzazione dei bicarbonati**: se HCO₃⁻ > 50 mg/L il motore prescrive i **mL/L di acido** (tra **9 opzioni**: `Auto`, `Mix H₃PO₄ + HNO₃`, `HNO₃ 38%/53%/60%`, `H₃PO₄ 75%/85%`, `H₂SO₄ 38%/50%`) dimensionati sul pH target in cisterna finale o in Serbatoio Concentrato A (`fc_acido_modo`, con check chelati `pH < 2.5`). Con acqua osmotica o piovana a bassissimo tampone (`HCO₃⁻ < 20 mg/L`), viene proposto il dosaggio tampone `KHCO₃`.
3. **Rischio calcite (CaCO₃)**: il Ca totale e i carbonati dell'acqua (speciati con Henderson-Hasselbalch) vengono confrontati col Ksp della calcite dipendente dalla temperatura, sia sull'acqua sia nella soluzione finale.
4. **EC e bilancio ionico finali**: l'EC dell'acqua si somma a quella dei sali e al contributo netto dell'acido (`acidoDeltaEc`); Na e Cl (da acqua e sali) entrano nei controlli di salinità adattati al substrato selezionato.
5. **Temperatura operativa** (`tcAcqua`): tutti gli indici di saturazione, Ksp e solubilità dei sali usano la temperatura dichiarata dell'acqua, affiancati dal controllo preventivo a freddo notturno (10 °C) con split automatico A↔B dei nitrati.

### 4.4 Persistenza

I valori inseriti vengono salvati automaticamente in `localStorage` (chiave `fc_acqua`) a ogni modifica e ricaricati all'apertura: l'analisi dell'acqua si inserisce una volta sola.

---

## Capitolo 5 — Scheda Ricette

### 5.1 Ricette predefinite (built-in)

L'app include **11 colture** con fasi di crescita complete, calibrate per coco coir:

| Coltura | Fasi | Note caratteristiche |
|---|---|---|
| 🍅 Pomodoro | 4 (trapianto → veg → frutto → lavaggio) | Ca e K alti in fruttificazione, K/Ca ≈ 1.8 contro il marciume apicale (BER) |
| 🥬 Lattuga | 3 | N alto, Ca contro tip-burn, EC bassa |
| 🌿 Basilico | 3 | Mg elevato per gli oli essenziali |
| 🫑 Peperone | 3 | K alto in fruttificazione, sensibile a BER |
| 🥒 Cetriolo | 3 | Richiesta K molto alta, crescita rapida |
| 🍓 Fragola | 3 | Ca per struttura frutto, EC medio-bassa |
| 🌿 Cannabis/Canapa | 5 (cloni → veg → stretch → flora → flush) | N alto in veg, P+K alti in flora |
| 🍆 Melanzana | 3 | Come peperone ma più Ca |
| 🥒 Zucchina | 3 | N e K alti, ciclo breve |
| 🌱 Spinacio | 3 | N più alto tra le orticole |
| 🥗 Rucola | 2 | Ciclo brevissimo |

Ogni **fase** contiene: nome e icona, range EC e pH consigliati, nota agronomica con i target in mg/L (es. "Ca=140 K=254 P=39 Mg=30 N≈204") e l'elenco dei sali con le dosi in g/1000 L. Nel codice sono l'array `PIANTE_BUILTIN`; ogni dose è già "risolta" (i profili sono stati derivati dai range di letteratura riportati nei commenti).

Selezionando pianta → fase compaiono la **composizione** (tabella sali + profilo elementare calcolato + costo per 1000 L) e le **note agronomiche**; il pulsante **→ Calcola** trasferisce tutto nella scheda Calcola.

### 5.2 Ricette personalizzate

Tre vie per crearle:

- **+ Nuova Ricetta**: da zero, col modale dedicato (nome, emoji, note, N fasi).
- **✏️ Clona e modifica**: duplica una ricetta predefinita in una custom modificabile (le built-in non si toccano mai — restano il riferimento).
- **Import JSON** dalla scheda Dati.

### 5.3 Due modalità per fase: "grammi" e "target"

Ogni fase di una ricetta custom può lavorare in due modi (`modo: 'grammi' | 'target'`):

- **Grammi** — indichi direttamente i sali e le dosi. È la modalità delle ricette built-in: pieno controllo, il motore verifica e corregge.
- **Target** — indichi gli **obiettivi in mg/L per elemento** (N, P, K, Ca, Mg, Fe, Mn, Zn, B, Cu, Mo) e lasci che sia il **solver NNLS** (Capitolo 9) a scegliere i sali e le dosi. L'editor accetta i target sia in **mg/L** sia in **mmol/L** con conversione bidirezionale automatica (`setTargetMg`/`setTargetMol`).

Quando una fase target viene caricata in Calcola, la variabile `window._targetAttivo` segnala a `calcola()` di invocare il solver invece di usare dosi manuali.

---

## Capitolo 6 — Scheda Calcola

### 6.1 Parametri impianto & Opzioni Agronomiche

- **Volume Serbatoio A e B** (litri) — e **C** se attivato, con chip rapidi (`100 L`, `200 L`, `500 L`, `1000 L`).
- **Fattore di diluizione 1:X** — Simmetrico per tutti i serbatoi oppure **asimmetrico per singolo serbatoio** (pompe Dosatron indipendenti per Serb. B/C tramite `#chk-dil-asim`).
- **Acido per i bicarbonati & Modalità iniezione** — **Automatico**, **Mix automatico (`H₃PO₄ + HNO₃`)**, oppure 7 acidi singoli forzati (**HNO₃ 38% / 53% / 60%**, **H₃PO₄ 75% / 85%**, **H₂SO₄ 38% / 50%**); modalità in **Cisterna finale** (`#vol-cisterna`) o direttamente in **Serbatoio Concentrato A** (con controllo degradazione chelati `pH < 2.5`).
- **Opzioni Agronomiche Avanzate (`#agro-adv-details`)** — Profili substrato (**Coco Coir**, **Lana di roccia / Perlite**, **Idroponica NFT / DWC**) e **Clima & VPD** (**Standard**, **Inverno +20% EC / ↑N / ↑B**, **Estate −15% EC / ↑Ca / NH₄ ≤ 5%**), più toggle **Calcinit agricolo** (`CaNAgr 15.5% N + 19% Ca` vs grado laboratorio).
- **pH soluzione finale** — Il pH mantenuto in coltura (default **5.8**, `PH_DEFAULT`). Governa precipitazione fosfati, dose acido e stabilità competitiva dei chelati di ferro.
- **Modulo Drenaggio & Ricircolo (`#drenaggio-wrap`)** — Calcolo live di **Drenaggio % (`runoff`)**, **ΔEC (Scolo − Ingresso)** e alert automatici su lisciviazione, accumulo salino o deriva pH.

### 6.2 Tabella "Sali da Preparare"

La lista dei sali in gioco, editabile riga per riga (sale dal catalogo, dose in g/1000 L, prezzo €/kg). Si popola caricando una ricetta o manualmente ("+ Aggiungi sale"). Gli ingredienti **non disponibili in scorta** vengono evidenziati in rosso e compare la **barra "Ricalcola con gli ingredienti disponibili"**: il profilo elementare della ricetta viene ri-risolto con i soli sali in scorta e una card riporta sali aggiunti, dosi adattate, profilo prima → dopo ed elementi non coperti. Vedi §8.5.

### 6.3 La pipeline di calcolo

Premendo **⚗️ Calcola Dosaggi**, `calcola()` esegue in ordine:

1. **Validazione input** (`validaInput`): volumi > 0, diluizione sensata, dosi numeriche; errori bloccanti mostrati in lista.
2. **Modalità target?** Se attiva, `solverTarget` genera le righe (acqua, clima/substrato e acido già conteggiati). Il solver viene rieseguito a **ogni** calcolo.
3. **Correzione acqua** (`correggiDosi`, solo se le dosi non sono già nette): ri-risolve macro e micro disciolti sul profilo della ricetta (§4.3).

Lo stato della tabella sali è esplicito (`statoCalc`): `target`, `nette`, `saltaBilanciamento`.
4. **Auto-risoluzione** (`autoRisolvi`): assegna A/B/C, sposta incompatibili, gestisce split nitrati a freddo 10 °C, prescrive acido/cisterna, verifica chelati in Serb. A `< pH 2.5` e propone Serb. C o diluizione sicura (Capitolo 8).
5. **Verifica di sicurezza** (`verificaSicurezza`): controlli per serbatoio e soluzione finale (Capitolo 10).
6. **Auto-bilanciamento** (`autoBilanciaSali`): riduce selettivamente le dosi solo in caso di conflitti critici residui.
7. **Rendering del risultato & Snapshot**: salva `_lastCalcSnapshot` + `fc_last_calc` per Pesata Guidata, QR `#r=` e scorciatoia *Riprendi ultima ricetta*.

### 6.4 Il risultato

Dopo il calcolo restano immediatamente visibili **verdetto, dosi per serbatoio (rispettando le diluizioni asimmetriche A/B/C), riepilogo con i costi, correzione pH/acido (con mL per cisterna o Serb. A), eventuale pulsante tampone `KHCO₃` per osmosi, gestione pH in coltura e procedura operativa con calcolo del *Volume Displacement* (`0.55 L/kg` di acqua spostata dai sali)**. Tutte le schede tecniche — inclusa la card **📊 Grafici Agronomici Interattivi (`#card-grafici-svg`, 3 grafici SVG)**, **Soluzione finale**, **Fedeltà**, **Verifica Chimica Precisa**, **Anti-Precipitazione**, **Bilancio Ionico**, **Rapporti Agronomici**, **Contributo per Sostanza** e **Audit** — sono raggruppate nel pannello **"🔬 Info tecniche"** (chiuso dopo ogni calcolo per non affollare l'interfaccia).

La barra azioni offre: 🖨️ **Stampa Scheda White-Label / QR**, ⚖️ **Modalità Pesata Guidata** (con timer e registrazione lotto CSV), 🔗 **Condividi Ricetta (`#r=`)** e 🔬 **Info tecniche**.

---

## Capitolo 7 — Il motore chimico

È la parte che distingue FertiQuota da un foglio di calcolo. Tutto il motore è nelle righe 2902–3608 e usa la termodinamica delle soluzioni con benchmark verso PHREEQC/Visual MINTEQ, non soglie empiriche.

### 7.1 Costanti e dipendenza dalla temperatura

- `MM` — masse molari degli elementi (Ca 40.078, Mg 24.305, K 39.098, N 14.007, P 30.974, S 32.06…).
- `LAMBDA` — conduttività molari limite degli ioni (Kohlrausch) **e delle coppie ioniche cariche 1:1** (`KSO4`, `NaSO4`, `CaHCO3`, `MgHCO3`, `CaH2PO4`, `MgH2PO4`) per il calcolo EC.
- `PH_DEFAULT` = 5.8 e costanti acido-base integrate nei calcoli: pKa₁ fosfato 2.15, pKa₂ 7.20, pKa₃ 12.35, pKa₁ carbonato 6.35, pKa₂ 10.33, pKa NH₄⁺ 9.25, pKw 14.00 — tutte dotate di helper van 't Hoff dipendenti dalla temperatura (`pka1Phos(T)`, `pka2Phos(T)`, `pka3Phos(T)`, `pka1Carb(T)`, `pka2Carb(T)`, `pkaNH4(T)`, `pkwTemp(T)`). Parametro Debye-Hückel `debyeHuckelA(T)` calcolato da permittività dielettrica e densità dell'acqua (`≈ 0.509` a 25 °C).

### 7.2 Speciazione ionica accoppiata (`speciate` & `speciateFull`)

Converte il profilo in ppm in **molarità per specie libera**, risolvendo in modo autoconsistente (`speciateFull`, iterazione smorzata a 25 passi):

- il fosforo tra `H₃PO₄` / `H₂PO₄⁻` / `HPO₄²⁻` / `PO₄³⁻` e i carbonati tra `HCO₃⁻` / `CO₃²⁻` tramite pKa termodinamici a `T` corretta sulle attività: `[HPO₄²⁻]/[H₂PO₄⁻] = 10^(pH−pKa₂(T))·γ₁/γ₂`;
- **12 coppie ioniche accoppiate** (`CaSO₄⁰`, `MgSO₄⁰`, `KSO₄⁻`, `NaSO₄⁻`, `CaHCO₃⁺`, `MgHCO₃⁺`, `CaCO₃⁰`, `MgCO₃⁰`, `CaH₂PO₄⁺`, `MgH₂PO₄⁺`, `CaHPO₄⁰`, `MgHPO₄⁰`) con `logK(25°C)` e `ΔH` da NIST / PHREEQC `phreeqc.dat` / `minteq.v4`. Su acque dure o ricche di gesso (`15.3 mM CaSO₄`), circa il 32% del Ca²⁺ è complessato come `CaSO₄⁰`, riducendo i falsi positivi di precipitazione e la sovrastima dell'EC ionica;
- l'azoto tra `NO₃⁻` e `NH₄⁺` (NH₄NO₃ = 50/50, MAP = 100%, o `nh4Frac`). La funzione `speciate(s, ph)` senza coppie ioniche è preservata per verifiche analitiche e bilancio di massa sui totali.

### 7.3 Attività: modello ibrido Davies → SIT

Le concentrazioni non bastano nelle soluzioni reali né tantomeno nei concentrati: `ionicStrength` e `speciateFull` calcolano forza ionica `I` e coefficienti di attività `γ` tramite `gammaIon(ion, z, I, freeIons, T)`:

- **`I ≤ 0.15 mol/L`**: equazione di **Davies** dipendente dalla temperatura (`debyeHuckelA(T)`);
- **`I ≥ 0.50 mol/L`**: **Specific Ion Interaction Theory (SIT, Ciavatta / PHREEQC `sit.dat`)** `log₁₀ γ = −A(T)·z²·√I/(1+1.5·√I) + Σ ε(ion, j)·m_j`, catturando le interazioni specifiche ad alta salinità nelle madri 1:100–1:200;
- **`0.15 < I < 0.50`**: fusione log-lineare continua tra Davies e SIT; per le specie neutre vale il termine Setschenow (`10^(0.1·min(I,4))`).

### 7.4 Prodotti di solubilità dipendenti dalla temperatura

- **Calcite (`CaCO₃`)**: correlazione di Plummer-Busenberg (`kspCalcite`, esotermica).
- **Brushite (`CaHPO₄·2H₂O`)**: correlazione di Gregory, Moreno & Brown (1970) `ln Ksp = −8403.5/T + 41.863 − 0.096787·T` (`kspCaHPO4`).
- **Gesso (`CaSO₄·2H₂O`)**: `Ksp(25°C) = 2.63×10⁻⁵` (`log Ksp = −4.58`, `ΔH = −0.45 kJ/mol`, allineato a PHREEQC con speciazione `CaSO₄⁰`).
- **Struvite (`MgNH₄PO₄`)**: dissoluzione endotermica (`Ksp = 4.365×10⁻¹⁴`, `ΔH = +22.6 kJ/mol`).
- **Fasi fosfatiche alcaline/concentrate e idrossidi**: **ACP** (`Ca₃(PO₄)₂(am)`, `log Ksp = −25.5`), **OCP** (`Ca₄H(PO₄)₃·2.5H₂O`, `log Ksp = −46.9`) e **Brucite** (`Mg(OH)₂`, `log Ksp = −11.16`), calcolati in spazio `log₁₀` per evitare underflow numerici.

### 7.5 Indice di saturazione (SI), pH bilancio protonico e solubilità nei concentrati

Per ogni fase: `SI = log₁₀(IAP / Ksp(T))` sulle attività libere da `speciateFull`.
- `stimaPhSerbatoio(righeSerb, dil, Tc)` risolve per **bisezione il bilancio protonico reale** (`totH` rispetto a `H₂O, H₂PO₄⁻, NH₄⁺, H₃BO₃, H₄SiO₄` con `pKa(T)` e `γ`) nei singoli serbatoi concentrati (restituendo `6.0` per soli sali neutri, `~1.3–2.3` con `HNO₃/H₃PO₄/H₂SO₄`, `~4.3–4.5` con `KH₂PO₄/MAP`, `>11.5` con `KOH/K₂SiO₃`).
- `verificaSolubilitaSerb` verifica la solubilità singola (`SOLUBILITA_G_L`), lo **ione comune esteso** per **`K₂SO₄`**, **`KNO₃`** e **`KH₂PO₄`**, ed esegue un **controllo notturno a 10 °C** segnalando con avviso non bloccante i concentrati che cristallizzerebbero col raffreddamento notturno in serra.

### 7.6 EC e bilancio ionico

- `ecFromIons`: EC dalla somma delle conduttività molari delle specie, con correzione di forza ionica `1/(1+0.5√I)`.
- In parallelo esistono i coefficienti empirici per prodotto (`EC_COEFF_GLOBAL`, mS/cm per g/L) derivati da Kohlrausch con fattore di Onsager (~0.88 per elettroliti 1:1, ~0.60 per MgSO₄ per l'ion-pairing) — usati per l'EC "attesa" della miscela.
- `meqBalance`: somma cationi vs anioni in meq/L; uno sbilancio segnala un profilo incoerente.

### 7.7 pH sicuro suggerito

`phSicuroFinale` cerca il pH massimo a cui CaHPO₄ e struvite restano sotto saturazione nella soluzione finale: se il pH impostato è troppo alto, il motore suggerisce di **abbassare il pH invece di tagliare le dosi** (che rovinerebbe il profilo nutritivo).

---

## Capitolo 8 — Automatismi

### 8.1 Assegnazione automatica dei serbatoi

L'utente **non sceglie mai il serbatoio**: la regola base (`assegnaSerbatoi`) è

- sali di **calcio** (Ca(NO₃)₂, CaCl₂) senza fosfati né solfati → **Serbatoio B**;
- **tutto il resto** (fosfati, solfati, chelati, micro, acidi) → **Serbatoio A**;
- **silicato di potassio** e **KOH (base forte)** → **Serbatoio C** se attivo, altrimenti B (silicato) o A (KOH) con la richiesta del serbatoio C.

**Serbatoio C automatico.** Ogni calcolo parte da 2 serbatoi; se `checkNeedSerbC` trova incompatibilità che A e B non possono separare (es. silicato con Ca e fosfati, CaSO₄ nel concentrato) il calcolo **attiva da solo il Serbatoio C** e ridistribuisce le dosi su 3 soluzioni madri, spiegando il motivo nel riquadro viola. Da lì l'utente può togliere la spunta (torna a 2 serbatoi, il conflitto resta segnalato) o impostare il volume del C; una scelta manuale resta valida per la sessione (`serbCManuale`).

È la classica separazione A/B della fertirrigazione: il calcio non deve mai incontrare fosfati e solfati nel concentrato.

### 8.2 La matrice di incompatibilità

Due livelli di rilevamento (`coppiaIncompatibile`):

1. **`INCOMPAT_MATRIX`** — ~40 coppie note per ID con gravità (C = critica, A = avviso), precipitato atteso e spiegazione chimica. Copre: Ca+fosfati (CaHPO₄), Ca+molibdato (CaMoO₄), silicato+Ca/P/acidi/chelati/Mg (CaSiO₃, gel di acido silicico, Mg(OH)₂), **KOH**+acidi/fosfati/NH₄/Mg/Ca/FeSO₄/chelati (sviluppo NH₃, idrossidi insolubili, reazione violenta), FeSO₄+fosfati (vivianite), micro-solfati+fosfati, chelati+Fe²⁺ libero.
2. **Gruppi ionici** (`classificaGruppiIonici` + `GRUPPI_INCOMPAT`) — ogni sale, **anche custom**, viene classificato per gruppi (`Ca`, `Mg`, `NH4`, `PO4`, `SO4`, `SiO3`, `ACID`, `BASE`, `CHELATO`, `Fe2`, `MoO4`) in base a ID e composizione elementare; le regole tra gruppi catturano le incompatibilità dei sali aggiunti dall'utente (anche sali Ca+Mg/NH₄/Si/MoO₄ custom) che la matrice per ID non conosce.

### 8.3 L'auto-solver (`autoRisolvi`)

Dopo l'assegnazione base, in sequenza:

1. **Bicarbonati**: se HCO₃⁻ > 50 mg/L, prescrive i mL/L di acido (HNO₃ o H₃PO₄) nell'acqua di diluizione, dimensionati sul pH target (`calcAcidVolume`, Henderson-Hasselbalch). Se invece l'acqua ha **bassa alcalinità** (HCO₃⁻ ≤ 50 mg/L) ma pH sopra il target, non prescrive una dose fissa — con poco tampone il pH crolla con quantità minime — ma consiglia di aggiungere acido *goccia a goccia misurando*.
2. **Separazione per gravità**: ogni sale ha un punteggio di conflitto nel suo serbatoio (critico = 10, avviso = 1; da matrice per ID **e** per gruppo ionico, quindi anche i sali custom). Si sposta, una alla volta, la riga il cui spostamento riduce di più il punteggio totale: ogni mossa lo abbassa strettamente, quindi il ciclo termina e non oscilla. Se nessuno spostamento migliora (es. silicato senza serbatoio C) le righe restano dove sono — Ca e fosfati restano separati — e il conflitto residuo viene segnalato.
3. **Solfati e gesso**: se un serbatoio resta con SI CaSO₄ > −0.5, MgSO₄/K₂SO₄ vengono spostati in un serbatoio senza calcio.
4. **NH₄**: se l'N ammoniacale supera il 10% dell'N **totale** (sali + nitrato dell'acqua + N dell'acido), `capNH4NO3` riduce NH₄NO₃ e gli altri sali ammoniacali non-fosfatici (anche custom con `nh4Frac`) preservando il MAP per il P, fino a rientrare entro il 10%.
5. **Verifica SI e solubilità nel concentrato**: se anche dopo gli spostamenti (inclusa separazione struvite quando il serbatoio C è attivo) un serbatoio resta sovrasaturo o supera la solubilità di un singolo sale/ione comune K₂SO₄, calcola la **diluizione massima sicura** e la propone, oppure segnala la necessità del **serbatoio C** (`checkNeedSerbC`).

Ogni intervento è tracciato in una lista `interventi` mostrata all'utente: l'app non fa mai nulla in silenzio.

### 8.4 Auto-bilanciamento (`autoBilanciaSali`)

Ultima rete di sicurezza: se la verifica fallisce ancora, un loop iterativo **riduce selettivamente le dosi** dei sali che alimentano il composto sovrasaturo (es. meno CaN e meno KH₂PO₄ se il problema è CaHPO₄) fino a riportare il SI sotto soglia: in automatico SI ≤ −0.05 nel concentrato (si tolgono i soli conflitti critici); con il pulsante "Bilancia" l'obiettivo è l'ampio margine (−0.5). Il bilanciamento lavora sulle dosi **nette** (già corrette per l'acqua), le stesse che il calcolo verifica. Se converge:

- le nuove dosi vengono applicate e riverificate;
- un **report delle deviazioni** mostra elemento per elemento lo scostamento dal profilo originale (`renderBilanciaReport`);
- l'utente può accettare (`applicaBilanciamento`) o tornare alle dosi originali (`ripristinaDosiOriginali`).

### 8.5 Ricalcolo con la scorta reale

`ricalcolaConDisponibili` (→ `sostituisciNonDisponibili`) incrocia la ricetta con la scorta di magazzino e **ri-risolve il profilo elementare** con i soli sali disponibili: i macro col solver (regolarizzato verso le dosi originali, CaCl₂ escluso se non era già nella ricetta), i micro mancanti con sali singoli. La vecchia logica sostituiva ogni sale con quello a % più alta dell'elemento "principale": MgSO₄ diventava MnSO₄ (112 mg/L di Mn!) e KH₂PO₄ diventava K₂SO₄ (P azzerato). Il report elenca sali aggiunti, dosi adattate, profilo prima → dopo ed elementi non coperti (>10% sotto la ricetta, oltre a Si ecc. se nessun sale in scorta li fornisce).

### 8.6 Gestione pH in coltura

Oltre alla correzione dell'acqua di partenza (§8.3), i risultati includono una card **"Gestione pH in coltura"** che anticipa come il pH in zona radicale si muoverà *nel tempo*, sulla base della **frazione ammoniacale** della ricetta (`nh4frac = NH₄ / N totale`):

- **NH₄⁺ alto** (> 10%): il pH **tenderà a scendere** — l'assorbimento radicale di ammonio e la sua nitrificazione rilasciano H⁺. La card invita a monitorare il pH del **drenaggio** e, se scende sotto ~5.5, a ridurre la quota ammoniacale o alzare leggermente il pH del feed.
- **Azoto quasi tutto nitrico** (< 3%): il pH **tenderà a salire** — l'assorbimento di NO₃⁻ rilascia ioni alcalini. Se il drenaggio supera ~6.5, si abbassa il pH del feed con un filo di acido.
- **Quota bilanciata** (fra i due): deriva contenuta.

La card ricorda inoltre il target del feed per coco (pH 5.5–6.2), che la misura di riferimento è il **pH del drenaggio** e come intervenire (giù: HNO₃/H₃PO₄ diluiti; su: KOH molto diluito, con DPI). È un avviso agronomico, non un automatismo: non modifica le dosi.

---

## Capitolo 9 — Il solver a target (NNLS)

Quando una fase è in modalità **target**, il problema diventa: *dati gli obiettivi in mg/L per N, P, K, Ca, Mg (e opzionalmente S), quali dosi dei sali disponibili li approssimano meglio, senza dosi negative?* Lo stesso motore (`risolviMacro`) è usato anche dalla correzione per l'acqua (§4.3) e dal ricalcolo con la scorta (§8.5).

### 9.1 Formulazione

È un problema di **minimi quadrati non negativi** (Non-Negative Least Squares):

- matrice A [elementi × sali]: A[i][j] = frazione dell'elemento i nel sale j, pesata (§9.2);
- vettore b: i target **finali** meno gli apporti già presenti (acqua, acido prescritto, sali fissi);
- righe di regolarizzazione (Tikhonov) verso dosi di riferimento: le dosi della ricetta nella correzione acqua/scorta, zero nel solver a target. Nelle direzioni che i target non vincolano il solver resta vicino alla ricetta invece di saltare a un vertice arbitrario; aggiungere un sale nuovo "costa" ~1 mg/L di errore ogni 100 g/1000 L;
- vincolo: dosi ≥ 0; vincolo NH₄ ≤ 10% dell'N totale finale (i portatori di NH₄ vengono scalati e fissati, il resto ri-risolto).

Implementazione: `gaussSolve` (eliminazione gaussiana con pivoting) → `lsq` (equazioni normali con ridge **relativo** 1e-12, senza bias) → `nnls`, algoritmo active-set di **Lawson-Hanson**: a differenza dell'euristica precedente, che escludeva per sempre la variabile più negativa, le variabili possono rientrare nel set passivo e la soluzione soddisfa le condizioni KKT (verificato in S19).

### 9.2 Pesi per elemento

Ogni riga è pesata con `priorità × 3.16 / max(target, 12)^0.75` (`pow075`): lo schema *variance-stabilizing* bilanciato evita che i grandi numeri (N ~200 mg/L) schiaccino i piccoli (P ~40) mantenendo al contempo la priorità sull'N nelle fasi a basso N pre-raccolta. Le priorità: **Ca 1.25** (marciume apicale), N 1.12, P 1.10, Mg 1.05, K 1.0, **S 0.55**. Lo zolfo è l'anione di bilanciamento: se la fase non ha un target S (campo opzionale nell'editor, 0 = libero) pesa appena 0.08 e tende a zero solo come criterio di spareggio.

### 9.3 Scelte deliberate

- **Solo sali in scorta & Preferenza Calcinit**: macro, Mix Chelati, `MixNoFe`, chelati e micro singoli vengono scelti tra gli ingredienti disponibili; `filtroPoolMacro` gestisce il selettore Calcinit agricolo (`CaNAgr` vs `CaN`) e lascia `CaCl₂` escluso dal solver salvo uso esplicito nella ricetta originale.
- **Acido coerente**: l'N (`HNO₃ 38/53/60%`), il P (`H₃PO₄ 75/85%`) o l'S (`H₂SO₄ 38/50%`) dell'acido prescritto al pH della soluzione finale vengono sottratti dai target.
- **Micro (`risolviMicro` + `valutaStabilitaChelatoFe`)**: il **Mix Chelati** è dimensionato in modo che **nessun** micro (incluso Fe, cappato a `1.25×` del target) superi il proprio target né la soglia di tossicità (Mn 2, Zn 0.5, B 0.5, Cu 0.15 mg/L). Quando `MixCh` perde stabilità competitiva `Ca²⁺ ↔ Fe³⁺` ad alto pH (`phFinale > pH_max`), il solver preferisce `MixNoFe` (se `Cu > 0` e disponibile in scorta) abbinato al chelato di ferro stabile (`FeDTPA` / `FeEDDHA`). I deficit residui vengono colmati con i sali singoli più convenienti per mg di elemento (`CuSO₄`/`CuEDTA`, `MnSO₄`/`MnEDTA`, `ZnSO₄`/`ZnEDTA`, `H₃BO₃`, `Na₂MoO₄`).

---

## Capitolo 10 — La verifica di sicurezza

`verificaSicurezza` è il "collaudo" finale: produce un **audit trail** (ogni controllo con esito e dettaglio, sempre visibile) e la lista dei conflitti con gravità. I controlli:

| # | Controllo | Metodo |
|---|---|---|
| 1 | Coppie incompatibili per serbatoio | Matrice ID + gruppi ionici (`getSale(r.id) \|\| r`), tutte le coppie (con dose > 0) di ogni tank |
| 2 | SI CaSO₄ per serbatoio | `siForIons` con `speciateFull` (coppie ioniche + Davies/SIT), `Ksp(T)` e `stimaPhSerbatoio` per bilancio protonico |
| 2b | SI e solubilità sali nel concentrato | `worstSerbSI` (`CaSO₄`/`CaHPO₄`/struvite/brucite) + `verificaSolubilitaSerb` (`SOLUBILITA_G_L`, ione comune `K₂SO₄`/`KNO₃`/`KH₂PO₄` + avviso freddo notturno 10 °C) + avviso acqua dura per riempimento tank madre |
| 2c | SI nella soluzione finale (incl. ACP/OCP/Brucite) | `siFinaleSoluzione`: oltre a `CaSO₄`, `CaHPO₄`, struvite e `CaCO₃`, calcola SI quantitativi di **ACP** (`Ca₃(PO₄)₂(am)`), **OCP** (`Ca₄H(PO₄)₃`) e **Brucite** (`Mg(OH)₂`); suggerisce pH sicuro (`richiedeAzionePh`) invece del taglio dosi |
| 3 | CaCO₃ dai bicarbonati dell'acqua | IAP vs Ksp calcite(T) su acqua **e** `siFin.CaCO3` nella finale; "GESTITO" solo se l'acido è prescritto e `siFin.CaCO3 ≤ 0`, altrimenti AVVISO |
| 4 | EC del concentrato | Informativo (sali × diluizione + EC dell'acqua): "la sicurezza la fanno gli SI, non soglie EC arbitrarie" |
| 5 | Rapporto NH₄⁺/N totale | Sull'N totale (sali + acqua + acido); oltre il 10% è un AVVISO esplicito |
| 6 | Tossicità micronutrienti | Soglie da letteratura: Mn > 2, Zn > 0.5, B > 0.5, Cu > 0.15 mg/L; oltre 3× la soglia è **critico** (un errore di dosaggio, non una sfumatura) |
| 6b | Stabilità competitiva chelati Fe & acidificazione Serb. A | `valutaStabilitaChelatoFe`: segnala `AVVISO` se `FeEDTA`/`MixCh` o `FeDTPA` supera il proprio `pH_max` ridotto dall'antagonismo col `Ca²⁺` totale, o se l'iniezione diretta di acido in Serb. A porta il concentrato sotto `pH 2.5` (`stimaPhSerbatoio`) |
| 7 | Salinità Na/Cl & Boro acqua | Acqua + sali (il Cl del CaCl₂ è incluso); soglie adattabili per substrato/clima (`coco` 50/100, `rockwool` 70/140, `hydro` 90/160 mg/L) + alert dedicato se il Boro in acqua supera 0.5 mg/L |

Esiti possibili per check: **OK**, **AVVISO** (gravità A), **CONFLITTO** (gravità C, bloccante per il giudizio "sicuro"), **GESTITO** (problema presente ma già risolto da una prescrizione, es. acido per i bicarbonati), **INFO**.

Il verdetto complessivo `sicuro` è vero solo senza conflitti critici; in caso contrario parte l'auto-bilanciamento (Capitolo 8.4) e/o vengono mostrati i rimedi suggeriti (pH, diluizione, serbatoio C, riduzione dosi).

---

## Capitolo 11 — Scheda Catalogo

### 11.1 Il catalogo di fabbrica

**36 prodotti** (`SALI_DEFAULT`) in tre categorie, con badge normativi testuali (`Reg. 2019/1148` e classificazioni `CLP`, zero `<svg>` in `#catalogo-list`):

- **Macro**: Ca(NO₃)₂·4H₂O, Nitrato di Calcio Agricolo (`CaNAgr`, tipo YaraTera Calcinit 15.5% N + 19% Ca), Nitrato di Calcio Liquido (`CaNLiq`), KNO₃, Mg(NO₃)₂·6H₂O, MgSO₄·7H₂O, KH₂PO₄, MAP, K₂SO₄, NH₄NO₃, Solfato Ammonico `(NH₄)₂SO₄`, CaCl₂·2H₂O;
- **Micro**: Fe-EDTA 13%, Fe-DTPA 11%, Fe-EDDHA 6%, Mix Chelati (Fe+Mn+Zn+Cu+B+Mo), Mix Micro senza Ferro (`MixNoFe` — ideale a pH > 6.5 insieme a `FeDTPA`/`FeEDDHA`), FeSO₄·7H₂O, MnSO₄·H₂O, Chelato `Mn-EDTA 13%`, ZnSO₄·7H₂O, Chelato `Zn-EDTA 15%`, Solfato di Rame `CuSO₄·5H₂O`, Chelato `Cu-EDTA 15%`, H₃BO₃, Na₂MoO₄·2H₂O;
- **pH/Additivi**: HNO₃ `38%`/`53%`/`60%`, H₃PO₄ `75%`/`85%`, H₂SO₄ `38%`/`50%`, KOH 50%, Bicarbonato di Potassio `KHCO₃` (tampone RO), K₂SiO₃ ~49% (liquidi con densità per il dosaggio in mL).

Ogni prodotto ha: `id`, nome con formula, categoria, **composizione elementare in %** (`el`), coefficiente EC (`ecC`), dose tipica g/1000 L, prezzo €/kg e una **nota tecnica**.

### 11.2 Funzioni

- **Scorta magazzino**: ogni ingrediente ha un interruttore "disponibile/non disponibile" (`scorta`, un `Set` persistito). È il dato usato dal ricalcolo con disponibili.
- **CRUD completo & Convertitore Ossidi**: nuovi ingredienti custom col modale — nome, categoria, **composizione completa in %** (15 elementi) con selettore **Ossidi → Elementare** (`P₂O₅ × 0.4364`, `K₂O × 0.8301`, `CaO × 0.7147`, `MgO × 0.6030`, `SO₃ × 0.4005` e anteprima live), **% di N ammoniacale**, flag **prodotto liquido con densità**, prezzo, dose tipica e note; modifica ed eliminazione (con conferma). Il coefficiente EC viene stimato automaticamente (`stimaEcC`).
- **Prezzi** → alimentano il calcolo dei costi per batch e per 1000 L (anche per il solo costo acido quando i prezzi dei sali sono a 0).
- **Stampa catalogo** e **scheda miscela** (`stampaMiscelaDaRisultato` con escaping XSS `esc()` su tutti i testi estratti dal DOM).
- Nota UI: il serbatoio **non si imposta a mano** — lo decide il calcolatore dalle regole di compatibilità.

### 11.3 Versioning del catalogo

`CATALOG_VERSION` (`6`: estensione a 36 sali con `CaNAgr`, `CaNLiq`, `(NH₄)₂SO₄`, `MixNoFe`, chelati Mn/Zn/Cu, `CuSO₄`, `HNO₃ 53%/60%`, `H₃PO₄ 85%`, `H₂SO₄ 50%` e `KHCO₃`, più flag `reg1148`/`clp`) gestisce gli aggiornamenti: quando la chimica dei default cambia in una nuova versione del file, al primo avvio il catalogo salvato viene **ri-basato sui default correnti** conservando prezzi, note, dosi personalizzate, sali custom con ID sicuro (`isSafeId`) ed eventuali composizioni default intenzionalmente personalizzate dall'utente (`_elCustom`). La stessa politica vale per l'import (`cleanNum` sui campi numerici).

---

## Capitolo 12 — Scheda Dati

- **⬇ Esporta**: scarica un JSON (`schemaVersion: 2`, `_meta.version: "2.0"`) con catalogo, scorta, ricette personalizzate, analisi acqua corrente, profili acqua salvati, preferenze acido/Calcinit, registro lotti e intestazione studio White-Label — backup o condivisione della configurazione tra dispositivi/utenti (senza mai esportare `fc_gdpr_consent`).
- **⬆ Importa**: carica un JSON esportato (v1 o v2). Le ricette e gli ingredienti custom vengono **uniti** agli esistenti; i valori numerici sui sali default vengono sanificati con `cleanNum` e le eventuali personalizzazioni `_elCustom` validate con `normalizeImportedEl`. Ogni campo importato (inclusi lotti e intestazione studio) è normalizzato e sanificato (`normalizeImportedEl`, `normalizeImportedFase`, `stripTags`, `isSafeId`).
- **📒 Registro Lotti & Fertirrigazioni (`#card-lotti`)**: tabella storico batch salvabili dalla Modalità Pesata Guidata (`fc_lotti`, max 100 voci), esportabile in **CSV** (`esportaLottiCSV`) per quaderno di campagna o azzerabile.
- **🏢 Intestazione Studio Agronomico (`#card-studio`)**: campi opzionali (studio, agronomo/consulente, recapito, nota fissa) persistiti in `fc_studio` per intestare le stampe A4/PDF White-Label.
- **↺ Reset**: ripristino completo ai valori di fabbrica (catalogo 36 default, scorta piena, zero ricette custom, **cancellazione profili acqua salvati, registro lotti, intestazione studio e ultima ricetta rapida**, ripristino acqua `media`, azzeramento `fc_acido`→`auto`, `fc_acido_modo`→`cisterna`, `fc_use_calcinit`→`false`, substrato→`coco`, clima→`standard`, diluizione simmetrica e Serbatoio C→off) con doppia conferma.
- **📊 Stato attuale**: contatori live (ingredienti, disponibili in scorta, ricette custom, ricette predefinite).
- Link donazione PayPal (l'app è gratuita; link affiliati Amazon `#pubblicità`/`#ad` e statistiche GA4 opzionali con consenso GDPR).

---

## Capitolo 13 — Stampa e output operativi

Due output cartacei autonomi privi di banner o link commerciali (`amazon.`/`tag=` mai inclusi):

1. **Scheda miscela** (`stampaMiscela` / `stampaMiscelaDaRisultato`): generata in una nuova finestra (`window.open`, con fallback via iframe `lanciaStampaIframe` se il browser blocca i popup), riporta eventuale **banner White-Label dello Studio Agronomico** (`getStudioData()`), **QR Code SVG offline** (`renderQrSvg`) con URL di ripristino rapido `#r=...`, parametri impianto, dosi per serbatoio in grammi reali (rispettando eventuali diluizioni asimmetriche A/B/C), riepilogo EC/costi, indici di saturazione, box **Sicurezza Concentrati & Conformità Normativa** (DPI, divieto miscela concentrati e avviso **Reg. UE 2019/1148** se la formulazione impiega precursori regolamentati) e procedura con caselle di spunta.
2. **Catalogo** (`stampaCatalogo`): stampata direttamente tramite iframe dedicato (`lanciaStampaIframe`, senza popup) con l'elenco ingredienti, composizioni, prezzi e note.

Il CSS contiene inoltre regole `@media print` per la stampa diretta della pagina (nasconde header, tab, barra guidata `#guided-flow-bar` e pulsanti) ed affianca alla scheda l'apertura interattiva di `#modal-pesata` (**Modalità Pesata Guidata** con timer e spunta live).

---

## Capitolo 14 — Persistenza dati e sicurezza del codice

### 14.1 Dove stanno i dati

Tutto in `localStorage` del browser — nessun dato lascia il dispositivo:

| Chiave | Contenuto |
|---|---|
| `fc_lang` | Lingua interfaccia (`it`/`en`) |
| `fc_acqua` | Analisi acqua corrente (16 parametri inclusi B, Mn, Zn, Cu) |
| `fc_acqua_profili` | Profili acqua salvati dall'utente (nome + analisi) |
| `fc_catalogo` | Catalogo ingredienti (default modificati + custom, inclusa conversione ossidi) |
| `fc_catalogo_v` | Versione del catalogo per la migrazione (`CATALOG_VERSION = 6`) |
| `fc_ricette` | Ricette personalizzate |
| `fc_scorta` | ID degli ingredienti disponibili in magazzino |
| `fc_acido` | Acido scelto per i bicarbonati (`auto` / `mix` / `HNO3` / `HNO3_53` / `HNO3_60` / `H3PO4` / `H3PO4_85` / `H2SO4` / `H2SO4_50`) |
| `fc_acido_modo` | Modalità dosaggio acido (`cisterna` / `serbA`) |
| `fc_use_calcinit` | Preferenza nitrato di calcio agricolo (`CaNAgr` Calcinit vs `CaN`) |
| `fc_last_calc` | Snapshot e link `#r=` dell'ultimo calcolo per «Riprendi ultima ricetta» |
| `fc_lotti` | Registro lotti preparati dalla Modalità Pesata Guidata |
| `fc_studio` | Intestazione Studio Agronomico White-Label per le stampe A4/PDF |
| `fc_gdpr_consent` | Consenso granulare GDPR (necessari/analytics/ads, ID ricevuta, scadenza 180 gg) |

Attenzione: `localStorage` è **per browser e per origine** — aprendo il file da un percorso diverso o in un altro browser i dati non seguono. Per trasferirli si usa l'export JSON.

### 14.2 Robustezza e sicurezza

- **`safeParse`**: ogni lettura da localStorage è protetta — un dato corrotto degrada ai default invece di bloccare lo script a livello top-level (che lascerebbe l'app vuota).
- **Sanificazione**: `stripTags` rimuove `<`, `>`, `"` da tutti i testi salvati/importati; `esc` fa l'escape in rendering; `sanitizeName` e `isSafeId` validano nomi e ID importati (escludendo chiavi prototipo JavaScript). Obiettivo: nessuna injection HTML da un JSON malevolo o da vecchi dati.
- **Immutabilità degli input**: la pipeline di calcolo lavora su copie (`wRighe`); i dati di fabbrica (`SALI_DEFAULT`, `PIANTE_BUILTIN`) non vengono mai mutati.
- **Test a ogni modifica**: la suite (`tests/run-tests.js`, S1–S45) verifica motore chimico, UX guidata, UI, accessibilità, sicurezza/CSP, GDPR (**Art. 45 DPF GitHub Pages**), SEO, link affiliazione (`#ad`) e conformità legale con l'hook pre-commit (`git config core.hooksPath tests/hooks`) e su GitHub Actions a ogni push/PR.
- **Privacy by default & Conformità Legale**: font self-hosted in locale (`fonts/OFL.txt`), blocco preventivo totale di GA4/AdSense tramite Google Consent Mode v2 (0 richieste esterne prima del consenso), finestra `<dialog id="dlg-terms">` per Reg. (UE) 2019/1148, CLP/REACH, L. 242/2016 e informativa Amazon Associates (`#ad`/`#pubblicità`).

---

## Capitolo 15 — Internazionalizzazione

Doppia lingua **italiano/inglese** con architettura a tre livelli:

1. **Markup statico**: attributi `data-i18n`, `data-i18n-html`, `data-i18n-placeholder`, `data-i18n-aria` risolti da `applyLang()` contro i dizionari `TRANSLATIONS.it` / `TRANSLATIONS.en`.
2. **Stringhe generate da JS**: helper `t(chiave)` e `TT(testoIT, testoEN)` per i template inline.
3. **Dati**: i contenuti originali (nomi sali, note, ricette) restano in italiano nel dato; `SALI_I18N` e `RICETTE_I18N` forniscono le traduzioni **solo in visualizzazione** quando `currentLang === 'en'` (accessor `salNome`, `salNote`, `ricNome`, `faseNome`…). Questo evita di duplicare o migrare i dati salvati dagli utenti.

La lingua scelta persiste in `fc_lang` e si cambia dall'header senza ricaricare.

---

## Capitolo 16 — Limiti, assunzioni e avvertenze

- **Orientamento coco coir**: le soglie (NH₄ ≤ 10% dell'N, Na ~50 mg/L, Cl ~100 mg/L, note sull'accumulo di solfati) e le ricette sono calibrate per coco. Per NFT/lana di roccia/suolo i profili vanno adattati.
- **Modello di attività e forze ioniche estreme**: fino a `I = 0.15 mol/L` si applica l'equazione di Davies con parametro `debyeHuckelA(T)`; oltre `0.50 mol/L` subentra la **Specific Ion Interaction Theory (SIT)** (`SIT_EPS`, Ciavatta/PHREEQC) con fusione fluida nell'intervallo `0.15–0.50 M` e 12 coppie ioniche accoppiate (`CaSO₄⁰`, `MgSO₄⁰`, `CaHPO₄⁰`, ecc.). Per salamoie industriali estreme (`I > 4–6 mol/L`), un modello Pitzer completo resta più accurato del SIT troncato.
- **Limiti fisici della correzione acqua**: se l'acqua apporta già tutto il Ca (o il Mg) della ricetta, l'N che i nitrati di Ca/Mg avrebbero portato si recupera solo con KNO₃ (vincolato dal K) e NH₄ (≤ 10%); con acque molto dure l'N può restare 20–30% sotto la ricetta. La tabella di fedeltà lo mostra.
- **pH del concentrato per bilancio protonico** (`stimaPhSerbatoio`): il motore risolve l'equilibrio acido-base reale per singolo serbatoio (`HNO₃`, `H₃PO₄`, `H₂SO₄`, `KOH`, `K₂SiO₃`, `KH₂PO₄`, `MAP`, `NH₄⁺`, `H₃BO₃`) con `pKa(T)`; resta l'assunzione che il concentrato venga preparato con acqua a bassa alcalinità (eventualmente RO) alla stessa temperatura dell'acqua dichiarata (con controllo preventivo notturno a 10 °C in `verificaSolubilitaSerb`).
- **La cinetica non è modellata**: SI > 0 indica sovrasaturazione termodinamica; i tempi reali di precipitazione dipendono da nucleazione, agitazione e impurezze. Il margine −0.5 esiste proprio per questo.
- **EC stimata**: i coefficienti (tabellati per i sali di fabbrica, stimati dalla composizione per i custom) sono accurati per le miscele tipiche ma l'EC reale va sempre verificata col conduttimetro.
- **Distinzione NH₄/NO₃**: per i sali di fabbrica la ripartizione è nota per ID (NH₄NO₃ 50%, MAP 100%); per i sali custom vale il campo "% N ammoniacale" dichiarato dall'utente — se lasciato a 0, l'N viene trattato come nitrico.
- **Non è un sostituto del giudizio agronomico**: il motore verifica la chimica della soluzione, non lo stato della coltura. Le note agronomiche sono indicative.
- **Acidi e basi sono pericolosi**: le prescrizioni di HNO₃/H₃PO₄/KOH presuppongono DPI e procedura corretta ("mai acqua nell'acido").

---

## Capitolo 17 — Glossario

| Termine | Significato |
|---|---|
| **EC** | Conducibilità elettrica (mS/cm) — misura della salinità totale della soluzione |
| **Soluzione madre** | Concentrato (A/B/C) che viene diluito 1:X nell'acqua di irrigazione |
| **Fattore di diluizione 1:X** | 1 L di madre → X L di soluzione finale |
| **SI (Saturation Index)** | log₁₀(IAP/Ksp): > 0 = sovrasaturo (precipita), < 0 = sottosaturo |
| **IAP** | Prodotto delle attività ioniche effettive |
| **Ksp** | Prodotto di solubilità termodinamico |
| **Attività / Davies** | Concentrazione "efficace" di uno ione, corretta per la forza ionica |
| **Speciazione** | Ripartizione di un elemento tra le sue forme chimiche in funzione del pH |
| **meq/L** | Milliequivalenti per litro (concentrazione × carica) — unità del bilancio ionico |
| **NNLS** | Non-Negative Least Squares: minimi quadrati con vincolo di dosi ≥ 0 |
| **BER** | Blossom End Rot (marciume apicale), carenza localizzata di Ca |
| **Struvite** | MgNH₄PO₄·6H₂O, precipitato tipico dove coesistono Mg, ammonio e fosfati |
| **Brushite** | CaHPO₄·2H₂O, il precipitato Ca-fosfato più comune in fertirrigazione |
| **Chelato (EDTA/DTPA/EDDHA)** | Ferro protetto da una molecola organica; i tre differiscono per il pH massimo di stabilità (6.5 / 7.5 / 9) |
| **Coco coir** | Substrato in fibra di cocco, con CEC che trattiene K/Ca/Mg e sensibilità a Na/Cl |

---

*Manuale generato per la versione v1.0 del file `index.html`. In caso di modifiche al codice, aggiornare i riferimenti alle righe indicati nel Capitolo 2.*
