import { defineConfig } from 'vite'
import pkg from './package.json'

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(`v${pkg.version}`),
    'window.__PREACT_SIGNALS_DEVTOOLS__': 'false',
  },
  esbuild: {
    // Smaller output than the automatic runtime. The underscore keeps local variables from shadowing it.
    jsx: 'transform',
    jsxFactory: '_h',
    jsxFragment: '_Fragment',
    jsxInject: `import { h as _h, Fragment as _Fragment } from 'preact'`,
  },
  plugins: [
    {
      name: 'compact-html',
      apply: 'build',
      transformIndexHtml(html) {
        return html
          .replace(/\s+crossorigin/g, '')
          .replace(/\s*\/>/g, '>')
          .replace(/>\s+</g, '><')
          .trim()
      },
    },
  ],
  build: {
    target: 'es2022',
    // Single chunk, nothing to preload
    modulePreload: false,
    minify: 'terser',
    terserOptions: { compress: { passes: 2 } },
    cssMinify: 'esbuild',
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    sourcemap: false,
    rollupOptions: {
      treeshake: {
        tryCatchDeoptimization: false,
        unknownGlobalSideEffects: false,
      },
      output: {
        entryFileNames: 'assets/app-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
})
