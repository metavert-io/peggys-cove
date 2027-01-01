// BASE=<a built page's address, tools/serve.mjs> node tools/patchy.mjs <first|broken|slow|good> [desk|phone|webkit ...]: the page on a poor line. A server of its own stands between the browser and BASE and does to its answers what such a line does:
//   first    every file is dropped the first time it is asked for (the connection ends without an answer), all but the page itself
//   broken   one answer in ten ends in the middle of its body
//   slow     MBIT megabits a second for everything together (15), 40 ms on the way, on http/1.1 with the browser's six connections; SECS: how long to look on at most (150)
//   good     nothing is done
// The visitor goes straight to the lighthouse's wall with the stickers as soon as the page is alive. Said is how many s after that the wall was sharp, and all of it. At the end the page has to be as on a good line: whole, page.missing empty, the close-up in its finest pictures,
// our own sticker there with its link, it has to rain when the slider asks for it, every file of the data that the good line brought there, no error but the browser's own word about a dropped file. OUT: a folder for a picture of the end. Exit code 1 when something doesn't hold.
import { createServer, request } from 'node:http'; import { mkdirSync } from 'node:fs';
import { open, BASE } from './browser.mjs';
const [how = 'first', ...kinds] = process.argv.slice(2), MBIT = +(process.env.MBIT ?? 15), SECS = +(process.env.SECS ?? 150), WAY = 40, up = new URL(BASE), OUT = process.env.OUT, sleep = ms => new Promise(ok => setTimeout(ok, ms)); let failed = 0; if (OUT) mkdirSync(OUT, { recursive: true });
process.env.READY = String(Math.max(SECS * 1000, 60000));

