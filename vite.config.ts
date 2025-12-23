import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
  const isDev = mode !== 'production';
  
  return {
    build: {
      lib: {
        entry: 'src/index.ts',
        name: 'CallSDK',
        fileName: (format) => `index.${format}.js`,
        formats: ['es', 'umd']
      },
      rollupOptions: {
        external: ['sip.js', 'jose'],
        output: {
          globals: {
            'sip.js': 'SIP',
            'uuid': 'uuid',
            'jose': 'jose'
          }
        }
      },
      sourcemap: isDev,
      minify: !isDev,
      target: 'es2022'
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
    }
  }
})