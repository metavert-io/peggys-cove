// The line to the page's files. Whatever the page asks for with fetch(), its own modules as well as three.js' loaders, goes through here, so that one file that is dropped on the way costs a moment and not a piece of the place:
//   a request that fails, a body that breaks off, an answer that says "not now" (408, 429, 5xx) and one that brings nothing for SILENT seconds (PATIENT, while other files do come: it may only have to wait for its turn) are asked for anew after WAITS seconds, and from then on
//   every EVERY seconds for as long as the page is open, or at once when the device is on the net again; from where it broke off, where the server knows how. A 404 is an answer: whoever asked gets it. A body is read to its end before it is handed on, so nobody ever reads half a file.
//   fetch(url, { urgent: true })   for what somebody stands before: as long as such a file is on its way, and LINGER seconds more, no other is begun, and those with much still to come are stopped, to go on later
//   line.first     a RegExp: files whose address it fits are urgent, too, whoever asks for them (three.js' loaders can't say so)
//   line.hurried(fn)  the same for what the page doesn't ask for by fetch (a module of its own): fn() -> a promise, while it lasts, HURRIED seconds at most
//   line.most      so many files at a time that are not urgent: at first as the browser likes, on http/1.1 its six connections; four once the first picture is there (main.js), or nothing would be free for what is urgent
//   line.missing   the files that failed WAITS.length + 1 times and are not there yet
//   line.given()   a promise that is kept when there is the first of these: whoever only waited for the order's sake waits no longer
//   line.told      called with the number of missing files whenever it changes        line.net       what really asks (a test's own)
// (All numbers chosen.) Importing this file is enough: it puts itself in the place of fetch.
const WAITS = [0.5, 1.5, 4], EVERY = 15, SILENT = 20, PATIENT = 60, LINGER = 0.5, HURRIED = 5, MUCH = 300e3;   // (s; MUCH: bytes)
const missing = new Set(), waiting = [], going = new Set(), GAVE = {}; let running = 0, hurried = 0, last = 0, giveUp; const given = new Promise(ok => { giveUp = ok; });
export const line = { most: globalThis.performance?.getEntriesByType?.('navigation')[0]?.nextHopProtocol === 'http/1.1' ? 6 : Infinity, told: null, first: null, net: globalThis.fetch?.bind(globalThis), get missing() { return [...missing]; }, given: () => given };

const next = () => { while (!hurried && running < line.most && waiting.length) { running++; waiting.shift()(); } }, leave = () => { running--; next(); };
const enter = again => { if (!hurried && running < line.most) { running++; return null; } return new Promise(ok => (again ? waiting.unshift(ok) : waiting.push(ok))); };   // (again: one that had to stop goes on first)
const hurry = () => { if (!hurried++) for (const stop of [...going]) stop(); }, eased = () => { setTimeout(() => { if (!--hurried) next(); }, LINGER * 1000); };
line.hurried = fn => { hurry(); let on = true; const over = () => { if (on) { on = false; clearTimeout(t); eased(); } }, t = setTimeout(over, HURRIED * 1000), p = fn(); p.then(over, over); return p; };
/** So many seconds, or until the device is on the net again. */
const wait = s => new Promise(ok => { const end = () => { clearTimeout(t); globalThis.removeEventListener?.('online', end); ok(); }, t = setTimeout(end, s * 1000); globalThis.addEventListener?.('online', end); });

/** One try: the whole answer, or an error. so: what the tries before have brought, { parts, n, all, tag }. */
async function once(what, init, first, so) {
  const stop = new AbortController(); let t = 0, since = 0; const now = () => performance.now() / 1000, quiet = () => clearTimeout(t), listen = () => { since = now(); look(); };
  const look = () => { clearTimeout(t); t = setTimeout(() => { const s = now() - since; if (s < PATIENT && now() - last < SILENT / 4) look(); else stop.abort(new Error(`nothing came for ${s.toFixed(0)} s`)); }, SILENT * 1000); };
  const give = () => { if (!so.all || so.all - so.n > MUCH) stop.abort(GAVE); }; if (!first) going.add(give);
  listen();
  try {
    const rest = so.n && so.tag ? { headers: { Range: `bytes=${so.n}-`, 'If-Range': so.tag } } : {}, r = await line.net(what, { ...init, ...rest, ...(first ? { priority: 'high' } : {}), signal: stop.signal }); last = now();
    if (r.status === 408 || r.status === 429 || r.status === 416 || r.status >= 500) { if (r.status === 416) so.tag = null; stop.abort(); throw new Error(`answered ${r.status}`); }
    if (!r.body) return r;
    const from = r.body.getReader(), on = r.status === 206 && r.headers.get('content-range')?.startsWith(`bytes ${so.n}-`); if (r.status === 206 && !on) { so.tag = null; stop.abort(); throw new Error('another piece than was asked for'); }
    // (a file that is packed for the way can't be gone on with, nor told by its length)
    if (!on) { const plain = !r.headers.get('content-encoding'), tag = r.headers.get('etag'); so.parts = []; so.n = 0; so.all = plain ? +r.headers.get('content-length') : 0; so.tag = plain && tag && !tag.startsWith('W/') ? tag : null; }
    for (;;) { const { done, value } = await from.read(); if (done) break; listen(); last = now(); so.parts.push(value); so.n += value.byteLength; }
    if (so.all && so.n !== so.all) throw new Error(`${so.n} of ${so.all} bytes`);   // (not every browser calls a body that ends too early an error)
    const { parts } = so; return new Response(new ReadableStream({ pull(c) { if (parts.length) c.enqueue(parts.shift()); else c.close(); } }), { status: on ? 200 : r.status, statusText: on ? 'OK' : r.statusText, headers: r.headers });
  } catch (e) { if (stop.signal.reason === GAVE) throw GAVE; if (so.n > so.all || !so.tag) so.n = 0; throw e; } finally { quiet(); going.delete(give); }
}
export async function get(what, { urgent = false, ...init } = {}) {
  const url = String(what?.url ?? what), first = urgent || !!line.first?.test(url), so = { parts: [], n: 0, all: 0, tag: null }; if (/^(data|blob):/.test(url)) return line.net(what, init);
  for (let i = 0, gave = false; ; i++) {
    const hold = first && i <= WAITS.length;   // (one that has failed so often holds up nobody any more)
    if (hold) hurry(); else await enter(gave); gave = false;
    try { const r = await once(what, init, first, so); if (missing.delete(url)) line.told?.(missing.size); return r; }
    catch (e) { if (init.signal?.aborted || what?.signal?.aborted) throw e; gave = e === GAVE; }
    finally { if (hold) eased(); else leave(); }
    if (gave) { i--; continue; }
    if (i === WAITS.length) { missing.add(url); giveUp(); line.told?.(missing.size); }
    await wait(WAITS[i] ?? EVERY);
  }
}
if (line.net && typeof document !== 'undefined') globalThis.fetch = get;   // (in a browser: the tools that load these modules without one read their files by themselves)
