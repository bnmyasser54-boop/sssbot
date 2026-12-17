import { Server } from './server.js';

// Used by the release workflow to prove the compiled engine.exe can run a
// Windows named-pipe roundtrip (validates --minimal builds before shipping).
if (process.argv.includes('--pipe-smoke')) {
  await import('../scripts/pipe-smoke.js');
} else {
  const port = Number(process.env.ENGINE_PORT || 4789);
  new Server(port).start();
}
