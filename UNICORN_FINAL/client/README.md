# Unicorn client (Vite + React)

Build (exactly what CI runs in the Application tests job):

```sh
npm ci
CI=false npm run build
```

## PostCSS / cssnano note

`postcss.config.js` calls `cssnano()` with **no options**. cssnano 10
removed named presets from the `preset` option: passing
`{ preset: 'default' }` throws at config load
(`Option "preset" no longer takes a name...`) and breaks `vite build`.
With no preset option, cssnano runs its default preset — the same
behaviour cssnano 7 had with `preset: 'default'`. Do not re-add a
preset name (see the fix in PR #1286).