/** The line: { base, dropped(), there: the data's files that came whole, close() } */
async function line(how) {
  const seen = new Map(), there = new Set(), flows = new Set(); let dropped = 0, seed = 7, sent = 0; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // (all answers share the line: every 5 ms each gets its part of what fits, unless it still has plenty on the way)
  let last = performance.now(), left = 0; const beat = setInterval(() => {
    const now = performance.now(); left = Math.min(left + (now - last) * MBIT * 125, 60000); last = now; const open_ = [...flows].filter(f => f.parts.length && f.res.writableLength < 30000);
    while (left > 0 && open_.length) for (let i = open_.length - 1; i >= 0; i--) { const f = open_[i], p = f.parts[0], n = Math.min(p.length, 1460); f.res.write(p.subarray(0, n)); left -= n; sent += n; if (n === p.length) f.parts.shift(); else f.parts[0] = p.subarray(n); if (!f.parts.length || f.res.writableLength >= 30000) open_.splice(i, 1); }
    for (const f of flows) if (f.over && !f.parts.length) { flows.delete(f); f.res.end(); }
  }, 5);
  const server = createServer(async (req, res) => {
    const path = req.url.split('?')[0], n = (seen.get(path) ?? 0) + 1; seen.set(path, n); if (how === 'slow') await sleep(WAY); else if (how !== 'good') res.setHeader('Connection', 'close');   // (on a connection that is used again the browser asks anew by itself)
    if (how === 'first' && n === 1 && path !== '/') { dropped++; return req.socket.destroy(); }
    const ask = request({ host: up.hostname, port: up.port, path: req.url, method: req.method, headers: { ...req.headers, host: up.host } }, a => {
      const parts = []; const whole = () => { if (path.startsWith('/data/') && a.statusCode < 400) there.add(path); };
      const { connection, 'keep-alive': _, ...head } = a.headers; res.writeHead(a.statusCode, head);
      if (how === 'slow') { const f = { res, parts: [], over: false }; flows.add(f); res.on('close', () => { flows.delete(f); a.destroy(); }); a.on('data', d => { f.parts.push(d); }); a.on('end', () => { f.over = true; whole(); }); return; }
      a.on('data', d => parts.push(d)); a.on('end', () => { const b = Buffer.concat(parts); if (how === 'broken' && path !== '/' && b.length > 1 && chance() < 0.1) { dropped++; res.write(b.subarray(0, b.length >> 1), () => setTimeout(() => res.destroy(), 20)); return; } res.end(b); whole(); });
    }); ask.on('error', () => res.destroy()); ask.end();
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); return { base: `http://127.0.0.1:${server.address().port}/`, dropped: () => dropped, sent: () => sent, there, close: () => { clearInterval(beat); server.closeAllConnections(); server.close(); } };
}
const visit = async (how, kind) => {
  const l = await line(how), heard = [], engine = kind === 'webkit' ? 'webkit' : 'chromium', phone = kind === 'phone', at = Date.now(), r = { how, kind, log: [] };
  const { page, close } = await open(l.base + (phone ? '?light=1' : ''), { width: phone ? 393 : 1440, height: phone ? 852 : 900, engine, touch: phone, quiet: true, before: p => { p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|network connection was lost|preload/i.test(m.text())) heard.push(m.text().slice(0, 300)); }); p.on('pageerror', e => heard.push(String(e).slice(0, 300))); } });
  try {
    r.alive = await page.evaluate(() => window.__page.steps.at(-1)[1] / 1000); const t0 = Date.now(), since = () => (Date.now() - t0) / 1000;
    await page.evaluate(async () => { const v = window.__page.ctx.viewer; await v.more(); v.stop?.(); v.walker.set([5.55, v.eyesAt(5.55, 4.37), 4.37], [4.887, 12, 5.83]); });
    const once = {}; let s;   // (more(): the land's heights; before they are there nobody could walk there either)
    for (;;) {
      s = await page.evaluate(() => { const p = window.__page, { ctx } = p, c = ctx.close, a = document.getElementById('link'); return { whole: !!p.whole, missing: p.missing ?? [], state: c?.state() ?? 'none yet', busy: !!c?.busy(), fine: c?.fine?.() ?? (c?.state() === 'fine' ? ['side', 'face', 'rest', 'steps'] : []), coarse: c?.coarse() ?? 9, link: !!ctx.sticker?.meta() && !!a?.href, parts: Object.keys(ctx.parts).sort(), lean: p.lean }; });
      const on = (k, is) => { if (is && !(k in once)) once[k] = +since().toFixed(1); }; on('middle', s.state !== 'none yet' && s.state !== 'far'); on('stickers', s.fine.includes('side') && s.fine.includes('face')); on('close-up', s.state === 'fine' && !s.busy); on('own sticker', !!s.link); on('whole', s.whole);
      if (process.env.SAY && JSON.stringify(s) !== r.said) console.log(`       ${since().toFixed(1)}`, r.said = JSON.stringify(s));
      if ((s.whole || how === 'slow' && process.env.WHOLE !== '1') && s.state === 'fine' && !s.busy && s.link || since() > SECS) break; await sleep(100);
    }
    // (then the sky: what the rain fetches at the first touch of its slider comes too, and it rains)
    if (how !== 'slow' && await page.evaluate(() => { const R = document.getElementById('rain'); if (!R) return false; R.value = 1; R.dispatchEvent(new Event('input')); return true; })) { const t = Date.now(); r.rains = await page.waitForFunction(() => window.__page.ctx.weather.now.rate > 5, null, { timeout: 40000 }).then(() => (Date.now() - t) / 1000, () => 0); if (!r.rains) heard.push('no rain 40 s after the slider was turned'); }
    await sleep(1800); if (OUT) await page.screenshot({ path: `${OUT}/${how}-${kind}.png` }); Object.assign(r, s, { once, heard, dropped: l.dropped(), sent: l.sent() / 1e6, there: [...l.there].sort() });
  } finally { await close(); l.close(); } return r;
};
for (const kind of kinds.length ? kinds : ['desk']) {
  const good = how === 'first' || how === 'broken' ? await visit('good', kind) : null;
  for (const r of [good, await visit(how, kind)]) {
    if (!r) continue; const ok = (r.whole || r.how === 'slow') && !r.missing.length && r.state === 'fine' && r.link && !r.heard.length && (!good || r === good || (good.there.every(f => r.there.includes(f)) && good.parts.join() === r.parts.join())); if (!ok) failed++;
    console.log(`${ok ? 'ok   ' : 'FAIL '} ${r.how}${r.how === 'slow' ? ` ${MBIT} Mbit/s` : ''}, ${r.kind}: alive after ${r.alive.toFixed(1)} s; then at the wall, s: ${Object.entries(r.once).map(([k, t]) => `${k} ${t}`).join(', ')}; ${r.dropped} dropped, ${r.there.length} files there${r.sent ? `, ${r.sent.toFixed(1)} MB sent` : ''}${r.whole ? '' : ', not whole yet'}${r.rains ? `; rain ${r.rains.toFixed(1)} s after the slider` : ''}`);
    if (!ok) { console.log('      ', JSON.stringify({ state: r.state, busy: r.busy, fine: r.fine, link: r.link, missing: r.missing, heard: r.heard })); if (good && r !== good) console.log('       not there:', good.there.filter(f => !r.there.includes(f)).join(' '), '| parts:', good.parts.filter(p => !r.parts.includes(p)).join(' ')); }
  }
}
process.exit(failed ? 1 : 0);
