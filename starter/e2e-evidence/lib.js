// Shared helpers: fresh UI login per run (the app keeps part of its session in sessionStorage,
// which a saved storageState does not restore).
const fs = require('fs');
const { chromium } = require('playwright-core');
const env = Object.fromEntries(fs.readFileSync(__dirname + '/.env', 'utf8').split('\n').filter(l => l.includes('=')).map(l => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

async function loggedIn() {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  const ctx = await b.newContext({ viewport: { width: 412, height: 915 }, locale: 'id-ID' });
  const p = await ctx.newPage();
  await p.goto(env.BASE_URL + '/login', { waitUntil: 'networkidle', timeout: 90000 });
  await p.fill('#field_phone', env.PHONE);
  await p.click('#loginButton');
  // Either the OTP method screen appears, or a trusted device goes straight home.
  const sms = p.getByRole('button', { name: /SMS ke/ });
  await Promise.race([sms.waitFor({ timeout: 60000 }), p.waitForURL(u => !/\/(login|otp)/.test(u.pathname), { timeout: 60000 })]);
  if (await sms.count()) {
    await sms.click();
    await p.waitForFunction(() => document.querySelectorAll('input').length >= 4, null, { timeout: 60000 });
    await p.waitForTimeout(2000);
    const otp = (await (await fetch(env.OTP_URL)).text()).trim();
    if (!/^\d{4,8}$/.test(otp)) throw new Error('OTP endpoint did not return digits');
    const inputs = await p.$$('input');
    for (let i = 0; i < inputs.length && i < otp.length; i++) await inputs[i].fill(otp[i]);
  }
  await p.waitForFunction(() => !/\/(login|otp)/.test(location.pathname), null, { timeout: 60000 });
  await p.waitForLoadState('networkidle'); await p.waitForTimeout(3000);
  // Close onboarding popups if present.
  for (const name of ['Oke', 'Tutup']) {
    const btn = p.getByRole('button', { name, exact: true });
    if (await btn.count() && await btn.first().isVisible()) await btn.first().click().catch(() => {});
  }
  return { b, p };
}

async function openRateableOrder(p, log = console.log) {
  await p.getByText('Riwayat Pesanan', { exact: true }).first().click({ timeout: 60000 });
  await p.waitForLoadState('networkidle'); await p.waitForTimeout(2000);
  const nilai = p.getByRole('button', { name: 'Nilai', exact: true });
  for (let i = 0; i < 40 && (await nilai.count()) === 0; i++) {
    const more = p.getByText('Tambahkan Lagi', { exact: true });
    if (!(await more.count())) { log('no more pages'); break; }
    await more.first().scrollIntoViewIfNeeded(); await more.first().click();
    await p.waitForLoadState('networkidle'); await p.waitForTimeout(1500);
  }
  if (!(await nilai.count())) throw new Error('No order with a Nilai button in Order History');
  await nilai.first().scrollIntoViewIfNeeded();
  const invoice = await nilai.first().evaluate(el => { let n = el; while (n && !/CITA\.\d+/.test(n.innerText || '')) n = n.parentElement; return ((n && n.innerText) || '').match(/CITA\.\d+/)?.[0] || ''; });
  return { nilai: nilai.first(), invoice };
}
module.exports = { env, loggedIn, openRateableOrder };
