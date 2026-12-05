// Browser walkthrough of a full cycle across every role. Usage: node e2e/walkthrough.cjs [baseUrl] [screenshotDir]
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8080';
const OUT = process.argv[3] || 'e2e/screenshots';
const fs = require('fs');
fs.mkdirSync(OUT, { recursive: true });

const problems = [];
let shot = 0;

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('dialog', (d) => d.accept());
  page.on('response', (r) => { if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`); });

  const snap = async (name, full = true) => {
    shot++;
    const file = `${OUT}/${String(shot).padStart(2, '0')}-${name}.png`;
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(450);
    await page.screenshot({ path: file, fullPage: full });
    console.log('  shot', file);
  };
  const login = async (user) => {
    await page.goto(`${BASE}/login`);
    await page.locator('.user-pick', { hasText: user }).first().click();
    await page.waitForURL(`${BASE}/`);
    await page.waitForSelector('.tiles, .empty');
  };
  const logout = async () => { await page.click('text=Sign out'); await page.waitForURL(/login/); };
  const selectByText = async (sel, text) => {
    await page.waitForFunction(([s, t]) => [...(document.querySelector(s)?.options ?? [])].some((o) => o.textContent.includes(t)), [sel, text]);
    const idx = await page.$eval(sel, (el, t) => [...el.options].findIndex((o) => o.textContent.includes(t)), text);
    if (idx < 0) throw new Error(`No option with "${text}" in ${sel}`);
    await page.selectOption(sel, { index: idx });
  };
  const openFromQueue = async (ref) => {
    await page.goto(`${BASE}/`);
    await page.waitForSelector('.tiles, .empty');
    await page.locator('tr', { hasText: ref }).first().click();
    await page.waitForSelector('.stepper');
  };
  const act = async (label, comment) => {
    if (comment) await page.fill('.action-panel textarea', comment);
    await page.locator('.action-panel .btn', { hasText: label }).first().click();
    await page.waitForSelector('.gt-toast');
    await page.waitForTimeout(600);
  };
  const statusText = async () => (await page.locator('h1 .chip').first().textContent()).trim();

  // ---------------------------------------------------------------- sign in screen
  console.log('Sign-in screen');
  await page.goto(`${BASE}/login`);
  await page.waitForSelector('.user-pick');
  await snap('login');

  // ---------------------------------------------------------------- 1. PAPSS outward transfer, captured in the UI
  console.log('1. Branch maker captures a PAPSS outward transfer');
  await login('bm1');
  await snap('branch-maker-dashboard');
  await page.click('text=New request');
  await page.waitForSelector('.product-tile');
  await snap('new-request-products');
  await page.click('.product-tile:has-text("Outward transfer")');
  await selectByText('select[name=debitAccount]', '0010012345001');
  await page.fill('input[name=cptyName]', 'Lagos Agro Ltd');
  await selectByText('select[name=bic]', 'ECOCNGLA');
  await page.fill('input[name=cptyAcct]', '0123456789');
  await page.fill('input[name=amount]', '2500000');
  await page.selectOption('select[name=currency]', 'NGN');
  await page.fill('input[name=remittanceInfo]', 'Invoice 2026-881 sesame seeds');
  await page.setInputFiles('input[type=file]', { name: 'invoice-2026-881.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% demo invoice\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') });
  await page.waitForSelector('.rail.papss');
  await snap('capture-transfer-papss');
  await page.locator('button:has-text("Submit for approval")').first().click();
  await page.waitForSelector('.stepper');
  const ref1 = (await page.locator('h1').textContent()).trim().split(' ')[0];
  console.log('  created', ref1, '->', await statusText());
  await snap('transfer-submitted');
  await logout();

  console.log('   Branch checker approves');
  await login('bc1');
  await snap('branch-checker-dashboard');
  await openFromQueue(ref1);
  await snap('branch-checker-review');
  await act('Approve');
  await logout();

  console.log('   Central ops maker (ops2, who also holds the checker role) reviews');
  await login('ops2');
  await snap('ops-maker-dashboard');
  await openFromQueue(ref1);
  await snap('ops-maker-review');
  await act('Approve');
  console.log('   ops2 cannot also authorize: four-eyes rule');
  await page.waitForSelector('.note.info');
  await snap('sod-not-offered');
  await logout();

  console.log('   Central ops checker authorizes and sends to PAPSS');
  await login('oc1');
  await openFromQueue(ref1);
  await snap('ops-checker-authorize');
  await act('Authorize and send');
  await page.waitForFunction(() => document.querySelector('h1 .chip')?.textContent?.includes('Completed'), null, { timeout: 15000 });
  console.log('  ', ref1, '->', await statusText());
  await page.locator('details.msg').first().evaluate((d) => (d.open = true));
  await snap('transfer-completed-papss');
  await logout();

  // ---------------------------------------------------------------- 2. LC with Capital Market FX
  console.log('2. Branch maker captures an import LC (SWIFT MT700) with a USD margin from an EGP account');
  await login('bm1');
  await page.goto(`${BASE}/requests/new`);
  await page.click('.product-tile:has-text("Import LC")');
  await selectByText('select[name=debitAccount]', '0010012345001');
  await page.fill('input[name=cptyName]', 'Hamburg Machinery GmbH');
  await selectByText('select[name=bic]', 'DEUTDEFF');
  await page.fill('input[name=amount]', '400000');
  await page.selectOption('select[name=currency]', 'USD');
  await page.fill('input[name=expiryDate]', '2027-06-30');
  await page.fill('input[name=expiryPlace]', 'Hamburg');
  await page.fill('input[name=latestShipmentDate]', '2027-05-31');
  await page.fill('input[name=portOfLoading]', 'Hamburg');
  await page.fill('input[name=portOfDischarge]', 'Port Said');
  await page.fill('textarea[name=goodsDescription]', 'Packaging line model PX-200, new, complete with spare parts');
  await page.fill('textarea[name=documentsRequired]', 'Signed commercial invoice in 3 copies\nFull set clean on board bill of lading\nCertificate of origin');
  await page.waitForSelector('.rail.swift');
  await snap('capture-lc-swift');
  await page.locator('button:has-text("Submit for approval")').first().click();
  await page.waitForSelector('.stepper');
  const ref2 = (await page.locator('h1').textContent()).trim().split(' ')[0];
  console.log('  created', ref2);
  await logout();
  await login('bc1'); await openFromQueue(ref2); await act('Approve'); await logout();
  await login('om1'); await openFromQueue(ref2); await act('Approve and request FX deal');
  console.log('  ', ref2, '->', await statusText());
  await logout();

  console.log('   Capital market maker prices the deal');
  await login('cm1');
  await snap('cm-maker-dashboard');
  await page.click('nav >> text=FX desk');
  await page.waitForSelector('.deal-form');
  await snap('fx-desk-to-price');
  await page.locator('.deal', { hasText: ref2 }).locator('button:has-text("Price deal")').click();
  await page.waitForSelector('.gt-toast');
  await logout();

  console.log('   Capital market checker books it');
  await login('cc1');
  await page.click('nav >> text=FX desk');
  await page.waitForSelector('.deal');
  await snap('fx-desk-to-approve');
  await page.locator('.deal', { hasText: ref2 }).locator('button:has-text("Approve and book")').click();
  await page.waitForSelector('.gt-toast');
  await logout();

  console.log('   Central ops checker issues the LC');
  await login('oc1');
  await openFromQueue(ref2);
  await act('Authorize and send');
  await page.waitForFunction(() => document.querySelector('h1 .chip')?.textContent?.includes('Completed'), null, { timeout: 15000 });
  await page.locator('details.msg').first().evaluate((d) => (d.open = true));
  await snap('lc-issued-mt700');
  await logout();

  // ---------------------------------------------------------------- 3. IDC returned and corrected
  console.log('3. Import collection D/P is returned by central ops and corrected');
  await login('bm1');
  await page.goto(`${BASE}/requests/new`);
  await page.click('.product-tile:has-text("Import collection")');
  await selectByText('select[name=debitAccount]', '0010067890001');
  await page.fill('input[name=cptyName]', 'Nairobi Tea Exporters');
  await selectByText('select[name=bic]', 'KCBLKENX');
  await page.fill('input[name=amount]', '1500000');
  await page.selectOption('select[name=currency]', 'KES');
  await page.fill('input[name=collectionRef]', 'KCB/COL/7781');
  await page.fill('textarea[name=documentsReceived]', 'Invoice, packing list');
  await page.waitForSelector('.rail.papss');
  await snap('capture-idc');
  await page.locator('button:has-text("Submit for approval")').first().click();
  await page.waitForSelector('.stepper');
  const ref3 = (await page.locator('h1').textContent()).trim().split(' ')[0];
  await logout();
  await login('bc1'); await openFromQueue(ref3); await act('Approve'); await logout();
  await login('om1'); await openFromQueue(ref3); await act('Return to maker', 'The bill of lading is missing from the documents received.'); await logout();
  await login('bm1');
  await openFromQueue(ref3);
  await snap('idc-returned');
  await page.click('a:has-text("Edit")');
  await page.waitForSelector('textarea[name=documentsReceived]');
  await page.fill('textarea[name=documentsReceived]', 'Invoice, packing list, bill of lading');
  await snap('idc-edit-returned');
  await page.locator('button:has-text("Submit for approval")').first().click();
  await page.waitForSelector('.stepper');
  console.log('  ', ref3, '->', await statusText());
  await logout();

  // ---------------------------------------------------------------- 4. Screening block
  console.log('4. Screening hit blocks a transfer');
  await login('bm1');
  await page.goto(`${BASE}/requests/new`);
  await page.click('.product-tile:has-text("Outward transfer")');
  await selectByText('select[name=debitAccount]', '0010012345002');
  await page.fill('input[name=cptyName]', 'Sanction Test Trading');
  await selectByText('select[name=bic]', 'CHASUS33');
  await page.fill('input[name=cptyAcct]', '998877');
  await page.fill('input[name=amount]', '15000');
  await page.selectOption('select[name=currency]', 'USD');
  await page.locator('button:has-text("Submit for approval")').first().click();
  await page.waitForSelector('.stepper');
  await snap('blocked-by-screening');
  console.log('   ->', await statusText());
  await logout();

  // ---------------------------------------------------------------- 5. Inward exception
  console.log('5. Inward PAPSS transfer with a screening hit');
  await login('om1');
  await page.click('nav >> text=Inward');
  await page.waitForSelector('.card.demo');
  await page.fill('input[name=sn]', 'Sanction Watch Co');
  await page.click('button:has-text("Receive transfer")');
  await page.waitForSelector('.gt-toast');
  await page.waitForTimeout(500);
  await snap('inward-exceptions');
  await page.locator('.card').first().locator('tr.clickable').first().click();
  await page.waitForSelector('.action-panel');
  await page.check('input[value=RELEASE]');
  await snap('inward-recommend');
  await act('Recommend', 'Different person: date of birth and nationality do not match the list entry.');
  await logout();
  await login('oc1');
  await page.click('nav >> text=Inward');
  await page.locator('.card').first().locator('tr.clickable').first().click();
  await page.waitForSelector('.action-panel');
  await act('Approve recommendation');
  await snap('inward-credited');
  await logout();

  // ---------------------------------------------------------------- 6. Fees maker-checker
  console.log('6. Fees maker proposes a change, fees checker approves');
  await login('fm1');
  await snap('fees-maker-dashboard');
  await page.click('nav >> text=Fee schedule');
  await page.waitForSelector('table');
  await page.locator('tr', { hasText: 'Outward transfer' }).filter({ hasText: 'PAPSS' }).locator('button').click();
  await page.fill('input[name=mi]', '120');
  await page.fill('input[name=why]', 'Finance circular 2026/14: new PAPSS minimum');
  await snap('fees-propose');
  await page.click('button:has-text("Send for approval")');
  await page.waitForSelector('.gt-toast');
  await logout();
  await login('fc1');
  await snap('fees-checker-dashboard');
  await page.click('nav >> text=Fee schedule');
  await page.waitForSelector('.deal');
  await snap('fees-approve');
  await page.click('button:has-text("Approve")');
  await page.waitForSelector('.gt-toast');
  await logout();

  // ---------------------------------------------------------------- 7. Reference and list
  console.log('7. Reference screens');
  await login('om1');
  await page.click('nav >> text=Banks');
  await page.waitForSelector('.rules');
  await snap('banks-and-routing');
  await page.click('nav >> text=Requests');
  await page.waitForSelector('table.grid');
  await snap('requests-list');
  await logout();

  await browser.close();
  console.log('\nProblems found:', problems.length ? '\n' + problems.join('\n') : 'none');
  if (problems.length) process.exitCode = 1;
}

main().catch((e) => { console.error('WALKTHROUGH FAILED:', e.message); console.error('Problems so far:', problems.join('\n')); process.exit(2); });
