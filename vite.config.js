import { watch } from './src/start.js';
// Before the stylesheet, which would hold it up
const start = {
  name: 'start',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html.replace('<!--start-->', () => `<script>(${watch})(window)</script>`),
  },
};
export default {
  plugins: [start],
  server: { port: 5199, strictPort: true },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000 },
};
