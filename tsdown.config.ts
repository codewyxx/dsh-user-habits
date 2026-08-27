/**
 * Standalone tsdown config for dsh-user-habits.
 *
 * Host half:
 *   src/index.ts        -> lib/index.js  (ESM, node platform)
 * Browser half:
 *   src/client/index.ts -> lib/client.js (CJS closure artifact consumed by
 *     window.__ModuleLoader__)
 *
 * The browser externals mirror the DSH shell's frozen module table. When the
 * official SDK ships a shared client-bundle preset, replace this file with it
 * rather than maintaining a private copy.
 */
const PLATFORM_EXTERNALS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-primitives',
  // Runtime store engine is provided by the shell's module table.
  '@deepseek-ai/dsh-client-runtime/client',
]

export default [
  {
    name: 'dsh-user-habits',
    entry: ['src/index.ts'],
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    dts: false,
    clean: false,
    fixedExtension: false,
    // The cordis framework resolves at runtime from the dsh profile tree.
    external: ['@deepseek-ai/cordis'],
  },
  {
    name: 'dsh-user-habits/client',
    entry: { client: 'src/client/index.ts' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    target: 'es2022',
    dts: false,
    sourcemap: true,
    clean: false,
    external: [...PLATFORM_EXTERNALS],
    noExternal: (id: string) => (PLATFORM_EXTERNALS.includes(id) ? undefined : true),
      outputOptions: {
        entryFileNames: 'client.js',
        // Official DSH client-bundle handoff: the bundle registers a closure
        // factory with the shell's module loader instead of being a plain CJS file.
        intro: 'var module = { exports: {} }; var exports = module.exports;',
        banner: 'window.__ModuleLoader__.load({ id: "dsh-user-habits", factory: (require) => {',
        footer: 'return module.exports; } });',
      },
  },
]
