import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: 'Markdown Page Saver',
    description: 'Convert web pages to clean Markdown files and save them',
    version: '0.1.0',
    permissions: ['activeTab', 'downloads', 'storage', 'tabs'],
  },
});
