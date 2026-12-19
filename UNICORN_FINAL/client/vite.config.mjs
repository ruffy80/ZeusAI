import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function craCompatManifestPlugin() {
  return {
    name: 'zeusai-cra-asset-manifest',
    writeBundle(options, bundle) {
      const outDir = options.dir || path.resolve(process.cwd(), 'build');
      const files = { 'index.html': '/index.html' };
      const entrypoints = [];
      for (const [fileName, info] of Object.entries(bundle)) {
        const publicPath = '/' + fileName.replace(/^\/+/, '');
        if (info.type === 'chunk' && info.isEntry) {
          files['main.js'] = publicPath;
          entrypoints.push(fileName);
        } else if (info.type === 'asset' && /\.css$/i.test(fileName)) {
          if (!files['main.css']) files['main.css'] = publicPath;
          entrypoints.push(fileName);
        } else {
          files[fileName] = publicPath;
        }
      }
      const manifest = { files, entrypoints };
      fs.writeFileSync(
        path.join(outDir, 'asset-manifest.json'),
        JSON.stringify(manifest, null, 2) + '\n',
        'utf8'
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), craCompatManifestPlugin()],
  define: {
    'process.env.REACT_APP_API_URL': JSON.stringify(process.env.REACT_APP_API_URL || ''),
    'process.env.VITE_API_URL': JSON.stringify(process.env.VITE_API_URL || ''),
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  build: {
    outDir: 'build',
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        entryFileNames: 'static/js/main.[hash].js',
        chunkFileNames: 'static/js/[name].[hash].js',
        assetFileNames: (assetInfo) => {
          const name = (assetInfo && (assetInfo.names && assetInfo.names[0] || assetInfo.name)) || '';
          if (/\.css$/i.test(name)) return 'static/css/main.[hash][extname]';
          return 'static/media/[name].[hash][extname]';
        },
      },
    },
  },
});
