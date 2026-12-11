import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { satteri } from '@astrojs/markdown-satteri';
import { chapterAnchors } from './src/plugins/chapter-anchors.ts';
import { dropnotes, dropnoteVitePlugin } from './src/plugins/dropnotes.ts';

export default defineConfig({
  site: 'https://www.brotherdustfish.com',
  server: {
    port: 21815,
  },
  outDir: './build',
  integrations: [mdx()],
  vite: {
    plugins: [dropnoteVitePlugin()],
    server: {
      proxy: {
        '/api': {
          target: 'http://brotherdustfish-com.test',
          changeOrigin: true,
        },
      },
    },
  },
  markdown: {
    // Astro 7's default processor is satteri(); naming it explicitly is how a
    // hast plugin is added. MDX inherits this (extendMarkdownConfig defaults to
    // true), so chapter.mdx needs no second registration.
    processor: satteri({ hastPlugins: [chapterAnchors(), dropnotes()] }),
  },

  // Two routes could otherwise write the same prerendered URL and the build
  // would silently keep the higher-priority one.
  prerenderConflictBehavior: 'error',
});
