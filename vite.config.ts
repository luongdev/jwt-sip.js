import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.ts',
      name: 'CallSDK',
      fileName: (format) => `index.${format}.js`,
      formats: ['es', 'umd']
    },
    rollupOptions: {
      external: ['sip.js', 'uuid', 'jose'],
      output: {
        globals: {
          'sip.js': 'SIP',
          'uuid': 'uuid',
          'jose': 'jose'
        }
      }
    },
    sourcemap: true,
    target: 'es2022'
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
  }
})