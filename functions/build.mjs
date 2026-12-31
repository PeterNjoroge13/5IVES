// Bundles the functions so a deploy never depends on workspace links.
import { build } from 'esbuild';
import { rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));

/** Everything except the server SDKs ends up inside the output file. */
export const bundle = (entry, outfile) =>
  build({
    absWorkingDir: here,
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'cjs',
    sourcemap: true,
    logLevel: 'warning',
    external: [
      'firebase-admin',
      'firebase-admin/*',
      'firebase-functions',
      'firebase-functions/*',
      'livekit-server-sdk',
    ],
  });

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await rm(new URL('./lib', import.meta.url), { recursive: true, force: true });
  await bundle('src/index.ts', 'lib/index.js');
  console.log('Built functions/lib/index.js');
}
