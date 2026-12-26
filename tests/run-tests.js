// ════════════════════════════════════════════════════════════════
// FertiQuota — Suite di test automatica
//
// Esegue l'app reale in Chromium headless (Playwright) e verifica:
//   S1. Caricamento senza errori JS
//   S2. Golden test: bilancio ionico chiuso per ogni sale macro
//   S3. Golden test: EC calcolata vs range EC dichiarato dalle ricette
//   S4. Invarianti: tutte le ricette builtin → calcolo senza errori,
//       niente NaN, input immutabile, risultato idempotente; fedeltà
//       del profilo finale dopo la correzione acqua
//   S5. Stress: acque difficili × diluizioni estreme
//   S6. Motore serbatoi: nessuna coppia critica nello stesso tank
//   S7. verificaSicurezza rileva i conflitti forzati
//   S8. Solver NNLS: i target vengono effettivamente raggiunti (S libero)
//   S9. Regressione fix sali custom (B/Cu/Mo, EC, NH4, liquidi)
//   S10. Round-trip export → reset → import
//   S11. Fuzzing dell'import (JSON malformati e ostili)
//   S12. Cambio lingua IT/EN
//   S13. Profili acqua salvati (CRUD, persistenza, backup)
//   S14. Dose acido dimensionata sul pH target (Henderson-Hasselbalch)
//   S15. Temperatura acqua negli indici di saturazione
//   S16. Consigli di miscelazione e gestione pH (ordine, deriva NH₄)
//   S17. PWA: manifest, service worker, icone
//   S18. Perfezionamento motore (Davies, pH rebound, P da H₃PO₄, ACP)
//   S19. NNLS Lawson-Hanson: KKT, recupero esatto, casi limite
//   S20. Correzione acqua basata sul profilo (regressione N perso)
//   S21. Ricalcolo con ingredienti disponibili (regressione MnSO₄/P=0)
//   S22. Modalità target senza doppia correzione (regressione)
//   S23. Solver target: S libero, scorta, acido, micro entro soglie
//   S24. Serbatoi: gravità dei conflitti, silicato, sali custom
//   S25. Speciazione con coefficienti di attività
//   S26. Correzioni minori (costo, EC concentrato, calcite, NH₄, acido, UI)
//   S27. Pannello "Info tecniche": schede tecniche nascoste dopo il calcolo
//   S28. 3 soluzioni madri su 3 serbatoi, pH di default 5.8, acido automatico
//   S29. Regressioni motore e UI (SI con acido, applicaBilanciamento, checkNeedSerbC, sali Ca custom, speciate)
//   S30. UX snella: flusso in 2 click, serbatoi in primo piano, ricalcolo istantaneo
//   S31. Acido automatico: è davvero il più efficace (matrice completa, end-to-end)
//   S32. Costi soluzioni madre, acido, volumi asimmetrici e sync prezzi
//   S33. Ciclo di vita Splash Screen
//   S34. Scorrimenti armonizzati e focus in-place
//   S35. Coerenza 35 fasi IT/EN, parità costi Ricette↔Calcola, inventario
//   S36. Audit motori v2.3 (C1–C4, A1–A8, M1–M6, SW, CSS, XSS stampa)
//   S37. Motore v2.4 (PHREEQC/MINTEQ benchmark, coppie ioniche, SIT, Mix/H₂SO₄, bilancio protonico, ACP/OCP/Brucite, chelati Ca²⁺/Fe³⁺)
//   S38. Guide SEO (5 guide), Attrezzatura Amazon, Riordino Catalogo, AdSense guard & link tag=aitane93-21
//   S39. Audit GDPR completo (font locali, Consent Mode v2, GA4/AdSense HTTP Gate, cookie purge, fail-closed, policy Art. 13)
//   S40. Audit finale pre-pubblicazione (congruenza nomi, SEO, i18n SVG/title, integrità codice/docs)
//   S41. Audit legale, CRO 100% affiliazione (IT/EN, ogni tab), bug fix live Chromium & layout CSS
//   S42. Audit pre-rilascio (expandElementRefs, H₂SO₄/NaMoO₄, micro scoperti, isSafeId/CSP, tastiera & GDPR)
//   S43. UX Guidata, 36 sali, ossidi, chimica avanzata, grafici SVG/QR/Pesata, stampa White-Label & Backup v2
//   S44. Audit pre-consegna (10 opzioni acido + Mix Pesata, idempotenza #r=/QR, stampa pH/concentrati, Calcinit/VPD grammi, lotti, scorta acido, timer/UI/WCAG)
//   S45. Bug residui (CSV lotti escape/injection, micro acqua con MixCh/MixNoFe, FeSO4, bilancio H⁺/OH⁻, og-card/versione SW)
//
// Uso:  node tests/run-tests.js   (in automatico: hook tests/hooks/pre-commit e GitHub Actions)
// Requisiti: Playwright + Chromium (vedi tests/README.md)
// ════════════════════════════════════════════════════════════════
const fs = require('fs');
const path = require('path');
const os = require('os');

let chromium;
{
  const candidates = [
    'playwright',
    process.env.PLAYWRIGHT_PATH,
    path.join(__dirname, '..', '..', 'node_modules', 'playwright'),
    '/opt/node22/lib/node_modules/playwright',
  ].filter(Boolean);
  let lastErr;
  for (const c of candidates) {
    try { ({ chromium } = require(c)); break; }
    catch (e) { lastErr = e; }
  }
  if (!chromium) {
    console.error('Playwright non trovato. Installa con: npm install playwright && npx playwright install chromium');
    console.error('(oppure indica il modulo con la variabile PLAYWRIGHT_PATH)');
    throw lastErr;
  }
}

// FC_APP permette di eseguire la suite su un'altra copia dell'app (es. test di mutazione)
const APP = 'file://' + path.resolve(process.env.FC_APP || path.join(__dirname, '..', 'index.html'));
const EXEC = process.env.CHROMIUM_PATH || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined);

let pass = 0, fail = 0;
const failures = [];
const check = (name, cond, detail = '') => {
  if (cond) { pass++; console.log('  ✅ ' + name); }
  else { fail++; failures.push(name + (detail ? ' — ' + detail : '')); console.log('  ❌ ' + name + (detail ? ' — ' + detail : '')); }
};
const close = (a, b, tol) => Math.abs(a - b) <= tol;

(async () => {
  const browser = await chromium.launch({ executablePath: EXEC, headless: true });
  const page = await browser.newPage();
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push('PAGEERROR: ' + e.message));
  page.on('console', m => {
    // Ignora il fallimento dei Google Fonts offline: non è un errore dell'app
    if (m.type() === 'error' && !/net::|Failed to load resource/.test(m.text())) jsErrors.push('CONSOLE: ' + m.text());
  });
  page.on('dialog', d => d.accept()); // eventuali alert() non bloccano la suite

  await page.goto(APP);
  await page.waitForTimeout(600);

  // ────────────────────────────────────────────────
  console.log('\n═══ S1. Caricamento ═══');
  check('pagina caricata senza errori JS', jsErrors.length === 0, jsErrors.join(' | '));
  const init = await page.evaluate(() => ({
    sali: catalogo.length, defaults: SALI_DEFAULT.length, piante: PIANTE_BUILTIN.length,
    tabs: document.querySelectorAll('.tab').length,
  }));
  check(`catalogo inizializzato (${init.sali} sali = ${init.defaults} default)`, init.sali === init.defaults && init.defaults === 36);
  check(`ricette builtin presenti (${init.piante})`, init.piante === 11);
  check('7 tab renderizzate (Guide, Acqua, Ricette, Calcola, Catalogo, Attrezzatura, Dati)', init.tabs === 7);

  // ────────────────────────────────────────────────
  console.log('\n═══ S2. Golden: bilancio ionico per sale macro ═══');
  // Per ogni sale macro, il profilo generato da 1000 g/1000L deve avere
  // cationi ≈ anioni (la formula di un sale è elettricamente neutra).
  const balances = await page.evaluate(() => {
    return catalogo.filter(s => s.cat === 'macro').map(s => {
      const p = profiloDaRighe([{ id: s.id, dose: 1000 }], null);
      const b = meqBalance(p, 6.0);
      return { id: s.id, cat: +b.cat.toFixed(2), an: +b.an.toFixed(2) };
    });
  });
  balances.forEach(b => {
    const diff = b.cat > 0 ? Math.abs(b.cat - b.an) / b.cat : 0;
    check(`${b.id}: cationi ${b.cat} ≈ anioni ${b.an} meq/L (Δ ${(diff * 100).toFixed(1)}%)`, diff < 0.12);
  });

  // ────────────────────────────────────────────────
  console.log('\n═══ S3. Golden: EC calcolata vs EC dichiarata dalle ricette ═══');
  // L'EC stimata dai coefficienti deve cadere vicino al range EC che la
  // ricetta stessa dichiara per la fase (nessuna acqua: solo il contributo dei sali).
  const ecFasi = await page.evaluate(() => {
    return PIANTE_BUILTIN.flatMap(pl => pl.fasi.map((f, fi) => {
      const ec = f.sali.reduce((a, r) => a + (r.g / 1000) * ecCoeffSale(r.id), 0);
      return { pianta: pl.id, fase: f.nome, ec: +ec.toFixed(2), min: f.ec[0], max: f.ec[1] };
    }));
  });
  let ecOk = 0, ecTot = 0;
  const TOLL_EC = 0.7;
  ecFasi.forEach(f => {
    ecTot++;
    const ok = f.ec >= f.min - TOLL_EC && f.ec <= f.max + TOLL_EC;
    if (ok) ecOk++;
    else console.log(`     ⚠️ ${f.pianta}/${f.fase}: EC ${f.ec} fuori da [${f.min}-${f.max}]±${TOLL_EC}`);
  });
  check(`EC coerente col range dichiarato in ${ecOk}/${ecTot} fasi (richiesto 100%)`, ecOk === ecTot);

  // ────────────────────────────────────────────────
  console.log('\n═══ S4. Invarianti: tutte le ricette builtin, acqua media, dil 1:100 ═══');
  const invar = await page.evaluate(() => {
    const out = [];
    presetAcqua('media');
    document.getElementById('diluizione').value = 100;
    document.getElementById('ph-finale').value = 6.0;
    PIANTE_BUILTIN.forEach(pl => {
      pl.fasi.forEach((f, fi) => {
        selPianta(pl.id, 'builtin'); selFase(fi);
        caricaRicettaCorrente();
        const before = JSON.stringify(calcRighe);
        calcola();
        const txt1 = document.getElementById('calc-out').innerText;
        const after = JSON.stringify(calcRighe);
        calcola(); // idempotenza
        const txt2 = document.getElementById('calc-out').innerText;
        out.push({
          id: pl.id + '/' + fi,
          rendered: txt1.length > 500,
          nan: /NaN|undefined/.test(txt1),
          errInput: /Input non valido/.test(txt1),
          immutabile: before === after,
          idempotente: txt1 === txt2,
        });
      });
    });
    return out;
  });
  const bad = invar.filter(r => !r.rendered || r.nan || r.errInput || !r.immutabile || !r.idempotente);
  check(`${invar.length} fasi calcolate: output presente, senza NaN, input immutabile, idempotente`,
    bad.length === 0, JSON.stringify(bad.slice(0, 3)));

  // Fedeltà: il profilo FINALE (sali + acqua + acido) deve restare vicino al
  // profilo della ricetta per ogni fase builtin e ogni acqua. È l'invariante
  // che avrebbe intercettato il crollo dell'N (−80%) della vecchia correzione.
  const fed = await page.evaluate(() => {
    const acque = {
      osmosi: { ec: 0.02, ph: 6.5, temp: 20, ca: 2, mg: 1, k: 0, na: 2, so4: 1, cl: 2, hco3: 5, no3: 1, fe: 0.01 },
      media: { ec: 0.3, ph: 7.2, temp: 20, ca: 80, mg: 20, k: 5, na: 30, so4: 40, cl: 50, hco3: 150, no3: 10, fe: 0.1 },
      dura: { ec: 0.7, ph: 7.8, temp: 20, ca: 180, mg: 45, k: 8, na: 60, so4: 90, cl: 80, hco3: 320, no3: 15, fe: 0.2 },
    };
    const out = [];
    for (const [nome, aq] of Object.entries(acque)) {
      PIANTE_BUILTIN.forEach(pl => pl.fasi.forEach((f, fi) => {
        const righe = f.sali.map(s => ({ id: s.id, dose: s.g }));
        const ric = profiloDaRighe(righe, null);
        const c = correggiDosi(righe, aq, { phFinale: 6.0 });
        const fin = profiloDaRighe(c.righe, aq, c.acido);
        const acq = contributoAcqua(aq, c.acido);
        const dev = {};
        ['N', 'P', 'K', 'Ca', 'Mg'].forEach(el => {
          // elemento raggiungibile solo se l'acqua da sola non lo supera già
          dev[el] = (ric[el] > 0 && acq[el] < ric[el]) ? (fin[el] - ric[el]) / ric[el] : 0;
        });
        const negative = c.righe.some(r => r.dose < 0);
        out.push({ id: `${nome}:${pl.id}/${fi}`, acqua: nome, dev, negative, nh4: fin.N > 0 ? fin.NH4 / fin.N : 0, nh4Ric: ric.N > 0 ? ric.NH4 / ric.N : 0 });
      }));
    }
    return out;
  });
  const peggio = (acqua, el) => fed.filter(f => f.acqua === acqua).reduce((a, f) => Math.abs(f.dev[el]) > Math.abs(a.dev[el]) ? f : a);
  ['N', 'P', 'K', 'Ca', 'Mg'].forEach(el => {
    const w = peggio('osmosi', el);
    check(`osmosi: ${el} entro ±3% in tutte le fasi (peggiore ${w.id} ${(w.dev[el] * 100).toFixed(1)}%)`, Math.abs(w.dev[el]) <= 0.03);
  });
  ['media', 'dura'].forEach(acqua => {
    const wN = peggio(acqua, 'N'), wP = peggio(acqua, 'P'), wK = peggio(acqua, 'K');
    check(`${acqua}: N mai sotto −30% (peggiore ${wN.id} ${(wN.dev.N * 100).toFixed(1)}%; vecchia correzione −80%)`, wN.dev.N >= -0.30);
    check(`${acqua}: P entro ±15% (peggiore ${wP.id} ${(wP.dev.P * 100).toFixed(1)}%)`, Math.abs(wP.dev.P) <= 0.15);
    check(`${acqua}: K entro ±15% (peggiore ${wK.id} ${(wK.dev.K * 100).toFixed(1)}%)`, Math.abs(wK.dev.K) <= 0.15);
  });
  check('correzione acqua: nessuna dose negativa', fed.every(f => !f.negative));
  // la correzione non deve mai portare l'NH₄ oltre il 10% (o oltre la quota già scelta dalla ricetta)
  const nh4Over = fed.filter(f => f.nh4 > Math.max(0.10, f.nh4Ric) + 1e-3);
  check(`correzione acqua: NH₄ ≤ max(10%, quota della ricetta) in tutte le fasi`, nh4Over.length === 0, nh4Over.slice(0, 3).map(f => f.id + ' ' + (f.nh4 * 100).toFixed(1) + '%').join('; '));

  // ────────────────────────────────────────────────
  console.log('\n═══ S5. Stress: acque difficili × diluizioni estreme ═══');
  const stress = await page.evaluate(() => {
    const out = [];
    ['dura', 'osmosi', 'personalizzata'].forEach(preset => {
      [50, 200].forEach(dil => {
        presetAcqua(preset);
        document.getElementById('diluizione').value = dil;
        selPianta('pomodoro', 'builtin'); selFase(2); // fruttificazione = caso peggiore (dosi alte)
        caricaRicettaCorrente();
        calcola();
        const txt = document.getElementById('calc-out').innerText;
        out.push({ caso: preset + '/1:' + dil, rendered: txt.length > 500, nan: /NaN|undefined/.test(txt) });
      });
    });
    return out;
  });
  stress.forEach(s => check(`${s.caso}: calcolo completo senza NaN`, s.rendered && !s.nan));

  // ────────────────────────────────────────────────
  console.log('\n═══ S6. Motore serbatoi: mai coppie critiche nello stesso tank ═══');
  const tanks = await page.evaluate(() => {
    const problemi = [];
    PIANTE_BUILTIN.forEach(pl => {
      pl.fasi.forEach((f, fi) => {
        const righe = f.sali.map(r => ({ id: r.id, nome: r.id, dose: r.g }));
        const res = autoRisolvi(righe, 100, null);
        ['A', 'B', 'C'].forEach(s => {
          const rs = res.righe.filter(r => r.serb === s);
          for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
            const c = coppiaIncompatibile(getSale(rs[i].id) || rs[i], getSale(rs[j].id) || rs[j]);
            if (c.incompat && c.gravita === 'C') problemi.push(`${pl.id}/${fi}: ${rs[i].id}+${rs[j].id} in ${s}`);
          }
        });
      });
    });
    return problemi;
  });
  check('autoRisolvi separa sempre le coppie critiche (35 fasi verificate)', tanks.length === 0, tanks.slice(0, 5).join('; '));

  // ────────────────────────────────────────────────
  console.log('\n═══ S7. verificaSicurezza rileva i conflitti forzati ═══');
  const sicurezza = await page.evaluate(() => {
    // Ca + fosfato forzati nello stesso serbatoio: DEVE risultare non sicuro
    const male = verificaSicurezza([
      { id: 'CaN', nome: 'CaN', dose: 800, serb: 'A' },
      { id: 'KH2PO4', nome: 'KH2PO4', dose: 300, serb: 'A' },
    ], 100, null, 6.0);
    // Configurazione corretta (separati): deve essere sicura
    const bene = verificaSicurezza([
      { id: 'CaN', nome: 'CaN', dose: 800, serb: 'B' },
      { id: 'KNO3', nome: 'KNO3', dose: 500, serb: 'A' },
    ], 100, null, 6.0);
    return { maleSicuro: male.sicuro, maleCritici: male.critici.length, beneSicuro: bene.sicuro, beneCritici: bene.critici.length };
  });
  check(`Ca+fosfato stesso tank → NON sicuro (${sicurezza.maleCritici} critici)`, !sicurezza.maleSicuro && sicurezza.maleCritici > 0);
  check('configurazione corretta → sicura', sicurezza.beneSicuro && sicurezza.beneCritici === 0);

  // ────────────────────────────────────────────────
  console.log('\n═══ S8. Solver NNLS: i target vengono raggiunti ═══');
  const nnlsRes = await page.evaluate(() => {
    const targets = { N: 180, P: 40, K: 250, Ca: 150, Mg: 40, S: 0, Fe: 2, Mn: 0.5, Zn: 0.1, B: 0.3, Cu: 0.05, Mo: 0.05 };
    const righe = solverTarget(targets, 100, 100, 100, null);
    const p = profiloDaRighe(righe, null);
    return { targets, got: { N: +p.N.toFixed(1), P: +p.P.toFixed(1), K: +p.K.toFixed(1), Ca: +p.Ca.toFixed(1), Mg: +p.Mg.toFixed(1), Fe: +p.Fe.toFixed(2) }, nRighe: righe.length, negativi: righe.filter(r => r.dose < 0).length };
  });
  check('nessuna dose negativa dal solver', nnlsRes.negativi === 0);
  // S non specificato = libero: i macro "veri" devono restare entro il 10%
  // (prima S=0 era un target rigido e Ca/Mg finivano a −13%/−21%).
  ['N', 'P', 'K', 'Ca', 'Mg'].forEach(el => {
    const t = nnlsRes.targets[el], g = nnlsRes.got[el];
    check(`target ${el}=${t} → ottenuto ${g} (entro 10%, S libero)`, Math.abs(g - t) / t <= 0.10);
  });
  // Fe coperto (MixCh + chelato per il residuo) senza eccessi.
  check(`target Fe=2 → ottenuto ${nnlsRes.got.Fe} (entro ±10%)`, Math.abs(nnlsRes.got.Fe - 2) <= 0.2);

  // ────────────────────────────────────────────────
  console.log('\n═══ S9. Regressione fix sali custom ═══');
  const custom = await page.evaluate(() => {
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'Solfato Ammonico Test';
    document.getElementById('ing-N').value = 21;
    document.getElementById('ing-S').value = 24;
    document.getElementById('ing-B').value = 0.5;
    document.getElementById('ing-Cu').value = 0.2;
    document.getElementById('ing-Mo').value = 0.1;
    document.getElementById('ing-nh4').value = 100;
    document.getElementById('ing-liquid').checked = true;
    document.getElementById('ing-density').disabled = false;
    document.getElementById('ing-density').value = 1.3;
    salvaIngrediente();
    const s = catalogo[catalogo.length - 1];
    const p = profiloDaRighe([{ id: s.id, dose: 100 }], null);
    return {
      id: s.id, el: s.el, nh4Frac: s.nh4Frac, isLiquid: s.isLiquid, density: s.density,
      ecC: s.ecC, coeff: ecCoeffSale(s.id), NH4: p.NH4, NO3: p.NO3,
      mL: fmtDose(getSale(s.id), 130),
      stime: { kno3: stimaEcC({ N: 13.8, K: 38.7 }, 0), can: stimaEcC({ N: 11.8, Ca: 17 }, 0), mgso4: stimaEcC({ Mg: 9.9, S: 13 }, 0) },
    };
  });
  check('B/Cu/Mo salvati', custom.el.B === 0.5 && custom.el.Cu === 0.2 && custom.el.Mo === 0.1);
  check('nh4Frac, isLiquid, density salvati', custom.nh4Frac === 100 && custom.isLiquid === true && custom.density === 1.3);
  check(`EC custom stimata (${custom.ecC}) e usata dal motore`, custom.ecC > 0.5 && custom.coeff === custom.ecC);
  check(`N 100% ammoniacale: NH4=${custom.NH4}, NO3=${custom.NO3}`, close(custom.NH4, 21, 0.01) && custom.NO3 === 0);
  check(`dose liquida in mL ("${custom.mL}")`, /100\s*mL/.test(custom.mL));
  check('stimaEcC coerente coi tabellati (KNO3/CaN/MgSO4)',
    close(custom.stime.kno3, 1.27, 0.15) && close(custom.stime.can, 0.98, 0.15) && close(custom.stime.mgso4, 0.65, 0.1));

  // ────────────────────────────────────────────────
  console.log('\n═══ S10. Round-trip: export → reset → import ═══');
  // 1. Aggiungi anche una ricetta custom, poi cattura il JSON di export
  const exported = await page.evaluate(() => {
    ricetteCustom.push({ nome: 'Ricetta RoundTrip', emoji: '🧪', note: 'test',
      fasi: [{ nome: 'Unica', icon: '🌿', ec: [1, 2], ph: [5.5, 6.5], note: '', modo: 'grammi', sali: [{ id: 'KNO3', nome: 'KNO3', g: 300 }] }] });
    saveRicette();
    let captured = null;
    const origCreate = URL.createObjectURL, origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = (blob) => { captured = blob; return 'blob:test'; };
    URL.revokeObjectURL = () => {};
    esportaDati();
    URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke;
    return captured ? captured.text() : null;
  });
  check('export produce un JSON', !!exported);
  const backup = JSON.parse(exported);
  check('il backup contiene catalogo, ricette, scorta e acqua',
    Array.isArray(backup.catalogo) && Array.isArray(backup.ricetteCustom) && Array.isArray(backup.scorta) && !!backup.acqua);
  check('il backup include il sale custom coi nuovi campi',
    backup.catalogo.some(s => s.nome === 'Solfato Ammonico Test' && s.nh4Frac === 100 && s.isLiquid === true));

  // 2. Reset di fabbrica
  const dopoReset = await page.evaluate(() => { eseguiReset(); return { sali: catalogo.length, defaults: SALI_DEFAULT.length, ricette: ricetteCustom.length }; });
  check(`reset: catalogo ai default (${dopoReset.sali}), zero ricette custom`, dopoReset.sali === dopoReset.defaults && dopoReset.ricette === 0);

  // 3. Import del backup catturato
  const tmpJson = path.join(os.tmpdir(), 'fc-roundtrip.json');
  fs.writeFileSync(tmpJson, exported);
  await page.setInputFiles('#ie-file-input', tmpJson);
  await page.waitForTimeout(500);
  const dopoImport = await page.evaluate(() => {
    const sale = catalogo.find(s => s.nome === 'Solfato Ammonico Test');
    const ric = ricetteCustom.find(r => r.nome === 'Ricetta RoundTrip');
    return { sale: sale ? { nh4Frac: sale.nh4Frac, isLiquid: sale.isLiquid, density: sale.density, B: sale.el.B, Cu: sale.el.Cu, Mo: sale.el.Mo, ecC: sale.ecC } : null,
             ric: ric ? ric.fasi[0].sali[0] : null };
  });
  check('import ripristina il sale custom con tutti i campi',
    !!dopoImport.sale && dopoImport.sale.nh4Frac === 100 && dopoImport.sale.isLiquid === true &&
    dopoImport.sale.density === 1.3 && dopoImport.sale.B === 0.5 && dopoImport.sale.Cu === 0.2 && dopoImport.sale.Mo === 0.1,
    JSON.stringify(dopoImport.sale));
  check('import ripristina la ricetta custom', !!dopoImport.ric && dopoImport.ric.id === 'KNO3' && dopoImport.ric.g === 300);

  // ────────────────────────────────────────────────
  console.log('\n═══ S11. Fuzzing dell\'import ═══');
  const fuzzCases = [
    ['garbage.json', 'questo non è JSON {{{'],
    ['hostile.json', JSON.stringify({
      catalogo: [
        { id: '<script>alert(1)</script>', nome: '<img src=x onerror=alert(1)>', el: { N: 'abc' } },
        { id: 'inject', nome: 'Inject"><b>x</b>', el: { N: -50, K: 99999 }, prezzo: -3, dose: 1e12, nh4Frac: 500, density: 99, isLiquid: 'sì' },
      ],
      ricetteCustom: [
        { nome: '<svg onload=alert(1)>', fasi: [{ nome: 123, sali: [{ id: '../../etc/passwd', g: -5 }] }] },
        { nome: null, fasi: 'non-array' },
      ],
      scorta: ['<script>', 'KNO3'],
    })],
    ['huge.json', JSON.stringify({ catalogo: [{ id: 'big', nome: 'Big', el: { N: 100, K: 100, Ca: 100 }, dose: Number.MAX_SAFE_INTEGER, ecC: 1e9 }], ricetteCustom: [] })],
  ];
  for (const [name, content] of fuzzCases) {
    const f = path.join(os.tmpdir(), 'fc-fuzz-' + name);
    fs.writeFileSync(f, content);
    jsErrors.length = 0;
    await page.setInputFiles('#ie-file-input', f);
    await page.waitForTimeout(400);
    const stato = await page.evaluate(() => ({
      injection: catalogo.some(s => /[<>]/.test(s.nome || '') || /[<>]/.test(s.id || '')) ||
                 ricetteCustom.some(r => /[<>]/.test(r.nome || '')),
      domInjection: !!document.querySelector('#catalogo-list script, #catalogo-list img[onerror], #catalogo-list svg'),
      funzionante: typeof calcola === 'function' && catalogo.length > 0,
      toast: document.getElementById('ie-toast') ? document.getElementById('ie-toast').textContent : '',
    }));
    // Un JSON invalido DEVE essere gestito: niente crash non gestiti (pageerror);
    // il console.error dentro il catch di importaDati è logging voluto, non un crash.
    const crash = jsErrors.filter(e => e.startsWith('PAGEERROR'));
    check(`${name}: nessun crash JS non gestito`, crash.length === 0, crash.join(' | '));
    if (name === 'garbage.json') check(`${name}: errore gestito col toast ("${stato.toast.slice(0, 40)}…")`, /[Ee]rror/.test(stato.toast));
    check(`${name}: nessuna injection in catalogo/ricette/DOM`, !stato.injection && !stato.domInjection);
    check(`${name}: app ancora funzionante`, stato.funzionante);
  }
  // il calcolo funziona ancora dopo il fuzzing
  const postFuzz = await page.evaluate(() => {
    presetAcqua('media'); document.getElementById('diluizione').value = 100;
    selPianta('lattuga', 'builtin'); selFase(1); caricaRicettaCorrente(); calcola();
    return document.getElementById('calc-out').innerText.length > 500;
  });
  check('calcolo completo funziona dopo il fuzzing', postFuzz);

  // ────────────────────────────────────────────────
  console.log('\n═══ S12. Cambio lingua IT/EN ═══');
  jsErrors.length = 0;
  const lang = await page.evaluate(() => {
    setLang('en');
    const en = document.getElementById('tabbtn-acqua').textContent;
    selPianta('pomodoro', 'builtin'); selFase(0); caricaRicettaCorrente(); calcola();
    const outEn = document.getElementById('calc-out').innerText;
    setLang('it');
    const it = document.getElementById('tabbtn-acqua').textContent;
    return { en, it, outOk: outEn.length > 500 && !/NaN/.test(outEn) };
  });
  check(`tab tradotte (EN: "${lang.en.trim()}", IT: "${lang.it.trim()}")`, /Water/i.test(lang.en) && /Acqua/i.test(lang.it));
  check('calcolo completo in inglese senza errori', lang.outOk && jsErrors.length === 0, jsErrors.join(' | '));

  // ────────────────────────────────────────────────
  console.log('\n═══ S13. Profili acqua salvati ═══');
  const profili = await page.evaluate(() => {
    // Salva un profilo con l'analisi corrente modificata
    presetAcqua('dura');
    document.getElementById('aq-ca').value = 175; // valore personalizzato
    saveAcqua();
    document.getElementById('acqua-profilo-nome').value = 'Pozzo Test <script>x</script>';
    salvaProfiloAcqua();
    const salvato = acquaProfili[acquaProfili.length - 1];
    // Cambia acqua, poi ricarica il profilo
    presetAcqua('osmosi');
    const caDopoPreset = document.getElementById('aq-ca').value;
    caricaProfiloAcqua(acquaProfili.length - 1);
    const caRipristinato = document.getElementById('aq-ca').value;
    // Aggiornamento omonimo: non deve duplicare
    document.getElementById('aq-ca').value = 190; saveAcqua();
    document.getElementById('acqua-profilo-nome').value = salvato.nome;
    const nPrima = acquaProfili.length;
    salvaProfiloAcqua();
    return {
      nome: salvato.nome, chips: document.querySelectorAll('#acqua-profili-list button').length,
      caDopoPreset, caRipristinato, duplicato: acquaProfili.length !== nPrima,
      caAggiornato: acquaProfili[nPrima - 1].valori.ca,
      persistito: JSON.parse(localStorage.getItem('fc_acqua_profili')).length === acquaProfili.length,
    };
  });
  check(`nome sanificato ("${profili.nome}")`, !/[<>]/.test(profili.nome));
  check('chip renderizzate (carica + elimina)', profili.chips >= 2);
  check(`profilo ricaricato: Ca ${profili.caDopoPreset} → ${profili.caRipristinato}`, profili.caRipristinato === '175');
  check('salvataggio omonimo aggiorna senza duplicare', !profili.duplicato && profili.caAggiornato === 190);
  check('profili persistiti in localStorage', profili.persistito);

  // Il profilo entra nel backup e sopravvive al round-trip
  const rtProfili = await page.evaluate(async () => {
    let captured = null;
    const orig = URL.createObjectURL;
    URL.createObjectURL = (b) => { captured = b; return 'blob:x'; };
    esportaDati();
    URL.createObjectURL = orig;
    const json = JSON.parse(await captured.text());
    const inBackup = Array.isArray(json.acquaProfili) && json.acquaProfili.some(p => /Pozzo Test/.test(p.nome));
    // elimina e reimporta
    const nome = acquaProfili[acquaProfili.length - 1].nome;
    acquaProfili.length = 0; saveAcquaProfili(); renderProfiliAcqua();
    return { inBackup, json: JSON.stringify(json), nome };
  });
  check('profilo incluso nel backup JSON', rtProfili.inBackup);
  const tmpProf = path.join(os.tmpdir(), 'fc-profili.json');
  fs.writeFileSync(tmpProf, rtProfili.json);
  await page.setInputFiles('#ie-file-input', tmpProf);
  await page.waitForTimeout(400);
  const dopoImportProf = await page.evaluate((nome) => ({
    ripristinato: acquaProfili.some(p => p.nome === nome && p.valori.ca === 190),
    chips: document.querySelectorAll('#acqua-profili-list button').length,
  }), rtProfili.nome);
  check('import ripristina i profili acqua', dopoImportProf.ripristinato && dopoImportProf.chips >= 2);

  // Eliminazione con conferma
  const elim = await page.evaluate(() => {
    const n = acquaProfili.length;
    eliminaProfiloAcqua(acquaProfili.length - 1);
    eseguiElimina(); // conferma
    return { prima: n, dopo: acquaProfili.length };
  });
  check(`eliminazione profilo (${elim.prima} → ${elim.dopo})`, elim.dopo === elim.prima - 1);

  // ────────────────────────────────────────────────
  console.log('\n═══ S14. Dose acido dimensionata sul pH target ═══');
  const acido = await page.evaluate(() => {
    const aq = { ph: 7.8, hco3: 150 }; // ~2.46 meq/L di alcalinità
    const v = (ph) => calcAcidVolume(aq, 1, ph);
    return {
      ph55: v(5.5).meq, ph58: v(5.8).meq, ph62: v(6.2).meq, ph70: v(7.0).meq,
      res55: v(5.5).residuo,
      giaAcida: calcAcidVolume({ ph: 6.0, hco3: 150 }, 1, 6.5).meq,
      legacy: calcAcidVolume(aq, 1).meq, // senza pH target: vecchia regola
      hco3meq: 150 / 61.0,
    };
  });
  check(`più acido a pH basso: 5.5→${acido.ph55.toFixed(2)} > 5.8→${acido.ph58.toFixed(2)} > 6.2→${acido.ph62.toFixed(2)} > 7.0→${acido.ph70.toFixed(2)} meq/L`,
    acido.ph55 >= acido.ph58 && acido.ph58 > acido.ph62 && acido.ph62 > acido.ph70 && acido.ph70 > 0);
  check(`tampone minimo 0.5 meq/L rispettato anche a pH 5.5 (residuo ${acido.res55.toFixed(2)})`, acido.res55 >= 0.5 - 1e-9);
  check('acqua già al pH target → zero acido', acido.giaAcida === 0);
  check(`retrocompatibile senza pH target (${acido.legacy.toFixed(2)} = alcalinità − 0.5)`, close(acido.legacy, acido.hco3meq - 0.5, 0.01));
  // Henderson-Hasselbalch in sistema chiuso: alla CO₂ già presente al pH
  // dell'acqua (7.8) si somma quella generata dall'acido.
  //   a = (1 − c0·r) / (1 + r),  r = 10^(pH−6.35),  c0 = 10^(6.35−7.8)
  const frazAttesa = (ph) => { const r = Math.pow(10, ph - 6.35), c0 = Math.pow(10, 6.35 - 7.8); return (1 - c0 * r) / (1 + r); };
  check(`frazione H-H corretta a pH 5.8 (~${(frazAttesa(5.8) * 100).toFixed(0)}%)`, close(acido.ph58 / acido.hco3meq, frazAttesa(5.8), 0.005));
  check(`frazione H-H corretta a pH 7.0 (~${(frazAttesa(7.0) * 100).toFixed(0)}%, CO₂ iniziale inclusa)`, close(acido.ph70 / acido.hco3meq, frazAttesa(7.0), 0.005));

  // End-to-end: cambiare il pH nel calcolatore aggiorna la card acido
  const acidoUI = await page.evaluate(() => {
    presetAcqua('dura'); // HCO3 320 → correzione sempre presente
    document.getElementById('diluizione').value = 100;
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    const leggi = (ph) => {
      document.getElementById('ph-finale').value = ph;
      document.getElementById('ph-finale').dispatchEvent(new Event('change'));
      const out = document.getElementById('calc-out').innerText;
      const m = out.match(/HNO₃ 38%\s*\n?\s*([\d.,]+)/);
      return { vol: m ? parseFloat(m[1].replace(',', '.')) : null, menzionaPh: out.includes('pH ' + ph) };
    };
    return { a58: leggi('5.8'), a65: leggi('6.5') };
  });
  check(`UI: acido a pH 5.8 (${acidoUI.a58.vol} mL) > acido a pH 6.5 (${acidoUI.a65.vol} mL)`,
    acidoUI.a58.vol !== null && acidoUI.a65.vol !== null && acidoUI.a58.vol > acidoUI.a65.vol);
  check('UI: la card acido cita il pH target scelto', acidoUI.a58.menzionaPh && acidoUI.a65.menzionaPh);

  // ────────────────────────────────────────────────
  console.log('\n═══ S15. Temperatura acqua negli indici di saturazione ═══');
  const temp = await page.evaluate(() => {
    // Fisica dei Ksp: CaHPO4 (Gregory 1970) ha massimo di solubilità attorno a ~21.5°C (meno solubile a 5°C e 40°C);
    // calcite esotermica (10 > 30); struvite endotermica ΔH=+22.6 kJ/mol (30 > 10).
    const fis = {
      brushite: kspCaHPO4(20) > kspCaHPO4(40) && kspCaHPO4(20) > kspCaHPO4(5),
      struvite: kspStruvite(30) > kspStruvite(10),
      calcite: kspCalcite(10) > kspCalcite(30),
    };
    // SI della stessa soluzione a 10°C vs 30°C (profilo ricco di Ca e P)
    const righe = [{ id: 'CaN', dose: 900 }, { id: 'KH2PO4', dose: 200 }, { id: 'MgNO3', dose: 400 }];
    const si10 = siFinaleSoluzione(righe, { ph: 7, temp: 20, ca: 0 }, 6.2);
    const si30 = siFinaleSoluzione(righe, { ph: 7, temp: 40, ca: 0 }, 6.2);
    // getAcqua legge il campo; valori assurdi → default 20
    document.getElementById('aq-temp').value = 30;
    const t30 = getAcqua().temp;
    document.getElementById('aq-temp').value = 999;
    const tInvalid = getAcqua().temp;
    document.getElementById('aq-temp').value = 20;
    return { fis, si10: +si10.CaHPO4.toFixed(3), si30: +si30.CaHPO4.toFixed(3), t30, tInvalid };
  });
  check('Ksp fisicamente coerenti (brushite picco ~21.5°C, struvite endotermica, calcite meno solubile a caldo)',
    temp.fis.brushite && temp.fis.struvite && temp.fis.calcite);
  check(`SI CaHPO₄ a 40°C (${temp.si30}) > a 20°C (${temp.si10})`, temp.si30 > temp.si10);
  check('getAcqua legge la temperatura (30)', temp.t30 === 30);
  check('temperatura non plausibile (999) → default 20', temp.tInvalid === 20);

  // End-to-end: la temperatura cambia l'output del calcolo
  const tempUI = await page.evaluate(() => {
    presetAcqua('media');
    document.getElementById('diluizione').value = 100;
    selPianta('pomodoro', 'builtin'); selFase(2); caricaRicettaCorrente();
    const leggi = (t) => {
      document.getElementById('aq-temp').value = t;
      calcola();
      toggleInfoTecniche(true); // la card SI è tra le info tecniche
      const out = document.getElementById('calc-out').innerText;
      const m = out.match(/indici di saturazione a ([\d.]+)°c/i) || out.match(/a ([\d.]+)°C e pH/i);
      const siM = out.match(/CaHPO₄[^\n]*\n?[^\n]*SI ([+\-][\d.]+)/i);
      return { tMostrata: m ? m[1] : null, siTxt: siM ? siM[1] : null, out: out.length };
    };
    const a = leggi(20), b = leggi(40);
    document.getElementById('aq-temp').value = 20;
    return { a, b };
  });
  check(`UI: la card SI mostra la temperatura scelta (20°C → "${tempUI.a.tMostrata}", 40°C → "${tempUI.b.tMostrata}")`,
    tempUI.a.tMostrata === '20' && tempUI.b.tMostrata === '40');
  check(`UI: il SI CaHPO₄ cambia con la temperatura (${tempUI.a.siTxt} vs ${tempUI.b.siTxt})`,
    tempUI.a.siTxt !== null && tempUI.b.siTxt !== null && tempUI.a.siTxt !== tempUI.b.siTxt);

  // La temperatura segue i profili acqua salvati
  const tempProfilo = await page.evaluate(() => {
    document.getElementById('aq-temp').value = 28; saveAcqua();
    document.getElementById('acqua-profilo-nome').value = 'Serra Estate';
    salvaProfiloAcqua();
    document.getElementById('aq-temp').value = 12; saveAcqua();
    caricaProfiloAcqua(acquaProfili.length - 1);
    const t = document.getElementById('aq-temp').value;
    eliminaProfiloAcqua(acquaProfili.length - 1); eseguiElimina();
    document.getElementById('aq-temp').value = 20; saveAcqua();
    return t;
  });
  check(`la temperatura è salvata nei profili acqua (28 → 12 → ricarica → ${tempProfilo})`, tempProfilo === '28');

  // ────────────────────────────────────────────────
  console.log('\n═══ S16. Consigli di miscelazione e gestione pH ═══');
  // Consigli di preparazione: ordine di scioglimento, separazione Ca, acido prima dei sali
  const mix = await page.evaluate(() => {
    setLang('it');
    presetAcqua('dura'); // HCO3 320 → card acido/gestione pH sempre presenti
    document.getElementById('diluizione').value = 100;
    document.getElementById('ph-finale').value = 6.0;
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    calcola();
    toggleInfoTecniche(true); // la nota sugli stock è nella card anti-precipitazione
    const out = document.getElementById('calc-out').innerText;
    return {
      // NB: innerText applica text-transform:uppercase dei titoli (.ch) ed
      // espande i simboli ioni (Ca → "Ca (calcio)", N → "N (azoto)"): i match
      // qui sotto sono perciò case-insensitive e tolleranti al testo interposto.
      ordine: out.includes('chelati → nitrati → fosfati'),
      caSeparato: /Ca[\s\S]{0,15}in un serbatoio/i.test(out),
      acidoPrima: /acido[\s\S]{0,120}prima/i.test(out),
      cardPh: /gestione pH in coltura/i.test(out),
      drenaggio: /drenaggio/i.test(out),
    };
  });
  check('procedura: ordine di scioglimento chelati → nitrati → fosfati', mix.ordine);
  check('procedura: Ca separato da solfati/fosfati negli stock', mix.caSeparato);
  check('procedura: acido nell\'acqua PRIMA dei sali (acqua alcalina)', mix.acidoPrima);
  check('card "Gestione pH in coltura" presente', mix.cardPh);
  check('gestione pH: cita il pH di drenaggio (la misura che conta)', mix.drenaggio);

  // Deriva del pH secondo la frazione ammoniacale — nitrificazione fa scendere, NO₃⁻ fa salire
  const drift = await page.evaluate(() => {
    setLang('it');
    presetAcqua('media');
    document.getElementById('ph-finale').value = 6.0;
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    const run = (righe) => {
      window._bilanciaRighe = righe; // forza un profilo dosi noto senza toccare il DOM
      calcola();
      toggleInfoTecniche(true); // il rapporto NH₄/N è nei rapporti agronomici
      const out = document.getElementById('calc-out').innerText;
      const m = out.match(/NH₄ \/ N[\s\S]*?(\d+)\s*%/i);
      return { nh4: m ? +m[1] : null, scende: /tenderà a scendere/.test(out), sale: /tenderà a salire/.test(out) };
    };
    const alto = run([{ id: 'CaN', dose: 500 }, { id: 'MAP', dose: 250 }, { id: 'KNO3', dose: 150 }, { id: 'MgSO4', dose: 150 }]);
    const nitrico = run([{ id: 'CaN', dose: 600 }, { id: 'KNO3', dose: 300 }, { id: 'KH2PO4', dose: 120 }, { id: 'MgSO4', dose: 150 }]);
    return { alto, nitrico };
  });
  check(`alto NH₄ (${drift.alto.nh4}%): il pH "tenderà a scendere"`, drift.alto.nh4 > 10 && drift.alto.scende && !drift.alto.sale);
  check(`tutto nitrico (${drift.nitrico.nh4}%): il pH "tenderà a salire"`, drift.nitrico.nh4 < 3 && drift.nitrico.sale && !drift.nitrico.scende);

  // Advisory bassa alcalinità: acqua a pH alto ma pochi bicarbonati → nessuna dose fissa, goccia a goccia
  const bassaAlc = await page.evaluate(() => {
    setLang('it');
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    document.getElementById('ph-finale').value = 6.0;
    document.getElementById('aq-hco3').value = 20;   // bassa alcalinità
    document.getElementById('aq-ph').value = 7.5;    // ma pH sopra il target
    calcola();
    const out = document.getElementById('calc-out').innerText;
    return { bassa: /bassa alcalinità/i.test(out), goccia: /goccia a goccia/i.test(out), noDose: !/HNO₃ 38%/.test(out) };
  });
  check('bassa alcalinità: advisory presente ("goccia a goccia", niente dose fissa)', bassaAlc.bassa && bassaAlc.goccia && bassaAlc.noDose);

  // ────────────────────────────────────────────────
  console.log('\n═══ S17. PWA: manifest, service worker, icone ═══');
  const APPDIR = path.resolve(__dirname, '..');
  const htmlSrc = fs.readFileSync(path.join(APPDIR, 'index.html'), 'utf8');
  check('HTML: <link rel="manifest"> presente', /<link[^>]+rel=["']manifest["']/.test(htmlSrc));
  check('HTML: apple-touch-icon presente', /rel=["']apple-touch-icon["']/.test(htmlSrc));
  check('HTML: registrazione SW limitata a http(s) (non su file://)',
    /serviceWorker/.test(htmlSrc) && /location\.protocol\.indexOf\('http'\)===0/.test(htmlSrc));
  check('HTML: pulsante installa (beforeinstallprompt) gestito', /beforeinstallprompt/.test(htmlSrc));

  let manifest = null;
  try { manifest = JSON.parse(fs.readFileSync(path.join(APPDIR, 'manifest.webmanifest'), 'utf8')); } catch (e) { /* invalido */ }
  check('manifest.webmanifest è JSON valido', manifest !== null);
  if (manifest) {
    check('manifest: name + short_name', !!manifest.name && !!manifest.short_name);
    check('manifest + HTML: brand FertiQuota coerente (PWA name, short_name, title, apple-title, splash)',
      manifest.name.includes('FertiQuota') &&
      manifest.short_name === 'FertiQuota' &&
      /<title>FertiQuota\b/.test(htmlSrc) &&
      /apple-mobile-web-app-title"\s+content="FertiQuota"/.test(htmlSrc) &&
      /class="splash-title">FertiQuota</.test(htmlSrc));
    check('manifest: display "standalone"', manifest.display === 'standalone');
    check('manifest: start_url e scope relativi (portabile su sottocartella)',
      typeof manifest.start_url === 'string' && typeof manifest.scope === 'string' && !manifest.start_url.startsWith('/'));
    check('manifest: theme_color = brand (#2d5a3d)', manifest.theme_color === '#2d5a3d');
    const sizes = (manifest.icons || []).map(i => i.sizes);
    check(`manifest: icone 192 e 512 presenti (${sizes.join(', ')})`, sizes.includes('192x192') && sizes.includes('512x512'));
    check('manifest: almeno un\'icona maskable', (manifest.icons || []).some(i => (i.purpose || '').includes('maskable')));
  }
  const swSrc = fs.existsSync(path.join(APPDIR, 'sw.js')) ? fs.readFileSync(path.join(APPDIR, 'sw.js'), 'utf8') : '';
  check('sw.js: lifecycle install/activate/fetch',
    /addEventListener\(['"]install/.test(swSrc) && /addEventListener\(['"]activate/.test(swSrc) && /addEventListener\(['"]fetch/.test(swSrc));
  check('sw.js: cache versionata (CACHE_VERSION)', /CACHE_VERSION/.test(swSrc));
  check('sw.js: cache fertiquota-',
    /CACHE_NAME\s*=\s*'fertiquota-'\s*\+\s*CACHE_VERSION/.test(swSrc) &&
    /startsWith\('fertiquota-'\)/.test(swSrc));
  const iconFiles = ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'];
  check('icone PNG presenti su disco (192/512/maskable/apple)', iconFiles.every(f => fs.existsSync(path.join(APPDIR, f))));

  // Splash: si mantiene lo splash animato dell'app. Il primo splash (di sistema,
  // inevitabile) si fonde con esso usando lo stesso verde scuro come sfondo del
  // manifest, così la sequenza è verde→verde e non "bianco poi verde".
  check('manifest: background_color = verde scuro dello splash (#1a3a2a, no bianco)',
    !!manifest && /^#1a3a2a$/i.test(manifest.background_color));
  const ctxWeb = await browser.newContext();
  const pgWeb = await ctxWeb.newPage();
  await pgWeb.goto(APP);
  const splashShown = await pgWeb.evaluate(() => !!document.getElementById('splash'));
  await ctxWeb.close();
  check('splash animato dell\'app presente all\'avvio', splashShown);

  // ────────────────────────────────────────────────
  console.log('\n═══ S18. Perfezionamento Motore Chimico (Davies, pH Rebound, H₃PO₄ P, ACP) ═══');
  const chemPerf = await page.evaluate(() => {
    // 1. Verifico Davies per I > 0.5 M
    const dHigh = davies(1.5, 1);
    const daviesStable = isFinite(dHigh) && dHigh > 0.01 && dHigh < 1.0;

    // 2. Verifico calcAcidVolume restituisca pMgL_H3PO4
    const aq = { ec: 0.7, ph: 7.8, hco3: 320, ca: 180, mg: 45 };
    const av = calcAcidVolume(aq, 1, 6.0);
    const pCalculated = av.pMgL_H3PO4 > 10;

    // 3. Verifico avviso pH Rebound e P acido nel log autoRisolvi
    const resAuto = autoRisolvi([], 100, aq, 6.0);
    const hasRebound = resAuto.interventi.some(i => i.msg && i.msg.includes('pH Rebound'));
    const hasPInfo = resAuto.interventi.some(i => i.msg && i.msg.includes('apporta'));

    // 4. Verifico audit Fosfato Tricalcico a pH > 6.2
    const righeSali = [{ id: 'CaN', dose: 1000 }, { id: 'KH2PO4', dose: 200 }];
    const secHigh = verificaSicurezza(righeSali, 100, null, 6.5);
    const hasACP = secHigh.audit.some(a => a.check.includes('Ca₃(PO₄)₂'));

    return { daviesStable, pCalculated, hasRebound, hasPInfo, hasACP };
  });

  check('Davies esteso per I > 0.5 M: stabilità matematica', chemPerf.daviesStable);
  check('calcAcidVolume calcola apporto P da H₃PO₄ (> 10 mg/L)', chemPerf.pCalculated);
  check('autoRisolvi: avviso pH Rebound presente', chemPerf.hasRebound);
  check('autoRisolvi: indicazione P da H₃PO₄ presente', chemPerf.hasPInfo);
  check('verificaSicurezza: audit Ca₃(PO₄)₂ attivo a pH > 6.2', chemPerf.hasACP);

  // Stato pulito per le sezioni del motore: acqua media, 2 serbatoi, scorta piena.
  const resetMotore = () => page.evaluate(() => {
    setLang('it');
    usaSerbC = false; serbCManuale = false;
    // catalogo di fabbrica: le sezioni precedenti (fuzzing dell'import) lasciano
    // sali custom ostili (es. "big" con Ca/N/K al 100%) che falserebbero il solver
    catalogo = SALI_DEFAULT.map(s => ({ ...s }));
    scorta = new Set(catalogo.map(s => s.id));
    presetAcqua('media');
    document.getElementById('diluizione').value = 100;
    document.getElementById('ph-finale').value = 6.0;
    document.getElementById('volA').value = 100;
    document.getElementById('volB').value = 100;
    document.getElementById('acido-tipo').value = 'HNO3';
    window._bilanciaRighe = null; window._ricalcoloReport = null;
    resetStatoCalc(null);
  });

  // ────────────────────────────────────────────────
  console.log('\n═══ S19. NNLS (Lawson-Hanson): ottimalità e casi limite ═══');
  const nn = await page.evaluate(() => {
    // generatore pseudo-casuale deterministico (riproducibile)
    let seed = 12345;
    const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const kkt = [];
    for (let t = 0; t < 40; t++) {
      const m = 3 + Math.floor(rnd() * 5), n = 2 + Math.floor(rnd() * 7);
      const A = Array.from({ length: m }, () => Array.from({ length: n }, () => rnd() * 2 - 0.5));
      const b = Array.from({ length: m }, () => rnd() * 4 - 1);
      const x = nnls(A, b);
      const r = b.map((bi, i) => bi - A[i].reduce((s, v, j) => s + v * x[j], 0));
      const w = Array.from({ length: n }, (_, j) => A.reduce((s, row, i) => s + row[j] * r[i], 0));
      // KKT: x ≥ 0; gradiente ≤ 0 dove x = 0; ≈ 0 dove x > 0
      const ok = x.every(v => v >= 0) && x.every((v, j) => v > 1e-9 ? Math.abs(w[j]) < 1e-6 : w[j] < 1e-6);
      kkt.push(ok);
    }
    // recupero esatto di dosi note (sistema determinato)
    const A = [[0.118, 0.138, 0], [0.17, 0, 0], [0, 0.387, 0.287]];
    const x0 = [945, 300, 200];
    const b = A.map(r => r.reduce((s, v, i) => s + v * x0[i], 0));
    const xr = nnls(A, b);
    // un problema in cui la vecchia euristica sbagliava: la variabile più
    // negativa nel LS libero è necessaria nella soluzione vincolata
    const A2 = [[1, 0, 1], [0, 1, 1], [1, 1, 0]], b2 = [1, 1, 0.2];
    const x2 = nnls(A2, b2);
    const res2 = b2.map((bi, i) => bi - A2[i].reduce((s, v, j) => s + v * x2[j], 0)).reduce((s, v) => s + v * v, 0);
    return { kktOk: kkt.filter(Boolean).length, kktTot: kkt.length, xr, x2, res2, vuoto: nnls([[1]], [-1]) };
  });
  check(`KKT soddisfatte in ${nn.kktOk}/${nn.kktTot} problemi casuali (ottimo vincolato vero)`, nn.kktOk === nn.kktTot);
  check(`recupero esatto di dosi note (${nn.xr.map(v => v.toFixed(2)).join(', ')})`, close(nn.xr[0], 945, 0.05) && close(nn.xr[1], 300, 0.05) && close(nn.xr[2], 200, 0.05));
  check(`soluzione ottima su problema "trappola" (residuo² ${nn.res2.toFixed(4)})`, nn.res2 < 0.02);
  check('b negativo con colonna positiva → x = 0', nn.vuoto[0] === 0);

  // ────────────────────────────────────────────────
  console.log('\n═══ S20. Correzione acqua basata sul profilo (regressione) ═══');
  await resetMotore();
  const corr = await page.evaluate(() => {
    const aqMedia = getAcqua();
    const pom = PIANTE_BUILTIN.find(p => p.id === 'pomodoro');
    const veg = pom.fasi[1].sali.map(s => ({ id: s.id, dose: s.g }));
    const ric = profiloDaRighe(veg, null);
    const c = correggiDosi(veg, aqMedia, { phFinale: 6.0 });
    const fin = profiloDaRighe(c.righe, aqMedia, c.acido);
    // acqua più ricca di Ca della ricetta: il nitrato di calcio sparisce,
    // ma l'N che portava va recuperato da altre fonti
    const dura = { ...aqMedia, ca: 180, mg: 45, hco3: 320, ph: 7.8 };
    const cd = correggiDosi(veg, dura, { phFinale: 6.0 });
    const finD = profiloDaRighe(cd.righe, dura, cd.acido);
    // idempotenza e immutabilità
    const copia = JSON.stringify(veg);
    const c2 = correggiDosi(veg, aqMedia, { phFinale: 6.0 });
    // senza acqua nessuna modifica
    const nulla = correggiDosi(veg, null);
    return {
      ricN: ric.N, finN: fin.N, ricP: ric.P, finP: fin.P, ricK: ric.K, finK: fin.K, ricCa: ric.Ca, finCa: fin.Ca,
      acidoN: c.acido ? c.acido.N : 0, fedelta: !!c.fedelta && c.fedelta.length === 6,
      duraCaN: (cd.righe.find(r => r.id === 'CaN') || {}).dose, duraN: finD.N,
      immutato: JSON.stringify(veg) === copia, idem: JSON.stringify(c.righe) === JSON.stringify(c2.righe),
      nullaUguale: JSON.stringify(nulla.righe) === JSON.stringify(veg),
    };
  });
  // Con Ca e Mg dell'acqua che "liberano" nitrato di calcio e di magnesio, l'N
  // perso si recupera solo con KNO₃ (vincolato dal K) e NH₄ (≤ 10%): il limite
  // fisico è ~−5%. La vecchia correzione arrivava a 125 (−39%).
  check(`pomodoro veg + acqua media: N ${corr.finN.toFixed(0)} vs ricetta ${corr.ricN.toFixed(0)} (≥ 90%; prima 125)`, corr.finN >= 0.90 * corr.ricN && corr.finN <= 1.05 * corr.ricN);
  check(`pomodoro veg + acqua media: P, K, Ca entro 5% (P ${corr.finP.toFixed(0)}/${corr.ricP.toFixed(0)}, K ${corr.finK.toFixed(0)}/${corr.ricK.toFixed(0)}, Ca ${corr.finCa.toFixed(0)}/${corr.ricCa.toFixed(0)})`,
    [['finP', 'ricP'], ['finK', 'ricK'], ['finCa', 'ricCa']].every(([f, r]) => Math.abs(corr[f] - corr[r]) / corr[r] <= 0.05));
  check(`l'N dell'acido nitrico è conteggiato (${corr.acidoN.toFixed(1)} mg/L)`, corr.acidoN > 10);
  check('tabella di fedeltà prodotta (6 macro)', corr.fedelta);
  check(`acqua con più Ca della ricetta: CaN → ${corr.duraCaN} g, N ancora ${corr.duraN.toFixed(0)} mg/L (≥ 80% di ${corr.ricN.toFixed(0)})`,
    corr.duraCaN === 0 && corr.duraN >= 0.8 * corr.ricN);
  check('input immutato, risultato deterministico, senza acqua nessuna modifica', corr.immutato && corr.idem && corr.nullaUguale);

  // ────────────────────────────────────────────────
  console.log('\n═══ S21. Ricalcolo con ingredienti disponibili (regressione) ═══');
  await resetMotore();
  const sost = await page.evaluate(() => {
    const base = [{ id: 'CaN', dose: 900, nome: 'CaN' }, { id: 'KNO3', dose: 500, nome: 'KNO3' }, { id: 'MgSO4', dose: 500, nome: 'MgSO4' },
      { id: 'KH2PO4', dose: 200, nome: 'KH2PO4' }, { id: 'MixCh', dose: 30, nome: 'MixCh' }];
    const prova = (manca) => {
      manca.forEach(id => scorta.delete(id));
      const r = sostituisciNonDisponibili(base);
      manca.forEach(id => scorta.add(id));
      const prima = profiloDaRighe(base, null), dopo = profiloDaRighe(r.righe, null);
      return { ids: r.righe.map(x => x.id), prima, dopo, non: r.nonCoperti.map(c => c.el), usaMancanti: r.righe.some(x => manca.includes(x.id)) };
    };
    const mg = prova(['MgSO4']), kp = prova(['KH2PO4']), mix = prova(['MixCh','MixNoFe','CuSO4','CuEDTA']), ca = prova(['CaN','CaNAgr','CaNLiq']);
    // UI end-to-end: barra "ricalcola" e card di report
    calcRighe = base.map(r => ({ ...r }));
    scorta.delete('MgSO4'); renderCalcTabella();
    ricalcolaConDisponibili();
    const out = document.getElementById('calc-out').innerText;
    scorta.add('MgSO4');
    return { mg, kp, mix, ca, card: /Ricalcolo con gli ingredienti disponibili/i.test(out), tabSenzaMgSO4: !calcRighe.some(r => r.id === 'MgSO4') };
  });
  const rel = (o, el) => o.prima[el] > 0 ? Math.abs(o.dopo[el] - o.prima[el]) / o.prima[el] : 0;
  check(`MgSO₄ mancante: niente MnSO₄ (Mn ${sost.mg.dopo.Mn.toFixed(2)} = ${sost.mg.prima.Mn.toFixed(2)} mg/L; prima 112)`, !sost.mg.ids.includes('MnSO4') && close(sost.mg.dopo.Mn, sost.mg.prima.Mn, 0.01));
  check(`MgSO₄ mancante: Mg e S coperti entro 5% (Mg ${sost.mg.dopo.Mg.toFixed(0)}, S ${sost.mg.dopo.S.toFixed(0)})`, rel(sost.mg, 'Mg') <= 0.05 && rel(sost.mg, 'S') <= 0.05);
  check(`KH₂PO₄ mancante: P coperto entro 10% (${sost.kp.dopo.P.toFixed(1)} vs ${sost.kp.prima.P.toFixed(1)}; prima 0)`, rel(sost.kp, 'P') <= 0.10);
  check('nessun sostituto è a sua volta non disponibile', !sost.mg.usaMancanti && !sost.kp.usaMancanti && !sost.mix.usaMancanti && !sost.ca.usaMancanti);
  check(`Mix Chelati mancante: Fe/Mn/Zn/B/Mo da sali singoli (Fe ${sost.mix.dopo.Fe.toFixed(2)}, B ${sost.mix.dopo.B.toFixed(2)})`,
    ['Fe', 'Mn', 'Zn', 'B', 'Mo'].every(el => rel(sost.mix, el) <= 0.12));
  check(`Mix Chelati mancante: Cu segnalato come non coperto (${sost.mix.non.join(',')})`, sost.mix.non.includes('Cu'));
  check(`CaN mancante senza altre fonti di Ca: Ca segnalato (${sost.ca.non.join(',')}), CaCl₂ non introdotto`, sost.ca.non.includes('Ca') && !sost.ca.ids.includes('CaCl2'));
  check('UI: card di report del ricalcolo e sale mancante rimosso dalla tabella', sost.card && sost.tabSenzaMgSO4);

  // ────────────────────────────────────────────────
  console.log('\n═══ S22. Modalità target: nessuna doppia correzione (regressione) ═══');
  await resetMotore();
  const tgt = await page.evaluate(() => {
    presetAcqua('dura');
    ricetteCustom.push({ nome: 'Target Test', emoji: '🎯', note: '', fasi: [{ nome: 'T', icon: '🎯', ec: [1, 2], ph: [5.8, 6.2], note: '', modo: 'target', sali: [],
      targets: { N: 200, P: 50, K: 300, Ca: 180, Mg: 50, Fe: 2, Mn: 0.5, B: 0.3, Zn: 0.1, Cu: 0.05, Mo: 0.05 } }] });
    const ri = ricetteCustom.length - 1;
    caricaCustomInCalcola(ri, 0);
    let chiamate = 0;
    const orig = window.correggiDosi;
    window.correggiDosi = function () { chiamate++; return orig.apply(this, arguments); };
    const fed = () => { toggleInfoTecniche(true); return /Fedeltà alla ricetta/i.test(document.getElementById('calc-out').innerText); };
    calcola(); const d1 = JSON.stringify(calcRighe), f1 = fed();
    calcola(); const d2 = JSON.stringify(calcRighe), f2 = fed();
    document.getElementById('ph-finale').value = 5.8;
    document.getElementById('ph-finale').dispatchEvent(new Event('change'));
    const d3 = JSON.stringify(calcRighe), f3 = fed();
    const chiamateTarget = chiamate;
    // modifica manuale di una dose: si esce dalla modalità target, ma le dosi
    // restano "nette" e l'acqua non va sottratta di nuovo
    calcRighe[0].dose = calcRighe[0].dose + 10; segnaModificaManuale();
    calcola();
    const dopoModifica = { target: !!statoCalc.target, nette: statoCalc.nette, chiamate };
    window.correggiDosi = orig;
    ricetteCustom.splice(ri, 1);
    document.getElementById('ph-finale').value = 6.0;
    return { idem: d1 === d2, f1, f2, f3, pHcambia: d3 !== d1, chiamateTarget, dopoModifica };
  });
  check('due calcoli consecutivi → stesse dosi (prima il secondo sottraeva di nuovo l\'acqua)', tgt.idem);
  check('tabella di fedeltà presente anche al 2° calcolo e dopo il cambio di pH', tgt.f1 && tgt.f2 && tgt.f3);
  check('cambiando il pH il solver si riesegue (acido e quindi N cambiano)', tgt.pHcambia);
  check(`correggiDosi mai chiamata in modalità target (${tgt.chiamateTarget})`, tgt.chiamateTarget === 0);
  check('dose modificata a mano → fine modalità target, dosi nette, nessuna correzione acqua',
    !tgt.dopoModifica.target && tgt.dopoModifica.nette && tgt.dopoModifica.chiamate === 0);

  // ────────────────────────────────────────────────
  console.log('\n═══ S23. Solver target: S libero, scorta, acido, micro ═══');
  await resetMotore();
  const sv = await page.evaluate(() => {
    const T = { N: 200, P: 50, K: 300, Ca: 180, Mg: 50 };
    const conS = solverTarget({ ...T, S: 60 }, 100, 100, 100, null, 6.0);
    const pS = profiloDaRighe(conS, null);
    // scorta: senza KNO3 il solver non deve usarlo
    scorta.delete('KNO3');
    const senzaKNO3 = solverTarget(T, 100, 100, 100, null, 6.0);
    scorta.add('KNO3');
    // acido: con HNO3 il solver riduce i nitrati, con H3PO4 i fosfati
    // alcalinità moderata: con H₃PO₄ l'acido porta ~1/3 del P del target
    const aq = { ec: 0.4, ph: 7.6, temp: 20, ca: 0, mg: 0, k: 0, na: 0, so4: 0, cl: 0, hco3: 120, no3: 0, fe: 0 };
    const conHNO3 = profiloDaRighe(solverTarget(T, 100, 100, 100, { ...aq, acido: 'HNO3' }, 6.0), null);
    const conH3PO4 = profiloDaRighe(solverTarget(T, 100, 100, 100, { ...aq, acido: 'H3PO4' }, 6.0), null);
    const finH3PO4 = profiloDaRighe(solverTarget(T, 100, 100, 100, { ...aq, acido: 'H3PO4' }, 6.0), { ...aq, acido: 'H3PO4' }, acidoPrescritto({ ...aq, acido: 'H3PO4' }, 6.0));
    // micro coi target di default: nessuno oltre soglia di tossicità
    const micro = profiloDaRighe(solverTarget({ ...T, Fe: 2, Mn: 0.5, B: 0.3, Zn: 0.1, Cu: 0.05, Mo: 0.05 }, 100, 100, 100, null, 6.0), null);
    // senza MixCh in scorta: sali singoli
    scorta.delete('MixCh');
    const singoli = solverTarget({ ...T, Fe: 2, Mn: 0.5, B: 0.3, Zn: 0.1, Mo: 0.05 }, 100, 100, 100, null, 6.0);
    scorta.add('MixCh');
    // acqua molto dura + H₃PO₄: l'acido da solo eccede il P → avviso
    const duraP = autoRisolvi([{ id: 'KNO3', dose: 300 }], 100, { ec: 0.7, ph: 7.8, temp: 20, ca: 0, mg: 0, k: 0, na: 0, so4: 0, cl: 0, hco3: 320, no3: 0, fe: 0, acido: 'H3PO4' }, 6.0);
    return {
      avvisoP: duraP.interventi.some(i => /apporta da solo/.test(i.msg)),
      pS, usaKNO3: senzaKNO3.some(r => r.id === 'KNO3'), pSenza: profiloDaRighe(senzaKNO3, null),
      salNHNO3: conHNO3.N, salNH3PO4: conH3PO4.N, salPHNO3: conHNO3.P, salPH3PO4: conH3PO4.P, finPH3PO4: finH3PO4.P,
      micro, singoli: singoli.map(r => r.id),
      cacl2: conS.some(r => r.id === 'CaCl2'),
    };
  });
  // S è l'anione di bilanciamento (priorità più bassa): tolleranza 10%, gli altri 5%
  ['N', 'P', 'K', 'Ca', 'Mg', 'S'].forEach(el => {
    const t = { N: 200, P: 50, K: 300, Ca: 180, Mg: 50, S: 60 }[el], tol = el === 'S' ? 0.10 : 0.05;
    check(`con S esplicito: ${el}=${t} → ${sv.pS[el].toFixed(1)} (entro ${tol * 100}%)`, Math.abs(sv.pS[el] - t) / t <= tol);
  });
  check('CaCl₂ mai scelto dal solver (cloruro)', !sv.cacl2);
  check(`scorta rispettata: KNO₃ non disponibile → non usato (K ${sv.pSenza.K.toFixed(0)})`, !sv.usaKNO3);
  check(`acido HNO₃: il solver mette meno N dai sali (${sv.salNHNO3.toFixed(0)} < ${sv.salNH3PO4.toFixed(0)} con H₃PO₄)`, sv.salNHNO3 < sv.salNH3PO4 - 10);
  check(`acido H₃PO₄: meno P dai sali (${sv.salPH3PO4.toFixed(0)} < ${sv.salPHNO3.toFixed(0)}), P finale col P dell'acido ≈ 50 (${sv.finPH3PO4.toFixed(1)})`,
    sv.salPH3PO4 < sv.salPHNO3 - 5 && Math.abs(sv.finPH3PO4 - 50) / 50 <= 0.05);
  check('acqua molto dura + H₃PO₄: avviso P in eccesso dall\'acido (consiglia HNO₃)', sv.avvisoP);
  check(`micro coi target di default sotto le soglie (Mn ${sv.micro.Mn.toFixed(2)}, B ${sv.micro.B.toFixed(2)}, Zn ${sv.micro.Zn.toFixed(2)}, Cu ${sv.micro.Cu.toFixed(3)})`,
    sv.micro.Mn <= 2 && sv.micro.B <= 0.5 && sv.micro.Zn <= 0.5 && sv.micro.Cu <= 0.15);
  check(`B mai oltre il 125% del target (${sv.micro.B.toFixed(3)} ≤ 0.375; prima 0.75 col Mix sul Cu)`, sv.micro.B <= 0.375 + 1e-6);
  check(`senza Mix Chelati in scorta → sali singoli (${sv.singoli.filter(id => !['CaN', 'KNO3', 'MgNO3', 'MgSO4', 'KH2PO4', 'MAP', 'K2SO4', 'NH4NO3'].includes(id)).join(', ')})`,
    !sv.singoli.includes('MixCh') && ['MnSO4', 'ZnSO4', 'H3BO3', 'NaMoO4'].every(id => sv.singoli.includes(id)));

  // ────────────────────────────────────────────────
  console.log('\n═══ S24. Serbatoi: gravità dei conflitti, silicato, sali custom ═══');
  await resetMotore();
  const tk = await page.evaluate(() => {
    const serb = (res, id) => (res.righe.find(r => r.id === id) || {}).serb;
    const critStessoTank = (res) => {
      const out = [];
      ['A', 'B', 'C'].forEach(s => {
        const rs = res.righe.filter(r => r.serb === s && r.dose > 0);
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
          const c = coppiaIncompatibile(getSale(rs[i].id) || rs[i], getSale(rs[j].id) || rs[j]);
          if (c.incompat && c.gravita === 'C') out.push(rs[i].id + '+' + rs[j].id);
        }
      });
      return out;
    };
    const ric = [{ id: 'CaN', dose: 900 }, { id: 'KH2PO4', dose: 200 }, { id: 'FeEDTA', dose: 20 }, { id: 'K2SiO3', dose: 50 }];
    usaSerbC = false;
    const noC = autoRisolvi(ric, 100, null, 6.0);
    usaSerbC = true;
    const conC = autoRisolvi(ric, 100, null, 6.0);
    usaSerbC = false;
    // sale custom di calcio (sconosciuto alla matrice per ID): rilevato per gruppo e separato dai fosfati
    catalogo.push({ id: 'testCaChel', nome: 'Calcio custom', cat: 'macro', el: { Ca: 10, N: 5 } });
    const cust = autoRisolvi([{ id: 'testCaChel', dose: 300 }, { id: 'KH2PO4', dose: 200 }, { id: 'MAP', dose: 50 }], 100, null, 6.0);
    catalogo.pop();
    // molibdato: mai insieme al calcio
    const mo = autoRisolvi([{ id: 'CaN', dose: 900 }, { id: 'KH2PO4', dose: 200 }, { id: 'ZnSO4', dose: 2 }, { id: 'MnSO4', dose: 5 }, { id: 'NaMoO4', dose: 0.12 }], 100, null, 6.0);
    return {
      noC: { ca: serb(noC, 'CaN'), p: serb(noC, 'KH2PO4'), needC: noC.needsSerbC.length },
      conC: { si: serb(conC, 'K2SiO3'), soloSi: conC.righe.filter(r => r.serb === 'C').length, crit: critStessoTank(conC) },
      cust: { ca: serb(cust, 'testCaChel'), p: serb(cust, 'KH2PO4'), crit: critStessoTank(cust) },
      mo: { mo: serb(mo, 'NaMoO4'), ca: serb(mo, 'CaN'), crit: critStessoTank(mo) },
    };
  });
  check(`silicato senza serb. C: Ca (${tk.noC.ca}) e fosfati (${tk.noC.p}) restano separati, serve C segnalato`, tk.noC.ca !== tk.noC.p && tk.noC.needC > 0);
  check(`silicato con serb. C: da solo in C, nessun conflitto critico (${tk.conC.crit.join(',') || 'nessuno'})`, tk.conC.si === 'C' && tk.conC.soloSi === 1 && tk.conC.crit.length === 0);
  check(`sale di calcio custom separato dai fosfati (Ca ${tk.cust.ca}, P ${tk.cust.p})`, tk.cust.ca !== tk.cust.p && tk.cust.crit.length === 0);
  check(`molibdato mai col calcio (Mo ${tk.mo.mo}, Ca ${tk.mo.ca}) e nessun critico`, tk.mo.mo !== tk.mo.ca && tk.mo.crit.length === 0);

  // ────────────────────────────────────────────────
  console.log('\n═══ S25. Speciazione con coefficienti di attività ═══');
  const spc = await page.evaluate(() => {
    const prof = profiloDaRighe([{ id: 'CaN', dose: 900 }, { id: 'KH2PO4', dose: 200 }, { id: 'MgSO4', dose: 300 }], null);
    const ph = 6.0;
    const i = speciate(prof, ph);
    const I = ionicStrength(i);
    const g1 = davies(I, 1), g2 = davies(I, 2);
    const atteso = Math.pow(10, ph - PKA2_PHOS) * g1 / g2;
    const Pt = prof.P / 1000 / MM.P;
    // concentrato ×100: la correzione γ₁/γ₂ pesa di più
    const conc = {}; Object.keys(prof).forEach(k => { conc[k] = prof[k] * 100; });
    const ic = speciate(conc, ph);
    const Ic = ionicStrength(ic);
    return {
      rapporto: i.HPO4 / i.H2PO4, atteso, ideale: Math.pow(10, ph - PKA2_PHOS),
      massaP: (i.H2PO4 + i.HPO4 + i.PO4) / Pt,
      rapConc: ic.HPO4 / ic.H2PO4, attConc: Math.pow(10, ph - PKA2_PHOS) * davies(Ic, 1) / davies(Ic, 2),
    };
  });
  check(`[HPO₄²⁻]/[H₂PO₄⁻] = 10^(pH−pKa₂)·γ₁/γ₂ (${spc.rapporto.toFixed(4)} vs ${spc.atteso.toFixed(4)})`, Math.abs(spc.rapporto - spc.atteso) / spc.atteso < 0.01);
  check(`l'attività aumenta HPO₄²⁻ rispetto alla speciazione ideale (${spc.rapporto.toFixed(4)} > ${spc.ideale.toFixed(4)})`, spc.rapporto > spc.ideale * 1.2);
  check(`bilancio di massa del P conservato (${(spc.massaP * 100).toFixed(3)}%)`, close(spc.massaP, 1, 1e-9));
  check(`autoconsistente anche nel concentrato ×100 (${spc.rapConc.toFixed(4)} vs ${spc.attConc.toFixed(4)})`, Math.abs(spc.rapConc - spc.attConc) / spc.attConc < 0.02);

  // ────────────────────────────────────────────────
  console.log('\n═══ S26. Correzioni minori del motore ═══');
  await resetMotore();
  const mn = await page.evaluate(() => {
    const out = {};
    // costo per 1000 L indipendente dai volumi dei serbatoi
    const costoUI = () => { const m = document.getElementById('calc-out').innerText.match(/Costo per 1000 L finali\s*€\s*([\d.,]+)/i); return m ? m[1] : null; };
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    document.getElementById('volA').value = 100; document.getElementById('volB').value = 100; calcola(); out.costoUguali = costoUI();
    document.getElementById('volA').value = 300; calcola(); out.costoDiversi = costoUI();
    document.getElementById('volA').value = 100;
    // EC del concentrato: l'acqua non si moltiplica per la diluizione
    const righe = [{ id: 'KNO3', dose: 500, serb: 'A' }, { id: 'CaN', dose: 500, serb: 'B' }];
    const ecSali = (500 / 1000) * ecCoeffSale('KNO3') + (500 / 1000) * ecCoeffSale('CaN');
    const v = verificaSicurezza(righe, 100, { ec: 0.7, ph: 7.0, temp: 20, ca: 0, mg: 0, k: 0, na: 0, so4: 0, cl: 0, hco3: 0, no3: 0, fe: 0 }, 6.0);
    out.ecConc = parseFloat(v.audit.find(a => /EC nel concentrato/.test(a.check)).dettaglio);
    out.ecConcAtteso = ecSali * 100 + 0.7;
    // calcite: "GESTITO" solo se l'acido è davvero prescritto
    const aqLieve = { ec: 0.3, ph: 8.3, temp: 20, ca: 150, mg: 0, k: 0, na: 0, so4: 0, cl: 0, hco3: 45, no3: 0, fe: 0 };
    const vc = verificaSicurezza([{ id: 'CaN', dose: 900, serb: 'B' }], 100, aqLieve, 6.0);
    out.calcite = (vc.audit.find(a => /CaCO₃/.test(a.check) && /acqua/.test(a.check)) || {}).esito;
    // cap NH4 esatto sull'N totale
    const cap = autoRisolvi([{ id: 'CaN', dose: 500 }, { id: 'NH4NO3', dose: 400 }, { id: 'KNO3', dose: 150 }], 100, null, 6.0);
    out.nh4 = rapportoNH4(cap.righe, null, 6.0).ratio;
    // il profilo finale include l'acido (N dell'HNO3, HCO3 residuo)
    const aqH = { ec: 0.7, ph: 7.8, temp: 20, ca: 0, mg: 0, k: 0, na: 0, so4: 0, cl: 0, hco3: 320, no3: 0, fe: 0, acido: 'HNO3' };
    const ac = acidoPrescritto(aqH, 6.0);
    const pa = profiloDaRighe([], aqH, ac);
    out.acidoN = pa.N; out.acidoNatteso = ac.meq * 14.007; out.hco3Res = pa.HCO3meq; out.hco3ResAtteso = ac.residuoMeq;
    // micro >3× soglia = critico (es. sostituzione sbagliata MgSO4 → MnSO4)
    const vm = verificaSicurezza([{ id: 'MnSO4', dose: 346, serb: 'A' }, { id: 'CaN', dose: 900, serb: 'B' }], 100, null, 6.0);
    out.mnCritico = !vm.sicuro && vm.critici.some(c => /Micronutriente/.test(c.titolo));
    // coefficienti EC del catalogo allineati a quelli usati dal motore
    out.ecAllineati = SALI_DEFAULT.every(s => EC_COEFF_GLOBAL[s.id] == null || s.ecC === EC_COEFF_GLOBAL[s.id]);
    return out;
  });
  check(`costo per 1000 L uguale con serbatoi da 100/100 e 300/100 L (${mn.costoUguali} = ${mn.costoDiversi})`, mn.costoUguali !== null && mn.costoUguali === mn.costoDiversi);
  check(`EC concentrato = sali×diluizione + EC acqua (${mn.ecConc} ≈ ${mn.ecConcAtteso.toFixed(0)})`, Math.abs(mn.ecConc - mn.ecConcAtteso) <= 1);
  check(`calcite con HCO₃⁻ 45 mg/L (nessuna dose di acido): esito "${mn.calcite}" (non GESTITO)`, mn.calcite === 'AVVISO');
  check(`cap NH₄NO₃ esatto: NH₄ = ${(mn.nh4 * 100).toFixed(2)}% dell'N totale (≤ 10%, ≥ 9.5%)`, mn.nh4 <= 0.10 + 1e-6 && mn.nh4 >= 0.095);
  check(`profilo finale include l'N dell'acido (${mn.acidoN.toFixed(1)} = ${mn.acidoNatteso.toFixed(1)} mg/L) e l'HCO₃⁻ residuo`, close(mn.acidoN, mn.acidoNatteso, 0.01) && close(mn.hco3Res, mn.hco3ResAtteso, 1e-9));
  check('micronutriente oltre 3× la soglia → conflitto critico', mn.mnCritico);
  check('coefficienti EC del catalogo allineati a EC_COEFF_GLOBAL', mn.ecAllineati);

  // Selettore acido: persistito e usato dal motore (intervento e card)
  await resetMotore();
  const acSel = await page.evaluate(() => {
    presetAcqua('media');
    const sel = document.getElementById('acido-tipo');
    sel.value = 'H3PO4'; sel.dispatchEvent(new Event('change'));
    const salvato = localStorage.getItem('fc_acido');
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente(); calcola();
    const outP = document.getElementById('calc-out').innerText;
    setLang('en'); calcola();
    const outEn = document.getElementById('calc-out').innerText;
    setLang('it');
    sel.value = 'HNO3'; sel.dispatchEvent(new Event('change'));
    return { salvato, aqAcido: getAcqua().acido, interventoP: /mL\/L di H₃PO₄ 75%[\s\S]{0,400}mg\/L di P/.test(outP), enOk: /Doses rebalanced|Recipe fidelity/i.test(outEn) && !/NaN|undefined/.test(outEn) };
  });
  check(`acido scelto persistito (fc_acido = ${acSel.salvato}) e letto da getAcqua`, acSel.salvato === 'H3PO4' && acSel.aqAcido === 'HNO3');
  check('con H₃PO₄ l\'intervento prescrive l\'acido fosforico e il P che apporta', acSel.interventoP);
  check('nuove card (ribilanciamento, fedeltà) tradotte in inglese senza NaN', acSel.enOk);

  // ────────────────────────────────────────────────
  console.log('\n═══ S27. Risultati leggeri: pannello "Info tecniche" ═══');
  await resetMotore();
  const info = await page.evaluate(() => {
    const titoli = ['Soluzione Finale', 'Fedeltà alla ricetta', 'Verifica Chimica Precisa', 'Verifica Anti-Precipitazione', 'Bilancio Ionico', 'Rapporti Agronomici', 'Contributo', 'Audit'];
    const visibile = (re) => re.test(document.getElementById('calc-out').innerText);
    // titoli delle schede (.ch) effettivamente visibili: le semplici citazioni nel testo non contano
    const titoliSchede = () => [...document.querySelectorAll('#calc-out .card > .ch')].filter(h => h.offsetParent !== null).map(h => h.innerText).join(' | ');
    const catturaStampa = () => { let h = null; const o = window.lanciaStampa; window.lanciaStampa = x => { h = x; }; stampaMiscela(); window.lanciaStampa = o; return (h || '').replace(/\d{1,2}[\/.]\d{1,2}[\/.]\d{2,4},?\s*\d{1,2}:\d{2}/g, ''); };
    selPianta('pomodoro', 'builtin'); selFase(2); caricaRicettaCorrente();
    calcola();
    const pannello = document.getElementById('info-tecniche');
    const chiuso = {
      nascosto: pannello && pannello.style.display === 'none',
      nSchede: pannello ? pannello.querySelectorAll('.card').length : 0,
      titoliVisibili: titoli.filter(t => new RegExp(t, 'i').test(titoliSchede())),
      rapportiVisibili: /Rapporti agronomici/i.test(titoliSchede()) || visibile(/NH₄ \/ N totale/i),
      dosiVisibili: !!document.querySelector('#risultato-stampa .serb-card'),
      riepilogoVisibile: visibile(/Riepilogo/i) && visibile(/Costo per 1000 L/i),
      proceduraVisibile: /Procedura/i.test(titoliSchede()),
      pulsante: !!document.getElementById('btn-info-tecniche'),
    };
    const stampaChiuso = catturaStampa();
    document.getElementById('btn-info-tecniche').click();
    const aperto = {
      visibile: pannello.style.display === 'block',
      titoliVisibili: titoli.filter(t => new RegExp(t, 'i').test(titoliSchede())),
      aria: document.getElementById('btn-info-tecniche').getAttribute('aria-expanded'),
    };
    const stampaAperto = catturaStampa();
    document.getElementById('btn-info-tecniche').click();
    const richiuso = pannello.style.display === 'none';
    calcola(); // nuovo calcolo → pannello di nuovo chiuso
    const dopoRicalcolo = document.getElementById('info-tecniche').style.display === 'none';
    // i riquadri d'azione (pH suggerito / bilancia) restano visibili a pannello chiuso
    calcRighe = [{ id: 'CaN', nome: 'CaN', dose: 1500, prezzo: 0 }, { id: 'KH2PO4', nome: 'KH2PO4', dose: 500, prezzo: 0 }];
    document.getElementById('ph-finale').value = 6.8; renderCalcTabella(); calcola();
    const azione = visibile(/Basta correggere il pH|Bilancia Sali|Correzione applicata/i);
    document.getElementById('ph-finale').value = 6.0;
    return { chiuso, aperto, richiuso, dopoRicalcolo, azione, stampaUguale: stampaChiuso.length > 500 && stampaChiuso === stampaAperto };
  });
  check('dopo il calcolo il pannello "Info tecniche" è chiuso e il pulsante è presente', info.chiuso.nascosto && info.chiuso.pulsante);
  check(`le schede tecniche sono nel pannello (${info.chiuso.nSchede}, almeno 8)`, info.chiuso.nSchede >= 8);
  check(`a pannello chiuso nessuna scheda tecnica visibile (${info.chiuso.titoliVisibili.join(', ') || 'nessuna'})`, info.chiuso.titoliVisibili.length === 0 && !info.chiuso.rapportiVisibili);
  check('ricetta (dosi per serbatoio), costo e procedura restano visibili', info.chiuso.dosiVisibili && info.chiuso.riepilogoVisibile && info.chiuso.proceduraVisibile);
  check(`il pulsante apre tutte le schede (${info.aperto.titoliVisibili.length}/8 titoli, aria-expanded=${info.aperto.aria})`, info.aperto.visibile && info.aperto.titoliVisibili.length === 8 && info.aperto.aria === 'true');
  check('secondo click richiude; un nuovo calcolo riparte chiuso', info.richiuso && info.dopoRicalcolo);
  check('i riquadri d\'azione (pH suggerito / bilancia) restano visibili a pannello chiuso', info.azione);
  check('la stampa è identica con pannello aperto o chiuso', info.stampaUguale);

  // Ripristino dosi originali: torna alle dosi inserite e NON ri-bilancia
  await resetMotore();
  const rip = await page.evaluate(() => {
    presetAcqua('osmosi');
    // gesso sovrasaturo nella soluzione finale: non risolvibile col pH → bilanciamento
    calcRighe = [{ id: 'CaN', nome: 'CaN', dose: 4500, prezzo: 0 }, { id: 'MgSO4', nome: 'MgSO4', dose: 4000, prezzo: 0 }, { id: 'K2SO4', nome: 'K2SO4', dose: 2000, prezzo: 0 }];
    renderCalcTabella();
    calcola();
    const bilanciato = autoBalanceApplied || !!bilanciaReportData;
    const snapshot = JSON.stringify(origDosiSnapshot && origDosiSnapshot.map(r => r.dose));
    ripristinaDosiOriginali();
    const dosi = calcRighe.map(r => r.dose);
    return { bilanciato, snapshot, dosi, rebilanciato: autoBalanceApplied, salta: statoCalc.saltaBilanciamento };
  });
  check('caso sovrasaturo: l\'auto-bilanciamento interviene', rip.bilanciato);
  check(`ripristina → dosi inserite (${rip.dosi.join(', ')}) e nessun nuovo auto-bilanciamento`,
    JSON.stringify(rip.dosi) === '[4500,4000,2000]' && !rip.rebilanciato && rip.salta);

  // ────────────────────────────────────────────────
  console.log('\n═══ S28. 3 soluzioni madri, pH di default 5.8, acido automatico ═══');
  // Stato iniziale di una installazione nuova (localStorage vuoto): pH 5.8 e acido "Automatico"
  {
    const ctx = await browser.newContext();
    const fresh = await ctx.newPage();
    await fresh.goto(APP);
    await fresh.waitForTimeout(400);
    const def = await fresh.evaluate(() => {
      const aq = { ec: 0.7, ph: 7.8, temp: 20, ca: 180, mg: 45, k: 8, na: 60, so4: 90, cl: 80, hco3: 320, no3: 15, fe: 0.2, acido: 'HNO3' };
      return {
        ph: document.getElementById('ph-finale').value, PH_DEFAULT,
        acido: document.getElementById('acido-tipo').value, aqAcido: (presetAcqua('media'), getAcqua().acido),
        // senza pH esplicito il motore usa 5.8, non più 6.0
        motore: acidoPrescritto(aq).meq, motore58: acidoPrescritto(aq, 5.8).meq, motore60: acidoPrescritto(aq, 6.0).meq,
      };
    });
    await ctx.close();
    check(`pH soluzione finale di default = 5.8 (campo ${def.ph}, PH_DEFAULT ${def.PH_DEFAULT})`, def.ph === '5.8' && def.PH_DEFAULT === 5.8);
    check(`il motore senza pH esplicito usa 5.8 (${def.motore.toFixed(3)} meq/L = pH 5.8, ≠ pH 6.0 ${def.motore60.toFixed(3)})`,
      close(def.motore, def.motore58, 1e-12) && def.motore > def.motore60);
    check(`selettore acido di default su "Automatico" (${def.acido}, getAcqua → ${def.aqAcido})`, def.acido === 'auto' && def.aqAcido === 'auto');
  }

  // Quando servono 3 soluzioni madri le dosi vanno davvero su 3 serbatoi.
  // Il silicato è incompatibile sia col Ca (B) sia coi fosfati (A): con 2
  // serbatoi non c'è posto sicuro, quindi il calcolo deve attivare il C da solo.
  await resetMotore();
  const tre = await page.evaluate(() => {
    // acqua "vuota" (getAcqua → null): nessuna correzione, le dosi nette sono quelle inserite
    ['ec', 'ph', 'ca', 'mg', 'k', 'na', 'so4', 'cl', 'hco3', 'no3', 'fe'].forEach(k => { document.getElementById('aq-' + k).value = 0; });
    document.getElementById('volA').value = 100;
    document.getElementById('volB').value = 80;
    const DOSI = { CaN: 900, KNO3: 500, KH2PO4: 200, MgSO4: 400, K2SiO3: 100, FeEDTA: 30 };
    calcRighe = Object.entries(DOSI).map(([id, dose]) => ({ id, nome: getSale(id).nome, dose, prezzo: 0 }));
    renderCalcTabella();
    const leggi = () => [...document.querySelectorAll('#calc-out .serb-card')].map(c => ({
      titolo: c.querySelector('.serb-title').textContent.replace(/\s+/g, ' ').trim(),
      sali: [...c.querySelectorAll('.sale-row:not(.tot-row)')].map(r => ({
        nome: r.querySelector('.sale-nome').textContent.trim(),
        dose: r.querySelector('.sale-nome + div > span').textContent.trim(),
      })),
    }));
    const testo = () => document.getElementById('calc-out').innerText;
    const idDaNome = nome => Object.keys(DOSI).find(id => getSale(id).nome === nome);
    calcola();
    const primo = { serb: leggi(), usaSerbC, manuale: serbCManuale, auto: /attivato automaticamente/i.test(testo()), volC: !!document.getElementById('volC') };
    // il volume del serbatoio C si imposta dal riquadro e viene usato nelle dosi
    const inVolC = document.getElementById('volC'); if (inVolC) inVolC.value = 50;
    calcola();
    const serb = leggi();
    const vol = { A: 100, B: 80, C: 50 }, dil = 100;
    // ogni sale: in UN solo serbatoio, con grammi = dose × volume × diluizione / 1000
    const dosiOk = Object.entries(DOSI).map(([id, dose]) => {
      const dove = serb.filter(s => s.sali.some(x => idDaNome(x.nome) === id));
      const tank = dove.length === 1 ? dove[0].titolo.match(/Serb\. ([ABC])/)[1] : null;
      const letto = tank ? dove[0].sali.find(x => idDaNome(x.nome) === id).dose : null;
      const atteso = tank ? fmtDose(getSale(id), dose * vol[tank] * dil / 1000) : null;
      return { id, tank, letto, atteso, ok: dove.length === 1 && letto === atteso };
    });
    const inTank = t => (serb.find(s => s.titolo.includes('Serb. ' + t)) || { sali: [] }).sali.map(x => idDaNome(x.nome));
    const out = { primo, titoli: serb.map(s => s.titolo), dosiOk, A: inTank('A'), B: inTank('B'), C: inTank('C'),
      sicura: !/SOLUZIONE NON SICURA/i.test(testo()) };
    // L'utente può tornare a 2 serbatoi: il conflitto resta ed è segnalato
    const spunta = v => { const c = document.getElementById('chk-serbC'); if (c) { c.checked = v; c.dispatchEvent(new Event('change')); } else toggleSerbC(v); };
    spunta(false);
    out.due = { n: leggi().length, manuale: serbCManuale, nonSicura: /SOLUZIONE NON SICURA/i.test(testo()) && /Silicato/i.test(testo()),
      casella: !!document.getElementById('chk-serbC') && !document.getElementById('chk-serbC').checked };
    // …e riattivarlo a mano
    spunta(true);
    out.riattivato = { n: leggi().length, C: (leggi().find(s => s.titolo.includes('Serb. C')) || { sali: [] }).sali.map(x => idDaNome(x.nome)) };
    // Ricetta che sta in 2 serbatoi, in automatico: niente Serbatoio C
    serbCManuale = false;
    calcRighe = [{ id: 'CaN', dose: 900 }, { id: 'KNO3', dose: 500 }, { id: 'KH2PO4', dose: 200 }, { id: 'MgSO4', dose: 400 }]
      .map(r => ({ ...r, nome: getSale(r.id).nome, prezzo: 0 }));
    renderCalcTabella(); calcola();
    out.dueBastano = { n: leggi().length, usaSerbC, box: !!document.getElementById('serbC-box') };
    return out;
  });
  check(`servono 3 soluzioni madri → Serbatoio C attivato da solo (${tre.primo.serb.length} serbatoi, riquadro "attivato automaticamente", volume C impostabile)`,
    tre.primo.serb.length === 3 && tre.primo.usaSerbC && !tre.primo.manuale && tre.primo.auto && tre.primo.volC);
  check(`3 schede serbatoio: ${tre.titoli.join(' · ')}`, tre.titoli.length === 3 && /Serb\. A — 100 L/.test(tre.titoli[0]) && /Serb\. B — 80 L/.test(tre.titoli[1]) && /Serb\. C — 50 L/.test(tre.titoli[2]));
  check(`silicato da solo nel C (C: ${tre.C.join(', ')}), calcio nel B (${tre.B.join(', ')}), fosfati nel A (${tre.A.join(', ')})`,
    JSON.stringify(tre.C) === '["K2SiO3"]' && tre.B.includes('CaN') && !tre.B.includes('KH2PO4') && tre.A.includes('KH2PO4') && !tre.A.includes('CaN'));
  tre.dosiOk.forEach(d => check(`${d.id}: un solo serbatoio (${d.tank}), dose ${d.letto} = dose × volume × diluizione (${d.atteso})`, d.ok));
  check('con 3 serbatoi la soluzione è sicura', tre.sicura);
  check(`l'utente può togliere il C: 2 serbatoi (${tre.due.n}), scelta manuale, conflitto silicato+Ca segnalato, casella per riattivarlo`,
    tre.due.n === 2 && tre.due.manuale && tre.due.nonSicura && tre.due.casella);
  check(`…e riattivarlo: ${tre.riattivato.n} serbatoi, C = ${tre.riattivato.C.join(', ')}`, tre.riattivato.n === 3 && JSON.stringify(tre.riattivato.C) === '["K2SiO3"]');
  check(`ricetta che sta in 2 serbatoi: niente C in automatico (${tre.dueBastano.n} serbatoi)`, tre.dueBastano.n === 2 && !tre.dueBastano.usaSerbC && !tre.dueBastano.box);

  // Acido automatico: sceglie quello che riproduce meglio la ricetta, l'utente può forzarlo
  await resetMotore();
  const acAuto = await page.evaluate(() => {
    const sel = document.getElementById('acido-tipo');
    const setAcido = v => { sel.value = v; sel.dispatchEvent(new Event('change')); };
    const testo = () => document.getElementById('calc-out').innerText;
    const info = () => document.getElementById('acido-auto-info').innerText;
    const prescritto = () => (testo().match(/mL\/L di (HNO₃|H₃PO₄)/) || [])[1] || null;
    presetAcqua('media');
    document.getElementById('ph-finale').value = 5.8;
    const aq = getAcqua();
    // ricetta povera di N e ricca di P: l'N dell'HNO₃ supererebbe il fabbisogno → H₃PO₄
    const BASSO_N = [{ id: 'CaN', dose: 200 }, { id: 'KH2PO4', dose: 300 }, { id: 'MgSO4', dose: 300 }, { id: 'K2SO4', dose: 200 }];
    const pom = PIANTE_BUILTIN.find(p => p.id === 'pomodoro').fasi[1].sali.map(s => ({ id: s.id, dose: s.g }));
    // riferimento indipendente: scostamento dalla ricetta calcolato con ciascun acido forzato
    const scost = (righe, tipo) => {
      const aqT = { ...aq, acido: tipo }, ac = acidoPrescritto(aqT, 5.8);
      const fin = profiloDaRighe(correggiDosi(righe, aqT, { phFinale: 5.8 }).righe, aqT, ac);
      const ric = profiloDaRighe(righe, null);
      return ['N', 'P', 'K', 'Mg'].reduce((s, el) => s + Math.abs(fin[el] - ric[el]) / ric[el], 0);
    };
    const out = {
      motoreBasso: scegliAcido({ ...aq, acido: 'auto' }, 5.8, { righe: BASSO_N }),
      motorePom: scegliAcido({ ...aq, acido: 'auto' }, 5.8, { righe: pom }),
      motoreTarget: scegliAcido({ ...aq, acido: 'auto' }, 5.8, { targets: profiloDaRighe(BASSO_N, null) }),
      motoreOsmosi: scegliAcido({ ...aq, hco3: 5, acido: 'auto' }, 5.8, { righe: BASSO_N }),
      rifBasso: { HNO3: scost(BASSO_N, 'HNO3'), H3PO4: scost(BASSO_N, 'H3PO4') },
      rifPom: { HNO3: scost(pom, 'HNO3'), H3PO4: scost(pom, 'H3PO4') },
    };
    // end-to-end in Calcola
    setAcido('auto');
    calcRighe = BASSO_N.map(r => ({ ...r, nome: getSale(r.id).nome, prezzo: 0 })); renderCalcTabella(); calcola();
    out.uiBasso = { prescritto: prescritto(), msg: /Acido scelto automaticamente:\s*H₃PO₄/.test(testo()), info: info() };
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente(); calcola();
    out.uiPom = { prescritto: prescritto(), msg: /Acido scelto automaticamente:\s*HNO₃/.test(testo()), info: info() };
    // l'utente forza l'altro acido: il motore lo rispetta, niente scelta automatica
    setAcido('H3PO4');
    out.forzato = { prescritto: prescritto(), msg: /Acido scelto automaticamente/.test(testo()), info: info(), salvato: localStorage.getItem('fc_acido') };
    setAcido('auto');
    out.tornaAuto = { prescritto: prescritto(), salvato: localStorage.getItem('fc_acido') };
    // acqua senza bicarbonati: nessun acido, anche in automatico
    presetAcqua('osmosi'); calcola();
    out.osmosi = { prescritto: prescritto(), info: info() };
    setAcido('HNO3');
    return out;
  });
  check(`ricetta povera di N: sceglie H₃PO₄ (punteggi HNO₃ ${acAuto.motoreBasso.punteggi.HNO3.toFixed(2)} / H₃PO₄ ${acAuto.motoreBasso.punteggi.H3PO4.toFixed(2)})`,
    acAuto.motoreBasso.tipo === 'H3PO4' && acAuto.rifBasso.H3PO4 < acAuto.rifBasso.HNO3);
  check(`pomodoro: sceglie HNO₃ (punteggi HNO₃ ${acAuto.motorePom.punteggi.HNO3.toFixed(2)} / H₃PO₄ ${acAuto.motorePom.punteggi.H3PO4.toFixed(2)})`,
    acAuto.motorePom.tipo === 'HNO3' && acAuto.rifPom.HNO3 < acAuto.rifPom.H3PO4);
  check('fase a target: stessa scelta della ricetta equivalente (H₃PO₄)', acAuto.motoreTarget && acAuto.motoreTarget.tipo === 'H3PO4');
  check('acqua senza bicarbonati: nessun acido da scegliere', acAuto.motoreOsmosi === null);
  check(`Calcola in automatico, ricetta povera di N → prescrive ${acAuto.uiBasso.prescritto} e lo spiega ("${acAuto.uiBasso.info}")`,
    acAuto.uiBasso.prescritto === 'H₃PO₄' && acAuto.uiBasso.msg && /H₃PO₄/.test(acAuto.uiBasso.info));
  check(`Calcola in automatico, pomodoro → prescrive ${acAuto.uiPom.prescritto} ("${acAuto.uiPom.info}")`,
    acAuto.uiPom.prescritto === 'HNO₃' && acAuto.uiPom.msg && /HNO₃/.test(acAuto.uiPom.info));
  check(`l'utente può forzare l'acido: H₃PO₄ scelto a mano → prescritto ${acAuto.forzato.prescritto}, nessuna scelta automatica, salvato (${acAuto.forzato.salvato})`,
    acAuto.forzato.prescritto === 'H₃PO₄' && !acAuto.forzato.msg && acAuto.forzato.info === '' && acAuto.forzato.salvato === 'H3PO4');
  check(`tornando su "Automatico" → ${acAuto.tornaAuto.prescritto}, salvato (${acAuto.tornaAuto.salvato})`, acAuto.tornaAuto.prescritto === 'HNO₃' && acAuto.tornaAuto.salvato === 'auto');
  check(`acqua osmotica in automatico: nessun acido prescritto ("${acAuto.osmosi.info}")`, acAuto.osmosi.prescritto === null && /Nessun acido/.test(acAuto.osmosi.info));

  // ────────────────────────────────────────────────
  console.log('\n═══ S29. Regressioni: acido nei gauge SI, applicaBilanciamento, checkNeedSerbC, sali Ca custom, micro duplicati ═══');
  await resetMotore();
  const reg29 = await page.evaluate(() => {
    // 1. acidoCalc passato a profiloDaRighe nella scheda Verifica Chimica / Anti-Precipitazione:
    //    con H₃PO₄ il SI CaHPO₄ mostrato nel gauge deve coincidere con siFinaleSoluzione (che include il P dell'acido)
    presetAcqua('media');
    document.getElementById('acido-tipo').value = 'H3PO4';
    document.getElementById('ph-finale').value = 6.0;
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    calcola();
    toggleInfoTecniche(true);
    const outP = document.getElementById('calc-out').innerText;
    const mGauge = outP.match(/Fosfato di calcio[\s\S]{0,80}?SI ([+\-][\d.]+)/i);
    const siGauge = mGauge ? parseFloat(mGauge[1]) : null;
    const aqP = getAcqua();
    const wNet = correggiDosi(calcRighe, aqP, { phFinale: 6.0 }).righe;
    const siAtteso = +siFinaleSoluzione(wNet, aqP, 6.0).CaHPO4.toFixed(2);
    const siSenzaAcido = +siForIons(profiloDaRighe(wNet, aqP), 6.0, tcAcqua(aqP)).CaHPO4.toFixed(2);

    // 2. calcolaBilanciato() + applicaBilanciamento(): le dosi bilanciate vengono applicate a calcRighe
    document.getElementById('acido-tipo').value = 'HNO3';
    presetAcqua('osmosi');
    calcRighe = [{ id: 'CaN', nome: 'CaN', dose: 1200, prezzo: 0 }, { id: 'KH2PO4', nome: 'KH2PO4', dose: 350, prezzo: 0 }, { id: 'MgSO4', nome: 'MgSO4', dose: 500, prezzo: 0 }];
    resetStatoCalc(null);
    renderCalcTabella();
    calcolaBilanciato();
    const dosePrimaApplica = calcRighe[0].dose;
    applicaBilanciamento();
    const doseDopoApplica = calcRighe[0].dose;
    const netteDopoApplica = statoCalc.nette;

    // 3. checkNeedSerbC: sale con dose 0 non attiva il Serbatoio C; sale di Ca custom + P + silicato attiva C
    usaSerbC = false; serbCManuale = false;
    const needConZero = checkNeedSerbC([
      { id: 'CaN', dose: 800, serb: 'B' },
      { id: 'K2SiO3', dose: 0, serb: 'B' },
      { id: 'KH2PO4', dose: 200, serb: 'A' },
    ], 100, null);
    catalogo.push({ id: 'customCaTest', nome: 'Ca Custom', cat: 'macro', serb: 'B', el: { Ca: 16, N: 11 } });
    const needCustomCa = checkNeedSerbC([
      { id: 'customCaTest', dose: 800, serb: 'B' },
      { id: 'K2SiO3', dose: 80, serb: 'B' },
      { id: 'KH2PO4', dose: 200, serb: 'A' },
    ], 100, null);
    const serbCustomCaSolo = assegnaSerbatoi([{ id: 'customCaTest', dose: 600 }, { id: 'KNO3', dose: 400 }]);
    catalogo.pop();

    // 4. sostituisciNonDisponibili: se FeEDTA è già presente e manca MixCh, non duplica la riga FeEDTA
    scorta.delete('MixCh');
    const sostFe = sostituisciNonDisponibili([
      { id: 'CaN', dose: 800, nome: 'CaN' },
      { id: 'FeEDTA', dose: 10, nome: 'FeEDTA' },
      { id: 'MixCh', dose: 25, nome: 'MixCh' },
    ]);
    scorta.add('MixCh');
    const nFeEDTA = sostFe.righe.filter(r => r.id === 'FeEDTA').length;
    const doseFeEDTA = (sostFe.righe.find(r => r.id === 'FeEDTA') || {}).dose || 0;

    // 5. speciate: conservazione di massa del carbonio (HCO3 + CO3 = Ct) anche a pH alcalino
    const sp95 = speciate({ HCO3meq: 4.0, Ca: 50 }, 9.5);
    const sommaC = (sp95.HCO3 + sp95.CO3) * 1000;

    return {
      siGauge, siAtteso, siSenzaAcido,
      dosePrimaApplica, doseDopoApplica, netteDopoApplica,
      needConZero: needConZero.length, needCustomCa: needCustomCa.length,
      serbCaCustom: (serbCustomCaSolo.find(r => r.id === 'customCaTest') || {}).serb,
      nFeEDTA, doseFeEDTA,
      sommaC,
    };
  });
  check(`gauge SI CaHPO₄ con H₃PO₄ include il P dell'acido (${reg29.siGauge} = ${reg29.siAtteso}, ≠ senza acido ${reg29.siSenzaAcido})`,
    reg29.siGauge === reg29.siAtteso && reg29.siGauge > reg29.siSenzaAcido + 0.1);
  check(`applicaBilanciamento aggiorna calcRighe (${reg29.dosePrimaApplica} → ${reg29.doseDopoApplica} g/1000L) e marca dosi nette`,
    reg29.doseDopoApplica < reg29.dosePrimaApplica && reg29.netteDopoApplica === true);
  check(`checkNeedSerbC ignora i sali con dose 0 (${reg29.needConZero} motivi) e rileva i sali di Ca custom (${reg29.needCustomCa} motivi)`,
    reg29.needConZero === 0 && reg29.needCustomCa > 0);
  check(`assegnaSerbatoi mette i sali di Ca custom nel Serbatoio B (${reg29.serbCaCustom})`,
    reg29.serbCaCustom === 'B');
  check(`sostituisciNonDisponibili fonde FeEDTA senza duplicare la riga (${reg29.nFeEDTA} riga, dose ${reg29.doseFeEDTA} g > 10 g)`,
    reg29.nFeEDTA === 1 && reg29.doseFeEDTA > 10);
  check(`speciate: conservazione di massa HCO₃⁻ + CO₃²⁻ a pH 9.5 (${reg29.sommaC.toFixed(4)} = 4.0000 meq/L)`,
    close(reg29.sommaC, 4.0, 1e-9));

  // ────────────────────────────────────────────────
  console.log('\n═══ S30. UX snella: flusso in 2 click, serbatoi in primo piano, ricalcolo istantaneo ═══');
  await resetMotore();
  const ux30 = await page.evaluate(() => {
    showTab('ricette');
    // 1. Click su coltura: seleziona automaticamente la prima fase e mostra subito la ricetta
    selPianta('pomodoro', 'builtin');
    const faseAuto = !!faseSel && faseSel === piantaSel.fasi[0];
    const outVisibile = document.getElementById('ricetta-out-wrap').style.display !== 'none';
    const noFasiFocus = !document.getElementById('tab-ricette').classList.contains('fasi-focus');

    // 2. Carica ricetta → passa a Calcola, comprime "Sali da Preparare" e calcola subito
    caricaRicettaCorrente();
    const tabCalcola = document.getElementById('tab-calcola').classList.contains('active');
    const saliCompressi = document.getElementById('sali-prep-body').style.display === 'none';
    const risultatoSubito = !!document.querySelector('#risultato-stampa .serb-card');

    // 3. Gerarchia in #risultato-stampa: le schede Serbatoio A/B precedono "Interventi automatici"
    const rs = document.getElementById('risultato-stampa');
    const serbEl = rs.querySelector('.serb-grid');
    const intEl = [...rs.querySelectorAll('.card')].find(c => /Interventi automatici|Automatic interventions/i.test(c.innerText));
    const serbPrimaDiInterventi = !!(serbEl && intEl && (serbEl.compareDocumentPosition(intEl) & Node.DOCUMENT_POSITION_FOLLOWING));

    // 4. Ricalcolo automatico al cambio di volA / volB / diluizione senza ripremere Calcola Dosaggi
    const volAEl = document.getElementById('volA');
    volAEl.value = 250;
    volAEl.dispatchEvent(new Event('change'));
    const titoloA250 = (document.querySelector('#risultato-stampa .serb-card.a .serb-title') || {}).textContent || '';
    volAEl.value = 100;
    volAEl.dispatchEvent(new Event('change'));

    // 5. Se manca un ingrediente in scorta, la tabella sali si apre da sola per mostrarlo
    scorta.delete('CaN');
    renderCalcTabella();
    const saliApertiSeManca = document.getElementById('sali-prep-body').style.display !== 'none';
    scorta.add('CaN');
    renderCalcTabella();

    return {
      faseAuto, outVisibile, noFasiFocus,
      tabCalcola, saliCompressi, risultatoSubito,
      serbPrimaDiInterventi,
      titoloA250: titoloA250.replace(/\s+/g, ' ').trim(),
      saliApertiSeManca,
    };
  });
  check('click su coltura seleziona automaticamente la prima fase e mostra subito l\'anteprima',
    ux30.faseAuto && ux30.outVisibile && ux30.noFasiFocus);
  check('click su "Calcola" apre la scheda, comprime la tabella sali e calcola immediatamente le dosi',
    ux30.tabCalcola && ux30.saliCompressi && ux30.risultatoSubito);
  check('gerarchia risultati: i Serbatoi A/B sono in primo piano sopra il log "Interventi automatici"',
    ux30.serbPrimaDiInterventi);
  check(`cambio volume Serbatoio A ricalcola subito le dosi ("${ux30.titoloA250}")`,
    /250 L/.test(ux30.titoloA250));
  check('se un sale non è disponibile in scorta, la tabella "Sali da Preparare" resta aperta',
    ux30.saliApertiSeManca);

  // ────────────────────────────────────────────────
  console.log('\n═══ S31. Acido automatico: è davvero il più efficace? ═══');
  // "Più efficace" = a parità di correzione del pH (stessi meq neutralizzati),
  // l'acido che lascia la soluzione FINALE più vicina alla ricetta, senza
  // introdurre un nutriente escluso dalla ricetta né rischi di precipitazione
  // che l'altro acido eviterebbe.
  // Il riferimento è calcolato in modo indipendente da scegliAcido: per ogni
  // caso si esegue la pipeline completa con ciascun acido forzato (correzione
  // acqua o solver a target + autoRisolvi) e si misura lo scostamento con una
  // implementazione separata del criterio dichiarato (N,P,K,Ca,Mg peso 1, S 0.5,
  // esclusi gli elementi che l'acqua da sola già supera; pari entro 1 punto → HNO₃).
  await resetMotore();
  const ac31 = await page.evaluate(() => {
    const ACQUE = {
      lieve: { ec: 0.15, ph: 7.0, temp: 20, ca: 25, mg: 6, k: 2, na: 10, so4: 10, cl: 15, hco3: 80, no3: 3, fe: 0.02 },
      media: { ec: 0.3, ph: 7.2, temp: 20, ca: 80, mg: 20, k: 5, na: 30, so4: 40, cl: 50, hco3: 150, no3: 10, fe: 0.1 },
      dura: { ec: 0.7, ph: 7.8, temp: 20, ca: 180, mg: 45, k: 8, na: 60, so4: 90, cl: 80, hco3: 320, no3: 15, fe: 0.2 },
      bicarbonatica: { ec: 0.6, ph: 8.0, temp: 20, ca: 40, mg: 10, k: 3, na: 90, so4: 20, cl: 40, hco3: 450, no3: 5, fe: 0.05 },
    };
    const PH = [5.5, 5.8, 6.2];
    const PESI = { N: 1, P: 1, K: 1, Ca: 1, Mg: 1, S: 0.5 };
    const DIL = 100;
    const out = {};

    // A. Correzione del pH: i due acidi neutralizzano gli stessi meq
    out.neutr = [];
    Object.entries(ACQUE).forEach(([nome, a]) => [5.2, 5.5, 5.8, 6.2, 6.8].forEach(ph => {
      const n = acidoPrescritto({ ...a, acido: 'HNO3' }, ph), p = acidoPrescritto({ ...a, acido: 'H3PO4' }, ph);
      out.neutr.push({ nome, ph, meq: n && n.meq, ok: !!n && !!p && n.meq === p.meq && n.residuoMeq === p.residuoMeq
        && Math.abs(n.volHNO3 / n.volH3PO4 - (molaritaAcido('H3PO4') * h3po4EqPerMol(ph)) / molaritaAcido('HNO3')) < 1e-9
        && Math.abs(n.N - n.meq * 14.007) < 0.01 && Math.abs(p.P - (p.meq / h3po4EqPerMol(ph)) * 30.974) < 0.01 && n.P === 0 && p.N === 0 });
    }));

    // B/C. Matrice esaustiva: 35 fasi × {dosi, target} × 4 acque × 3 pH
    const scost = (prof, rif, acqua) => {
      let s = 0;
      for (const el in PESI) {
        const tg = +rif[el] || 0;
        if (tg <= 0 || (acqua[el] || 0) >= tg) continue;
        s += PESI[el] * Math.abs((prof[el] || 0) - tg) / tg;
      }
      return s;
    };
    const pipeline = (caso, tipo) => {
      const aq = { ...caso.aq, acido: tipo };
      const acido = acidoPrescritto(aq, caso.ph);
      const righe = caso.targets
        ? solverTarget(caso.targets, 100, 100, DIL, aq, caso.ph)
        : correggiDosi(caso.righe, aq, { phFinale: caso.ph }).righe;
      const finali = autoRisolvi(righe.map(r => ({ ...r })), DIL, aq, caso.ph).righe;
      const pPrima = profiloDaRighe(righe, aq, acido), pFin = profiloDaRighe(finali, aq, acido);
      return { pPrima, pFin, si: siForIons(pFin, caso.ph, tcAcqua(aq)) };
    };
    const casi = [];
    PIANTE_BUILTIN.forEach(p => p.fasi.forEach((f, fi) => {
      const righe = f.sali.map(s => ({ id: s.id, nome: getSale(s.id).nome, dose: s.g }));
      Object.entries(ACQUE).forEach(([an, a]) => PH.forEach(ph => {
        casi.push({ nome: `${p.id}/${fi}/dosi/${an}/pH${ph}`, aq: a, ph, righe });
        casi.push({ nome: `${p.id}/${fi}/target/${an}/pH${ph}`, aq: a, ph, targets: profiloDaRighe(righe, null) });
      }));
    }));
    const valuta = caso => {
      const ctx = caso.targets ? { targets: caso.targets } : { righe: caso.righe };
      const scelta = scegliAcido({ ...caso.aq, acido: 'auto' }, caso.ph, ctx);
      const rif = caso.targets || profiloDaRighe(caso.righe, null);
      const acqua = contributoAcqua(caso.aq, null);
      const r = { nome: caso.nome, scelta: scelta && scelta.tipo, punteggi: scelta && scelta.punteggi };
      ['HNO3', 'H3PO4'].forEach(t => {
        const pl = pipeline(caso, t);
        r[t] = { prima: scost(pl.pPrima, rif, acqua), fin: scost(pl.pFin, rif, acqua), siCaHPO4: pl.si.CaHPO4, P: pl.pFin.P, N: pl.pFin.N };
      });
      r.migliore = r.H3PO4.fin < r.HNO3.fin - 0.01 ? 'H3PO4' : 'HNO3';
      r.altro = r.scelta === 'HNO3' ? 'H3PO4' : 'HNO3';
      return r;
    };
    const ris = casi.map(valuta);
    out.nCasi = ris.length;
    out.nulli = ris.filter(r => !r.scelta).map(r => r.nome);
    out.nH3PO4 = ris.filter(r => r.scelta === 'H3PO4').map(r => r.nome);
    out.nonOttimi = ris.filter(r => r.scelta && r.scelta !== r.migliore)
      .map(r => `${r.nome}: scelto ${r.scelta}, HNO₃ ${r.HNO3.fin.toFixed(3)} / H₃PO₄ ${r.H3PO4.fin.toFixed(3)}`);
    out.rimpiantoMax = Math.max(0, ...ris.filter(r => r.scelta).map(r => r[r.scelta].fin - r[r.altro].fin));
    out.punteggiDiversi = ris.filter(r => r.scelta && !['HNO3', 'H3PO4'].every(t => Math.abs(r.punteggi[t] - r[t].prima) < 1e-9))
      .map(r => r.nome);
    out.pareggiNonHNO3 = ris.filter(r => r.scelta && Math.abs(r.HNO3.fin - r.H3PO4.fin) <= 0.01 && r.scelta !== 'HNO3').map(r => r.nome);
    out.siPeggiore = ris.filter(r => r.scelta && r[r.scelta].siCaHPO4 > 0 && r[r.altro].siCaHPO4 <= 0)
      .map(r => `${r.nome}: SI CaHPO₄ ${r[r.scelta].siCaHPO4.toFixed(2)} con ${r.scelta} vs ${r[r.altro].siCaHPO4.toFixed(2)}`);
    out.dettH3PO4 = ris.filter(r => r.scelta === 'H3PO4').map(r => `${r.nome} (N ${r.H3PO4.N.toFixed(0)} vs ${r.HNO3.N.toFixed(0)}, P ${r.H3PO4.P.toFixed(0)} vs ${r.HNO3.P.toFixed(0)} mg/L, scostamento ${r.H3PO4.fin.toFixed(3)} vs ${r.HNO3.fin.toFixed(3)})`);

    // D. Casi chimicamente ovvi + vincoli su nutriente escluso e precipitazione
    const R = arr => arr.map(([id, dose]) => ({ id, nome: getSale(id).nome, dose }));
    const scegli = (righe, aq, ph) => scegliAcido({ ...aq, acido: 'auto' }, ph, { righe });
    // ricetta povera di N e ricca di P: l'N dell'HNO₃ sfora, il P dell'H₃PO₄ si recupera togliendo KH₂PO₄
    out.poveraN = scegli(R([['CaN', 200], ['KH2PO4', 300], ['MgSO4', 300], ['K2SO4', 200]]), ACQUE.media, 5.8);
    // ricetta ricca di N e povera di P con acqua dura: l'H₃PO₄ porterebbe P ben oltre la ricetta
    out.riccaN = scegli(R([['CaN', 900], ['KNO3', 600], ['KH2PO4', 60], ['MgSO4', 300]]), ACQUE.dura, 5.8);
    // ricette SENZA fosforo (a dosi e a target): l'H₃PO₄ aggiungerebbe un nutriente che la ricetta esclude
    const SENZA_P = {
      'N basso, acqua media (dosi)': [R([['CaN', 100], ['K2SO4', 500], ['MgSO4', 400]]), ACQUE.media, false],
      'N basso, acqua media (target)': [R([['CaN', 100], ['K2SO4', 500], ['MgSO4', 400]]), ACQUE.media, true],
      'N basso, acqua dura': [R([['CaN', 250], ['K2SO4', 500], ['MgSO4', 400]]), ACQUE.dura, false],
      'N normale, acqua dura': [R([['CaN', 700], ['KNO3', 400], ['MgSO4', 300], ['K2SO4', 200]]), ACQUE.dura, false],
    };
    out.senzaP = Object.entries(SENZA_P).map(([nome, [righe, aq, isTarget]]) => {
      const ctx = isTarget ? { targets: profiloDaRighe(righe, null) } : { righe };
      const sc = scegliAcido({ ...aq, acido: 'auto' }, 5.8, ctx);
      const ac = acidoPrescritto({ ...aq, acido: 'H3PO4' }, 5.8);
      const caso = isTarget ? { aq, ph: 5.8, targets: ctx.targets } : { aq, ph: 5.8, righe };
      return { nome, tipo: sc && sc.tipo, motivo: sc && sc.motivo, punteggi: sc && sc.punteggi, pAggiunto: ac.P,
        siH3PO4: pipeline(caso, 'H3PO4').si.CaHPO4, siHNO3: pipeline(caso, 'HNO3').si.CaHPO4 };
    });
    // ricetta SENZA azoto (PK + Mg): con acqua media sceglie H₃PO₄ perché l'HNO₃ introdurrebbe N escluso;
    // con acqua dura l'H₃PO₄ manderebbe CaHPO₄ in sovrasaturazione (SI > 0), quindi prevale la sicurezza → HNO₃
    const rSenzaN = R([['KH2PO4', 200], ['MgSO4', 400], ['K2SO4', 300]]);
    out.senzaNMedia = scegli(rSenzaN, ACQUE.media, 5.8);
    out.senzaNDura = scegli(rSenzaN, ACQUE.dura, 6.0);

    // E. La scelta è fatta sulle stesse dosi che Calcola userà: il solver a target non dipende da volumi e diluizione
    const tgt = profiloDaRighe(PIANTE_BUILTIN[0].fasi[1].sali.map(s => ({ id: s.id, dose: s.g })), null);
    out.solverIndip = ['HNO3', 'H3PO4'].every(t => {
      const aq = { ...ACQUE.dura, acido: t };
      return JSON.stringify(solverTarget(tgt, 0, 0, 0, aq, 5.8)) === JSON.stringify(solverTarget(tgt, 250, 80, 200, aq, 5.8));
    });
    return out;
  });
  check(`stessa correzione del pH: HNO₃ e H₃PO₄ neutralizzano gli stessi meq con lo stesso HCO₃⁻ residuo, volumi ∝ molarità, N/P apportati = meq × massa atomica (${ac31.neutr.length} casi acqua × pH)`,
    ac31.neutr.every(n => n.ok), ac31.neutr.filter(n => !n.ok).map(n => `${n.nome}/pH${n.ph}`).join(', '));
  check(`la dose di acido cresce al diminuire del pH target (acqua dura: ${ac31.neutr.filter(n => n.nome === 'dura').map(n => n.meq.toFixed(2)).join(' > ')} meq/L)`,
    ac31.neutr.filter(n => n.nome === 'dura').every((n, i, a) => i === 0 || n.meq < a[i - 1].meq));
  check(`matrice completa: ${ac31.nCasi} casi (35 fasi × dosi/target × 4 acque × 3 pH), acido necessario in tutti`,
    ac31.nCasi === 840 && ac31.nulli.length === 0, ac31.nulli.slice(0, 5).join(', '));
  check(`l'acido scelto è sempre il più fedele alla ricetta sulla soluzione FINALE (dopo autoRisolvi), rimpianto max ${ac31.rimpiantoMax.toFixed(4)}`,
    ac31.nonOttimi.length === 0 && ac31.rimpiantoMax <= 0.01, ac31.nonOttimi.slice(0, 5).join(' | '));
  check('i punteggi mostrati all\'utente coincidono con lo scostamento ricalcolato in modo indipendente (±1e-9)',
    ac31.punteggiDiversi.length === 0, ac31.punteggiDiversi.slice(0, 5).join(', '));
  check('a parità (entro 1 punto percentuale) vince sempre l\'HNO₃', ac31.pareggiNonHNO3.length === 0, ac31.pareggiNonHNO3.slice(0, 5).join(', '));
  check('l\'acido scelto non crea mai sovrasaturazione di CaHPO₄ nella soluzione finale se l\'altro la eviterebbe',
    ac31.siPeggiore.length === 0, ac31.siPeggiore.slice(0, 5).join(' | '));
  console.log(`  ℹ️  H₃PO₄ scelto in ${ac31.nH3PO4.length}/${ac31.nCasi} casi:`);
  ac31.dettH3PO4.forEach(m => console.log('       · ' + m));
  check(`ricetta povera di N e ricca di P → H₃PO₄ (HNO₃ ${ac31.poveraN.punteggi.HNO3.toFixed(2)} / H₃PO₄ ${ac31.poveraN.punteggi.H3PO4.toFixed(2)})`, ac31.poveraN.tipo === 'H3PO4');
  check(`ricetta ricca di N e povera di P, acqua dura → HNO₃ (HNO₃ ${ac31.riccaN.punteggi.HNO3.toFixed(2)} / H₃PO₄ ${ac31.riccaN.punteggi.H3PO4.toFixed(2)})`, ac31.riccaN.tipo === 'HNO3');
  ac31.senzaP.forEach(s => check(`ricetta senza fosforo (${s.nome}) → mai H₃PO₄, che aggiungerebbe ${s.pAggiunto.toFixed(0)} mg/L di P (SI CaHPO₄ ${s.siH3PO4.toFixed(2)} vs ${s.siHNO3.toFixed(2)} con HNO₃) — scelto ${s.tipo} (${s.motivo})`,
    s.tipo === 'HNO3'));
  check(`ricetta senza azoto (PK + Mg), acqua media → H₃PO₄ per non introdurre N escluso (${ac31.senzaNMedia.tipo}, motivo: ${ac31.senzaNMedia.motivo})`,
    ac31.senzaNMedia.tipo === 'H3PO4' && ac31.senzaNMedia.motivo === 'escluso');
  check(`ricetta senza azoto, acqua dura → la sicurezza prevale sul nutriente escluso: H₃PO₄ sovrasatura CaHPO₄ (SI +${ac31.senzaNDura.esito.H3PO4.siCaHPO4.toFixed(2)}), quindi sceglie ${ac31.senzaNDura.tipo} (motivo: ${ac31.senzaNDura.motivo})`,
    ac31.senzaNDura.tipo === 'HNO3' && ac31.senzaNDura.motivo === 'precipitazione');
  check('la scelta usa le stesse dosi di Calcola: solverTarget indipendente da volumi e diluizione', ac31.solverIndip);

  // F. End-to-end in Calcola: "Automatico" produce esattamente le dosi dell'acido forzato e spiega il motivo reale
  await resetMotore();
  const e2e31 = await page.evaluate(() => {
    const sel = document.getElementById('acido-tipo');
    const setAq = a => { Object.entries(a).forEach(([k, v]) => { const el = document.getElementById('aq-' + k); if (el) el.value = v; }); saveAcqua(); };
    const serbatoi = () => [...document.querySelectorAll('#calc-out .serb-card')].map(c => c.innerText.replace(/\s+/g, ' ').trim()).join(' || ');
    const testo = () => document.getElementById('calc-out').innerText;
    const msg = () => (testo().match(/Acido scelto automaticamente:[^\n]*/) || [''])[0];
    const prescritto = () => (testo().match(/mL\/L di (HNO₃|H₃PO₄)/) || [])[1] || null;
    const calc = (righe, acido) => {
      sel.value = acido; resetStatoCalc(null); window._bilanciaRighe = null;
      calcRighe = righe.map(r => ({ ...r })); renderCalcTabella(); calcola({ noScroll: true });
      return { serb: serbatoi(), msg: msg(), prescritto: prescritto() };
    };
    const fase = (pid, i) => PIANTE_BUILTIN.find(p => p.id === pid).fasi[i].sali.map(s => ({ id: s.id, nome: getSale(s.id).nome, dose: s.g, prezzo: 0 }));
    const R = arr => arr.map(([id, dose]) => ({ id, nome: getSale(id).nome, dose, prezzo: 0 }));
    const AQ_MEDIA = { ec: 0.3, ph: 7.2, temp: 20, ca: 80, mg: 20, k: 5, na: 30, so4: 40, cl: 50, hco3: 150, no3: 10, fe: 0.1 };
    const AQ_DURA = { ec: 0.7, ph: 7.8, temp: 20, ca: 180, mg: 45, k: 8, na: 60, so4: 90, cl: 80, hco3: 320, no3: 15, fe: 0.2 };
    const CASI = [
      { nome: 'lattuga trapianto, acqua lieve', righe: fase('lattuga', 0), aq: { ec: 0.15, ph: 7.0, temp: 20, ca: 25, mg: 6, k: 2, na: 10, so4: 10, cl: 15, hco3: 80, no3: 3, fe: 0.02 } },
      { nome: 'pomodoro vegetativo, acqua dura', righe: fase('pomodoro', 1), aq: AQ_DURA },
      { nome: 'ricetta senza P, N basso, acqua media', righe: R([['CaN', 100], ['K2SO4', 500], ['MgSO4', 400]]), aq: AQ_MEDIA },
      { nome: 'ricetta senza N (PK+Mg), acqua dura', righe: R([['KH2PO4', 200], ['MgSO4', 400], ['K2SO4', 300]]), aq: AQ_DURA, ph: 6.0 },
    ];
    document.getElementById('ph-finale').value = 5.8;
    const res = CASI.map(c => { const phC = c.ph || 5.8; document.getElementById('ph-finale').value = phC;
      setAq(c.aq);
      const sc = scegliAcido({ ...getAcqua(), acido: 'auto' }, phC, { righe: c.righe });
      const auto = calc(c.righe, 'auto');
      const forzato = calc(c.righe, sc.tipo);
      const perc = (auto.msg.match(/scostamento complessivo (\d+)% contro (\d+)%/) || []).slice(1).map(Number);
      const altro = sc.tipo === 'HNO3' ? 'H3PO4' : 'HNO3';
      return { nome: c.nome, tipo: sc.tipo, motivo: sc.motivo, msg: auto.msg, uguali: auto.serb.length > 0 && auto.serb === forzato.serb,
        prescritto: auto.prescritto, perc, attese: [sc.punteggi[sc.tipo], sc.punteggi[altro]].map(x => +(x * 100).toFixed(0)) };
    });
    sel.value = 'HNO3';
    return res;
  });
  e2e31.forEach(e => {
    const nomeAc = e.tipo === 'HNO3' ? 'HNO₃' : 'H₃PO₄';
    check(`Calcola "Automatico" (${e.nome}) = Calcola con ${nomeAc} forzato: stesse dosi in tutti i serbatoi, prescrive ${e.prescritto}`,
      e.uguali && e.prescritto === nomeAc);
    if (e.motivo === 'fedelta') {
      check(`…e il messaggio riporta gli scostamenti esatti (${e.perc.join('% vs ')}% = ${e.attese.join('% vs ')}%)`,
        e.perc.length === 2 && e.perc[0] === e.attese[0] && e.perc[1] === e.attese[1] && e.perc[0] <= e.perc[1]);
    } else if (e.motivo === 'escluso') {
      check(`…e il messaggio spiega che la ricetta non prevede fosforo ("${e.msg}")`,
        /non prevede fosforo/.test(e.msg));
    } else if (e.motivo === 'precipitazione') {
      check(`…e il messaggio spiega che l'altro acido causerebbe precipitazione di CaHPO₄ ("${e.msg}")`,
        /sovrasatura di fosfato di calcio/.test(e.msg));
    }
  });

  // ────────────────────────────────────────────────
  console.log('\n═══ S32. Audit costi soluzioni madre, acido, volumi asimmetrici e sincronizzazione prezzi ═══');
  await resetMotore();
  const s32 = await page.evaluate(() => {
    const out = {};
    const parseEuro = str => { if (!str) return null; const m = str.match(/€\s*([\d.,]+)/); return m ? parseFloat(m[1].replace(/\./g, '').replace(',', '.')) : null; };
    // 1. Sub-cent fmtEuro
    out.fmt0014 = fmtEuro(0.0014, 2);
    out.fmt0003 = fmtEuro(0.0003, 2);
    out.fmtZero = fmtEuro(0, 2);
    // 2. Osmosi (nessun acido): costoSerb A + B = costoTot, tot-row contiene il costo del serbatoio
    presetAcqua('osmosi');
    document.getElementById('volA').value = 100;
    document.getElementById('volB').value = 100;
    document.getElementById('diluizione').value = 100;
    document.getElementById('ph-finale').value = 5.8;
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    calcola();
    const cardsOsm = [...document.querySelectorAll('#calc-out .serb-card')];
    out.totRowCostiOsm = cardsOsm.map(c => parseEuro(c.querySelector('.tot-row .costo-txt')?.innerText));
    const txtOsm = document.getElementById('calc-out').innerText;
    out.serbAOsm = parseEuro((txtOsm.match(/Costo soluzione madre Serb\. A \(\d+ L\)\s*€\s*[\d.,]+/) || [])[0]);
    out.serbBOsm = parseEuro((txtOsm.match(/Costo soluzione madre Serb\. B \(\d+ L\)\s*€\s*[\d.,]+/) || [])[0]);
    out.batchOsm = parseEuro((txtOsm.match(/Costo totale batch\s*€\s*[\d.,]+/) || [])[0]);
    out.milleOsm = parseEuro((txtOsm.match(/Costo per 1000 L finali\s*€\s*[\d.,]+/) || [])[0]);
    out.haRigaAcidoOsm = /Costo acido/.test(txtOsm);
    // 3. Acqua media (HCO3 150 mg/L, Ca 80 mg/L → entrambi i serbatoi attivi): include costo acido in Costo per 1000 L finali, nel Riepilogo e nella card pH
    presetAcqua('media');
    document.getElementById('acido-tipo').value = 'HNO3';
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    calcola();
    const txtDura = document.getElementById('calc-out').innerText;
    out.milleDura = parseEuro((txtDura.match(/Costo per 1000 L finali\s*€\s*[\d.,]+/) || [])[0]);
    out.acidoBatchDura = parseEuro((txtDura.match(/Costo acido \([^)]+\) per 10000 L\s*€\s*[\d.,]+/) || [])[0]);
    const splitMatch = txtDura.match(/di cui sali \/ acido\s*€\s*([\d.,]+)\s*\+\s*€\s*([\d.,]+)/);
    out.splitSali = splitMatch ? parseFloat(splitMatch[1].replace(',', '.')) : null;
    out.splitAcido = splitMatch ? parseFloat(splitMatch[2].replace(',', '.')) : null;
    const hno3BoxTxt = [...document.querySelectorAll('#calc-out .ri-box')].find(b => /HNO₃ 38%/.test(b.innerText))?.innerText || '';
    out.phCardHaCostoAcido = /€\s*[\d.,]+/.test(hno3BoxTxt);
    // 4. Volumi asimmetrici (volA=300, volB=100): Costo per 1000 L invariato, riga ciclo mostrata
    document.getElementById('volA').value = 300;
    document.getElementById('volB').value = 100;
    calcola();
    const txtAsim = document.getElementById('calc-out').innerText;
    out.milleAsim = parseEuro((txtAsim.match(/Costo per 1000 L finali\s*€\s*[\d.,]+/) || [])[0]);
    out.batchAsim = parseEuro((txtAsim.match(/Costo totale batch\s*€\s*[\d.,]+/) || [])[0]);
    out.cicloAsim = parseEuro((txtAsim.match(/sali usati per ciclo da 10000 L \(tank min\)\s*€\s*[\d.,]+/) || [])[0]);
    // 5. Serbatoio vuoto ignorato da volMin e righe a dose 0 filtrate dai serbatoi
    presetAcqua('osmosi');
    document.getElementById('volA').value = 200;
    document.getElementById('volB').value = 50;
    resetStatoCalc(null);
    calcRighe = [
      { id: 'KNO3', nome: 'KNO3', dose: 500, prezzo: 1.0, fixed: true },
      { id: 'CaN', nome: 'CaN', dose: 0, prezzo: 1.0, fixed: true }
    ];
    renderCalcTabella();
    calcola();
    const txtVuoto = document.getElementById('calc-out').innerText;
    out.resaConSerbBVuoto = (txtVuoto.match(/Soluzione finale da batch \(tank min\)\s*([\d]+)\s*L/) || [])[1];
    out.serbBnessunSale = /Nessun sale assegnato/.test(document.querySelectorAll('#calc-out .serb-card')[1]?.innerText || '');
    // 6. Totale serbatoio con prodotto liquido (mL + g)
    usaSerbC = true; serbCManuale = true;
    document.getElementById('volA').value = 100;
    document.getElementById('volB').value = 100;
    calcRighe = [
      { id: 'KNO3', nome: 'KNO3', dose: 400, prezzo: 1.1, fixed: true },
      { id: 'CaN', nome: 'CaN', dose: 400, prezzo: 0.9, fixed: true },
      { id: 'K2SiO3', nome: 'K2SiO3', dose: 70, prezzo: 2.0, fixed: true }
    ];
    renderCalcTabella();
    calcola();
    const totC = document.querySelector('#calc-out .serb-card.c .tot-row')?.innerText || '';
    out.totCLiquido = totC;
    usaSerbC = false; serbCManuale = false;
    // 7. Sincronizzazione prezzo da Catalogo → calcRighe e preservazione prezzo manuale in modalità target
    editIngrediente('KNO3');
    const oldPz = document.getElementById('ing-prezzo').value;
    document.getElementById('ing-prezzo').value = '2.5';
    salvaIngrediente();
    out.pzSyncCat = calcRighe.find(r => r.id === 'KNO3')?.prezzo;
    editIngrediente('KNO3');
    document.getElementById('ing-prezzo').value = oldPz;
    salvaIngrediente();
    // Target mode: anteprima mostra Costo / 1000L e modifica prezzo manuale sopravvive a calcola()
    ricetteCustom.push({
      id: 'rc_test_costi', nome: 'Test Costi Target', emoji: '🧪', note: '',
      fasi: [{ nome: 'F1', icon: '🌱', ec: [1.5, 2.0], ph: [5.8, 6.2], modo: 'target', targets: { N: 150, P: 40, K: 200, Ca: 120, Mg: 35, S: 0, Fe: 2, Mn: 0.5, Zn: 0.1, B: 0.3, Cu: 0.03, Mo: 0.02 } }]
    });
    selPianta(ricetteCustom.length - 1, 'custom');
    out.ricettaTargetHaCosto = /Costo \/ 1000L[\s\S]*€\s*[\d.,]+/.test(document.getElementById('ricetta-out').innerText);
    caricaRicettaCorrente();
    const idxK = calcRighe.findIndex(r => r.id === 'KNO3');
    const inpPz = document.querySelector(`#calc-tbody input[data-riga="${idxK}"][data-campo="prezzo"]`);
    inpPz.value = '9.9';
    calcola();
    out.pzTargetPreservato = calcRighe.find(r => r.id === 'KNO3')?.prezzo;
    ricetteCustom.pop(); saveRicette();
    return out;
  });
  check(`fmtEuro non tronca a € 0,00 i sub-centesimi (${s32.fmt0014}, ${s32.fmt0003})`,
    s32.fmt0014 === '€\u202f0,001' && s32.fmt0003 === '€\u202f0,0003' && s32.fmtZero === '');
  check(`costo per singolo serbatoio mostrato in .tot-row e nel Riepilogo, e Serb. A + Serb. B = Costo totale batch (${s32.serbAOsm} + ${s32.serbBOsm} = ${s32.batchOsm})`,
    s32.totRowCostiOsm[0] === s32.serbAOsm && s32.totRowCostiOsm[1] === s32.serbBOsm && close(s32.serbAOsm + s32.serbBOsm, s32.batchOsm, 0.02));
  check(`con acqua osmosi nessun costo acido aggiunto (${s32.milleOsm} €/1000L, riga acido=${s32.haRigaAcidoOsm})`,
    !s32.haRigaAcidoOsm && close(s32.batchOsm / 10, s32.milleOsm, 0.01));
  check(`con acqua media (HCO₃⁻ 150) il costo dell'acido è incluso in Costo per 1000 L finali, nel Riepilogo e nella card pH (${s32.splitSali} + ${s32.splitAcido} ≈ ${s32.milleDura})`,
    s32.acidoBatchDura > 0 && s32.splitSali > 0 && s32.splitAcido > 0 && close(s32.splitSali + s32.splitAcido, s32.milleDura, 0.02) && s32.phCardHaCostoAcido);
  check(`volumi asimmetrici (300 L / 100 L): Costo per 1000 L invariato (${s32.milleAsim} = ${s32.milleDura}) e costo ciclo da 10000 L mostrato (${s32.cicloAsim} < ${s32.batchAsim})`,
    s32.milleAsim === s32.milleDura && s32.cicloAsim > 0 && s32.cicloAsim < s32.batchAsim && close(s32.cicloAsim, s32.splitSali * 10, 0.05));
  check(`serbatoio vuoto (e righe a dose 0) escluso da volMin: resa calcolata sul serbatoio attivo da 200 L (${s32.resaConSerbBVuoto} L)`,
    s32.resaConSerbBVuoto === '20000' && s32.serbBnessunSale);
  check(`totale serbatoio con prodotto liquido mostra volume e peso ("${s32.totCLiquido.replace(/\s+/g, ' ')}")`,
    /(mL|L)\s*\([\d.,]+\s*(g|kg)\)/.test(s32.totCLiquido));
  check(`sincronizzazione prezzo Catalogo → calcRighe (${s32.pzSyncCat}), costo anteprima target (${s32.ricettaTargetHaCosto}) e prezzo manuale preservato in modalità target (${s32.pzTargetPreservato})`,
    s32.pzSyncCat === 2.5 && s32.ricettaTargetHaCosto && s32.pzTargetPreservato === 9.9);

  // ────────────────────────────────────────────────
  console.log('\n═══ S33. Ciclo di vita Splash Screen (completamento animazioni, fade-out, reduced-motion, i18n) ═══');
  const splashProbeInit = () => {
    window.__splashDone = new Promise((resolve) => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.getElementById('splash');
        if (!s) { resolve({ presentAtStart: false }); return; }
        const anims0 = s.getAnimations ? s.getAnimations({ subtree: true }) : [];
        const starts = anims0.map(a => a.startTime).filter(v => typeof v === 'number' && isFinite(v));
        const t0 = starts.length ? Math.min(...starts) : performance.now();
        const st = {
          presentAtStart: true,
          tagText: s.querySelector('.splash-tag')?.textContent || '',
          initialAnims: anims0.length,
          visibleAt1100ms: false,
          animsFinishedAtHide: false,
          hideElapsedMs: 0,
          removeElapsedMs: 0,
          fadeDurationMs: 0,
          removedFromDom: false
        };
        setTimeout(() => {
          const el = document.getElementById('splash');
          st.visibleAt1100ms = !!el && !el.classList.contains('splash-hide');
        }, 1100);
        const clsObs = new MutationObserver(() => {
          if (s.classList.contains('splash-hide') && !st.hideElapsedMs) {
            st.hideElapsedMs = performance.now() - t0;
            const cur = (s.getAnimations ? s.getAnimations({ subtree: true }) : [])
              .filter(a => typeof a.animationName === 'string');
            st.animsFinishedAtHide = cur.length === 7 && cur.every(a => a.playState === 'finished');
            clsObs.disconnect();
          }
        });
        clsObs.observe(s, { attributes: true, attributeFilter: ['class'] });
        const parent = s.parentNode;
        const domObs = new MutationObserver(() => {
          if (!document.getElementById('splash')) {
            st.removeElapsedMs = performance.now() - t0;
            st.fadeDurationMs = st.removeElapsedMs - st.hideElapsedMs;
            st.removedFromDom = true;
            domObs.disconnect();
            resolve(st);
          }
        });
        domObs.observe(parent, { childList: true });
        setTimeout(() => { domObs.disconnect(); clsObs.disconnect(); resolve(st); }, 4500);
      });
    });
  };
  const [spFull, spReduce] = await Promise.all([
    (async () => {
      const ctx = await browser.newContext({ reducedMotion: 'no-preference' });
      await ctx.addInitScript(splashProbeInit);
      const pg = await ctx.newPage();
      await pg.goto(APP);
      const res = await pg.evaluate(() => window.__splashDone);
      await ctx.close();
      return res;
    })(),
    (async () => {
      const ctx = await browser.newContext({ reducedMotion: 'reduce' });
      await ctx.addInitScript(() => { try { localStorage.setItem('fc_lang', 'en'); } catch (e) {} });
      await ctx.addInitScript(splashProbeInit);
      const pg = await ctx.newPage();
      await pg.goto(APP);
      const res = await pg.evaluate(() => window.__splashDone);
      await ctx.close();
      return res;
    })()
  ]);
  check(`splash: tutte le 7 animazioni CSS attive all'avvio (${spFull.initialAnims}) e ancora visibile a 1,1 s (no taglio a 400 ms)`,
    spFull.presentAtStart && spFull.initialAnims === 7 && spFull.visibleAt1100ms);
  check(`splash: .splash-hide applicato solo a fine animazioni (finished=${spFull.animsFinishedAtHide}, t=${Math.round(spFull.hideElapsedMs)} ms ≥ 1750 ms)`,
    spFull.animsFinishedAtHide && spFull.hideElapsedMs >= 1750);
  check(`splash: transizione opacity .45s completata prima della rimozione dal DOM (fade=${Math.round(spFull.fadeDurationMs)} ms ≥ 420 ms, rimosso=${spFull.removedFromDom})`,
    spFull.removedFromDom && spFull.fadeDurationMs >= 420);
  check(`splash: prefers-reduced-motion disattiva animazioni (${spReduce.initialAnims}), traduce tag EN ("${spReduce.tagText}") e chiude rapidamente (${Math.round(spReduce.hideElapsedMs)} ms)`,
    spReduce.presentAtStart && spReduce.initialAnims === 0 && spReduce.tagText === 'Fertigation Calculator' &&
    spReduce.hideElapsedMs >= 450 && spReduce.hideElapsedMs < 1500 && spReduce.removedFromDom && spReduce.fadeDurationMs >= 420);

  // ────────────────────────────────────────────────
  console.log('\n═══ S34. Scorrimenti armonizzati e prevenzione salti in cima alla pagina ═══');
  await page.setViewportSize({ width: 1024, height: 640 });
  await resetMotore();
  const s34 = await page.evaluate(async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const out = {};
    out.htmlScrollBehavior = getComputedStyle(document.documentElement).scrollBehavior;

    // 1. Durata armonizzata fcScrollTo (480–820 ms), progressione morbida e interruzione su wheel
    showTab('catalogo');
    window.scrollTo(0, 0);
    const dur400 = fcScrollTo(400);
    await wait(Math.round(dur400 * 0.5));
    const midY = window.scrollY;
    await wait(Math.round(dur400 * 0.6) + 80);
    const endY = window.scrollY;
    // Test interruzione immediata su wheel utente
    const durCancel = fcScrollTo(0);
    await wait(120);
    window.dispatchEvent(new WheelEvent('wheel', { deltaY: 20 }));
    const activeAfterWheel = !!(window._fcScrollMeta && window._fcScrollMeta.active);
    const yAfterWheel = window.scrollY;
    await wait(250);
    const yStableAfterWheel = window.scrollY;
    out.glide = { dur400, midY, endY, durCancel, activeAfterWheel, stopped: Math.abs(yStableAfterWheel - yAfterWheel) <= 2 && yAfterWheel > 20 };

    // 2. renderCatalogo (salvataggio ingrediente) NON riporta scrollY a 0
    window.scrollTo(0, 380);
    const yBeforeEdit = window.scrollY;
    editIngrediente('FeEDTA');
    salvaIngrediente();
    out.catPreserved = Math.abs(window.scrollY - yBeforeEdit) <= 2 && yBeforeEdit >= 300;

    // 3. Memoria scroll per singola tab (Catalogo 360 -> Dati -> ritorno a Catalogo 360)
    window.scrollTo(0, 360);
    const yCatSaved = window.scrollY;
    showTab('dati');
    const yDatiFirst = window.scrollY;
    const anchor = fcTabsAnchor();
    showTab('catalogo');
    const yCatRestored = window.scrollY;
    out.tabMemory = { yCatSaved, yDatiFirst, anchor, yCatRestored };

    // 4. Ricette: setLang preserva pianta/fase selezionate e scrollY; selFase mantiene visibile #card-fasi-wrap
    showTab('ricette');
    selPianta('pomodoro', 'builtin', { noScroll: true });
    selFase(2, true);
    window.scrollTo(0, 260);
    const yBeforeLang = window.scrollY;
    setLang('en');
    const keptEn = piantaSel && piantaSel.id === 'pomodoro' && piantaSel.fasi.indexOf(faseSel) === 2;
    const yDuringEn = window.scrollY;
    setLang('it');
    const keptIt = piantaSel && piantaSel.id === 'pomodoro' && piantaSel.fasi.indexOf(faseSel) === 2;
    const yAfterIt = window.scrollY;
    out.langKeep = { keptEn, keptIt, preserved: Math.abs(yDuringEn - yBeforeLang) <= 4 && Math.abs(yAfterIt - yBeforeLang) <= 4 };

    // Passaggio da fase lunga (6 sali) a fase corta (4 sali): niente salto a 0 e barra fasi visibile
    selFase(3);
    await wait(60);
    const fasiRect = document.getElementById('card-fasi-wrap').getBoundingClientRect();
    out.faseSwitchNoJumpTop = window.scrollY > 50 && fasiRect.bottom > 40;

    // 5. caricaRicettaCorrente da posizione scrollata in Ricette: nessun colpo di frusta ritardato a 60 ms
    window.scrollTo(0, 340);
    caricaRicettaCorrente();
    const yImm = window.scrollY;
    const activeImm = !!(window._fcScrollMeta && window._fcScrollMeta.active);
    await wait(140);
    const yAfter140 = window.scrollY;
    out.caricaClean = { yImm, yAfter140, activeImm, anchor };

    // 6. Azioni in-place dentro #calc-out (#volC input focus/scroll, applicaPhFinale, toggleSerbC)
    usaSerbC = false; serbCManuale = false;
    presetAcqua('media');
    calcRighe = [
      { id: 'CaN', nome: 'CaN', dose: 700, prezzo: 0.9, fixed: true },
      { id: 'KNO3', nome: 'KNO3', dose: 400, prezzo: 1.1, fixed: true },
      { id: 'KH2PO4', nome: 'KH2PO4', dose: 170, prezzo: 1.8, fixed: true },
      { id: 'K2SiO3', nome: 'K2SiO3', dose: 60, prezzo: 2.0, fixed: true }
    ];
    renderCalcTabella();
    calcola({ noScroll: true });
    window.scrollTo(0, 360);
    const yInCalc = window.scrollY;
    const volCInp = document.getElementById('volC');
    volCInp.focus({ preventScroll: true });
    volCInp.value = '150';
    volCInp.dispatchEvent(new Event('input', { bubbles: true }));
    const focusKept = document.activeElement && document.activeElement.id === 'volC';
    const yAfterVolC = window.scrollY;
    applicaPhFinale(5.9);
    const yAfterPh = window.scrollY;
    toggleSerbC(false);
    const yAfterSerbC = window.scrollY;
    usaSerbC = false; serbCManuale = false;
    document.getElementById('ph-finale').value = 5.8;
    out.inPlace = { yInCalc, focusKept, yAfterVolC, yAfterPh, yAfterSerbC };
    return out;
  });
  check(`CSS html scroll-behavior disattivato ("${s34.htmlScrollBehavior}") per evitare scatti involontari`,
    s34.htmlScrollBehavior === 'auto');
  check(`fcScrollTo: durata armonizzata (${s34.glide.dur400} ms ∈ [480, 820]), easing progressivo (mid=${s34.glide.midY}px → ${s34.glide.endY}px) e stop immediato su wheel utente`,
    s34.glide.dur400 >= 480 && s34.glide.dur400 <= 820 && s34.glide.midY > 30 && s34.glide.midY < 390 &&
    close(s34.glide.endY, 400, 3) && !s34.glide.activeAfterWheel && s34.glide.stopped);
  check('renderCatalogo (modifica ingrediente) preserva esattamente la posizione di scorrimento',
    s34.catPreserved);
  check(`showTab: memoria di scorrimento per scheda (Catalogo ${s34.tabMemory.yCatSaved} → Dati ${s34.tabMemory.yDatiFirst} ≤ ${s34.tabMemory.anchor} → Catalogo ${s34.tabMemory.yCatRestored})`,
    s34.tabMemory.yDatiFirst <= s34.tabMemory.anchor + 2 && close(s34.tabMemory.yCatRestored, s34.tabMemory.yCatSaved, 3));
  check('setLang IT↔EN preserva coltura/fase selezionata e posizione di scorrimento, e selFase non salta in cima',
    s34.langKeep.keptEn && s34.langKeep.keptIt && s34.langKeep.preserved && s34.faseSwitchNoJumpTop);
  check(`caricaRicettaCorrente posiziona Calcola senza scorrimento ritardato verso l'alto (${s34.caricaClean.yImm}px → ${s34.caricaClean.yAfter140}px, anim=${s34.caricaClean.activeImm})`,
    !s34.caricaClean.activeImm && close(s34.caricaClean.yAfter140, s34.caricaClean.yImm, 4) && s34.caricaClean.yImm <= s34.caricaClean.anchor + 2);
  check(`azioni in-place in #calc-out preservano focus su #volC (${s34.inPlace.focusKept}) e scrollY (${s34.inPlace.yInCalc} → ${s34.inPlace.yAfterVolC}/${s34.inPlace.yAfterPh}/${s34.inPlace.yAfterSerbC})`,
    s34.inPlace.focusKept &&
    close(s34.inPlace.yAfterVolC, s34.inPlace.yInCalc, 3) &&
    close(s34.inPlace.yAfterPh, s34.inPlace.yInCalc, 3) &&
    close(s34.inPlace.yAfterSerbC, s34.inPlace.yInCalc, 3));

  // ────────────────────────────────────────────────
  console.log('\n═══ S35. Verifica ricette (35 fasi IT/EN), allineamento costi e inventario scorta ═══');
  await resetMotore();
  const s35 = await page.evaluate(() => {
    const out = {};
    const parseEuro = str => { if (!str) return null; const m = str.match(/€\s*([\d.,]+)/); return m ? parseFloat(m[1].replace(/\./g, '').replace(',', '.')) : null; };

    // 1. Verifica stechiometrica di tutte le 35 fasi builtin (note IT e EN vs profiloDaRighe reale)
    const noteDiffs = [];
    PIANTE_BUILTIN.forEach(p => {
      p.fasi.forEach((f, fi) => {
        const prof = profiloDaRighe(f.sali.map(s => ({ id: s.id, dose: s.g })), null);
        const enNote = RICETTE_I18N[p.id]?.fasi?.[fi]?.note || '';
        [['IT', f.note || ''], ['EN', enNote]].forEach(([lg, txt]) => {
          const re = /(?:^|[\s,(.;])(Ca|Mg|K|P|N|S|Fe)\s*[=≈~]\s*(\d+(?:[.,]\d+)?)/g;
          let m;
          while ((m = re.exec(txt)) !== null) {
            const el = m[1], val = parseFloat(m[2].replace(',', '.'));
            const act = prof[el] || 0;
            if (Math.abs(act - val) > 1.0) noteDiffs.push(`${p.id}/f${fi}/${lg}:${el}(${val}!=${act.toFixed(1)})`);
          }
        });
      });
    });
    out.noteDiffs = noteDiffs;

    // 2. normalizeImportedFase preserva S nei target e clonaPiantaInCustom deriva i target reali dei sali
    const normS = normalizeImportedFase({ nome: 'Fase S', modo: 'target', ec: [1.8, 2.2], ph: [5.8, 6.0], targets: { N: 180, P: 45, K: 260, Ca: 150, Mg: 45, S: 65, Fe: 2 } });
    out.normTargetS = normS && normS.targets && normS.targets.S;
    selPianta('pomodoro', 'builtin', { noScroll: true });
    clonaPiantaInCustom();
    closeModal('modal-ricetta');
    const cloned = ricetteCustom[ricetteCustom.length - 1];
    out.clonedF2Targets = cloned ? { ...cloned.fasi[2].targets } : null;
    ricetteCustom.pop(); saveRicette();

    // 3. Allineamento 1:1 Costo / 1000L tra anteprima Ricette e Calcola (con osmosi e acqua media + acido, sia grammi sia target)
    const checkParity = (preset, tipo, id, fi) => {
      presetAcqua(preset);
      document.getElementById('acido-tipo').value = 'auto';
      document.getElementById('ph-finale').value = 5.8;
      selPianta(id, tipo, { noScroll: true });
      selFase(fi, true);
      const prevTxt = document.getElementById('ricetta-out').innerText;
      const cPrev = parseEuro((prevTxt.match(/Costo \/ 1000L[\s\S]*?€\s*[\d.,]+/) || [])[0]);
      caricaRicettaCorrente();
      const calcTxt = document.getElementById('calc-out').innerText;
      const cCalc = parseEuro((calcTxt.match(/Costo per 1000 L finali\s*€\s*[\d.,]+/) || [])[0]);
      return { cPrev, cCalc };
    };
    out.parityGramOsm = checkParity('osmosi', 'builtin', 'pomodoro', 1);
    out.parityGramMedia = checkParity('media', 'builtin', 'pomodoro', 1);
    ricetteCustom.push({
      nome: 'Target Parity Test', emoji: '🎯', note: '',
      fasi: [{ nome: 'T1', icon: '🌿', ec: [1.8, 2.2], ph: [5.8, 6.2], modo: 'target', targets: { N: 180, P: 45, K: 240, Ca: 150, Mg: 40, Fe: 2, Mn: 0.5, B: 0.3, Zn: 0.1, Cu: 0.03, Mo: 0.03 } }]
    });
    out.parityTargetMedia = checkParity('media', 'custom', ricetteCustom.length - 1, 0);
    ricetteCustom.pop(); saveRicette();

    // 4. Prezzo equivalenti €/L per liquidi in Catalogo + nome e costo sale __custom in Calcola
    out.liqBadgeK2SiO3 = fmtPrezzoCat(getSale('K2SiO3'));
    out.liqBadgeHNO3 = fmtPrezzoCat(getSale('HNO3'));
    presetAcqua('osmosi');
    resetStatoCalc(null);
    document.getElementById('volA').value = 100;
    document.getElementById('volB').value = 100;
    document.getElementById('diluizione').value = 100;
    calcRighe = [
      { id: 'KNO3', nome: 'KNO3', dose: 300, prezzo: 1.0, fixed: true },
      { id: '__custom', nome: '', nomeCustom: '', dose: 200, prezzo: 4.5, fixed: false }
    ];
    renderCalcTabella();
    const inpCustomName = document.querySelector('#calc-tbody input[data-campo="nomeCustom"]');
    inpCustomName.value = 'Biostimolante Alghe';
    inpCustomName.dispatchEvent(new Event('input', { bubbles: true }));
    calcola({ noScroll: true });
    const txtCustomCalc = document.getElementById('calc-out').innerText;
    out.customNameRendered = /Biostimolante Alghe/.test(txtCustomCalc) && !/Personalizzato/.test(txtCustomCalc);
    out.customMilleCost = parseEuro((txtCustomCalc.match(/Costo per 1000 L finali\s*€\s*[\d.,]+/) || [])[0]); // 0.3*1.0 + 0.2*4.5 = 1.20

    // 5. Inventario / Scorta: nuovo custom auto-in-scorta, validazioni composizione/densità, eliminazione senza ID fantasma, filtro DOM
    const alerts = [];
    // Tentativo non valido (>100%)
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'Sale Impossibile';
    document.getElementById('ing-N').value = 60;
    document.getElementById('ing-K').value = 55;
    salvaIngrediente();
    const lenAfterInvalidSum = catalogo.length;
    if (document.getElementById('ie-toast')?.classList.contains('ie-toast-err')) alerts.push(document.getElementById('ie-toast-msg')?.textContent || 'err1');
    // Tentativo liquido con densità 0
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'Liquido Senza Densita';
    document.getElementById('ing-N').value = 10;
    document.getElementById('ing-liquid').checked = true;
    document.getElementById('ing-density').disabled = false;
    document.getElementById('ing-density').value = 0;
    salvaIngrediente();
    const lenAfterInvalidDens = catalogo.length;
    if (document.getElementById('ie-toast')?.classList.contains('ie-toast-err')) alerts.push(document.getElementById('ie-toast-msg')?.textContent || 'err2');

    // Creazione custom valido → subito in scorta
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'Calcio Magnesio Custom';
    document.getElementById('ing-Ca').value = 12;
    document.getElementById('ing-Mg').value = 4;
    document.getElementById('ing-N').value = 10;
    document.getElementById('ing-prezzo').value = 1.6;
    salvaIngrediente();
    const added = catalogo[catalogo.length - 1];
    const inScortaSubito = scorta.has(added.id) && scorta.size === catalogo.length;

    // Filtro inventario in Catalogo (Mancanti vs Tutti)
    toggleScortaUI('MgSO4', false);
    setCatalogoFiltro('out');
    const rowMgDisp = document.getElementById('cat-row-MgSO4')?.style.display;
    const rowKno3Disp = document.getElementById('cat-row-KNO3')?.style.display;
    setCatalogoFiltro('all');
    toggleScortaUI('MgSO4', true);

    // Eliminazione custom → rimosso anche da scorta e da calcRighe (mai 23/22)
    calcRighe = [{ id: added.id, nome: added.nome, dose: 100, prezzo: 1.6, fixed: true }, { id: 'KNO3', nome: 'KNO3', dose: 200, prezzo: 1.1, fixed: true }];
    renderCalcTabella();
    eliminaIngrediente(added.id);
    eseguiElimina();
    const deletedClean = !scorta.has(added.id) && scorta.size === catalogo.length &&
      !calcRighe.some(r => r.id === added.id) &&
      document.getElementById('stat-scorta').textContent === `${catalogo.length} / ${catalogo.length}`;

    out.inv = {
      alertsCount: alerts.length,
      rejectedInvalid: lenAfterInvalidSum === SALI_DEFAULT.length && lenAfterInvalidDens === SALI_DEFAULT.length,
      inScortaSubito,
      filterWorks: rowMgDisp === '' && rowKno3Disp === 'none',
      deletedClean
    };
    return out;
  });

  // 6. Test round-trip backup FertiQuota: ripristina anche gli ingredienti NON in scorta e unisce i custom locali
  const s35ExportJson = await page.evaluate(() => {
    toggleScortaUI('MgSO4', false);
    toggleScortaUI('CaCl2', false);
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'Custom Backup A';
    document.getElementById('ing-K').value = 30;
    salvaIngrediente();
    let captured = null;
    const origCreate = URL.createObjectURL, origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = blob => { captured = blob; return 'blob:s35'; };
    URL.revokeObjectURL = () => {};
    esportaDati();
    URL.createObjectURL = origCreate; URL.revokeObjectURL = origRevoke;
    return captured ? captured.text() : null;
  });
  await page.evaluate(() => {
    eseguiReset();
    // Aggiungiamo un ingrediente custom locale DIVERSO prima dell'import: deve essere mantenuto (merge)
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'Custom Locale B';
    document.getElementById('ing-Mg').value = 9;
    salvaIngrediente();
  });
  const tmpS35 = path.join(os.tmpdir(), 'fc-s35-scorta.json');
  fs.writeFileSync(tmpS35, s35ExportJson);
  await page.setInputFiles('#ie-file-input', tmpS35);
  await page.waitForTimeout(400);
  const s35ImportRes = await page.evaluate(() => {
    const res = {
      hasCustomA: catalogo.some(s => s.nome === 'Custom Backup A'),
      hasLocalB: catalogo.some(s => s.nome === 'Custom Locale B'),
      mgOutRestored: !scorta.has('MgSO4'),
      cacl2OutRestored: !scorta.has('CaCl2'),
      localBInScorta: scorta.has(catalogo.find(s => s.nome === 'Custom Locale B')?.id),
      scortaValidBound: scorta.size <= catalogo.length
    };
    eseguiReset();
    return res;
  });

  check(`tutte le 35 fasi builtin (IT e EN) hanno note coerenti coi mg/L stechiometrici dei sali (scostamenti=${s35.noteDiffs.length})`,
    s35.noteDiffs.length === 0, s35.noteDiffs.join(', '));
  check(`normalizeImportedFase preserva targets.S (${s35.normTargetS}) e clonaPiantaInCustom deriva i target reali dei sali (Ca=${s35.clonedF2Targets?.Ca}, K=${s35.clonedF2Targets?.K}, N=${s35.clonedF2Targets?.N})`,
    s35.normTargetS === 65 && s35.clonedF2Targets &&
    s35.clonedF2Targets.Ca === 180 && s35.clonedF2Targets.K === 325 && s35.clonedF2Targets.P === 42 && s35.clonedF2Targets.N === 250);
  check(`allineamento 1:1 Costo / 1000L tra Ricette e Calcola: osmosi (${s35.parityGramOsm.cPrev} = ${s35.parityGramOsm.cCalc}), acqua media + acido (${s35.parityGramMedia.cPrev} = ${s35.parityGramMedia.cCalc}), target + acqua media (${s35.parityTargetMedia.cPrev} = ${s35.parityTargetMedia.cCalc})`,
    s35.parityGramOsm.cPrev === s35.parityGramOsm.cCalc &&
    s35.parityGramMedia.cPrev === s35.parityGramMedia.cCalc &&
    s35.parityTargetMedia.cPrev === s35.parityTargetMedia.cCalc);
  check(`prodotti liquidi mostrano €/kg e ≈ €/L ("${s35.liqBadgeK2SiO3}") e sale __custom usa nomeCustom e costo corretto (${s35.customMilleCost} €/1000L)`,
    /\/kg\s*\(≈\s*€\s*2,80\/L\)/.test(s35.liqBadgeK2SiO3) && /\/L\)/.test(s35.liqBadgeHNO3) &&
    s35.customNameRendered && close(s35.customMilleCost, 1.20, 0.01));
  check('inventario: validazione composizione/densità, nuovo custom subito in scorta, filtro Mancanti e pulizia scorta/calcRighe su eliminazione',
    s35.inv.alertsCount === 2 && s35.inv.rejectedInvalid && s35.inv.inScortaSubito && s35.inv.filterWorks && s35.inv.deletedClean);
  check('import backup FertiQuota: unisce i custom locali esistenti e ripristina fedelmente anche gli ingredienti segnati mancanti in scorta',
    s35ImportRes.hasCustomA && s35ImportRes.hasLocalB && s35ImportRes.mgOutRestored &&
    s35ImportRes.cacl2OutRestored && s35ImportRes.localBInScorta && s35ImportRes.scortaValidBound);

  // ────────────────────────────────────────────────
  console.log('\n═══ S36. Audit motori v2.3: C1–C4, A1–A8, M1–M6, PWA, CSS e XSS stampa ═══');
  await resetMotore();
  const s36 = await page.evaluate(() => {
    const out = {};

    // C1: sali custom rilevati da coppiaIncompatibile & verificaSicurezza
    const cCa = { id: 'c_ca_s36', nome: 'Calcio Custom', cat: 'macro', serb: 'A', el: { Ca: 19 }, dose: 400 };
    const cP  = { id: 'c_p_s36',  nome: 'Fosfato Custom', cat: 'macro', serb: 'A', el: { P: 22 }, dose: 150 };
    const cS  = { id: 'c_s_s36',  nome: 'Solfato Custom', cat: 'macro', serb: 'A', el: { S: 18 }, dose: 300 };
    catalogo.push(cCa, cP, cS);
    const incCaP = coppiaIncompatibile(cCa, cP);
    const incCaS = coppiaIncompatibile(cCa, cS);
    const aqZero = { ec: 0.02, ph: 6, temp: 20, ca: 0, mg: 0, k: 0, na: 0, so4: 0, cl: 0, hco3: 0, no3: 0, fe: 0 };
    const sicCustom = verificaSicurezza([
      { id: cCa.id, nome: cCa.nome, dose: 400, serb: 'A' },
      { id: cP.id,  nome: cP.nome,  dose: 150, serb: 'A' },
    ], 100, aqZero, 5.8);
    const sicCustomS = verificaSicurezza([
      { id: cCa.id, nome: cCa.nome, dose: 1200, serb: 'A' },
      { id: cS.id,  nome: cS.nome,  dose: 1200, serb: 'A' },
    ], 100, aqZero, 5.8);
    catalogo = catalogo.filter(x => !x.id.endsWith('_s36'));
    out.c1 = {
      caP: !!(incCaP && incCaP.gravita === 'C'),
      caS: !!(incCaS && incCaS.gravita === 'A'),
      sicUnsafe: sicCustom && !sicCustom.sicuro && sicCustom.critici.length > 0 && sicCustomS && !sicCustomS.sicuro,
    };

    // C2: XSS escaping in stampaMiscelaDaRisultato
    window.__xssFired = 0;
    ricettaCaricata = { nome: '<img src=x onerror="window.__xssFired=1"><script>window.__xssFired=2</script>Pomodoro XSS', modo: 'grammi' };
    calcRighe = [
      { id: 'KNO3', nome: 'KNO3', dose: 300, prezzo: 1.1, fixed: true },
      { id: '__custom', nome: '', nomeCustom: '<script>window.__xssFired=3</script>Sale Custom', dose: 100, prezzo: 0.5, fixed: false },
    ];
    presetAcqua('osmosi');
    renderCalcTabella();
    calcola({ noScroll: true });
    let printedHtml = '';
    const origOpen = window.open;
    window.open = () => ({ document: { open() {}, write(s) { printedHtml = String(s); }, close() {} } });
    stampaMiscelaDaRisultato();
    window.open = origOpen;
    ricettaCaricata = null;
    out.c2 = {
      xssZero: window.__xssFired === 0,
      hasHtml: printedHtml.length > 500,
      noRawImg: !/<img\b/i.test(printedHtml) && /&lt;img src=x/i.test(printedHtml),
      noRawScript: !/<script>window\.__xssFired/i.test(printedHtml) && /&lt;script&gt;window\.__xssFired=2/i.test(printedHtml) && /Sale Custom/.test(printedHtml),
    };

    // C3: calcite SI > 0 -> richiedeAzionePh = true e badge verdict "warn"
    presetAcqua('media');
    document.getElementById('aq-ca').value = 160;
    document.getElementById('aq-hco3').value = 350;
    document.getElementById('aq-ph').value = 7.8;
    document.getElementById('ph-finale').value = 7.4;
    calcRighe = [{ id: 'KNO3', nome: 'KNO3', dose: 300, prezzo: 1.1, fixed: true }];
    renderCalcTabella();
    calcola({ noScroll: true });
    const aqC3 = getAcqua();
    const sicC3 = verificaSicurezza([{ id: 'KNO3', dose: 300, serb: 'A' }], 100, aqC3, 7.4);
    const domVerdictC3 = document.querySelector('#risultato-stampa [data-verdict]')?.dataset?.verdict;
    let printC3 = '';
    const origOpen2 = window.open;
    window.open = () => ({ document: { open() {}, write(s) { printC3 = String(s); }, close() {} } });
    stampaMiscelaDaRisultato();
    window.open = origOpen2;
    out.c3 = {
      richiedePh: !!(sicC3.sicuro && sicC3.richiedeAzionePh && sicC3.siFin.CaCO3 > 0),
      domWarn: domVerdictC3 === 'warn',
      printWarn: /<div class="badge warn">/.test(printC3),
    };
    document.getElementById('ph-finale').value = 5.8;

    // C4: H3PO4 23.7% P + molarità dinamica + dissociazione diprotica pKa2=7.20
    const h3Def = getSale('H3PO4');
    const molDef = molaritaAcido('H3PO4');
    h3Def.el.P = 18; h3Def.density = 1.40;
    const molMod = molaritaAcido('H3PO4');
    h3Def.el.P = 23.7; h3Def.density = 1.58;
    out.c4 = {
      pPct: h3Def.el.P === 23.7,
      molChanged: molMod < molDef && Math.abs(molDef - 1.58 * 23.7 * 10 / 30.974) < 0.05,
      diprotic: h3po4EqPerMol(6.8) > h3po4EqPerMol(5.8) && h3po4EqPerMol(5.8) > 1.0,
    };

    // A1/A2: elettroneutralità e coerenza EC su tutti e 5 i preset acqua
    out.a12 = ['ottima', 'media', 'dura', 'osmosi', 'piovana'].map(name => {
      presetAcqua(name);
      const a = getAcqua();
      const prof = profiloDaRighe([], a, null);
      const bal = meqBalance(prof, a.ph);
      const imbPct = Math.abs(bal.cat - bal.an) / Math.max(bal.an, 0.01) * 100;
      const ecIon = ecFromIons(prof, a.ph);
      return { name, imbPct: +imbPct.toFixed(2), ec: a.ec, ecIon: +ecIon.toFixed(3), temp: a.temp };
    });

    // A3: verificaSolubilitaSerb (singolo sale & ione comune K2SO4)
    const aqOsm = { ec: 0.02, ph: 6, temp: 20, ca: 0, mg: 0, k: 0, na: 0, so4: 0, cl: 0, hco3: 0, no3: 0, fe: 0 };
    const solSingolo = verificaSolubilitaSerb([{ id: 'K2SO4', nome: 'K2SO4', dose: 1500, serb: 'A' }], 100, 20);
    const solComune = verificaSolubilitaSerb([
      { id: 'KNO3', nome: 'KNO3', dose: 1000, serb: 'A' },
      { id: 'MgSO4', nome: 'MgSO4', dose: 1200, serb: 'A' },
    ], 150, 20);
    const sicSol = verificaSicurezza([{ id: 'K2SO4', nome: 'K2SO4', dose: 1500, serb: 'A' }], 100, aqOsm, 5.8);
    const autoSol = autoRisolvi([{ id: 'K2SO4', nome: 'K2SO4', dose: 1500, serb: 'A' }], 100, aqOsm, 5.8);
    out.a3 = {
      singleCrit: solSingolo.problemi.some(p => p.id === 'K2SO4' && p.gravita === 'C'),
      commonK2SO4: solComune.problemi.some(p => p.tipo === 'ioneComune' && p.id === 'K2SO4' && p.gravita === 'C'),
      sicBlocks: !sicSol.sicuro,
      suggestsDil: !!(autoSol.dilSuggerito && autoSol.dilSuggerito < 100),
    };

    // A4: regole KOH/K2SiO3/Mg/NH4 & assegnazione KOH su serbatoio C
    const gKohMap = coppiaIncompatibile(getSale('KOH'), getSale('MAP'));
    const gKohCan = coppiaIncompatibile(getSale('KOH'), getSale('CaN'));
    const gSiMg   = coppiaIncompatibile(getSale('K2SiO3'), getSale('MgSO4'));
    usaSerbC = true; serbCManuale = true;
    const assKoh = assegnaSerbatoi([
      { id: 'CaN', dose: 400 },
      { id: 'MAP', dose: 100 },
      { id: 'MgSO4', dose: 300 },
      { id: 'KOH', dose: 50 },
    ]);
    usaSerbC = false; serbCManuale = false;
    const rKoh = assKoh.find(r => r.id === 'KOH');
    out.a4 = {
      kohMap: !!(gKohMap && gKohMap.gravita === 'C'),
      kohCan: !!(gKohCan && gKohCan.gravita === 'C'),
      siMg:   !!(gSiMg && gSiMg.gravita === 'C'),
      kohInC: rKoh?.serb === 'C',
    };

    // A5: cap NH4 nel solver & capNH4NO3 su sale ammoniacale custom senza P
    const custAm = { id: 'c_nh4_s36', nome: 'Solfato Ammonico Custom', cat: 'macro', serb: 'A', el: { N: 21, S: 24 }, nh4Frac: 100, dose: 400 };
    catalogo.push(custAm);
    scorta.add(custAm.id);
    const macroPoolA5 = catalogo.filter(s => s.cat === 'macro' && isDisponibile(s.id));
    const macA5 = risolviMacro({ N: 180, P: 40, K: 220, Ca: 150, Mg: 40 }, macroPoolA5, {});
    const righeMacA5 = [...macA5.dosi].filter(([, d]) => d > 0).map(([id, dose]) => ({ id, dose }));
    const pMac = profiloDaRighe(righeMacA5, null);
    const nh4PctMac = pMac.N > 0 ? pMac.NH4 / pMac.N : 0;
    const capRes = capNH4NO3([
      { id: 'CaN', dose: 500 },
      { id: 'KNO3', dose: 300 },
      { id: 'c_nh4_s36', dose: 400 },
    ], aqOsm, 5.8);
    const pCap = capRes ? profiloDaRighe(capRes.righe, aqOsm) : { N: 1, NH4: 1 };
    const nh4PctCap = pCap.N > 0 ? pCap.NH4 / pCap.N : 0;
    catalogo = catalogo.filter(x => x.id !== 'c_nh4_s36');
    scorta.delete('c_nh4_s36');
    out.a5 = {
      solverCapped: nh4PctMac <= 0.105,
      capTriggered: !!(capRes && capRes.ridotti.length > 0 && nh4PctCap <= 0.105),
    };

    // A6: autoBilanciaSali focus su conc & righe duplicate
    const bilConc = autoBilanciaSali([
      { id: 'CaN', nome: 'CaN', dose: 100, serb: 'A' },
      { id: 'MgSO4', nome: 'MgSO4', dose: 100, serb: 'A' },
      { id: 'KNO3', nome: 'KNO3', dose: 400, serb: 'B' },
    ], aqOsm, 100, { phFinale: 5.8 });
    const bilDup  = autoBilanciaSali([
      { id: 'CaN', nome: 'CaN 1', dose: 3500, serb: 'B' },
      { id: 'CaN', nome: 'CaN 2', dose: 2500, serb: 'B' },
      { id: 'MgSO4', nome: 'MgSO4', dose: 5000, serb: 'A' },
    ], aqOsm, 100, { phFinale: 5.8 });
    out.a6 = {
      concConverged: bilConc.converged && bilConc.righe[2].dose === 400 && (bilConc.righe[0].dose < 100 || bilConc.righe[1].dose < 100),
      dupConverged: bilDup.converged && bilDup.deviations.length >= 1 && bilDup.deviations.every(d => d.id !== 'CaN' || d.doseOrig === 3500 || d.doseOrig === 2500),
    };

    // A7: stimaPhSerbatoio & invalidazione ultimoAcidoChiave
    const phAcid = stimaPhSerbatoio([{ id: 'HNO3', dose: 100 }]);
    const phAlk  = stimaPhSerbatoio([{ id: 'KOH', dose: 50 }]);
    const phPhos = stimaPhSerbatoio([{ id: 'KH2PO4', dose: 200 }]);
    const phNeut = stimaPhSerbatoio([{ id: 'KNO3', dose: 400 }]);
    ultimoAcidoAuto = null; ultimoCtxAcido = null; ultimoAcidoChiave = null;
    const sc1 = risolviAcidoAuto({ ec: 0.7, ph: 7.8, temp: 20, ca: 40, mg: 10, k: 3, na: 30, so4: 20, cl: 30, hco3: 320, no3: 5, fe: 0, acido: 'auto' }, 5.8,
      { righe: [{ id: 'CaN', dose: 200 }, { id: 'KH2PO4', dose: 300 }, { id: 'MgSO4', dose: 300 }] });
    const key1 = ultimoAcidoChiave;
    const sc2 = risolviAcidoAuto({ ec: 0.1, ph: 6.5, temp: 20, ca: 10, mg: 2, k: 1, na: 5, so4: 5, cl: 5, hco3: 80, no3: 2, fe: 0, acido: 'auto' }, 6.4, null);
    const key2 = ultimoAcidoChiave;
    out.a7 = {
      phsOk: phAcid < 3.5 && phAlk > 9 && phPhos < 5.5 && phNeut === 6.0,
      cacheInvalidated: !!sc1 && !!sc2 && key1 !== key2,
    };

    // A8: chelato pH-dipendente & cap MixCh 1.25x
    const feHi = saleSingoloMicro('Fe', 7.8);
    const feMd = saleSingoloMicro('Fe', 6.8);
    const feLo = saleSingoloMicro('Fe', 5.8);
    const micMix = risolviMicro({ Fe: 1.5, Mn: 2.0, Zn: 0.5, B: 2.0, Cu: 0.2, Mo: 0.1 }, { phFinale: 5.8 });
    const pMic = profiloDaRighe(micMix.righe, null);
    out.a8 = {
      chelates: feHi?.id === 'FeEDDHA' && feMd?.id === 'FeDTPA' && feLo?.id === 'FeEDTA',
      feCapped: pMic.Fe <= 1.5 * 1.25 + 0.05 && pMic.B >= 1.5,
    };

    // M1–M5: modal 15 elementi + _elCustom + mergeCatalogoDefaults, reset completo, expandElementRefs, costo acido isolato, validaInput
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'Sale Cl Si Na S36';
    document.getElementById('ing-K').value = 20;
    document.getElementById('ing-Cl').value = 5;
    document.getElementById('ing-Si').value = 4;
    document.getElementById('ing-Na').value = 3;
    salvaIngrediente();
    const sCust15 = catalogo.find(x => x.nome === 'Sale Cl Si Na S36');

    editIngrediente('K2SiO3');
    document.getElementById('ing-prezzo').value = 3.2;
    salvaIngrediente();
    const k2AfterPrice = getSale('K2SiO3');

    editIngrediente('KNO3');
    document.getElementById('ing-N').value = 12;
    salvaIngrediente();
    const kno3Mod = getSale('KNO3');
    const mergedKno3 = mergeCatalogoDefaults([kno3Mod]).find(x => x.id === 'KNO3');
    kno3Mod.el = { N: 13.8, K: 38.6 }; delete kno3Mod._elCustom; kno3Mod.ecC = 1.40;
    k2AfterPrice.prezzo = 2.0;

    // Reset completo check
    document.getElementById('aq-temp').value = 26; saveAcqua();
    document.getElementById('acqua-profilo-nome').value = 'Profilo Reset S36';
    salvaProfiloAcqua();
    document.getElementById('acido-tipo').value = 'HNO3'; salvaAcidoTipo();
    toggleSerbC(true);
    ricettaCaricata = { nome: 'Temp S36', modo: 'grammi' };
    eseguiReset();
    const resetOk = acquaProfili.length === 0 &&
      localStorage.getItem('fc_acido') === null &&
      document.getElementById('acido-tipo').value === 'auto' &&
      !usaSerbC && ricettaCaricata === null;

    // expandElementRefs tank guard
    const expTank = expandElementRefs('Serb. A e B');
    const expBor  = expandElementRefs('apporto di B e N');

    // Costo acido visibile con sali a prezzo 0
    presetAcqua('media');
    calcRighe = [{ id: 'CaN', nome: 'CaN', dose: 400, prezzo: 0, fixed: true }, { id: 'KNO3', nome: 'KNO3', dose: 200, prezzo: 0, fixed: true }];
    renderCalcTabella();
    calcola({ noScroll: true });
    const costAcidOnlyTxt = document.getElementById('calc-out').innerText;
    const hasCostAcidOnly = /Costo per 1000 L finali|Cost per 1000 L final/i.test(costAcidOnlyTxt) && /di cui sali \/ acido|of which salts \/ acid/i.test(costAcidOnlyTxt);

    // validaInput NaN & K/NO3/Fe
    const errNaN = validaInput(100, 100, 0, 100, getAcqua(), [{ id: 'KNO3', nome: 'KNO3', dose: NaN }], 5.8);
    const errWater = validaInput(100, 100, 0, 100, { ...getAcqua(), k: -1, no3: 600, fe: 60 }, [{ id: 'KNO3', nome: 'KNO3', dose: 100 }], 5.8);

    out.m = {
      el15Saved: !!(sCust15 && sCust15.el.Cl === 5 && sCust15.el.Si === 4 && sCust15.el.Na === 3 && sCust15.serb === 'C'),
      k2Untouched: k2AfterPrice.serb === 'B' && !k2AfterPrice._elCustom && k2AfterPrice.ecC === 0.72,
      customMerged: !!(mergedKno3 && mergedKno3._elCustom && mergedKno3.el.N === 12),
      resetOk,
      expOk: expTank === 'Serb. A e B' && /boro|boron/i.test(expBor) && /azoto|nitrogen/i.test(expBor),
      hasCostAcidOnly,
      valInputOk: errNaN.length > 0 && errWater.length >= 3,
    };

    eseguiReset();
    return out;
  });

  // File checks: CSS singolo, scrollbar visibile, badge v1.0, header SVG, sw.js
  const idxSrc36 = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const swSrc36 = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  const styleTags = (idxSrc36.split('</head>')[0].match(/<style>/g) || []).length;
  const hasHideScroll = /html\s*,\s*body\s*\{\s*scrollbar-width\s*:\s*none/i.test(idxSrc36);
  const hasV10 = /<div class="hbadge">v1\.0<\/div>/.test(idxSrc36);
  const hasCleanSvg = /M4\.5 9V6a2 2 0 0 1 4 0v3M17\.5 9V6a2 2 0 0 1 4 0v3/.test(idxSrc36);
  const swOk36 = /CACHE_VERSION\s*=\s*'v1\.0\.\d+'/.test(swSrc36) &&
    /'icons\/apple-touch-icon\.png'/.test(swSrc36) &&
    (swSrc36.match(/if\s*\(\s*res\s*&&\s*res\.ok\s*\)/g) || []).length >= 2;

  check('S36.C1: sali custom con Ca+P o Ca+S rilevati da coppiaIncompatibile e verificaSicurezza',
    s36.c1.caP && s36.c1.caS && s36.c1.sicUnsafe);
  check('S36.C2: stampaMiscelaDaRisultato esegue escaping XSS su nomi e note senza eseguire script/onerror',
    s36.c2.xssZero && s36.c2.hasHtml && s36.c2.noRawImg && s36.c2.noRawScript);
  check('S36.C3: SI CaCO₃ > 0 attiva richiedeAzionePh + banner warn + badge warn in stampa',
    s36.c3.richiedePh && s36.c3.domWarn && s36.c3.printWarn);
  check('S36.C4: H₃PO₄ 23.7% P, molaritaAcido dinamica e dissociazione diprotica (pKa₂ = 7.20)',
    s36.c4.pPct && s36.c4.molChanged && s36.c4.diprotic);
  check('S36.A1-A2: tutti i 5 preset acqua hanno bilancio ionico < 5%, temp = 20 e EC ionica coerente',
    s36.a12.every(a => a.imbPct < 5 && a.temp === 20 && Math.abs(a.ecIon - a.ec) <= Math.max(0.10, a.ec * 0.30)),
    JSON.stringify(s36.a12));
  check('S36.A3: verificaSolubilitaSerb rileva limite di solubilità singolo e effetto ione comune K₂SO₄',
    s36.a3.singleCrit && s36.a3.commonK2SO4 && s36.a3.sicBlocks && s36.a3.suggestsDil);
  check('S36.A4: matrice incompatibilità KOH/K₂SiO₃/Mg/NH₄ e assegnazione KOH in Serb. C',
    s36.a4.kohMap && s36.a4.kohCan && s36.a4.siMg && s36.a4.kohInC);
  check('S36.A5: risolviMacro e capNH4NO3 limitano NH₄ ≤ 10% anche su sali ammoniacali custom senza P',
    s36.a5.solverCapped && s36.a5.capTriggered);
  check('S36.A6: autoBilanciaSali converge su conflitti concentrato e gestisce righe duplicate',
    s36.a6.concConverged && s36.a6.dupConverged);
  check('S36.A7: stimaPhSerbatoio differenzia pH per serbatoio e ultimoAcidoChiave invalida cache su cambio acqua/pH',
    s36.a7.phsOk && s36.a7.cacheInvalidated);
  check('S36.A8: scelta chelato Fe dipende dal pH (EDDHA/DTPA/EDTA) e MixCh è cappato a 1.25× Fe',
    s36.a8.chelates && s36.a8.feCapped);
  check('S36.M1-M5: UI Cl/Si/Na, _elCustom in merge, eseguiReset completo, guard tank-B, costo acido isolato, validaInput',
    s36.m.el15Saved && s36.m.k2Untouched && s36.m.customMerged && s36.m.resetOk && s36.m.expOk && s36.m.hasCostAcidOnly && s36.m.valInputOk,
    JSON.stringify(s36.m));
  check('S36.M6: singolo <style>, scrollbar desktop attiva, badge v1.0, SVG header corretto e sw.js v1.0.x con guard res.ok',
    styleTags === 1 && !hasHideScroll && hasV10 && hasCleanSvg && swOk36,
    `styles=${styleTags} hideScroll=${hasHideScroll} v10=${hasV10} svg=${hasCleanSvg} sw=${swOk36}`);

  // ────────────────────────────────────────────────
  console.log('\n═══ S37. Motore v2.4: Benchmark PHREEQC/MINTEQ, coppie ioniche, SIT, Mix/H₂SO₄, bilancio protonico, ACP/OCP/Brucite, chelati Ca²⁺/Fe³⁺ ═══');
  await resetMotore();
  const s37 = await page.evaluate(() => {
    const out = {};

    // S37.1: PHREEQC Gypsum 15.3 mM @ 25°C + bilancio di massa coppie ioniche
    const profGyp = { Ca: 15.3 * MM.Ca, S: 15.3 * MM.S, Mg: 0, K: 0, Na: 0, NO3: 0, Cl: 0, P: 0, NH4: 0, HCO3meq: 0 };
    const spGyp = speciateFull(profGyp, 7.0, 25);
    const siGyp = siForIons(profGyp, 7.0, 25);
    const caTot = 15.3 / 1000, so4Tot = 15.3 / 1000;
    const caSum = spGyp.free.Ca + spGyp.pairs.CaSO4 + spGyp.pairs.CaHCO3 + spGyp.pairs.CaCO3 + spGyp.pairs.CaH2PO4 + spGyp.pairs.CaHPO4;
    const so4Sum = spGyp.free.SO4 + spGyp.pairs.CaSO4 + spGyp.pairs.MgSO4 + spGyp.pairs.KSO4 + spGyp.pairs.NaSO4;
    const gypPairFrac = spGyp.pairs.CaSO4 / caTot;
    out.s1 = {
      siCaSO4: siGyp.CaSO4,
      pairFrac: gypPairFrac,
      massBalOk: Math.abs(caSum - caTot) < 1e-6 && Math.abs(so4Sum - so4Tot) < 1e-6,
    };

    // S37.2: Acqua dura — coppie CaSO₄⁰ + MgSO₄⁰ riducono sovrastima EC
    presetAcqua('dura');
    const aqD = getAcqua();
    const profAqD = profiloDaRighe([], aqD, null);
    const spAqD = speciateFull(profAqD, aqD.ph, aqD.temp);
    const ecAqD = ecFromIons(profAqD, aqD.ph, aqD.temp);
    const catTotD = profAqD.Ca / 1000 / MM.Ca + profAqD.Mg / 1000 / MM.Mg;
    const pairDivFracD = (spAqD.pairs.CaSO4 + spAqD.pairs.MgSO4) / catTotD;
    out.s2 = { ecAqD, presetEc: aqD.ec, pairDivFracD };

    // S37.3: Debye-Hückel A(T) & modello SIT ad alta forza ionica (concentrati 1:200)
    const dh5 = debyeHuckelA(5), dh25 = debyeHuckelA(25), dh40 = debyeHuckelA(40);
    const profBlend = { Ca: 1200, Mg: 600, K: 2500, NO3: 2000, S: 400, P: 200, Na: 0, Cl: 0, NH4: 0, HCO3meq: 0 };
    const spBlend = speciateFull(profBlend, 5.5, 20);
    const profSIT = { Ca: 1800 * 0.17 * 200, NO3: 1800 * 0.118 * 200, Mg: 0, K: 0, Na: 0, Cl: 0, S: 0, P: 0, NH4: 0, HCO3meq: 0 };
    const spSIT = speciateFull(profSIT, 6.0, 20);
    out.s3 = {
      dhMono: dh5 < dh25 && dh25 < dh40 && Math.abs(dh25 - 0.509) < 0.003,
      blendOk: spBlend.I > 0.15 && spBlend.I < 0.50 && spBlend.model === 'Davies-SIT',
      sitOk: spSIT.I > 0.50 && spSIT.model === 'SIT' && isFinite(spSIT.gamma.Ca) && spSIT.gamma.Ca > 0.05 && spSIT.gamma.Ca < 2.0 && spSIT.gamma.NO3 > 0.2 && spSIT.gamma.NO3 < 1.5,
      gCaSIT: spSIT.gamma.Ca,
      I_SIT: spSIT.I,
    };

    // S37.4: pKa(T) + Risolutore pH serbatoio per bilancio protonico
    const pkaMono = pkaNH4(10) > pkaNH4(30) && pkwTemp(10) > pkwTemp(30) && pka1Carb(10) > pka1Carb(25);
    const phKNO3 = stimaPhSerbatoio([{ id: 'KNO3', dose: 400 }], 100, 20);
    const phHNO3_100 = stimaPhSerbatoio([{ id: 'HNO3', dose: 100 }], 100, 20);
    const phHNO3_200 = stimaPhSerbatoio([{ id: 'HNO3', dose: 100 }], 200, 20);
    const phHNO3_50  = stimaPhSerbatoio([{ id: 'HNO3', dose: 100 }], 50, 20);
    const phH3PO4 = stimaPhSerbatoio([{ id: 'H3PO4', dose: 100 }], 100, 20);
    const phKH2PO4 = stimaPhSerbatoio([{ id: 'KH2PO4', dose: 200 }], 100, 20);
    const phMAP = stimaPhSerbatoio([{ id: 'MAP', dose: 200 }], 100, 20);
    const phKOH = stimaPhSerbatoio([{ id: 'KOH', dose: 50 }], 100, 20);
    const phSi = stimaPhSerbatoio([{ id: 'K2SiO3', dose: 100 }], 100, 20);
    const phBuf = stimaPhSerbatoio([{ id: 'KH2PO4', dose: 200 }, { id: 'KOH', dose: 10 }], 100, 20);
    out.s4 = {
      pkaMono,
      phsOk: phKNO3 === 6.0 && phHNO3_100 < 2.0 && phHNO3_200 < phHNO3_50
        && phH3PO4 >= 1.1 && phH3PO4 <= 2.3
        && phKH2PO4 >= 4.1 && phKH2PO4 <= 4.7
        && phMAP >= 4.0 && phMAP <= 4.7
        && phKOH > 12.0 && phSi >= 11.0 && phSi <= 12.8
        && phBuf >= 5.0 && phBuf <= 6.5,
      vals: { phKNO3, phHNO3_100, phH3PO4, phKH2PO4, phMAP, phKOH, phSi, phBuf },
    };

    // S37.5: SI ACP, OCP, Brucite Mg(OH)₂
    const profHighP = { Ca: 200, Mg: 50, K: 250, NO3: 180, S: 80, P: 60, NH4: 10, Na: 20, Cl: 20, HCO3meq: 0.8 };
    const si58 = siForIons(profHighP, 5.8, 20);
    const si75 = siForIons(profHighP, 7.5, 20);
    const si112 = siForIons(profHighP, 11.2, 20);
    const secACP = verificaSicurezza([{ id: 'CaN', dose: 1000 }, { id: 'KH2PO4', dose: 250 }], 100, null, 6.5);
    const secBrucite = verificaSicurezza([{ id: 'MgSO4', dose: 500 }], 100, null, 11.2);
    out.s5 = {
      safe58: si58.CaHPO4 < 0 && si58.ACP < -2 && si58.OCP < -1 && si58.MgOH2 < -7,
      sup75: si75.ACP > 0 && si75.OCP > 2 && si75.CaHPO4 > 0,
      bru112: si112.MgOH2 > 0 && !secBrucite.sicuro && secBrucite.critici.some(c => /Brucite/i.test(c.titolo)),
      auditAcp: secACP.audit.some(a => a.check.includes('Ca₃(PO₄)₂') && /SI ACP/i.test(a.dettaglio) && /SI OCP/i.test(a.dettaglio)),
    };

    // S37.6: Acid Mix (H₃PO₄ + HNO₃), H₂SO₄ 38%, tampone fosfato & parità costo
    const aqMix = { ec: 1.28, ph: 7.8, temp: 20, ca: 170, mg: 42, k: 8, na: 50, so4: 255, cl: 112, hco3: 340, no3: 17, fe: 0.2, acido: 'mix', mixPTarget: 40 };
    const acMix = acidoPrescritto(aqMix, 5.8);
    const acMix0 = acidoPrescritto({ ...aqMix, mixPTarget: 0 }, 5.8);
    const acH2SO4 = acidoPrescritto({ ...aqMix, acido: 'H2SO4' }, 5.8);
    const acHNO3 = acidoPrescritto({ ...aqMix, acido: 'HNO3' }, 5.8);
    const avBuf = calcAcidVolume(aqMix, 1, 6.2, { pSaltsMgL: 60 });
    const aqSCont = contributoAcqua(aqMix, acH2SO4);
    const aq0Cont = contributoAcqua(aqMix, null);
    // Parità costi stimaCostoRicettaPerMille vs calcola per mix e H2SO4
    document.getElementById('acido-tipo').value = 'mix';
    selPianta('pomodoro', 'builtin'); selFase(1);
    const stimaMix = stimaCostoRicettaPerMille(faseSel).tot;
    caricaRicettaCorrente(); calcola({ noScroll: true });
    const txtMix = document.getElementById('calc-out').innerText;
    const mMixCost = txtMix.match(/Costo per 1000 L finali[^\d]*([\d.,]+)/);
    const costCalcMix = mMixCost ? parseFloat(mMixCost[1].replace(',', '.')) : null;
    document.getElementById('acido-tipo').value = 'H2SO4';
    const stimaH2S = stimaCostoRicettaPerMille(faseSel).tot;
    calcola({ noScroll: true });
    const txtH2S = document.getElementById('calc-out').innerText;
    const mH2SCost = txtH2S.match(/Costo per 1000 L finali[^\d]*([\d.,]+)/);
    const costCalcH2S = mH2SCost ? parseFloat(mH2SCost[1].replace(',', '.')) : null;
    out.s6 = {
      mixOk: acMix && acMix.tipo === 'MIX' && Math.abs(acMix.P - 40) < 0.5 && Math.abs((acMix.meqP + acMix.meqN) - acMix.meq) < 1e-9 && Math.abs(acMix.meq - acHNO3.meq) < 1e-9 && acMix.N > 0,
      mixZeroP: acMix0 && acMix0.volH3PO4 === 0 && acMix0.P === 0 && Math.abs(acMix0.meq - acHNO3.meq) < 1e-9,
      h2so4Ok: acH2SO4 && acH2SO4.tipo === 'H2SO4' && acH2SO4.N === 0 && acH2SO4.P === 0 && acH2SO4.S > 30 && acH2SO4.volH2SO4 > 0 && isFinite(acidoDeltaEc(acH2SO4)) && aqSCont.S > aq0Cont.S + 30,
      bufOk: avBuf.pBufferMeq > 0.1 && avBuf.meqNettoTamponeP < avBuf.meq,
      costParityMix: costCalcMix !== null && Math.abs(stimaMix - costCalcMix) <= 0.02,
      costParityH2S: costCalcH2S !== null && Math.abs(stimaH2S - costCalcH2S) <= 0.02,
    };

    // S37.7: Solubilità ione comune estesa (KNO₃, KH₂PO₄) & freddo notturno 10°C
    const solKNO3ci = verificaSolubilitaSerb([{ id: 'KNO3', nome: 'KNO₃', dose: 2500 }, { id: 'K2SO4', nome: 'K₂SO₄', dose: 1200 }], 100, 20);
    const solKH2PO4ci = verificaSolubilitaSerb([{ id: 'MAP', nome: 'MAP', dose: 2000 }, { id: 'KNO3', nome: 'KNO₃', dose: 1800 }], 100, 20);
    const solCold = verificaSolubilitaSerb([{ id: 'K2SO4', nome: 'K₂SO₄', dose: 500 }], 200, 20);
    const secCold = verificaSicurezza([{ id: 'CaN', dose: 500, serb: 'B' }, { id: 'K2SO4', nome: 'K₂SO₄', dose: 500, serb: 'A' }], 200, { ec: 0.03, ph: 6.5, temp: 20, ca: 2, mg: 1, k: 0, na: 2, so4: 3, cl: 2, hco3: 8, no3: 1, fe: 0 }, 5.8);
    out.s7 = {
      kno3CI: solKNO3ci.problemi.some(p => p.id === 'KNO3_CI' && p.tipo === 'ioneComune'),
      kh2po4CI: solKH2PO4ci.problemi.some(p => p.id === 'KH2PO4_CI' && p.tipo === 'ioneComune'),
      coldWarn: solCold.problemi.some(p => p.tipo === 'freddoNotturno' && p.gravita === 'A' && p.tempCheck === 10),
      coldNonBlocking: secCold.sicuro && secCold.avvisi.some(a => /10°C|notturn/i.test(a.titolo + ' ' + a.dettaglio)),
    };

    // S37.8: Stabilità competitiva Ca²⁺ ↔ Fe³⁺ sui chelati
    const stLoCa = valutaStabilitaChelatoFe('FeEDTA', 6.4, 50);
    const stHiCa = valutaStabilitaChelatoFe('FeEDTA', 6.4, 300);
    const feSelLo = saleSingoloMicro('Fe', 6.4, 50);
    const feSelHi = saleSingoloMicro('Fe', 6.4, 300);
    const secFeCa = verificaSicurezza([{ id: 'CaN', dose: 1200, serb: 'B' }, { id: 'FeEDTA', nome: 'Fe-EDTA', dose: 20, serb: 'A' }], 100, { ec: 0.5, ph: 7.0, temp: 20, ca: 100, mg: 15, k: 4, na: 20, so4: 40, cl: 30, hco3: 40, no3: 5, fe: 0 }, 6.4);
    out.s8 = {
      compOk: stLoCa.stabile === true && stHiCa.stabile === false && stHiCa.suggerito === 'FeDTPA',
      selOk: feSelLo?.id === 'FeEDTA' && feSelHi?.id === 'FeDTPA',
      auditFeCa: secFeCa.audit.some(a => /Stabilità chelati Fe/i.test(a.check) && a.esito === 'AVVISO') && secFeCa.avvisi.some(a => /Ca²⁺/.test(a.dettaglio)),
    };

    // S37.9: E2E UI — Anti-precipitazione mostra ACP/OCP/Brucite + eseguiReset ripristina #acido-tipo
    document.getElementById('acido-tipo').value = 'mix';
    presetAcqua('dura'); selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
    calcola({ noScroll: true });
    toggleInfoTecniche(true);
    const uiMixTxt = document.getElementById('calc-out').innerText;
    eseguiReset();
    const afterResetAcido = document.getElementById('acido-tipo').value;
    out.s9 = {
      hasMixText: /Mix 2 acidi|Mix H₃PO₄ \+ HNO₃/i.test(uiMixTxt),
      hasPhases: /ACP/.test(uiMixTxt) && /OCP/.test(uiMixTxt) && /Brucite/.test(uiMixTxt),
      hasIonModel: /coppie ioniche/i.test(uiMixTxt),
      resetAcido: afterResetAcido === 'auto',
    };

    return out;
  });

  check(`S37.1: PHREEQC Gypsum 15.3 mM @ 25°C (SI=${s37.s1.siCaSO4.toFixed(3)} ≈ 0, coppia CaSO₄⁰=${(s37.s1.pairFrac * 100).toFixed(1)}%, bilancio esatto)`,
    Math.abs(s37.s1.siCaSO4) < 0.08 && s37.s1.pairFrac >= 0.27 && s37.s1.pairFrac <= 0.38 && s37.s1.massBalOk);
  check(`S37.2: acqua dura — coppie CaSO₄⁰+MgSO₄⁰ ${(s37.s2.pairDivFracD * 100).toFixed(1)}% dei cationi divalenti, EC ionica ${s37.s2.ecAqD.toFixed(2)} vs preset ${s37.s2.presetEc}`,
    s37.s2.pairDivFracD > 0.10 && s37.s2.ecAqD < 1.48);
  check(`S37.3: Debye-Hückel A(T) monotona e modello SIT attivo nei concentrati (I=${s37.s3.I_SIT.toFixed(2)} M, γCa=${s37.s3.gCaSIT.toFixed(3)})`,
    s37.s3.dhMono && s37.s3.blendOk && s37.s3.sitOk);
  check(`S37.4: pKa(T) + risolutore bilancio protonico stimaPhSerbatoio (${JSON.stringify(s37.s4.vals)})`,
    s37.s4.pkaMono && s37.s4.phsOk);
  check('S37.5: indici termodinamici ACP, OCP e Brucite Mg(OH)₂ coerenti con pH e verificati in sicurezza',
    s37.s5.safe58 && s37.s5.sup75 && s37.s5.bru112 && s37.s5.auditAcp);
  check('S37.6: Mix automatico (H₃PO₄+HNO₃), H₂SO₄ 38% (zero N/P), tampone fosfato e parità 1:1 costi',
    s37.s6.mixOk && s37.s6.mixZeroP && s37.s6.h2so4Ok && s37.s6.bufOk && s37.s6.costParityMix && s37.s6.costParityH2S,
    JSON.stringify(s37.s6));
  check('S37.7: ione comune KNO₃/KH₂PO₄ e avviso freddo notturno 10°C (non bloccante)',
    s37.s7.kno3CI && s37.s7.kh2po4CI && s37.s7.coldWarn && s37.s7.coldNonBlocking,
    JSON.stringify(s37.s7));
  check('S37.8: stabilità competitiva Ca²⁺↔Fe³⁺ (FeEDTA→FeDTPA ad alto Ca) e segnalazione in verificaSicurezza',
    s37.s8.compOk && s37.s8.selOk && s37.s8.auditFeCa);
  check('S37.9: UI end-to-end Mix/ACP/OCP/Brucite/coppie ioniche e eseguiReset ripristina auto',
    s37.s9.hasMixText && s37.s9.hasPhases && s37.s9.hasIonModel && s37.s9.resetAcido,
    JSON.stringify(s37.s9));

  // ────────────────────────────────────────────────
  console.log('\n═══ S38. Guide SEO (5 guide), Sezione Attrezzatura Amazon, Riordino Catalogo e AdSense guard ═══');
  await resetMotore();
  const s38 = await page.evaluate(() => {
    const out = {};
    // 1. Ordine esatto delle 7 tab: Guide prima di Acqua, Attrezzatura accanto a Catalogo
    const tabIds = [...document.querySelectorAll('.tabs .tab')].map(el => el.dataset.tab);
    out.tabOrder = tabIds;
    out.guideIsFirst = tabIds[0] === 'guide' && tabIds[1] === 'acqua';
    out.gearNextToCat = tabIds[4] === 'catalogo' && tabIds[5] === 'attrezzatura';

    // 2. Stato iniziale delle 5 guide SEO, zero heading dentro <summary>, toggle espandi/comprimi e i18n EN
    showTab('guide');
    const guides = [...document.querySelectorAll('#guides-list details.guide-item')];
    const noHeadingInSummary = guides.every(d => !d.querySelector('summary h1, summary h2, summary h3, summary h4, summary h5, summary h6'));
    const firstOpenInit = guides.length === 5 && guides[0].open === true;
    toggleAllGuides();
    const allOpenAfter = [...document.querySelectorAll('#guides-list details.guide-item')].every(d => d.open);
    const ariaAfterOpen = document.getElementById('btn-guides-toggle-all').getAttribute('aria-expanded');
    setLang('en');
    const guidesEn = [...document.querySelectorAll('#guides-list details.guide-item')];
    const enTitlesOk = guidesEn.length === 5 && /How FertiQuota works/i.test(guidesEn[0].textContent) && guidesEn.every(d => d.open);
    toggleAllGuides();
    const allClosedAfter = [...document.querySelectorAll('#guides-list details.guide-item')].every(d => !d.open);
    setLang('it');
    document.querySelector('#guides-list details.guide-item').open = true;
    out.guides = { count: guides.length, noHeadingInSummary, firstOpenInit, allOpenAfter, ariaAfterOpen, enTitlesOk, allClosedAfter };

    // 3. Sezione Attrezzatura: categorie, filtro pill + ricerca, link Amazon con rel/target e disclosure
    showTab('attrezzatura');
    const allCards = document.querySelectorAll('#attrezzatura-grid .tool-card').length;
    const allLinks = [...document.querySelectorAll('#attrezzatura-grid a.btn-amazon')];
    const linksSafe = allLinks.length === allCards && allLinks.every(a =>
      a.target === '_blank' &&
      /\bsponsored\b/.test(a.rel) &&
      /\bnofollow\b/.test(a.rel) &&
      /\bnoopener\b/.test(a.rel) &&
      /\bnoreferrer\b/.test(a.rel) &&
      /amazon\./i.test(a.href) &&
      /tag=/.test(a.href)
    );
    const hasDisclosureAttr = /Amazon Affiliate|Affiliato Amazon|Amazon Associate/i.test(document.getElementById('tab-attrezzatura').innerText);
    setAttrezzaturaCat('serbatoi');
    const serbCards = document.querySelectorAll('#attrezzatura-grid .tool-card').length;
    setAttrezzaturaCat('all');
    setAttrezzaturaQuery('phmetro');
    const searchCards = document.querySelectorAll('#attrezzatura-grid .tool-card').length;
    setAttrezzaturaQuery('');
    out.gear = { allCards, linksSafe, hasDisclosureAttr, serbCards, searchCards };

    // 4. Catalogo: pulsante Acquista / Riordina (senza SVG) + stampa senza link affiliati
    toggleScortaUI('MgSO4', false);
    const mgRow = document.getElementById('cat-row-MgSO4');
    const mgBuy = mgRow ? mgRow.querySelector('a.btn-cat-buy.reorder') : null;
    const hasReorderBtn = !!(mgBuy && /Riordina|Reorder/i.test(mgBuy.textContent) && /tag=/.test(mgBuy.href));
    const catNoSvg = !document.querySelector('#catalogo-list svg');
    let printCatHtml = '';
    const origLancia = window.lanciaStampaIframe;
    window.lanciaStampaIframe = h => { printCatHtml = String(h); };
    stampaCatalogo();
    window.lanciaStampaIframe = origLancia;
    toggleScortaUI('MgSO4', true);
    const restoredBuy = mgRow && mgRow.querySelector('a.btn-cat-buy:not(.reorder)');
    out.cat = {
      hasReorderBtn: hasReorderBtn && !!(restoredBuy && /Acquista|Buy/i.test(restoredBuy.textContent)),
      catNoSvg,
      printClean: printCatHtml.length > 500 && !/amazon\.|tag=|Affiliato Amazon|Amazon Affiliate/i.test(printCatHtml),
    };

    // 5. Calcola: strip strumenti contestuale .no-print fuori da #risultato-stampa e fuori dalla stampa
    presetAcqua('media');
    selPianta('pomodoro', 'builtin');
    selFase(1);
    caricaRicettaCorrente();
    calcola({ noScroll: true });
    const strip = document.getElementById('calc-gear-strip');
    const inRisultato = !!document.querySelector('#risultato-stampa #calc-gear-strip');
    let printCalcHtml = '';
    const origOpen = window.open;
    window.open = () => ({ document: { open() {}, write(s) { printCalcHtml = String(s); }, close() {} } });
    stampaMiscela();
    window.open = origOpen;
    out.calc = {
      hasStrip: !!(strip && strip.classList.contains('no-print') && strip.querySelectorAll('a[rel*="sponsored"]').length >= 3),
      outsidePrintRoot: !inRisultato,
      printClean: printCalcHtml.length > 500 && !/amazon\.|tag=|Affiliato Amazon|Amazon Affiliate/i.test(printCalcHtml),
    };

    // 6. Footer & Google AdSense guard (nascosto se disabilitato / placeholder)
    const adWrap = document.getElementById('adsense-bottom-wrap');
    const footerEl = document.getElementById('fc-footer');
    out.footer = {
      hasFooter: !!(footerEl && /Amazon Affiliate|Affiliato Amazon/i.test(footerEl.innerText)),
      adHiddenDefault: !!(adWrap && adWrap.hidden && !document.querySelector('script[src*="googlesyndication"]')),
    };

    // 7. Navigazione da tastiera su tablist (.tabs) non modifica scrollY
    showTab('guide');
    window.scrollTo(0, 0);
    const firstTab = document.getElementById('tabbtn-guide');
    firstTab.focus();
    firstTab.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    out.kbdNavAcqua = document.getElementById('tab-acqua').classList.contains('active') && window.scrollY === 0;

    // 8. Verifica rigorosa affiliazione: ogni link «Vedi su Amazon» e di acquisto contiene tag=aitane93-21
    showTab('attrezzatura');
    const gearAmazonLinks = [...document.querySelectorAll('#attrezzatura-grid a.btn-amazon')];
    const gearLinksAllHaveTag = gearAmazonLinks.length >= 18 && gearAmazonLinks.every(a => a.href.includes('tag=aitane93-21'));
    const phmetroLink = gearAmazonLinks.find(a => a.href.includes('B0BY7XTB5Y'));
    const phmetroHasAsinAndTag = !!(phmetroLink && phmetroLink.href.includes('dp/B0BY7XTB5Y') && phmetroLink.href.includes('tag=aitane93-21'));

    showTab('catalogo');
    const catAmazonLinks = [...document.querySelectorAll('#catalogo-list a.btn-cat-buy')];
    const catLinksAllHaveTag = catAmazonLinks.length >= 20 && catAmazonLinks.every(a => a.href.includes('tag=aitane93-21'));

    showTab('calcola');
    const calcAmazonLinks = [...document.querySelectorAll('#calc-gear-strip a.btn-cat-buy')];
    const calcLinksAllHaveTag = calcAmazonLinks.length >= 3 && calcAmazonLinks.every(a => a.href.includes('tag=aitane93-21'));

    const allDocAmazonLinks = [...document.querySelectorAll('a[href*="amazon."]')];
    const globalLinksAllTagged = allDocAmazonLinks.length > 0 && allDocAmazonLinks.every(a => a.href.includes('tag=aitane93-21'));

    out.affiliateValidation = {
      gearCount: gearAmazonLinks.length,
      gearLinksAllHaveTag,
      phmetroHasAsinAndTag,
      catCount: catAmazonLinks.length,
      catLinksAllHaveTag,
      calcCount: calcAmazonLinks.length,
      calcLinksAllHaveTag,
      totalAmazonLinks: allDocAmazonLinks.length,
      globalLinksAllTagged
    };

    showTab('guide');
    return out;
  });

  check('S38.1: 7 tab nell\'ordine atteso (Guide prima di Acqua, Attrezzatura accanto a Catalogo)',
    s38.guideIsFirst && s38.gearNextToCat && s38.tabOrder.length === 7, JSON.stringify(s38.tabOrder));
  check('S38.2: 5 guide SEO valide (<details>, zero heading in <summary>, toggle tutte, IT/EN)',
    s38.guides.count === 5 && s38.guides.noHeadingInSummary && s38.guides.firstOpenInit &&
    s38.guides.allOpenAfter && s38.guides.ariaAfterOpen === 'true' && s38.guides.enTitlesOk && s38.guides.allClosedAfter,
    JSON.stringify(s38.guides));
  check('S38.3: sezione Attrezzatura (19 strumenti, filtri categoria/ricerca, disclosure, rel="sponsored nofollow noopener noreferrer")',
    s38.gear.allCards >= 18 && s38.gear.linksSafe && s38.gear.hasDisclosureAttr &&
    s38.gear.serbCards >= 3 && s38.gear.searchCards >= 1, JSON.stringify(s38.gear));
  check('S38.4: Catalogo con pulsanti Acquista/Riordina senza SVG e stampa senza link affiliati',
    s38.cat.hasReorderBtn && s38.cat.catNoSvg && s38.cat.printClean, JSON.stringify(s38.cat));
  check('S38.5: strip strumenti contestuale in Calcola fuori da #risultato-stampa e assente dalla stampa',
    s38.calc.hasStrip && s38.calc.outsidePrintRoot && s38.calc.printClean, JSON.stringify(s38.calc));
  check('S38.6: footer con disclosure e slot AdSense nascosto/bloccato finché non configurato',
    s38.footer.hasFooter && s38.footer.adHiddenDefault, JSON.stringify(s38.footer));
  check('S38.7: navigazione tastiera ArrowRight su tablist cambia tab senza scorrimenti indesiderati',
    s38.kbdNavAcqua);
  check('S38.8: ogni link «Vedi su Amazon» e di acquisto contiene rigorosamente tag=aitane93-21 e ASIN YINMIK verificato',
    s38.affiliateValidation &&
    s38.affiliateValidation.gearLinksAllHaveTag &&
    s38.affiliateValidation.phmetroHasAsinAndTag &&
    s38.affiliateValidation.catLinksAllHaveTag &&
    s38.affiliateValidation.calcLinksAllHaveTag &&
    s38.affiliateValidation.globalLinksAllTagged,
    JSON.stringify(s38.affiliateValidation));

  // ────────────────────────────────────────────────
  console.log('\n═══ S39. Audit GDPR Completo: Font Locali, Consent Mode v2, GA4/AdSense HTTP Gate, Cookie Purge, Fail-Closed & Policy ═══');
  const http = require('http');
  const fontFiles = ['inter-latin.woff2', 'inter-latin-ext.woff2', 'jetbrains-mono-latin.woff2', 'jetbrains-mono-latin-ext.woff2'];
  const allFontsExist = fontFiles.every(f => fs.existsSync(path.join(APPDIR, 'fonts', f)));
  const swSrc39 = fs.readFileSync(path.join(APPDIR, 'sw.js'), 'utf8');
  const idxSrc39 = fs.readFileSync(path.join(APPDIR, 'index.html'), 'utf8');
  const noExternalGoogleFonts = !/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(idxSrc39.split('<script>')[0]);
  const swCachesFonts = fontFiles.every(f => swSrc39.includes('fonts/' + f));
  check('S39.1: zero chiamate esterne a Google Fonts; tutti i 4 font WOFF2 sono locali e in cache sw.js',
    noExternalGoogleFonts && allFontsExist && swCachesFonts,
    `noExt=${noExternalGoogleFonts} exist=${allFontsExist} sw=${swCachesFonts}`);

  // Avvia un micro-server HTTP effimero per testare richieste di rete reali, GA4 G-WTB1MD5227, AdSense e cancellazione cookie
  const mimeMap = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  const gdprServer = http.createServer((req, res) => {
    const cleanPath = (req.url || '/').split('?')[0];
    const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
    const full = path.join(APPDIR, rel);
    if (!full.startsWith(APPDIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    const ext = path.extname(full);
    res.writeHead(200, { 'Content-Type': mimeMap[ext] || 'application/octet-stream' });
    fs.createReadStream(full).pipe(res);
  });
  await new Promise(resolve => gdprServer.listen(0, '127.0.0.1', resolve));
  const gdprPort = gdprServer.address().port;
  const gdprOrigin = `http://127.0.0.1:${gdprPort}`;

  const gdprCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' });
  const gdprPage = await gdprCtx.newPage();
  const extReqsBeforeConsent = [];
  const extReqsAll = [];
  let consentPhase = 'before';
  await gdprPage.route('**/*', route => {
    const u = route.request().url();
    if (!u.startsWith(gdprOrigin) && !u.startsWith('data:')) {
      extReqsAll.push({ phase: consentPhase, url: u });
      if (consentPhase === 'before') extReqsBeforeConsent.push(u);
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* mocked 3p */' });
    }
    return route.continue();
  });

  await gdprPage.goto(gdprOrigin + '/', { waitUntil: 'networkidle' });
  await gdprPage.waitForTimeout(300);

  // S39.2: Blocco preventivo + rete a zero richieste esterne + Consent Mode v2 default denied
  const s39_2 = await gdprPage.evaluate(() => {
    const dl = Array.isArray(window.dataLayer) ? window.dataLayer.map(a => [...a]) : [];
    const def = dl.find(a => a[0] === 'consent' && a[1] === 'default');
    const gaId = PRIVACY_CONFIG.ga4.measurementId;
    return {
      gaEnabled: PRIVACY_CONFIG.ga4.enabled === true && gaId === 'G-WTB1MD5227',
      consentDefaultDenied: !!(def && def[2] &&
        def[2].ad_storage === 'denied' &&
        def[2].analytics_storage === 'denied' &&
        def[2].ad_user_data === 'denied' &&
        def[2].ad_personalization === 'denied'),
      gaDisabledFlag: window['ga-disable-' + gaId] === true,
      noScriptsDom: !document.querySelector('script[src*="googletagmanager.com"]') &&
                    !document.querySelector('script[src*="googlesyndication.com"]'),
    };
  });
  check('S39.2: blocco preventivo HTTP reale — 0 richieste esterne prima del consenso, Consent Mode v2 tutto "denied", ga-disable=true',
    extReqsBeforeConsent.length === 0 && s39_2.gaEnabled && s39_2.consentDefaultDenied && s39_2.gaDisabledFlag && s39_2.noScriptsDom,
    JSON.stringify({ extReqsBeforeConsent, ...s39_2 }));

  // S39.3: Banner Garante Privacy — visibile, non bloccante, ✕ rifiuta, ricevuta ID + 180 giorni, persiste dopo reload
  const s39_3a = await gdprPage.evaluate(() => {
    const b = document.getElementById('gdpr-banner');
    const pwa = document.getElementById('pwa-install');
    const pwaHiddenWhileBanner = pwa ? getComputedStyle(pwa).visibility === 'hidden' : true;
    const hasAllControls = !!(b && !b.hidden && b.classList.contains('no-print') &&
      b.querySelector('.gdpr-btn-reject') && b.querySelector('.gdpr-btn-prefs') &&
      b.querySelector('.gdpr-btn-accept') && b.querySelector('.gdpr-b-close') &&
      b.querySelector('.gdpr-b-link'));
    b.querySelector('.gdpr-b-close').click();
    const rec = gdprLoadConsent();
    const days = rec ? Math.round((rec.exp - Date.now()) / (86400 * 1000)) : 0;
    return {
      hasAllControls,
      pwaHiddenWhileBanner,
      closedAndRejected: !!(b.hidden && rec && rec.necessary === true && rec.analytics === false && rec.ads === false &&
        rec.source === 'banner-close-x' && /^fc-[a-z0-9]+-[0-9a-f]{4}$/i.test(rec.id) && days >= 179 && days <= 181),
    };
  });
  await gdprPage.reload({ waitUntil: 'networkidle' });
  const bannerHiddenAfterReload = await gdprPage.evaluate(() => document.getElementById('gdpr-banner').hidden === true);
  check('S39.3: banner Garante Privacy (non bloccante, nasconde #pwa-install, ✕ rifiuta con ricevuta ID 180gg, 0 tracker, persiste dopo reload)',
    s39_3a.hasAllControls && s39_3a.pwaHiddenWhileBanner && s39_3a.closedAndRejected && bannerHiddenAfterReload && extReqsBeforeConsent.length === 0,
    JSON.stringify({ ...s39_3a, bannerHiddenAfterReload, extReqsBeforeConsent }));

  // S39.4: Consenso granulare (solo Statistiche = true, Pubblicità = false) → carica GA4 G-WTB1MD5227 e NON AdSense
  consentPhase = 'analytics-only';
  const s39_4 = await gdprPage.evaluate(() => {
    openCookiePrefsDialog();
    const dlg = document.getElementById('dlg-cookie-prefs');
    const nativeModalClean = !!(dlg && dlg.open && !dlg.hasAttribute('role') && !dlg.hasAttribute('aria-modal') && dlg.getAttribute('closedby') === 'any');
    document.getElementById('sw-gdpr-analytics').checked = true;
    document.getElementById('sw-gdpr-ads').checked = false;
    gdprSaveFromSwitches();
    const rec = gdprLoadConsent();
    const dl = window.dataLayer.map(a => [...a]);
    const updates = dl.filter(a => a[0] === 'consent' && a[1] === 'update');
    const lastUpd = updates[updates.length - 1];
    const cfgs = dl.filter(a => a[0] === 'config' && a[1] === 'G-WTB1MD5227');
    const lastCfg = cfgs[cfgs.length - 1];
    const gaScript = document.querySelector('script[src*="googletagmanager.com/gtag/js?id=G-WTB1MD5227"]');
    const adsScript = document.querySelector('script[src*="googlesyndication.com"]');
    return {
      nativeModalClean,
      savedGranular: !!(rec && rec.analytics === true && rec.ads === false && rec.source === 'prefs-save' && !dlg.open),
      gaEnabledAfterOptIn: window['ga-disable-G-WTB1MD5227'] === false,
      gaScriptInjected: !!gaScript,
      noAdsScript: !adsScript,
      consentUpdatedGranular: !!(lastUpd && lastUpd[2].analytics_storage === 'granted' && lastUpd[2].ad_storage === 'denied' &&
        lastUpd[2].ad_user_data === 'denied' && lastUpd[2].ad_personalization === 'denied'),
      configAnonymizedNoSignals: !!(lastCfg && lastCfg[2] && lastCfg[2].anonymize_ip === true &&
        lastCfg[2].allow_google_signals === false && lastCfg[2].allow_ad_personalization_signals === false),
    };
  });
  await gdprPage.waitForTimeout(150);
  const gaReqObserved = extReqsAll.some(r => r.phase === 'analytics-only' && /googletagmanager\.com\/gtag\/js\?id=G-WTB1MD5227/.test(r.url));
  const adsReqBlocked = !extReqsAll.some(r => /googlesyndication\.com/.test(r.url));
  check('S39.4: consenso granulare Statistiche — carica GA4 G-WTB1MD5227 (anonymize_ip, signals=false) e mantiene AdSense bloccato',
    s39_4.nativeModalClean && s39_4.savedGranular && s39_4.gaEnabledAfterOptIn && s39_4.gaScriptInjected &&
    s39_4.noAdsScript && s39_4.consentUpdatedGranular && s39_4.configAnonymizedNoSignals && gaReqObserved && adsReqBlocked,
    JSON.stringify({ ...s39_4, gaReqObserved, adsReqBlocked }));

  // S39.5: Revoca immediata + cancellazione reale cookie di tracciamento + riattivazione senza doppio <script>
  consentPhase = 'revoke-and-reenable';
  const s39_5 = await gdprPage.evaluate(() => {
    ['_ga=GA1.1.123', '_ga_WTB1MD5227=GS1.1.456', '_gid=GA1.1.789', '_gcl_au=1.1.000', '__gads=ID=999'].forEach(c => {
      document.cookie = c + '; path=/';
    });
    const cookiesBefore = document.cookie;
    openCookiePrefsDialog();
    document.querySelector('#dlg-cookie-prefs .gdpr-btn-reject').click();
    const cookiesAfter = document.cookie;
    const purgedAll = !/(_ga|_gid|_gcl_au|__gads)=/i.test(cookiesAfter);
    const disabledFlag = window['ga-disable-G-WTB1MD5227'] === true;
    const statusTxt = document.getElementById('fc-consent-status').textContent;
    // Riattiva tutto (analytics + ads) e verifica update config + singolo script GA4
    openCookiePrefsDialog();
    document.querySelector('#dlg-cookie-prefs .gdpr-btn-accept').click();
    const scriptCount = document.querySelectorAll('script[src*="googletagmanager.com/gtag/js"]').length;
    const cfgs = window.dataLayer.map(a => [...a]).filter(a => a[0] === 'config' && a[1] === 'G-WTB1MD5227');
    const lastCfg = cfgs[cfgs.length - 1];
    return {
      hadCookiesBefore: /_ga=/.test(cookiesBefore) && /__gads=/.test(cookiesBefore),
      purgedAll,
      disabledFlag,
      statusTxt,
      singleScriptAfterReenable: scriptCount === 1,
      signalsUpdatedOnReenable: !!(lastCfg && lastCfg[2] && lastCfg[2].allow_google_signals === true && lastCfg[2].allow_ad_personalization_signals === true),
    };
  });
  check('S39.5: revoca immediata cancella cookie _ga/_gid/_gcl_au/__gads, imposta ga-disable=true, e riattivazione aggiorna config senza duplicare <script>',
    s39_5.hadCookiesBefore && s39_5.purgedAll && s39_5.disabledFlag && /solo necessari/i.test(s39_5.statusTxt) &&
    s39_5.singleScriptAfterReenable && s39_5.signalsUpdatedOnReenable,
    JSON.stringify(s39_5));

  // S39.6: Fail-closed su consenso corrotto, scaduto (>180gg) o versione policy obsoleta
  const s39_6 = await gdprPage.evaluate(() => {
    const runCase = raw => {
      localStorage.setItem('fc_gdpr_consent', raw);
      initGdpr();
      const loaded = gdprLoadConsent();
      const b = document.getElementById('gdpr-banner');
      return loaded === null && b && !b.hidden && window['ga-disable-G-WTB1MD5227'] === true;
    };
    return {
      corruptJson: runCase('{broken_json'),
      expired: runCase(JSON.stringify({ v: 1, ts: '2020-01-01T00:00:00Z', exp: Date.now() - 1000, necessary: true, analytics: true, ads: true })),
      oldVersion: runCase(JSON.stringify({ v: 0, ts: new Date().toISOString(), exp: Date.now() + 9e9, necessary: true, analytics: true, ads: true })),
    };
  });
  check('S39.6: fail-closed su consenso corrotto, scaduto (>180gg) o versione policy precedente (blocca tracker e rimostra banner)',
    s39_6.corruptJson && s39_6.expired && s39_6.oldVersion, JSON.stringify(s39_6));

  // S39.7: Privacy & Cookie Policy Art. 13 completa + Tabella Inventario Cookie/localStorage (IT & EN)
  const s39_7 = await gdprPage.evaluate(() => {
    openPrivacyDialog();
    const dlg = document.getElementById('dlg-privacy');
    const cleanDlg = !!(dlg && dlg.open && !dlg.hasAttribute('role') && !dlg.hasAttribute('aria-modal'));
    const itTxt = document.getElementById('dlg-privacy-content').innerText;
    const itRows = document.querySelectorAll('#dlg-privacy-content table.gdpr-tbl tbody tr').length;
    const itOk = /Art\. 13 GDPR/i.test(itTxt) && /Consent Mode v2/i.test(itTxt) && /Garante/i.test(itTxt) &&
      /\/fonts\//i.test(itTxt) && /fc_gdpr_consent/i.test(itTxt) && /_ga_WTB1MD5227/i.test(itTxt) &&
      /aitane93-21/i.test(itTxt) && itRows === 4;
    setLang('en');
    const enTxt = document.getElementById('dlg-privacy-content').innerText;
    const enRows = document.querySelectorAll('#dlg-privacy-content table.gdpr-tbl tbody tr').length;
    const enOk = /Data Controller/i.test(enTxt) && /Consent Mode v2/i.test(enTxt) && /Arts\. 15/i.test(enTxt) &&
      /fc_gdpr_consent/i.test(enTxt) && /_ga_WTB1MD5227/i.test(enTxt) && enRows === 4;
    dlg.close();
    setLang('it');
    return { cleanDlg, itOk, enOk, itRows, enRows };
  });
  check('S39.7: <dialog> Privacy & Cookie Policy Art. 13 completa IT/EN con Tabella Inventario Cookie & localStorage (4 righe)',
    s39_7.cleanDlg && s39_7.itOk && s39_7.enOk, JSON.stringify(s39_7));

  // S39.8: Doppio blocco AdSense (richiede SIA configurazione valida SIA consenso esplicito ads=true; si richiude su revoca)
  consentPhase = 'adsense-gate';
  const s39_8 = await gdprPage.evaluate(() => {
    const orig = { ...AFFILIATE_CONFIG.adsense };
    AFFILIATE_CONFIG.adsense.enabled = true;
    AFFILIATE_CONFIG.adsense.client = 'ca-pub-1234567890123456';
    AFFILIATE_CONFIG.adsense.slotBottom = '9876543210';
    gdprSaveConsent({ analytics: true, ads: false }, true, 'test-no-ads');
    const wrap = document.getElementById('adsense-bottom-wrap');
    const hiddenWithoutAdsConsent = wrap.hidden === true && !document.querySelector('script[src*="googlesyndication.com"]');
    gdprSaveConsent({ analytics: true, ads: true }, true, 'test-with-ads');
    const shownWithAdsConsent = wrap.hidden === false && !!document.querySelector('script[src*="googlesyndication.com"]');
    gdprSaveConsent({ analytics: false, ads: false }, true, 'test-revoke-ads');
    const hiddenAfterRevoke = wrap.hidden === true;
    Object.assign(AFFILIATE_CONFIG.adsense, orig);
    return { hiddenWithoutAdsConsent, shownWithAdsConsent, hiddenAfterRevoke };
  });
  check('S39.8: doppio blocco AdSense — bloccato con ads=false anche se abilitato, si apre solo con ads=true e si richiude su revoca',
    s39_8.hiddenWithoutAdsConsent && s39_8.shownWithAdsConsent && s39_8.hiddenAfterRevoke, JSON.stringify(s39_8));

  // S39.9: Igiene privacy su TUTTI i link esterni dell'app (noopener + noreferrer su 100% dei link _blank; sponsored+nofollow+tag su Amazon)
  const s39_9 = await gdprPage.evaluate(() => {
    openPrivacyDialog();
    const extLinks = [...document.querySelectorAll('a[href^="http"]')];
    const badBlank = extLinks.filter(a => a.target === '_blank' && (!/\bnoopener\b/.test(a.rel) || !/\bnoreferrer\b/.test(a.rel))).map(a => a.href);
    const amazonLinks = extLinks.filter(a => /amazon\./i.test(a.href));
    const badAmazon = amazonLinks.filter(a => !/\bsponsored\b/.test(a.rel) || !/\bnofollow\b/.test(a.rel) || !a.href.includes('tag=aitane93-21')).map(a => a.href);
    document.getElementById('dlg-privacy').close();
    return { totalExt: extLinks.length, totalAmazon: amazonLinks.length, badBlank, badAmazon };
  });
  check('S39.9: 100% dei link esterni protetti con noopener noreferrer (zero leak referrer/opener) e 100% Amazon con sponsored+nofollow+tag',
    s39_9.totalExt >= 40 && s39_9.badBlank.length === 0 && s39_9.badAmazon.length === 0, JSON.stringify(s39_9));

  // S39.10: Isolamento stampe e backup JSON (nessun banner/tracker nelle stampe; export/import non espone né sovrascrive fc_gdpr_consent)
  const s39_10 = await gdprPage.evaluate(async () => {
    gdprSaveConsent({ analytics: false, ads: false }, true, 'test-iso');
    const beforeRec = localStorage.getItem('fc_gdpr_consent');
    let exportedJson = '';
    const origBlob = window.Blob;
    window.Blob = function(parts, opts) { exportedJson = String(parts[0] || ''); return new origBlob(parts, opts); };
    const origClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function() {};
    esportaDati();
    HTMLAnchorElement.prototype.click = origClick;
    window.Blob = origBlob;
    const exportHasNoConsent = exportedJson.length > 100 && !/fc_gdpr_consent|gdpr/i.test(exportedJson);
    // Import con payload ostile che prova a iniettare fc_gdpr_consent
    const hostileBackup = JSON.stringify({ catalogo: [], ricetteCustom: [], fc_gdpr_consent: { analytics: true, ads: true } });
    const f = new File([hostileBackup], 'b.json', { type: 'application/json' });
    importaDati({ files: [f], value: '' });
    await new Promise(r => setTimeout(r, 80));
    // Stampa miscela e catalogo pulite
    let printCalc = '', printCat = '';
    const oOpen = window.open;
    window.open = () => ({ document: { open() {}, write(s) { printCalc = String(s); }, close() {} } });
    presetAcqua('media'); selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente(); calcola({ noScroll: true });
    stampaMiscela();
    window.open = oOpen;
    const oLancia = window.lanciaStampaIframe;
    window.lanciaStampaIframe = h => { printCat = String(h); };
    stampaCatalogo();
    window.lanciaStampaIframe = oLancia;
    const printsClean = !/gdpr-banner|googletagmanager|googlesyndication|fc_gdpr_consent/i.test(printCalc + printCat);
    return {
      exportHasNoConsent,
      consentUnchanged: localStorage.getItem('fc_gdpr_consent') === beforeRec,
      printsClean,
    };
  });
  check('S39.10: isolamento stampe e backup JSON — 0 tracker/banner nelle stampe, export/import non espone né altera il consenso GDPR',
    s39_10.exportHasNoConsent && s39_10.consentUnchanged && s39_10.printsClean, JSON.stringify(s39_10));

  await gdprCtx.close();
  await new Promise(resolve => gdprServer.close(resolve));

  // ────────────────────────────────────────────────
  console.log('\n═══ S40. Audit Finale Pre-Pubblicazione: Congruenza Nomi, SEO, i18n & Integrità Codice/Docs ═══');

  // S40.1: Congruenza brand FertiQuota su app, PWA, config GDPR e docs (zero residui e zero placeholder)
  const docFiles40 = ['manifest.webmanifest', 'sw.js', 'LICENSE', 'README.md', 'CONTRIBUTING.md', 'MANUALE_TECNICO.md'];
  const nonLegacyFerti = docFiles40.concat(['index.html']).filter(fn => {
    const raw = fs.readFileSync(path.join(APPDIR, fn), 'utf8');
    return /ferticontrol/i.test(raw);
  });
  const badPlaceholders40 = docFiles40.concat(['index.html']).filter(fn => {
    const raw = fs.readFileSync(path.join(APPDIR, fn), 'utf8');
    return /tuodominio|inserisci Nome/i.test(raw);
  });
  const privCfg40 = await page.evaluate(() => ({
    siteName: PRIVACY_CONFIG.siteName,
    siteDomain: PRIVACY_CONFIG.siteDomain,
    controllerName: PRIVACY_CONFIG.controllerName,
    controllerEmail: PRIVACY_CONFIG.controllerEmail,
    tag: AFFILIATE_CONFIG.tags.default
  }));
  check('S40.1: congruenza brand FertiQuota (0 residui vecchio nome, 0 placeholder, PRIVACY_CONFIG completo)',
    nonLegacyFerti.length === 0 &&
    badPlaceholders40.length === 0 &&
    privCfg40.siteName === 'FertiQuota' &&
    privCfg40.siteDomain === 'gaetanodevito93-bot.github.io/FertiQuota' &&
    privCfg40.controllerName === 'Gaetano De Vito' &&
    privCfg40.controllerEmail === 'gaetano.devito93@gmail.com' &&
    privCfg40.tag === 'aitane93-21',
    JSON.stringify({ nonLegacyFerti, badPlaceholders40, privCfg40 }));

  // S40.2: Congruenza SEO completo (<title>, meta description ≤ 160, canonical, OpenGraph, Twitter, JSON-LD, robots.txt, sitemap.xml, H1)
  const robotsTxt = fs.existsSync(path.join(APPDIR, 'robots.txt')) ? fs.readFileSync(path.join(APPDIR, 'robots.txt'), 'utf8') : '';
  const sitemapXml = fs.existsSync(path.join(APPDIR, 'sitemap.xml')) ? fs.readFileSync(path.join(APPDIR, 'sitemap.xml'), 'utf8') : '';
  const seo40 = await page.evaluate(() => {
    const title = document.title || '';
    const desc = document.querySelector('meta[name="description"]')?.getAttribute('content') || '';
    const canon = document.querySelector('link[rel="canonical"]')?.getAttribute('href') || '';
    const ogSite = document.querySelector('meta[property="og:site_name"]')?.getAttribute('content') || '';
    const ogUrl = document.querySelector('meta[property="og:url"]')?.getAttribute('content') || '';
    const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
    const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute('content') || '';
    const ogImg = document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
    const twCard = document.querySelector('meta[name="twitter:card"]')?.getAttribute('content') || '';
    const h1Count = document.querySelectorAll('h1').length;
    let ldValid = false;
    try {
      const ld = JSON.parse(document.querySelector('script[type="application/ld+json"]')?.textContent || '{}');
      const webApp = (ld['@graph'] || []).find(g => g['@type'] === 'WebApplication');
      const faq = (ld['@graph'] || []).find(g => g['@type'] === 'FAQPage');
      ldValid = !!webApp && webApp.name === 'FertiQuota' &&
        /\/FertiQuota\/$/.test(webApp.url || '') &&
        webApp.softwareVersion === '1.0' &&
        webApp.offers?.price === '0' &&
        webApp.author?.name === 'Gaetano De Vito' &&
        !!faq && Array.isArray(faq.mainEntity) && faq.mainEntity.length >= 3;
    } catch {}
    return { title, descLen: desc.length, descHasBrand: /FertiQuota/.test(desc), canon, ogSite, ogUrl, ogTitle, ogDesc, ogImg, twCard, h1Count, ldValid };
  });
  check('S40.2: congruenza SEO (meta ≤ 160, canonical, OpenGraph, Twitter, JSON-LD, robots.txt, sitemap.xml, 1× H1)',
    seo40.title.length >= 30 && seo40.title.length <= 65 && /FertiQuota/.test(seo40.title) &&
    seo40.descLen > 0 && seo40.descLen <= 160 && seo40.descHasBrand &&
    /\/FertiQuota\/$/.test(seo40.canon) && seo40.ogSite === 'FertiQuota' &&
    seo40.ogUrl === seo40.canon && /FertiQuota/.test(seo40.ogTitle) && seo40.ogDesc.length > 0 &&
    /\/FertiQuota\/icons\/og-card\.png$/.test(seo40.ogImg) && seo40.twCard === 'summary_large_image' &&
    seo40.h1Count === 1 && seo40.ldValid &&
    /Sitemap:\s*https:\/\/gaetanodevito93-bot\.github\.io\/FertiQuota\/sitemap\.xml/.test(robotsTxt) &&
    /<loc>https:\/\/gaetanodevito93-bot\.github\.io\/FertiQuota\/<\/loc>/.test(sitemapXml),
    JSON.stringify({ seo40, robotsOk: !!robotsTxt, sitemapOk: !!sitemapXml }));

  // S40.3: Congruenza i18n 100% (parità chiavi IT/EN, 0 chiavi DOM mancanti, document.title & SVG Hero tradotti in EN)
  const i18n40 = await page.evaluate(() => {
    const itK = Object.keys(TRANSLATIONS.it);
    const enK = Object.keys(TRANSLATIONS.en);
    const missEn = itK.filter(k => !(k in TRANSLATIONS.en));
    const missIt = enK.filter(k => !(k in TRANSLATIONS.it));
    const domMissing = [];
    for (const attr of ['data-i18n', 'data-i18n-html', 'data-i18n-placeholder', 'data-i18n-aria']) {
      document.querySelectorAll('[' + attr + ']').forEach(el => {
        const k = el.getAttribute(attr);
        if (!(k in TRANSLATIONS.it) || !(k in TRANSLATIONS.en)) domMissing.push(k);
      });
    }
    setLang('en');
    const enState = {
      lang: document.documentElement.lang,
      title: document.title,
      desc: document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
      svgTop: document.querySelector('.ghero-visual-top')?.textContent || '',
      svgHtml: document.querySelector('.ghero-svg')?.textContent || ''
    };
    setLang('it');
    const itTitleRestored = document.title;
    return {
      parityOk: itK.length === enK.length && missEn.length === 0 && missIt.length === 0 && domMissing.length === 0,
      enState,
      itTitleRestored
    };
  });
  check('S40.3: congruenza i18n 100% (parità IT/EN, document.title, meta description e Hero SVG tradotti)',
    i18n40.parityOk &&
    i18n40.enState.lang === 'en' &&
    i18n40.enState.title === 'FertiQuota — Fertigation Calculator' &&
    /hydroponic/i.test(i18n40.enState.desc) &&
    /INJECTION SCHEME/.test(i18n40.enState.svgTop) &&
    /TANK A/.test(i18n40.enState.svgHtml) &&
    /BALANCED FINAL SOLUTION/.test(i18n40.enState.svgHtml) &&
    i18n40.itTitleRestored === 'FertiQuota — Calcolatore Fertirrigazione',
    JSON.stringify(i18n40));

  // S40.4: Integrità codice & coerenza docs (0 ID duplicati, APP_SHELL/icons su disco, SW v1.0.0, docs allineate)
  const swShellM = swSrc39.match(/const APP_SHELL = \[([\s\S]*?)\];/);
  const swShellFiles = swShellM ? [...swShellM[1].matchAll(/'([^']+)'/g)].map(x => x[1]) : [];
  const manifest40 = JSON.parse(fs.readFileSync(path.join(APPDIR, 'manifest.webmanifest'), 'utf8'));
  const allShellFilesExist = swShellFiles.length >= 10 && swShellFiles.every(f => fs.existsSync(path.join(APPDIR, f)));
  const allManifestIconsExist = (manifest40.icons || []).every(i => fs.existsSync(path.join(APPDIR, i.src)));
  const readmeSrc40 = fs.readFileSync(path.join(APPDIR, 'README.md'), 'utf8');
  const manualeSrc40 = fs.readFileSync(path.join(APPDIR, 'MANUALE_TECNICO.md'), 'utf8');
  const docsClean40 = !/S1[–-]S37|nessun tracking|no tracking|Nessun tracking/i.test(readmeSrc40 + manualeSrc40);
  const dupIds40 = await page.evaluate(() => {
    ['guide', 'acqua', 'ricette', 'calcola', 'catalogo', 'attrezzatura', 'dati'].forEach(t => showTab(t));
    showTab('guide');
    const c = {};
    document.querySelectorAll('[id]').forEach(el => { c[el.id] = (c[el.id] || 0) + 1; });
    return Object.entries(c).filter(([, n]) => n > 1);
  });
  const oflExists40 = fs.existsSync(path.join(APPDIR, 'fonts', 'OFL.txt'));
  const ogExists40 = fs.existsSync(path.join(APPDIR, 'icons', 'og-card.png'));
  check('S40.4: integrità codice/PWA & coerenza docs (0 ID duplicati, asset on disk, SW v1.0.x, docs GDPR)',
    dupIds40.length === 0 && allShellFilesExist && allManifestIconsExist && oflExists40 && ogExists40 &&
    /CACHE_VERSION\s*=\s*'v1\.0\.\d+'/.test(swSrc39) && docsClean40,
    JSON.stringify({ dupIds40, allShellFilesExist, allManifestIconsExist, oflExists40, ogExists40, docsClean40 }));

  // ────────────────────────────────────────────────
  console.log('\n═══ S41. Audit Legale, CRO 100% Affiliazione, Bug Fix Live Chromium & Layout CSS ═══');
  const s41PageErrors = [];
  const onS41Err = err => s41PageErrors.push(String(err));
  page.on('pageerror', onS41Err);

  // S41.1: 100% commission guarantee su OGNI tab IT + EN e zero link commerciali non affiliati
  const s41_1 = await page.evaluate(() => {
    const ALLOWED_NON_AMAZON = ['paypal.com', 'github.com', 'garanteprivacy.it'];
    const langs = {};
    for (const lang of ['it', 'en']) {
      setLang(lang);
      showTab('guide');
      document.querySelectorAll('#guides-list details.guide-item').forEach(d => { d.open = true; });
      const guideBoxCount = document.querySelectorAll('[data-guide-gear]').length;
      const guideLinks = [...document.querySelectorAll('[data-guide-gear] a[href]')];

      showTab('ricette');
      selPianta('pomodoro', 'builtin');
      selFase(1);
      const rgb = document.getElementById('ricetta-gear-bar');
      const ricettaLinks = [...document.querySelectorAll('#ricetta-gear-bar a[href]')];

      showTab('catalogo');
      toggleScortaUI('KH2PO4', false);
      showTab('calcola');
      caricaRicettaCorrente();
      calcola({ noScroll: true });
      const ricalcolaStrip = document.getElementById('ricalcola-buy-strip');
      const ricalcolaVisible = !!(ricalcolaStrip && !ricalcolaStrip.hidden && getComputedStyle(ricalcolaStrip).display !== 'none');
      const ricalcolaLinks = [...document.querySelectorAll('#ricalcola-buy-strip a[href]')];
      const calcStripLinks = [...document.querySelectorAll('#calc-gear-strip a[href]')];
      toggleScortaUI('KH2PO4', true);

      showTab('attrezzatura');
      const kitLinks = [...document.querySelectorAll('#gear-kit-banner a.gear-kit-btn')];
      const gridCards = document.querySelectorAll('#attrezzatura-grid .tool-card').length;
      const gridLinks = [...document.querySelectorAll('#attrezzatura-grid a.btn-amazon')];

      renderPrivacyPolicy();
      renderTermsDialog();

      const allLinks = [...document.querySelectorAll('a[href]')];
      const amazonLinks = allLinks.filter(a => /amazon\./i.test(a.getAttribute('href') || ''));
      const badAmazon = amazonLinks.filter(a => {
        const href = a.getAttribute('href') || '';
        const rel = (a.getAttribute('rel') || '').split(/\s+/);
        return !href.includes('tag=aitane93-21') ||
          a.getAttribute('target') !== '_blank' ||
          !['sponsored', 'nofollow', 'noopener', 'noreferrer'].every(t => rel.includes(t));
      }).map(a => a.getAttribute('href'));

      const externalOther = allLinks.filter(a => {
        const href = a.getAttribute('href') || '';
        return /^https?:/i.test(href) && !/amazon\./i.test(href);
      }).filter(a => {
        try {
          const host = new URL(a.href).hostname.toLowerCase();
          return !ALLOWED_NON_AMAZON.some(d => host === d || host.endsWith('.' + d));
        } catch { return true; }
      }).map(a => a.href);

      let printCalc = '', printCat = '';
      const oOpen = window.open;
      window.open = () => ({ document: { open() {}, write(s) { printCalc = String(s); }, close() {} } });
      stampaMiscela();
      window.open = oOpen;
      const oLancia = window.lanciaStampaIframe;
      window.lanciaStampaIframe = h => { printCat = String(h); };
      stampaCatalogo();
      window.lanciaStampaIframe = oLancia;
      const printsClean = !/amazon\.|tag=/i.test(printCalc + printCat);

      langs[lang] = {
        guideBoxCount,
        guideTaggedCount: guideLinks.filter(a => a.href.includes('tag=aitane93-21')).length,
        ricettaVisible: !!(rgb && !rgb.hidden),
        ricettaTaggedCount: ricettaLinks.filter(a => a.href.includes('tag=aitane93-21')).length,
        ricalcolaVisible,
        ricalcolaTaggedCount: ricalcolaLinks.filter(a => a.href.includes('tag=aitane93-21')).length,
        calcStripCount: calcStripLinks.filter(a => a.href.includes('tag=aitane93-21')).length,
        kitCount: kitLinks.filter(a => a.href.includes('tag=aitane93-21')).length,
        gridCards,
        gridCount: gridLinks.filter(a => a.href.includes('tag=aitane93-21')).length,
        totalAmazon: amazonLinks.length,
        badAmazon,
        externalOther,
        printsClean
      };
    }
    setLang('it');
    showTab('guide');
    return langs;
  });
  check('S41.1: 100% link Amazon IT/EN con tag=aitane93-21, target=_blank, rel complete; zero link commerciali non affiliati; stampe pulite',
    ['it', 'en'].every(l => {
      const r = s41_1[l];
      return r.guideBoxCount === 4 && r.guideTaggedCount >= 10 &&
        r.ricettaVisible && r.ricettaTaggedCount >= 3 &&
        r.ricalcolaVisible && r.ricalcolaTaggedCount >= 1 && r.calcStripCount >= 3 &&
        r.kitCount === 3 && r.gridCards === 19 && r.gridCount === 19 &&
        r.totalAmazon >= 50 && r.badAmazon.length === 0 && r.externalOther.length === 0 && r.printsClean;
    }), JSON.stringify(s41_1));

  // S41.2: Conformità legale (Amazon IT/EN, #dlg-terms 2019/1148 CLP/REACH/242-2016, Privacy DPF/122 4 righe, OFL.txt, Canapa industriale)
  const oflSrc41 = fs.existsSync(path.join(APPDIR, 'fonts', 'OFL.txt')) ? fs.readFileSync(path.join(APPDIR, 'fonts', 'OFL.txt'), 'utf8') : '';
  const licSrc41 = fs.readFileSync(path.join(APPDIR, 'LICENSE'), 'utf8');
  const s41_2 = await page.evaluate(() => {
    setLang('it');
    const footerIt = document.getElementById('fc-footer')?.innerText || '';
    const copyrightIt = document.getElementById('fc-copyright')?.innerText || '';
    openTermsDialog();
    const termsIt = document.getElementById('dlg-terms-content')?.innerText || '';
    document.getElementById('dlg-terms')?.close();
    openPrivacyDialog();
    const privIt = document.getElementById('dlg-privacy-content')?.innerText || '';
    const privItRows = document.querySelectorAll('#dlg-privacy-content table.gdpr-tbl tbody tr').length;
    document.getElementById('dlg-privacy')?.close();
    const hempIt = ricNome(PIANTE_BUILTIN.find(p => p.id === 'cannabis'));

    setLang('en');
    const footerEn = document.getElementById('fc-footer')?.innerText || '';
    openTermsDialog();
    const termsEn = document.getElementById('dlg-terms-content')?.innerText || '';
    document.getElementById('dlg-terms')?.close();
    openPrivacyDialog();
    const privEn = document.getElementById('dlg-privacy-content')?.innerText || '';
    const privEnRows = document.querySelectorAll('#dlg-privacy-content table.gdpr-tbl tbody tr').length;
    document.getElementById('dlg-privacy')?.close();
    const hempEn = ricNome(PIANTE_BUILTIN.find(p => p.id === 'cannabis'));

    setLang('it');
    return { footerIt, copyrightIt, termsIt, privIt, privItRows, hempIt, footerEn, termsEn, privEn, privEnRows, hempEn };
  });
  check('S41.2: conformità legale completa (Affiliazione IT/EN, Termini 2019/1148/CLP/REACH/242-2016, Privacy DPF/Art.122 4 righe, OFL.txt/LICENSE, Canapa industriale)',
    /In qualità di Affiliato Amazon/.test(s41_2.footerIt) &&
    /As an Amazon Associate/.test(s41_2.footerEn) &&
    /Gaetano De Vito/.test(s41_2.copyrightIt) && /SIL OFL 1\.1/.test(s41_2.copyrightIt) && !/MIT License/.test(s41_2.copyrightIt) &&
    ['termsIt', 'termsEn'].every(k => /2019\/1148/.test(s41_2[k]) && /CLP/.test(s41_2[k]) && /REACH/.test(s41_2[k]) && /Gaetano De Vito/.test(s41_2[k]) && /SIL/.test(s41_2[k]) && /242\/2016/.test(s41_2[k])) &&
    /Data Privacy Framework/.test(s41_2.privIt) && /122/.test(s41_2.privIt) && s41_2.privItRows === 4 &&
    /Data Privacy Framework/.test(s41_2.privEn) && /122/.test(s41_2.privEn) && s41_2.privEnRows === 4 &&
    /SIL OPEN FONT LICENSE/i.test(oflSrc41) && /OFL/i.test(licSrc41) &&
    s41_2.hempIt === 'Canapa industriale' && s41_2.hempEn === 'Industrial Hemp',
    JSON.stringify({ hempIt: s41_2.hempIt, hempEn: s41_2.hempEn, privItRows: s41_2.privItRows, privEnRows: s41_2.privEnRows, copyrightIt: s41_2.copyrightIt }));

  // S41.3: Verifica live bug risolti (fcScrollTo, showToast popover + contrasto su #tab-acqua, Tank A/B print, Escape/inert modali)
  await page.evaluate(() => {
    showTab('guide');
    document.querySelectorAll('#guides-list details.guide-item').forEach(d => { d.open = true; });
    window.scrollTo(0, 0);
    const target = document.querySelector('#guides-list details.guide-item:nth-child(4)');
    fcScrollTo(target);
  });
  await page.waitForTimeout(450);
  const scrollOk41 = await page.evaluate(() => (document.documentElement.scrollTop || window.scrollY) > 50);
  const toastOk41 = await page.evaluate(() => {
    window.scrollTo(0, 0);
    showTab('acqua');
    showToast('Test OK');
    const el = document.getElementById('ie-toast');
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const visOk = r.width > 80 && r.height > 24 && cs.color === 'rgb(255, 255, 255)' && cs.backgroundColor !== 'rgb(255, 255, 255)' && el.innerText.includes('Test OK');
    hideToast();
    const hiddenAfter = !el.classList.contains('open');
    return { visOk, hiddenAfter, width: r.width, height: r.height, color: cs.color, bg: cs.backgroundColor };
  });
  const printTankColors41 = await page.evaluate(() => {
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente(); calcola({ noScroll: true });
    let html = '';
    const oOpen = window.open;
    window.open = () => ({ document: { open() {}, write(s) { html = String(s); }, close() {} } });
    stampaMiscela();
    window.open = oOpen;
    const idxA = html.indexOf('#2471a3');
    const idxB = html.indexOf('#1e8449');
    return { idxA, idxB, orderOk: idxA > 0 && idxB > idxA, clean: !/amazon\.|tag=/i.test(html) };
  });
  await page.evaluate(() => { window._pendingDelete = { tipo: 'ricetta', ri: 0 }; openModal('modal-del'); });
  const modalOpenState41 = await page.evaluate(() => {
    const m = document.getElementById('modal-del');
    return {
      isOpen: m.classList.contains('open'),
      role: m.getAttribute('role'),
      modal: m.getAttribute('aria-modal'),
      headerInert: !!document.querySelector('header')?.inert
    };
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  const modalClosedAfterEsc41 = await page.evaluate(() => !document.getElementById('modal-del').classList.contains('open') && !document.querySelector('header')?.inert);
  check('S41.3: bug fix live Chromium (fcScrollTo, showToast Top-Layer accessibile, colori stampa A/B, Escape/inert modali)',
    scrollOk41 && toastOk41.visOk && toastOk41.hiddenAfter && printTankColors41.orderOk && printTankColors41.clean &&
    modalOpenState41.isOpen && modalOpenState41.role === 'dialog' && modalOpenState41.modal === 'true' && modalOpenState41.headerInert &&
    modalClosedAfterEsc41,
    JSON.stringify({ scrollOk41, toastOk41, printTankColors41, modalOpenState41, modalClosedAfterEsc41 }));

  // S41.4: Layout CSS desktop (.serb-grid/.alert/z-index/select SVG), og-card.png 1200x630, hash routing & 0 overflow mobile
  await page.setViewportSize({ width: 1280, height: 860 });
  const layout41 = await page.evaluate(() => {
    showTab('calcola');
    selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente(); calcola({ noScroll: true });
    const grid = document.querySelector('#risultato-stampa .serb-grid');
    const cards = grid ? [...grid.querySelectorAll('.serb-card')] : [];
    const rectA = cards[0]?.getBoundingClientRect();
    const rectB = cards[1]?.getBoundingClientRect();
    const al = document.querySelector('#risultato-stampa .alert');
    const modalZ = parseInt(getComputedStyle(document.getElementById('modal-del')).zIndex || '0', 10);
    const gdprZ = parseInt(getComputedStyle(document.getElementById('gdpr-banner')).zIndex || '0', 10);
    const selBg = getComputedStyle(document.getElementById('acido-tipo')).backgroundImage || '';
    location.hash = '#attrezzatura';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    const hashSwitched = document.getElementById('tab-attrezzatura').classList.contains('active');
    showTab('guide');
    return {
      gridDisplay: grid ? getComputedStyle(grid).display : '',
      sideBySide: !!(rectA && rectB && rectB.left > rectA.left),
      alertDisplay: al ? getComputedStyle(al).display : '',
      zIndexOk: modalZ > gdprZ,
      selHasArrow: selBg.includes('data:image/svg+xml'),
      hashSwitched
    };
  });
  const ogBuf41 = fs.readFileSync(path.join(APPDIR, 'icons', 'og-card.png'));
  const ogWidth41 = ogBuf41.readUInt32BE(16);
  const ogHeight41 = ogBuf41.readUInt32BE(20);
  await page.setViewportSize({ width: 375, height: 812 });
  const mobileOverflow41 = await page.evaluate(() => {
    const overflows = [];
    for (const tid of ['guide', 'acqua', 'ricette', 'calcola', 'catalogo', 'attrezzatura', 'dati']) {
      showTab(tid);
      if (document.documentElement.scrollWidth > document.documentElement.clientWidth + 1) {
        overflows.push({ tid, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth });
      }
    }
    showTab('guide');
    return overflows;
  });
  await page.setViewportSize({ width: 1280, height: 860 });
  page.off('pageerror', onS41Err);
  check('S41.4: layout desktop (.serb-grid/.alert/z-index/select), og-card.png 1200×630, hash #attrezzatura, 0 overflow mobile e 0 pageerror',
    layout41.gridDisplay === 'grid' && layout41.sideBySide && layout41.alertDisplay === 'flex' &&
    layout41.zIndexOk && layout41.selHasArrow && layout41.hashSwitched &&
    ogWidth41 === 1200 && ogHeight41 === 630 && mobileOverflow41.length === 0 && s41PageErrors.length === 0,
    JSON.stringify({ layout41, ogWidth41, ogHeight41, mobileOverflow41, s41PageErrors }));

  // ────────────────────────────────────────────────
  console.log('\n═══ S42. Audit pre-rilascio (expandElementRefs, H₂SO₄, NaMoO₄, target micro, sicurezza/CSP, a11y, GDPR) ═══');
  await resetMotore();
    // 3. Sicurezza prototype-key & import velenoso & CSP meta
    const poisonFile = path.join(os.tmpdir(), 'fc-poison-s42.json');
    fs.writeFileSync(poisonFile, JSON.stringify({
      catalogo: [{ id: 'toString', nome: 'Poison', cat: 'macro', serb: 'A', el: { N: 10 }, ecC: 1 }],
      ricetteCustom: [],
      scorta: ['toString', 'CaN'],
    }));
    await page.setInputFiles('#ie-file-input', poisonFile);
    await page.waitForTimeout(350);
    try { fs.unlinkSync(poisonFile); } catch (_) {}
    const sec42 = await page.evaluate(() => {
      const safeChecks = !isSafeId('toString') && !isSafeId('constructor') && !isSafeId('__proto__') && isSafeId('custom_123');
      const noPoisonInCat = !catalogo.some(s => s.id === 'toString');
      const toastTxt = document.getElementById('ie-toast')?.innerText || '';
      calcola({ noScroll: true });
      const noNaN = !/NaN\s*mS\/cm/i.test(document.getElementById('calc-out')?.innerText || '');
      const cspMeta = document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.getAttribute('content') || '';
      eseguiReset();
      return { safeChecks, noPoisonInCat, poisonedDiscarded: /scartat|discarded/i.test(toastTxt), noNaN, hasCsp: /object-src\s+'none'/.test(cspMeta) };
    });

    // 4. Keyboard A11y (.pianta-btn, .fase-btn, #ch-sali-calc, .ii) & inert banners/PWA + autofocus Cancel
    const rest42 = await page.evaluate(() => {
      const out = {};
      // 1. Regressioni expandElementRefs
      out.exp = {
        tankAB: expandElementRefs('Serb. A e B') === 'Serb. A e B',
        borN: /boro|boron/i.test(expandElementRefs('apporto di B e N')) && /azoto|nitrogen/i.test(expandElementRefs('apporto di B e N')),
        saliB: expandElementRefs('altri sali B') === 'altri sali B',
        tankBSalts: expandElementRefs('other Tank B salts') === 'other Tank B salts',
        poliSiIt: expandElementRefs('Polimeri Si') === 'Polimeri Si',
        poliSiEn: expandElementRefs('Si polymers') === 'Si polymers',
        mixFormula: expandElementRefs('Mix Chelati EDTA (Fe+Mn+Zn+Cu+B+Mo)') === 'Mix Chelati EDTA (Fe+Mn+Zn+Cu+B+Mo)',
      };

      // 2. H2SO4 in SALI_DEFAULT + NaMoO4 Na + target micro scoperto
      const h2so4 = getSale('H2SO4');
      const namoo4 = getSale('NaMoO4');
      const incK2Si = coppiaIncompatibile(getSale('K2SiO3'), h2so4);
      const incKoh = coppiaIncompatibile(getSale('KOH'), h2so4);
      const aqHard = { ec: 0.7, ph: 7.8, temp: 20, ca: 180, mg: 45, k: 8, na: 60, so4: 90, cl: 80, hco3: 320, no3: 15, fe: 0.2, acido: 'H2SO4' };
      const h2so4Cost = calcolaCostoAcidoPerMille(aqHard, 5.8);

      ['MixCh','MixNoFe','CuSO4','CuEDTA'].forEach(id => scorta.delete(id));
      saveScorta();
      resetStatoCalc({ targets: { N: 150, P: 40, K: 200, Ca: 150, Mg: 40, Cu: 0.05 }, pianta: 'Test S42', fase: 'Target' });
      calcola({ noScroll: true });
      const saliBodyVis = document.getElementById('sali-prep-body')?.style.display !== 'none';
      const hasMicroScopBanner = !!document.querySelector('#calc-out [data-micro-scop="1"]');
      const secScop = verificaSicurezza(calcRighe, 100, getAcqua(), 5.8);
      const auditMicroScop = secScop.audit.some(a => /Copertura micronutrienti|Micronutrient coverage/i.test(a.check) && a.esito === 'AVVISO');
      ['MixCh','MixNoFe','CuSO4','CuEDTA'].forEach(id => scorta.add(id));
      saveScorta();
      out.chem = {
        h2so4Ok: !!(h2so4 && h2so4.cat === 'ph' && h2so4.isLiquid && h2so4.el?.S === 12.4 && ecCoeffSale('H2SO4') === 1.85 && h2so4Cost > 0),
        incompatOk: !!(incK2Si.incompat && incKoh.incompat),
        namoo4NaOk: !!(namoo4 && namoo4.el?.Na === 19),
        saliBodyVis, hasMicroScopBanner, auditMicroScop,
      };

      // 4. Keyboard A11y (.pianta-btn, .fase-btn, #ch-sali-calc, .ii) & inert banners/PWA + autofocus Cancel
      showTab('ricette');
      const pBtn = document.querySelector('.pianta-btn[data-id="pomodoro"]');
      pBtn.focus();
      pBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const fBtns = [...document.querySelectorAll('.fase-btn')];
      const faseBtnOk = fBtns.length > 0 && fBtns[0].tagName === 'BUTTON' && fBtns[0].getAttribute('type') === 'button' && fBtns[0].getAttribute('aria-pressed') === 'true';
      const chSali = document.getElementById('ch-sali-calc');
      const expBefore = chSali.getAttribute('aria-expanded');
      chSali.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const expAfter = chSali.getAttribute('aria-expanded');
      chSali.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      const iiBtns = [...document.querySelectorAll('.ii')];
      const iiOk = iiBtns.length >= 4 && iiBtns.every(el => el.tabIndex === 0 && el.getAttribute('role') === 'button');
      window._pendingDelete = { tipo: 'ricetta', ri: 0 };
      openModal('modal-del');
      const inertOnModal = !!(document.getElementById('gdpr-banner')?.inert && document.getElementById('pwa-install')?.inert);
      const focusCancel = document.activeElement?.getAttribute('data-i18n') === 'btn.annulla';
      closeModal('modal-del');
      out.a11y = {
        piantaKb: pBtn.getAttribute('role') === 'button' && pBtn.tabIndex === 0 && pBtn.getAttribute('aria-pressed') === 'true',
        faseBtnOk,
        saliToggleAria: expBefore !== expAfter,
        iiOk,
        inertOnModal,
        focusCancel,
      };

      // 5. GDPR parity, button type="button", Terms no-P.IVA/no-sales
      const rejBg = getComputedStyle(document.querySelector('.gdpr-btn-reject')).backgroundColor;
      const accBg = getComputedStyle(document.querySelector('.gdpr-btn-accept')).backgroundColor;
      const noUntypedBtns = document.querySelectorAll('button:not([type])').length === 0;
      setLang('it');
      openTermsDialog();
      const termsIt = document.getElementById('dlg-terms-content')?.innerText || '';
      document.getElementById('dlg-terms')?.close();
      setLang('en');
      openTermsDialog();
      const termsEn = document.getElementById('dlg-terms-content')?.innerText || '';
      document.getElementById('dlg-terms')?.close();
      setLang('it');
      out.legal = {
        gdprParity: rejBg === accBg && rejBg !== 'rgb(255, 255, 255)',
        noUntypedBtns,
        termsVatIt: /Partita IVA/i.test(termsIt) && /alcuna vendita diretta/i.test(termsIt),
        termsVatEn: /VAT number/i.test(termsEn) && /no direct sale/i.test(termsEn),
        lastUpdatedOk: PRIVACY_CONFIG.lastUpdated === '11/12/2026',
      };
      return out;
    });
    const s42 = { ...rest42, sec: sec42 };

  check('S42.1: expandElementRefs evita falsi positivi (sali B, Polimeri Si, EDTA Fe+Mn...) mantenendo Serb. A e B / B e N',
    Object.values(s42.exp).every(Boolean), JSON.stringify(s42.exp));
  check('S42.2: H₂SO₄ in SALI_DEFAULT (costo e incompatibilità), NaMoO₄ Na=19%, alert & sblocco tabella micro target scoperto',
    Object.values(s42.chem).every(Boolean), JSON.stringify(s42.chem));
  check('S42.3: isSafeId blocca prototype keys, import velenoso scartato senza NaN EC e meta CSP attivo',
    Object.values(s42.sec).every(Boolean), JSON.stringify(s42.sec));
  check('S42.4: tastiera su .pianta-btn/.fase-btn/#ch-sali-calc/.ii, inert su banner/PWA e autofocus su Annulla modale',
    Object.values(s42.a11y).every(Boolean), JSON.stringify(s42.a11y));
  check('S42.5: parità GDPR reject/accept, zero <button> senza type, Termini no-P.IVA/no-vendite e lastUpdated 11/12/2026',
    Object.values(s42.legal).every(Boolean), JSON.stringify(s42.legal));

  // ────────────────────────────────────────────────
  console.log('\n═══ S43. UX Guidata, 36 Sali, Ossidi, Chimica Avanzata, Grafici/QR/Pesata & GDPR DPF ═══');
  await resetMotore();
  const s43 = await page.evaluate(() => {
    const out = {};

    // 1. Flusso guidato: Guida → Ricette → Calcola → Pesata → Lotti → Repeat
    showTab('guide');
    selectWaterFromGuide('media');
    const tabAfterGuideWater = document.querySelector('.panel.active')?.id;
    const flowBarVisRic = !document.getElementById('guided-flow-bar')?.hidden;
    const pillTxt = document.getElementById('acqua-live-pill')?.textContent || '';
    document.querySelector('.pianta-btn[data-id="pomodoro"]').click();
    caricaRicettaCorrente();
    const tabAfterRicetta = document.querySelector('.panel.active')?.id;
    const hasSnap = !!(window._lastCalcSnapshot && Array.isArray(window._lastCalcSnapshot.serbatoi) && window._lastCalcSnapshot.serbatoi.length >= 2);
    const hasRepeatStorage = !!safeParse('fc_last_calc', null)?.hash;
    openPesataModal();
    const pesataOpen = document.getElementById('modal-pesata')?.classList.contains('open');
    const pesataRows = document.querySelectorAll('#pesata-body .pesata-row').length;
    if (pesataRows > 0) togglePesataRow(0, true);
    const progTxt = document.getElementById('pesata-prog-txt')?.textContent || '';
    salvaLottoDaPesata();
    const lottiArr = loadLotti();
    const csvTxt = esportaLottiCSV();
    showTab('guide');
    const repeatBtnVis = !document.getElementById('guide-repeat-last')?.hidden && !!document.querySelector('#guide-repeat-last .gw-repeat-btn');
    repeatLastCalc();
    const tabAfterRepeat = document.querySelector('.panel.active')?.id;
    svuotaLotti();
    out.ux = {
      routedToRicette: tabAfterGuideWater === 'tab-ricette',
      flowBarVisRic,
      pillUpdated: /60/.test(pillTxt) && /160/.test(pillTxt),
      routedToCalcola: tabAfterRicetta === 'tab-calcola',
      hasSnap,
      hasRepeatStorage,
      pesataOpen,
      pesataRowsOk: pesataRows >= 4 && /^1\s*\//.test(progTxt),
      lottiSaved: lottiArr.length >= 1 && /Pomodoro|Tomato/i.test(lottiArr[0].nome || ''),
      csvOk: /^"DateISO","Recipe","Tanks","EC_mScm","pH","Cost_EUR"/.test(csvTxt),
      repeatBtnVis,
      repeatRestoresCalcola: tabAfterRepeat === 'tab-calcola',
    };

    // 2. Catalogo 36 sali, Calcinit, MixNoFe+FeEDDHA, CuSO4, 9 acidi, KHCO3, Reg/CLP badges (zero <svg>)
    const defCount = SALI_DEFAULT.length;
    const acidOpts = document.querySelectorAll('#acido-tipo option').length;
    toggleCalcinitPreference(true);
    const solCalcinit = solverTarget({ N: 150, P: 40, K: 200, Ca: 150, Mg: 40 }, 100, 100, 100, null, 6.0);
    toggleCalcinitPreference(false);
    const solStdCa = solverTarget({ N: 150, P: 40, K: 200, Ca: 150, Mg: 40 }, 100, 100, 100, null, 6.0);
    const hiPhMic = risolviMicro({ Fe: 2, Mn: 0.5, Zn: 0.1, B: 0.3, Cu: 0.05, Mo: 0.05 }, { phFinale: 7.6, caMgL: 120 });
    ['MixCh', 'MixNoFe'].forEach(id => scorta.delete(id));
    const singleCuMic = risolviMicro({ Fe: 1, Cu: 0.05 }, { phFinale: 6.0, caMgL: 100 });
    ['MixCh', 'MixNoFe'].forEach(id => scorta.add(id));
    const aqHardAcid = { ec: 0.5, ph: 7.8, temp: 20, ca: 80, mg: 15, k: 0, na: 10, so4: 20, cl: 15, hco3: 180, no3: 0, fe: 0 };
    const ac53 = acidoPrescritto({ ...aqHardAcid, acido: 'HNO3_53' }, 5.8);
    const ac60 = acidoPrescritto({ ...aqHardAcid, acido: 'HNO3_60' }, 5.8);
    const ac85 = acidoPrescritto({ ...aqHardAcid, acido: 'H3PO4_85' }, 5.8);
    const ac50 = acidoPrescritto({ ...aqHardAcid, acido: 'H2SO4_50' }, 5.8);
    presetAcqua('osmosi');
    document.querySelector('.pianta-btn[data-id="pomodoro"]').click();
    caricaRicettaCorrente();
    const khPromptVis = !!document.getElementById('khco3-prompt');
    aggiungiTamponeKHCO3(50);
    const hasKhco3Row = calcRighe.some(r => r.id === 'KHCO3' && r.dose >= 50);
    showTab('catalogo');
    const regBadges = document.querySelectorAll('#catalogo-list .reg-badge').length;
    const clpBadges = document.querySelectorAll('#catalogo-list .clp-badge').length;
    const catSvgCount = document.querySelectorAll('#catalogo-list svg').length;
    out.cat36 = {
      defCountOk: defCount === 36,
      acidOptsOk: acidOpts === 9,
      calcinitSwitched: solCalcinit.some(r => r.id === 'CaNAgr') && !solCalcinit.some(r => r.id === 'CaN') && solStdCa.some(r => r.id === 'CaN'),
      mixNoFeHighPh: hiPhMic.righe.some(r => r.id === 'MixNoFe') && hiPhMic.righe.some(r => r.id === 'FeEDDHA'),
      singleCuOk: singleCuMic.righe.some(r => r.id === 'CuSO4' || r.id === 'CuEDTA'),
      acidsOk: !!(ac53?.volSelected > 0 && ac60?.volSelected > 0 && ac60.volSelected < ac53.volSelected && ac85?.volSelected > 0 && ac50?.volSelected > 0),
      khco3RoOk: khPromptVis && hasKhco3Row,
      badgesOk: regBadges >= 3 && clpBadges >= 3 && catSvgCount === 0,
    };

    // 3. Ossidi converter, Displacement 0.55 L/kg, Acido in Serb. A pH < 2.5, Diluizione asimmetrica, Substrato/Clima & Boro
    openNuovoIngrediente();
    document.getElementById('ing-nome').value = 'NPK Ossido Test';
    document.getElementById('ing-oxide-mode').checked = true;
    toggleIngOxideMode(true);
    document.getElementById('ing-P').value = 52;
    document.getElementById('ing-K').value = 34;
    updateIngOxidePreview();
    const oxPrevTxt = document.getElementById('ing-oxide-preview')?.innerText || '';
    salvaIngrediente();
    const oxSalt = catalogo.find(s => s.nome === 'NPK Ossido Test');
    const oxConvertedOk = !!(oxSalt && Math.abs(oxSalt.el.P - 22.69) < 0.05 && Math.abs(oxSalt.el.K - 28.22) < 0.05);
    if (oxSalt) { catalogo = catalogo.filter(s => s.id !== oxSalt.id); scorta.delete(oxSalt.id); saveCatalogo(); saveScorta(); }

    presetAcqua('media');
    showTab('calcola');
    document.querySelector('.pianta-btn[data-id="pomodoro"]').click();
    caricaRicettaCorrente();
    const procTxt = document.getElementById('calc-out')?.innerText || '';
    const volDispPresent = /0\.55\s*L\/kg/.test(procTxt);
    // Asymmetric dilution 1:100 vs 1:200 B
    const parseTotGrams = txt => { const m = (txt||'').match(/([\d.]+)\s*(kg|g)/i); if(!m) return 0; return m[2].toLowerCase()==='kg' ? parseFloat(m[1])*1000 : parseFloat(m[1]); };
    const gramB100 = document.querySelector('#calc-out .serb-card.b .sale-row.tot-row')?.innerText || '';
    const numB100 = parseTotGrams(gramB100);
    document.getElementById('chk-dil-asim').checked = true;
    document.getElementById('dilB').value = 200;
    toggleDilAsim();
    const gramB200 = document.querySelector('#calc-out .serb-card.b .sale-row.tot-row')?.innerText || '';
    const numB200 = parseTotGrams(gramB200);
    document.getElementById('chk-dil-asim').checked = false;
    toggleDilAsim();

    // Acid in Serb A warning (pH < 2.5 chelate check)
    document.getElementById('acido-modo').value = 'serbA';
    document.getElementById('acido-tipo').value = 'HNO3_60';
    document.getElementById('aq-hco3').value = 320;
    const secSerbA = verificaSicurezza([{ id: 'FeEDTA', dose: 15, serb: 'A' }, { id: 'KNO3', dose: 400, serb: 'A' }], 100, getAcqua(), 5.8);
    document.getElementById('acido-modo').value = 'cisterna';
    document.getElementById('acido-tipo').value = 'auto';

    // Substrate/climate & water Boron
    document.getElementById('substrato-tipo').value = 'rockwool';
    document.getElementById('clima-stagione').value = 'estate';
    const agroEstate = getAgroConfig();
    document.getElementById('aq-b').value = 0.8;
    const secBoron = verificaSicurezza([{ id: 'KNO3', dose: 300, serb: 'A' }], 100, getAcqua(), 5.8);
    document.getElementById('substrato-tipo').value = 'coco';
    document.getElementById('clima-stagione').value = 'standard';
    presetAcqua('media');
    out.chemAdv = {
      oxConvertedOk: oxConvertedOk && /22\.69%/.test(oxPrevTxt),
      volDispPresent,
      asymDilDoublesB: numB100 > 0 && Math.abs(numB200 / numB100 - 2.0) < 0.05,
      chelSerbAWarn: secSerbA.audit.some(a => /chel|EDTA|pH < 2\.5/i.test(a.check + ' ' + a.dettaglio) && a.esito === 'AVVISO'),
      agroEstateOk: agroEstate.ecScale === 0.85 && agroEstate.nh4Max === 0.05 && agroEstate.naMax === 70,
      boronWarnOk: secBoron.avvisi.some(a => /Boro|Boron/i.test(a.titolo + ' ' + a.dettaglio)),
    };

    // 4. SVG Charts, Drainage, QR SVG + #r=, White-Label Print + Reg 1148, Backup v2, & DPF/AGCM Legal
    document.querySelector('.pianta-btn[data-id="pomodoro"]').click();
    caricaRicettaCorrente();
    const chartSvgs = document.querySelectorAll('#info-tecniche #card-grafici-svg svg').length;
    const infoClosed = document.getElementById('info-tecniche')?.style.display === 'none';

    const drWrap = document.getElementById('drenaggio-wrap');
    if (drWrap) drWrap.open = true;
    document.getElementById('dr-vol-in').value = 100;
    document.getElementById('dr-vol-out').value = 10;
    document.getElementById('dr-ec-in').value = 2.0;
    document.getElementById('dr-ec-out').value = 3.2;
    document.getElementById('dr-ph-out').value = 6.8;
    calcolaDrenaggio();
    const drTxt = document.getElementById('dr-out')?.textContent || '';
    if (drWrap) drWrap.open = false;
    const drainOk = /10\.0%/.test(drTxt) && /\+1\.20/.test(drTxt);

    const qrSample = renderQrSvg('https://gaetanodevito93-bot.github.io/FertiQuota/#r=test', 74);
    const qrOk = /^<svg[\s\S]*viewBox=[\s\S]*<path[\s\S]*<\/svg>$/.test(qrSample);
    const shareCode = encodeRecipeShareHash();
    calcRighe = [];
    const hashApplied = applyRecipeHashPayload(shareCode);
    const hashRoundTripOk = hashApplied && calcRighe.length >= 3;

    // White-Label print + Reg 1148 capture via lanciaStampa monkey-patch
    document.getElementById('studio-nome').value = 'Studio Agronomico Test S43';
    document.getElementById('studio-agronomo').value = 'Dott. Test';
    salvaStudioConfig();
    let capturedPrint = '';
    const origLancia = window.lanciaStampa;
    window.lanciaStampa = h => { capturedPrint = h; };
    stampaMiscelaDaRisultato();
    window.lanciaStampa = origLancia;
    resetStudioConfig();
    const idxColorA = capturedPrint.indexOf('#2471a3');
    const idxColorB = capturedPrint.indexOf('#1e8449');
    const printOk = /Studio Agronomico Test S43/.test(capturedPrint)
      && /2019\/1148/.test(capturedPrint)
      && /<svg[\s\S]*QR Code FertiQuota/i.test(capturedPrint)
      && idxColorA > 0 && idxColorB > idxColorA
      && !/amazon\.|tag=/i.test(capturedPrint);

    // Legal DPF & AGCM
    openPrivacyDialog();
    const privIt = document.getElementById('dlg-privacy-content')?.innerHTML || '';
    const rowCount = document.querySelectorAll('#dlg-privacy-content tbody tr').length;
    document.getElementById('dlg-privacy')?.close();
    showTab('attrezzatura');
    const attrBuyHasAd = /#ad/i.test(document.getElementById('attrezzatura-grid')?.innerHTML || '');

    out.misc = {
      chartsOk: chartSvgs === 3 && infoClosed,
      drainOk,
      qrOk,
      hashRoundTripOk,
      printOk,
      dpfOk: /Art\. 45 GDPR/i.test(privIt) && /docs\.github\.com/.test(privIt) && rowCount === 4,
      attrAdOk: attrBuyHasAd,
    };
    return out;
  });

  // Verify schema v2 JSON export via download event
  await page.evaluate(() => showTab('dati'));
  const dlPromise = page.waitForEvent('download');
  await page.click('button[onclick="esportaDati()"]');
  const dl = await dlPromise;
  const dlPath = await dl.path();
  const dlJson = JSON.parse(fs.readFileSync(dlPath, 'utf8'));
  const backupV2Ok = dlJson.schemaVersion === 2
    && dlJson._meta?.version === '2.0'
    && Array.isArray(dlJson.lotti)
    && typeof dlJson.studio === 'object'
    && 'acidoModo' in dlJson
    && 'useCalcinit' in dlJson
    && !('fc_gdpr_consent' in dlJson);

  check('S43.1: flusso guidato Guida → Ricette → Calcola → Pesata → Registro Lotti CSV → Riprendi ultima ricetta',
    Object.values(s43.ux).every(Boolean), JSON.stringify(s43.ux));
  check('S43.2: 36 sali, toggle Calcinit, MixNoFe+FeEDDHA a pH alto, CuSO₄, 9 acidi, tampone KHCO₃, badge Reg/CLP (0 SVG in catalogo)',
    Object.values(s43.cat36).every(Boolean), JSON.stringify(s43.cat36));
  check('S43.3: convertitore ossidi, displacement 0.55 L/kg, diluizione asimmetrica, acido in Serb. A, substrato/clima & alert Boro',
    Object.values(s43.chemAdv).every(Boolean), JSON.stringify(s43.chemAdv));
  check('S43.4: 3 grafici SVG in info tecniche, drenaggio, QR SVG + #r= round-trip, stampa White-Label + Reg. 2019/1148, Backup v2 & GDPR Art. 45 + #ad',
    Object.values(s43.misc).every(Boolean) && backupV2Ok, JSON.stringify({ ...s43.misc, backupV2Ok }));

  // ────────────────────────────────────────────────
  console.log('\n═══ S44. Audit pre-consegna: 10 opzioni acido + Mix Pesata, idempotenza #r=/QR, stampa pH/concentrati, Calcinit/VPD grammi, lotti, scorta acido, timer/UI/WCAG ═══');
  {
    const s44ConsoleErrs = [];
    const onConsoleErr = m => { if (m.type() === 'error') s44ConsoleErrs.push(m.text()); };
    page.on('console', onConsoleErr);

    // S44.1 — Tutte le 10 opzioni acido su acqua dura senza ReferenceError né fallback d'errore
    const acidModesRes = await page.evaluate(() => {
      const modes = ['auto', 'none', 'HNO3', 'HNO3_53', 'HNO3_60', 'H3PO4', 'H3PO4_85', 'H2SO4', 'H2SO4_50', 'mix'];
      const crashes = [];
      for (const m of modes) {
        eseguiReset();
        presetAcqua('dura');
        selPianta('pomodoro', 'builtin');
        selFase(1);
        caricaRicettaCorrente();
        const sel = document.getElementById('acido-tipo');
        sel.value = m;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        const txt = document.getElementById('calc-out').innerText;
        const hasErr = /Verifica chimica precisa non disponibile/i.test(txt);
        const hasPhCard = m === 'none' ? true : /Correzione pH \/ Bicarbonati/i.test(txt);
        if (hasErr || !hasPhCard) crashes.push({ mode: m, hasErr, hasPhCard });
      }
      eseguiReset();
      return crashes;
    });
    check('S44.1: tutte le 10 opzioni acido (incluso Mix H3PO4+HNO3) renderizzano la scheda pH senza ReferenceError',
      acidModesRes.length === 0 && s44ConsoleErrs.length === 0,
      JSON.stringify({ acidModesRes, s44ConsoleErrs }));
    page.off('console', onConsoleErr);

    // S44.2 — Pesata Guidata (_lastCalcSnapshot.acidLine) in modalità Mix riporta entrambi gli acidi
    const mixSnap = await page.evaluate(() => {
      eseguiReset();
      presetAcqua('dura');
      selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
      const sel = document.getElementById('acido-tipo');
      sel.value = 'mix';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const acidLine = window._lastCalcSnapshot?.acidLine;
      eseguiReset();
      return acidLine;
    });
    check('S44.2: _lastCalcSnapshot.acidLine in modalità Mix riporta sia H3PO4 sia HNO3',
      !!(mixSnap && /H₃PO₄|H3PO4/.test(mixSnap.doseTxt || '') && /HNO₃|HNO3/.test(mixSnap.doseTxt || '')),
      JSON.stringify(mixSnap));

    // S44.3 — Idempotenza round-trip #r= / QR / repeatLastCalc() su acqua minerale
    const shareIdem = await page.evaluate(() => {
      eseguiReset();
      presetAcqua('media');
      selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
      const ec1 = window._lastCalcSnapshot.ecFin;
      const caN1 = window._lastCalcSnapshot.righe.find(r => r.id === 'CaN')?.dose || 0;
      repeatLastCalc();
      const ec2 = window._lastCalcSnapshot.ecFin;
      const caN2 = window._lastCalcSnapshot.righe.find(r => r.id === 'CaN')?.dose || 0;
      eseguiReset();
      return { ec1, ec2, caN1, caN2 };
    });
    check('S44.3: round-trip #r= / Riprendi ultima ricetta idempotente su acqua media (no doppia sottrazione)',
      Math.abs(shareIdem.ec1 - shareIdem.ec2) < 0.02 && Math.abs(shareIdem.caN1 - shareIdem.caN2) < 2,
      JSON.stringify(shareIdem));

    // S44.4 — Toggle #chk-calcinit-agri attivo anche sulle 35 ricette predefinite (modo grammi)
    const calcinitBuiltin = await page.evaluate(() => {
      eseguiReset();
      presetAcqua('media');
      selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
      document.getElementById('chk-calcinit-agri').checked = true;
      toggleCalcinitPreference(true);
      const ids = window._lastCalcSnapshot.righe.map(r => r.id);
      eseguiReset();
      return ids;
    });
    check('S44.4: toggle Calcinit (#chk-calcinit-agri) sostituisce CaN con CaNAgr sulle ricette predefinite',
      calcinitBuiltin.includes('CaNAgr') && !calcinitBuiltin.includes('CaN'),
      JSON.stringify(calcinitBuiltin));

    // S44.5 — Clima / VPD scala EC anche sulle ricette predefinite (modo grammi)
    const climaBuiltin = await page.evaluate(() => {
      eseguiReset();
      presetAcqua('media');
      selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
      const ecStd = window._lastCalcSnapshot.ecFin;
      document.getElementById('clima-stagione').value = 'inverno';
      onAgroOptionChange();
      const ecInv = window._lastCalcSnapshot.ecFin;
      document.getElementById('clima-stagione').value = 'estate';
      onAgroOptionChange();
      const ecEst = window._lastCalcSnapshot.ecFin;
      eseguiReset();
      return { ecStd, ecInv, ecEst };
    });
    check('S44.5: Clima/VPD scala EC in Inverno (+20%) ed Estate (-15%) sulle ricette predefinite',
      climaBuiltin.ecInv > climaBuiltin.ecStd * 1.10 && climaBuiltin.ecEst < climaBuiltin.ecStd * 0.92,
      JSON.stringify(climaBuiltin));

    // S44.6 — Stampa A4 include la sezione .acid e rispetta le gradazioni concentrate (es. HNO3 60%)
    const printAcid60 = await page.evaluate(() => {
      eseguiReset();
      presetAcqua('dura');
      selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
      const sel = document.getElementById('acido-tipo');
      sel.value = 'HNO3_60';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      let printHtml = '';
      const origLancia = window.lanciaStampa;
      window.lanciaStampa = h => { printHtml = h; };
      stampaMiscela();
      window.lanciaStampa = origLancia;
      const tmp = document.createElement('div');
      tmp.innerHTML = printHtml;
      const txt = tmp.querySelector('.acid')?.innerText.replace(/\s+/g, ' ').trim() || '';
      eseguiReset();
      return txt;
    });
    check('S44.6: stampa A4 include box Correzione pH con HNO3 60% senza marcare HNO3 38% come scelto',
      /60%/.test(printAcid60) && !/HNO₃ 38%\s+[\d.]+\s+mL per \d+ L · scelto/.test(printAcid60),
      printAcid60.slice(0, 160));

    // S44.7 — Round-trip export/import JSON v2 preserva clima inverno/estate nei lotti
    const lottiClimaRt = await page.evaluate(async () => {
      eseguiReset();
      document.getElementById('clima-stagione').value = 'inverno';
      selPianta('pomodoro', 'builtin'); selFase(1); caricaRicettaCorrente();
      salvaLottoDaPesata();
      document.getElementById('clima-stagione').value = 'estate';
      calcola({ noScroll: true });
      salvaLottoDaPesata();
      let exported = '';
      const origBlob = window.Blob;
      window.Blob = function(parts, opts) { exported = String(parts[0] || ''); return new origBlob(parts, opts); };
      const origClick = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function() {};
      esportaDati();
      HTMLAnchorElement.prototype.click = origClick;
      window.Blob = origBlob;
      eseguiReset();
      const f = new File([exported], 'backup.json', { type: 'application/json' });
      importaDati({ files: [f], value: '' });
      await new Promise(r => setTimeout(r, 100));
      const res = loadLotti().map(l => l.clima);
      eseguiReset();
      return res;
    });
    check('S44.7: importaDati preserva clima "inverno" ed "estate" nello storico lotti',
      lottiClimaRt.includes('inverno') && lottiClimaRt.includes('estate'),
      JSON.stringify(lottiClimaRt));

    // S44.8 — Coerenza valori EC/Ca tra card acqua in Guide e presetAcqua()
    const gwDiffs = await page.evaluate(() => {
      const diffs = [];
      document.querySelectorAll('#guide-water-quickstart .gw-card[data-preset]').forEach(btn => {
        const p = btn.dataset.preset;
        const ecCard = parseFloat(((btn.querySelector('.gw-card-meta')?.textContent || '').match(/EC\s+([\d.]+)/) || [])[1]);
        const caCard = parseFloat(((TRANSLATIONS.it[`gw.${p}.desc`] || '').match(/Ca\s+([\d.]+)/) || [])[1]);
        presetAcqua(p);
        const aq = collectAcqua();
        if (Math.abs(ecCard - aq.ec) > 0.005 || Math.abs(caCard - aq.ca) > 0.5) diffs.push({ p, ecCard, ec: aq.ec, caCard, ca: aq.ca });
      });
      presetAcqua('media');
      return diffs;
    });
    check('S44.8: le 5 card acqua rapida in Guide coincidono con i valori caricati da presetAcqua()',
      gwDiffs.length === 0, JSON.stringify(gwDiffs));

    // S44.9 — scegliAcido rispetta la scorta di magazzino
    const autoAcidStock = await page.evaluate(() => {
      eseguiReset();
      scorta.delete('HNO3'); saveScorta();
      presetAcqua('dura');
      const c = scegliAcido(getAcqua(), 5.8, { righe: [{ id: 'CaN', dose: 800 }, { id: 'KNO3', dose: 500 }, { id: 'KH2PO4', dose: 170 }] });
      scorta.add('HNO3'); saveScorta();
      eseguiReset();
      return c?.tipo;
    });
    check('S44.9: scegliAcido evita HNO3 38% quando è segnato non disponibile in scorta',
      autoAcidStock !== 'HNO3', String(autoAcidStock));

    // S44.10 & S44.11 — Pulizia timer Pesata Guidata alla chiusura modale, assenza refuso .btn-sc e 100% solidi in SOLUBILITA_G_L
    const uiCleanup = await page.evaluate(() => {
      eseguiReset();
      selPianta('pomodoro', 'builtin'); selFase(1);
      const badBtnSc = document.querySelectorAll('.btn-sc').length;
      const missingSol = SALI_DEFAULT.filter(s => !s.isLiquid && !Object.hasOwn(SOLUBILITA_G_L, s.id)).map(s => s.id);
      const fileInpAria = !!document.getElementById('ie-file-input')?.getAttribute('aria-label');
      caricaRicettaCorrente();
      openPesataModal();
      togglePesataTimer();
      closeModal('modal-pesata');
      const timerLeaked = _pesataIntv !== null;
      if (_pesataIntv) resetPesataTimer();
      eseguiReset();
      return { badBtnSc, timerLeaked, missingSol, fileInpAria };
    });
    check('S44.10: closeModal("modal-pesata") ferma il setInterval del cronometro', !uiCleanup.timerLeaked);
    check('S44.11: nessun refuso .btn-sc, aria-label su #ie-file-input e 100% sali solidi coperti in SOLUBILITA_G_L',
      uiCleanup.badBtnSc === 0 && uiCleanup.fileInpAria && uiCleanup.missingSol.length === 0,
      JSON.stringify(uiCleanup));

    // S44.12 & S44.13 — Invarianti chimici: bilancio protonico serbatoi e conservazione massa speciateFull
    const chemInv = await page.evaluate(() => {
      const ph = {
        kh2po4: stimaPhSerbatoio([{ id: 'KH2PO4', dose: 1000 }], 1, 20),
        khco3: stimaPhSerbatoio([{ id: 'KHCO3', dose: 1000 }], 1, 20),
        k2sio3: stimaPhSerbatoio([{ id: 'K2SiO3', dose: 1000 }], 1, 20),
        koh: stimaPhSerbatoio([{ id: 'KOH', dose: 1000 }], 1, 20),
      };
      const s = { Ca: 18000, Mg: 5000, K: 32000, NH4: 1500, Na: 400, NO3: 22000, Cl: 600, S: 11000, P: 4500, HCO3meq: 0.5 };
      const sp = speciateFull(s, 4.8, 28);
      const f = sp.free, p = sp.pairs;
      const totCa = (f.Ca + p.CaSO4 + p.CaHCO3 + p.CaCO3 + p.CaH2PO4 + p.CaHPO4) * 1000 * MM.Ca;
      const relErrCa = Math.abs(totCa - s.Ca) / s.Ca;
      return { ph, model: sp.model, relErrCa };
    });
    check('S44.12: stimaPhSerbatoio accurato su KH2PO4 (~4.7), KHCO3 (~8.2), K2SiO3 (~11.6) e KOH (~12.0)',
      chemInv.ph.kh2po4 >= 4.3 && chemInv.ph.kh2po4 <= 5.0 &&
      chemInv.ph.khco3 >= 7.9 && chemInv.ph.khco3 <= 8.5 &&
      chemInv.ph.k2sio3 >= 11.1 && chemInv.ph.koh >= 11.8,
      JSON.stringify(chemInv.ph));
    check('S44.13: speciateFull conserva la massa stechiometrica in regime SIT (< 0.01%)',
      chemInv.model === 'SIT' && chemInv.relErrCa < 1e-4,
      JSON.stringify(chemInv));

    // S44.14 & S44.15 — Integrità referral Amazon su sali custom e asset offline sw.js
    const amzCustom = await page.evaluate(() => {
      eseguiReset();
      catalogo.push({ id: 'CustSaleS44', nome: 'Sale Test S44', cat: 'macro', serb: 'A', prezzo: 2, ecC: 0.8, custom: true, el: { K: 30 } });
      saveCatalogo(); renderCatalogo(); renderAttrezzatura();
      const anchors = [...document.querySelectorAll('a[href*="amazon"]')];
      const bad = anchors.filter(a => {
        const u = new URL(a.href);
        const rel = (a.getAttribute('rel') || '').split(/\s+/);
        return !(u.hostname === 'www.amazon.it' && u.searchParams.get('tag') === DEFAULT_AMAZON_TAG &&
                 a.getAttribute('target') === '_blank' && rel.includes('sponsored') && rel.includes('nofollow') && rel.includes('noopener'));
      });
      eseguiReset();
      return { total: anchors.length, bad: bad.length };
    });
    check('S44.14: 100% link Amazon (inclusi sali custom) con tag referral, target="_blank" e rel="sponsored nofollow noopener"',
      amzCustom.total >= 55 && amzCustom.bad === 0, JSON.stringify(amzCustom));

    const swShell44 = fs.readFileSync(path.join(APPDIR, 'sw.js'), 'utf8');
    const swMatch44 = swShell44.match(/const APP_SHELL\s*=\s*\[([\s\S]*?)\];/);
    const swEntries44 = swMatch44 ? [...swMatch44[1].matchAll(/'([^']+)'/g)].map(x => x[1]).filter(x => x !== './') : [];
    const swMissing44 = swEntries44.filter(rel => !fs.existsSync(path.join(APPDIR, rel.replace(/^\.\//, ''))));
    const swSafeFallback44 = /Response\.error\(\)/.test(swShell44);
    check('S44.15: tutti gli asset APP_SHELL di sw.js esistono su disco con fallback offline Response.error()',
      swEntries44.length >= 10 && swMissing44.length === 0 && swSafeFallback44,
      JSON.stringify({ count: swEntries44.length, swMissing44, swSafeFallback44 }));
  }

  // ════════════════════════════════════════════════════════════
  // S45 — Bug residui post-audit: CSV lotti, micro acqua con Mix, FeSO4, H⁺/OH⁻, asset
  // ════════════════════════════════════════════════════════════
  console.log('\n═══ S45. Bug residui: CSV lotti (escape/injection), micro acqua con MixCh/MixNoFe, FeSO4, bilancio H⁺/OH⁻, og-card ═══');
  {
    const s45Errs = [];
    const onErr45 = m => { if (m.type() === 'error') s45Errs.push(m.text()); };
    page.on('console', onErr45);

    // S45.1 — CSV: virgolette con escape singolo e neutralizzazione formule
    const csv45 = await page.evaluate(() => {
      eseguiReset();
      saveLotti([
        { ts: '2026-12-01T10:00:00.000Z', nome: 'Pomodoro "Cherry"', vol: 'A 100 L', ec: 2, ph: 5.8, costo: 1.5 },
        { ts: '2026-12-02T10:00:00.000Z', nome: '=HYPERLINK("http://x")', vol: '+1', ec: 1.8, ph: 5.9, costo: 1 }
      ]);
      const csv = esportaLottiCSV();
      eseguiReset();
      return csv;
    });
    check('S45.1: CSV lotti con virgolette escapate una sola volta e celle formula neutralizzate (=, +)',
      csv45.includes('"Pomodoro ""Cherry"""') && !csv45.includes('""""Cherry') &&
      csv45.includes('"\'=HYPERLINK(""http://x"")"') && csv45.includes('"\'+1"'),
      csv45.slice(0, 400));

    // S45.2–S45.4 — correggiDosi: micro dell'acqua con mix multi-micro e FeSO4
    const micro45 = await page.evaluate(() => {
      eseguiReset();
      const mk = arr => arr.map(([id, dose]) => ({ id, dose, nome: salNome(getSale(id)), prezzo: 0 }));
      const righe = mk([['CaN', 530], ['KNO3', 240], ['KH2PO4', 132], ['MgNO3', 295], ['MixCh', 25]]);
      const aq = { ec: 0.3, ph: 7, ca: 20, mg: 5, k: 1, na: 10, cl: 10, so4: 10, hco3: 60, no3: 5, fe: 0, b: 0.8, mn: 0, zn: 0, cu: 0, acido: 'none' };
      const orig = profiloDaRighe(righe, null);
      const r1 = correggiDosi(righe, aq); const f1 = profiloDaRighe(r1.righe, aq, r1.acido);
      const mix1 = (r1.righe.find(r => r.id === 'MixCh') || {}).dose;
      // senza sali singoli in scorta: riduzione limitata (≥ 75% del target)
      ['FeEDTA','FeDTPA','FeEDDHA','MnEDTA','ZnEDTA','CuEDTA','NaMoO4','MnSO4','ZnSO4','CuSO4','FeSO4'].forEach(id => scorta.delete(id));
      const r2 = correggiDosi(righe, aq); const f2 = profiloDaRighe(r2.righe, aq, r2.acido);
      eseguiReset();
      // FeSO4 ridotto dal Fe dell'acqua
      const rFe = mk([['CaN', 530], ['KNO3', 240], ['KH2PO4', 132], ['MgNO3', 295], ['FeSO4', 10], ['H3BO3', 2]]);
      const r3 = correggiDosi(rFe, { ...aq, b: 0, fe: 1.0 });
      const fe3 = (r3.righe.find(r => r.id === 'FeSO4') || {}).dose;
      // acqua senza micro: il mix resta invariato
      const r4 = correggiDosi(righe, { ...aq, b: 0 });
      const mix4 = (r4.righe.find(r => r.id === 'MixCh') || {}).dose;
      const rel = (a, b) => Math.abs(a - b) / b;
      return {
        mix1, B1: f1.B, relFe1: rel(f1.Fe, orig.Fe), relMn1: rel(f1.Mn, orig.Mn), relZn1: rel(f1.Zn, orig.Zn), relMo1: rel(f1.Mo, orig.Mo),
        mix2: (r2.righe.find(r => r.id === 'MixCh') || {}).dose, B2: f2.B, Mn2: f2.Mn, Mn0: orig.Mn, Bno: 0.8 + orig.B,
        added2: r2.righe.filter(r => r._aggiunto && getSale(r.id).cat === 'micro').length,
        fe3, mix4
      };
    });
    check('S45.2: acqua con B 0.8 mg/L e MixCh → mix sostituito da sali singoli, B non raddoppiato e Fe/Mn/Zn/Mo entro ±10% del profilo',
      micro45.mix1 < 25 && micro45.B1 <= 0.85 && micro45.relFe1 < 0.1 && micro45.relMn1 < 0.1 && micro45.relZn1 < 0.1 && micro45.relMo1 < 0.15,
      JSON.stringify(micro45));
    check('S45.3: senza sali singoli in scorta il mix è ridotto solo fino al 75% del target degli altri micro (B ridotto, Mn ≥ 74%)',
      micro45.mix2 < 25 && micro45.added2 === 0 && micro45.B2 < micro45.Bno - 0.05 && micro45.Mn2 >= micro45.Mn0 * 0.74,
      JSON.stringify(micro45));
    check('S45.4: FeSO4 ridotto dal Fe dell\'acqua (10 → ~5 g/1000L) e MixCh invariato con acqua priva di micro',
      micro45.fe3 > 4 && micro45.fe3 < 6 && micro45.mix4 === 25,
      JSON.stringify({ fe3: micro45.fe3, mix4: micro45.mix4 }));

    // S45.5 — meqBalance include H⁺ e OH⁻
    const meq45 = await page.evaluate(() => {
      const s = { Ca: 0, Mg: 0, K: 0, NH4: 0, Na: 0, NO3: 0, SO4: 0, Cl: 0, P: 0, HCO3: 0 };
      try { const a = meqBalance(s, 3), b = meqBalance(s, 11); return { catAcid: a.cat, anBase: b.an }; } catch (e) { return { err: e.message }; }
    });
    check('S45.5: meqBalance conteggia H⁺ (pH 3 → ~1 meq/L cationi) e OH⁻ (pH 11 → ~1 meq/L anioni)',
      !meq45.err && Math.abs(meq45.catAcid - 1) < 0.05 && Math.abs(meq45.anBase - 1) < 0.05, JSON.stringify(meq45));

    // S45.6 — og-card compressa e coerenza versione SW nel README
    const og = fs.readFileSync(path.join(APPDIR, 'icons', 'og-card.png'));
    const ogW = og.readUInt32BE(16), ogH = og.readUInt32BE(20);
    const swVer = (fs.readFileSync(path.join(APPDIR, 'sw.js'), 'utf8').match(/CACHE_VERSION\s*=\s*'([^']+)'/) || [])[1];
    const readme45 = fs.readFileSync(path.join(APPDIR, 'README.md'), 'utf8');
    const manuale45 = fs.readFileSync(path.join(APPDIR, 'MANUALE_TECNICO.md'), 'utf8');
    check('S45.6: og-card.png 1200×630 < 250 KB e CACHE_VERSION di sw.js citata in README e MANUALE_TECNICO',
      ogW === 1200 && ogH === 630 && og.length < 250 * 1024 && !!swVer && readme45.includes('`' + swVer + '`') && manuale45.includes("'" + swVer + "'"),
      JSON.stringify({ ogW, ogH, kb: Math.round(og.length / 1024), swVer }));

    // S45.7 — calcola() con campi acqua vuoti (aq === null) applica comunque Calcinit e Clima/VPD
    const noWater45 = await page.evaluate(() => {
      eseguiReset();
      ['ec','ca','mg','k','na','so4','cl','hco3','no3','fe','b','mn','zn','cu'].forEach(k => {
        const el = document.getElementById('aq-' + k); if (el) el.value = '0';
      });
      const aqNull = getAcqua() === null;
      selPianta('pomodoro', 'builtin');
      selFase(1);
      caricaRicettaCorrente();
      const baseTxt = document.getElementById('calc-out').innerText;
      const chkCalc = document.getElementById('chk-use-calcinit');
      if (chkCalc) { chkCalc.checked = true; toggleCalcinitPreference(true); }
      const selClima = document.getElementById('clima-stagione');
      if (selClima) { selClima.value = 'inverno'; selClima.dispatchEvent(new Event('change', { bubbles: true })); }
      calcola({ noScroll: true });
      const agroTxt = document.getElementById('calc-out').innerText;
      if (chkCalc) { chkCalc.checked = false; toggleCalcinitPreference(false); }
      if (selClima) { selClima.value = 'standard'; selClima.dispatchEvent(new Event('change', { bubbles: true })); }
      eseguiReset();
      return {
        aqNull,
        hasCalcinit: /Calcinit|15\.5|Agricolo|Agricultural/i.test(agroTxt),
        hasAgroHdr: /opzioni agronomiche|agronomic options/i.test(agroTxt),
        changed: agroTxt !== baseTxt
      };
    });
    check('S45.7: calcola() con acqua vuota (aq === null) applica comunque Calcinit e Clima/VPD',
      noWater45.aqNull && noWater45.hasCalcinit && noWater45.hasAgroHdr && noWater45.changed,
      JSON.stringify(noWater45));

    page.off('console', onErr45);
    check('S45.8: nessun errore console durante S45', s45Errs.length === 0, JSON.stringify(s45Errs.slice(0, 5)));
  }

  console.log('\n═══ S46. Macchine a stati esplicite (window.FCState), invarianti & regressioni UX/DX/AX ═══');
  {
    const s46Errs = [];
    const onErr46 = msg => { if (msg.type() === 'error') s46Errs.push(msg.text()); };
    const onPageErr46 = err => s46Errs.push(String(err));
    page.on('console', onErr46);
    page.on('pageerror', onPageErr46);

    // S46.1 — Registry schema, DOM mirrors, fc:transition events, showTab invalid guard, invariants
    const s46_1 = await page.evaluate(() => {
      eseguiReset();
      const desc = window.FCState && FCState.describe();
      const snap = window.FCState && FCState.snapshot();
      const expectedAttrs = [
        'data-fc-splash', 'data-fc-tab', 'data-fc-flow', 'data-fc-water',
        'data-fc-calc', 'data-fc-tank-c', 'data-fc-acid', 'data-fc-recipes',
        'data-fc-catalog', 'data-fc-modal', 'data-fc-pesata', 'data-fc-gdpr'
      ];
      const allAttrsPresent = expectedAttrs.every(a => document.documentElement.hasAttribute(a));
      const events = [];
      const handler = e => events.push(e.detail);
      window.addEventListener('fc:transition', handler);
      showTab('acqua');
      const tabBeforeBad = document.documentElement.getAttribute('data-fc-tab');
      showTab('nonexistent-tab-xyz');
      const tabAfterBad = document.documentElement.getAttribute('data-fc-tab');
      const activePanelsAfterBad = document.querySelectorAll('.panel.active').length;
      showTab('calcola');
      window.removeEventListener('fc:transition', handler);
      const inv = FCState.assertInvariants();
      return {
        machineCount: Array.isArray(desc) ? desc.length : 0,
        snapKeys: snap ? Object.keys(snap.states).length : 0,
        allAttrsPresent,
        eventCount: events.length,
        hasRouterEvent: events.some(e => e.machine === 'router' && e.event === 'navigate' && e.to === 'calcola'),
        badGuardOk: tabBeforeBad === 'acqua' && tabAfterBad === 'acqua' && activePanelsAfterBad === 1,
        inv
      };
    });
    check('S46.1: FCState espone 12 macchine, attributi data-fc-*, eventi fc:transition, guardia showTab e invarianti ok',
      s46_1.machineCount === 12 && s46_1.snapKeys === 12 && s46_1.allAttrsPresent &&
      s46_1.hasRouterEvent && s46_1.badGuardOk && s46_1.inv.ok,
      JSON.stringify(s46_1));

    // S46.2 — calc validation_error auto-recovery, stale banner, IT/EN report preservation
    const s46_2 = await page.evaluate(() => {
      eseguiReset();
      selPianta('pomodoro', 'builtin');
      selFase(1);
      caricaRicettaCorrente();
      // Validation error & auto-recovery without clicking Calcola
      const volA = document.getElementById('volA');
      volA.value = '0';
      volA.dispatchEvent(new Event('change', { bubbles: true }));
      const errState = document.documentElement.getAttribute('data-fc-calc');
      const invErr = FCState.assertInvariants();
      volA.value = '100';
      volA.dispatchEvent(new Event('input', { bubbles: true }));
      const recoveredState = document.documentElement.getAttribute('data-fc-calc');
      const recoveredHasRes = !!document.getElementById('risultato-stampa');
      // Manual dose edit -> stale banner -> recalculate -> fresh
      const doseInp = document.querySelector('#calc-tbody input[data-campo="dose"]');
      const origDose = doseInp.value;
      doseInp.value = String((+origDose || 100) + 10);
      doseInp.dispatchEvent(new Event('input', { bubbles: true }));
      const staleBar = document.getElementById('calc-stale-bar');
      const staleState = document.documentElement.getAttribute('data-fc-calc');
      const staleVisible = !!(staleBar && !staleBar.hidden && getComputedStyle(staleBar).display !== 'none');
      staleBar.querySelector('button').click();
      const freshAfterBtn = document.documentElement.getAttribute('data-fc-calc');
      const staleHiddenAfter = !!(staleBar && staleBar.hidden);
      // Preserve recalculation report across IT -> EN -> IT
      toggleScortaUI('KH2PO4', false);
      ricalcolaConDisponibili();
      const hasRecalcIt = /Ricalcolo con gli ingredienti disponibili/i.test(document.getElementById('calc-out').innerText);
      setLang('en');
      const hasRecalcEn = /Recalculation with available ingredients/i.test(document.getElementById('calc-out').innerText);
      setLang('it');
      toggleScortaUI('KH2PO4', true);
      // Preserve balancing preview report & doses across IT -> EN -> IT
      selPianta('pomodoro', 'builtin');
      selFase(2);
      caricaRicettaCorrente();
      presetAcqua('dura');
      document.getElementById('ph-finale').value = '7.0';
      calcola({ noScroll: true });
      calcolaBilanciato();
      const previewStateIt = document.documentElement.getAttribute('data-fc-calc');
      const hasBalIt = /Bilanciamento Sali — Report Deviazioni/i.test(document.getElementById('calc-out').innerText);
      setLang('en');
      const previewStateEn = document.documentElement.getAttribute('data-fc-calc');
      const hasBalEn = /Salt Balancing — Deviation Report/i.test(document.getElementById('calc-out').innerText);
      setLang('it');
      eseguiReset();
      return {
        errState, invErrOk: invErr.ok, recoveredState, recoveredHasRes,
        staleState, staleVisible, freshAfterBtn, staleHiddenAfter,
        hasRecalcIt, hasRecalcEn, previewStateIt, previewStateEn, hasBalIt, hasBalEn
      };
    });
    check('S46.2: auto-recovery da validation_error, #calc-stale-bar e conservazione report ricalcolo/bilanciamento in IT↔EN',
      s46_2.errState === 'validation_error' && s46_2.invErrOk &&
      s46_2.recoveredState === 'rendered_fresh' && s46_2.recoveredHasRes &&
      s46_2.staleState === 'rendered_stale' && s46_2.staleVisible &&
      s46_2.freshAfterBtn === 'rendered_fresh' && s46_2.staleHiddenAfter &&
      s46_2.hasRecalcIt && s46_2.hasRecalcEn &&
      s46_2.previewStateIt === 'balancing_preview' && s46_2.previewStateEn === 'balancing_preview' &&
      s46_2.hasBalIt && s46_2.hasBalEn,
      JSON.stringify(s46_2));

    // S46.3 — tankC custom volC round-trip via #r=, expanded chiaveAcido, disabled vol-cisterna
    const s46_3 = await page.evaluate(() => {
      eseguiReset();
      selPianta('pomodoro', 'builtin');
      selFase(1);
      caricaRicettaCorrente();
      toggleSerbC(true);
      const vc = document.getElementById('volC');
      vc.value = '250';
      vc.dispatchEvent(new Event('change', { bubbles: true }));
      const code = encodeRecipeShareHash();
      eseguiReset();
      // Ensure #volC does not exist before applying share hash
      const volCBeforeHash = !!document.getElementById('volC');
      applyRecipeHashPayload(code);
      const usaSerbCAfter = usaSerbC;
      const volCAfterHash = document.getElementById('volC')?.value;
      const tankCState = document.documentElement.getAttribute('data-fc-tank-c');
      // chiaveAcido invalidates on temp, clima, and Calcinit
      const aqBase = getAcqua();
      const kBase = chiaveAcido(aqBase, 5.8);
      const kTemp = chiaveAcido({ ...aqBase, temp: 12 }, 5.8);
      const clEl = document.getElementById('clima-stagione');
      clEl.value = 'inverno';
      const kClima = chiaveAcido(aqBase, 5.8);
      clEl.value = 'standard';
      const chkCi = document.getElementById('chk-calcinit-agri');
      chkCi.checked = true;
      toggleCalcinitPreference(true);
      const kCalcinit = chiaveAcido(aqBase, 5.8);
      chkCi.checked = false;
      toggleCalcinitPreference(false);
      // acido-modo = serbA disables #vol-cisterna
      const amEl = document.getElementById('acido-modo');
      amEl.value = 'serbA';
      toggleVolCisternaVis();
      const cisDisabledSerbA = !!document.getElementById('vol-cisterna')?.disabled;
      amEl.value = 'cisterna';
      toggleVolCisternaVis();
      const cisEnabledCisterna = !document.getElementById('vol-cisterna')?.disabled;
      const inv = FCState.assertInvariants();
      eseguiReset();
      return {
        volCBeforeHash, usaSerbCAfter, volCAfterHash, tankCState,
        keyTempDiff: kBase !== kTemp,
        keyClimaDiff: kBase !== kClima,
        keyCalcinitDiff: kBase !== kCalcinit,
        cisDisabledSerbA, cisEnabledCisterna, invOk: inv.ok
      };
    });
    check('S46.3: #r= ripristina volC=250 su pagina pulita, chiaveAcido invalida su T/clima/Calcinit e #vol-cisterna disabled in serbA',
      !s46_3.volCBeforeHash && s46_3.usaSerbCAfter && s46_3.volCAfterHash === '250' &&
      s46_3.tankCState === 'manual_on' &&
      s46_3.keyTempDiff && s46_3.keyClimaDiff && s46_3.keyCalcinitDiff &&
      s46_3.cisDisabledSerbA && s46_3.cisEnabledCisterna && s46_3.invOk,
      JSON.stringify(s46_3));

    // S46.4 — water saved profile badge sync & trace micro <details> auto-open
    const s46_4 = await page.evaluate(() => {
      eseguiReset();
      const det = document.getElementById('acqua-micro-details');
      if (det) det.open = false;
      presetAcqua('osmosi');
      document.getElementById('aq-b').value = '0.4';
      document.getElementById('acqua-profilo-nome').value = 'Osmosi Test B';
      salvaProfiloAcqua();
      // Now switch to hard water preset, then load saved RO profile
      presetAcqua('dura');
      const duraBadge = document.getElementById('ricette-acqua-badge')?.textContent || '';
      if (det) det.open = false;
      caricaProfiloAcqua(0);
      const ricBadge = document.getElementById('ricette-acqua-badge')?.textContent || '';
      const calcBadge = document.getElementById('calc-acqua-badge')?.textContent || '';
      const waterState = document.documentElement.getAttribute('data-fc-water');
      const microOpened = !!(det && det.open);
      eseguiReset();
      return { duraBadge, ricBadge, calcBadge, waterState, microOpened };
    });
    check('S46.4: caricaProfiloAcqua aggiorna badge Ricette/Calcola senza preset stantii e riapre #acqua-micro-details per B > 0',
      /Acqua dura|Hard water/.test(s46_4.duraBadge) &&
      s46_4.ricBadge.includes('Osmosi Test B') && !/Acqua dura|Hard water/.test(s46_4.ricBadge) &&
      s46_4.calcBadge.includes('Osmosi Test B') &&
      s46_4.waterState === 'saved_profile' && s46_4.microOpened,
      JSON.stringify(s46_4));

    // S46.5 — flow Step 4 exclusivity, batch_logged, same-snapshot checklist persistence & new-batch reset
    const s46_5 = await page.evaluate(() => {
      eseguiReset();
      selPianta('pomodoro', 'builtin');
      selFase(1);
      caricaRicettaCorrente();
      openPesataModal();
      const s4Open = document.getElementById('gf-step-4').classList.contains('active');
      const s3WhileOpen = document.getElementById('gf-step-3').classList.contains('active');
      togglePesataRow(0, true);
      _pesataSeconds = 42;
      document.getElementById('pesata-timer-val').textContent = '00:42';
      closeModal('modal-pesata');
      const s4AfterClose = document.getElementById('gf-step-4').classList.contains('active');
      const s3AfterClose = document.getElementById('gf-step-3').classList.contains('active');
      const invAfterClose = FCState.assertInvariants();
      // Reopen same snapshot -> row 0 remains checked & timer preserved
      openPesataModal();
      const row0Kept = !!_pesataItems[0]?.checked;
      const secsKept = _pesataSeconds;
      // Log batch -> Step 4 becomes .done
      salvaLottoDaPesata();
      const s4Done = document.getElementById('gf-step-4').classList.contains('done');
      const flowDoneState = document.documentElement.getAttribute('data-fc-flow');
      // Calculate a different stage -> checklist & timer reset to 00:00
      openPesataModal();
      _pesataSeconds = 35;
      document.getElementById('pesata-timer-val').textContent = '00:35';
      closeModal('modal-pesata');
      selFase(2);
      caricaRicettaCorrente();
      const timerResetTxt = document.getElementById('pesata-timer-val')?.textContent || '';
      openPesataModal();
      const newItemsReset = _pesataItems.every(x => !x.checked);
      closeModal('modal-pesata');
      const invFinal = FCState.assertInvariants();
      eseguiReset();
      return {
        s4Open, s3WhileOpen, s4AfterClose, s3AfterClose, invAfterCloseOk: invAfterClose.ok,
        row0Kept, secsKept, s4Done, flowDoneState, timerResetTxt, newItemsReset, invFinalOk: invFinal.ok
      };
    });
    check('S46.5: Step 4 esclusivo su closeModal, checklist persistente sullo stesso lotto, .done dopo salvaLotto e reset su nuova ricetta',
      s46_5.s4Open && !s46_5.s3WhileOpen && !s46_5.s4AfterClose && s46_5.s3AfterClose && s46_5.invAfterCloseOk &&
      s46_5.row0Kept && s46_5.secsKept === 42 && s46_5.s4Done && s46_5.flowDoneState === 'batch_logged' &&
      s46_5.timerResetTxt === '00:00' && s46_5.newItemsReset && s46_5.invFinalOk,
      JSON.stringify(s46_5));

    // S46.6 — catalog bidirectional oxide conversion (KH2PO4) & modal-del Escape cleanup
    await page.evaluate(() => {
      editIngrediente('KH2PO4');
      window._s46_khOrigP = getSale('KH2PO4').el.P;
      toggleIngOxideMode(true);
      window._s46_khOxP = parseFloat(document.getElementById('ing-P').value);
      salvaIngrediente();
      window._s46_khSavedP = getSale('KH2PO4').el.P;
      // Open delete confirmation and dismiss with Escape
      eliminaRicetta(0);
    });
    await page.keyboard.press('Escape');
    const s46_6 = await page.evaluate(() => {
      const pendingAfterEsc = window._pendingDelete;
      const inv = FCState.assertInvariants();
      const res = {
        origP: window._s46_khOrigP,
        oxP: window._s46_khOxP,
        savedP: window._s46_khSavedP,
        pendingAfterEsc,
        invOk: inv.ok,
        violations: inv.violations
      };
      eseguiReset();
      return res;
    });
    check('S46.6: toggleIngOxideMode bidirezionale preserva stechiometria KH2PO4 (22.8% P) ed Escape pulisce _pendingDelete',
      Math.abs(s46_6.oxP - (s46_6.origP / 0.4364)) < 0.1 &&
      Math.abs(s46_6.savedP - s46_6.origP) < 1e-6 &&
      s46_6.pendingAfterEsc === null && s46_6.invOk,
      JSON.stringify(s46_6));

    page.off('console', onErr46);
    page.off('pageerror', onPageErr46);
    check('S46.7: nessun errore console/pageerror durante S46', s46Errs.length === 0, JSON.stringify(s46Errs.slice(0, 5)));
  }

  console.log(`\n════════════════════════════════════════`);
  console.log(`RISULTATO FINALE: ${pass} passati, ${fail} falliti`);
  if (failures.length) { console.log('\nFallimenti:'); failures.forEach(f => console.log('  • ' + f)); }
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERRORE SUITE:', e); process.exit(2); });
