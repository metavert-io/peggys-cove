// node --import ./tools/register.mjs <script>: resolve 'daedala' through tools/hooks.mjs (DAEDALA_DIR, by default
// node_modules/daedala), which must be as new as daedala.json asks (tools/engine.mjs)
import { register } from 'node:module';
import { checkEngine } from './engine.mjs';
try { checkEngine(); } catch (e) { console.error(e.message); process.exit(1); }
register('./hooks.mjs', import.meta.url);
