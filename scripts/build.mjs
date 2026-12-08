// Builds the plugin (Node, ESM) and the property inspector's script (a
// classic script: Stream Deck opens the inspector from a file, where
// modules are refused) into the .sdPlugin folder.
import { context } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';

const PLUGIN = 'app.mettr.streamdeck.sdPlugin';
const watch = process.argv.includes('--watch');

const builds = [
    {
        entryPoints: ['src/plugin.ts'],
        outfile: `${PLUGIN}/bin/plugin.js`,
        bundle: true,
        platform: 'node',
        format: 'esm',
        target: 'node24',
        // Dependencies written as CommonJS (ws) require Node's own modules.
        banner: {
            js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
        },
        sourcemap: watch,
        minify: !watch,
    },
    {
        entryPoints: ['src/ui/pi.ts'],
        outfile: `${PLUGIN}/ui/pi.js`,
        bundle: true,
        platform: 'browser',
        format: 'iife',
        target: 'chrome120',
        minify: !watch,
    },
];

// The plugin's folder is its own package, so Node reads bin/plugin.js as ESM.
await mkdir(`${PLUGIN}/bin`, { recursive: true });
await writeFile(`${PLUGIN}/bin/package.json`, '{ "type": "module" }\n');

for (const options of builds) {
    const ctx = await context(options);
    if (watch) {
        await ctx.watch();
    } else {
        await ctx.rebuild();
        await ctx.dispose();
    }
}
