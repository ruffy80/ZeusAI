module.exports = {
  plugins: [
    require('tailwindcss'),
    require('autoprefixer'),
    // cssnano 10: named presets were removed from the `preset` option —
    // cssnano() with no options runs the default preset (same behaviour
    // as cssnano 7 with { preset: 'default' }). Passing a preset name
    // throws at config load and breaks `vite build`.
    require('cssnano')()
  ]
};
