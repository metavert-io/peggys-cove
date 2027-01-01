// Files asked for before they are needed, so that what reads one after the other doesn't wait for the line each time: ahead(address) asks, ask(address) gives the answer asked for already, or asks now.
const asked = new Map();
export const ahead = url => { const r = fetch(url); r.catch(() => {}); asked.set(url, r); };   // (a failure is told to whoever reads it)
export const ask = url => { const r = asked.get(url); asked.delete(url); return r ?? fetch(url); };
