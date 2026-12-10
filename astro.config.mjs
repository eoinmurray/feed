import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://feed.eoinmurray.info',
  output: 'static',
  server: { host: '127.0.0.1', port: 3009 },
  security: {
    allowedDomains: [{ hostname: 'localhost', protocol: 'http' }, { hostname: '127.0.0.1', protocol: 'http' }],
  },
});
