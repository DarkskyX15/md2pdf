#!/usr/bin/env node
'use strict';

/**
 * 把 Markdown 里的 ```mermaid 块预渲染成 SVG，缓存到 .cache/mermaid/。
 *
 * 渲染发生在构建阶段（无头 Chrome + 本仓库 assets/mermaid 里的 mermaid 包），
 * PDF 里放的是静态矢量图，不依赖打开文档时的 JavaScript。
 *
 * 用法: node tools/render-mermaid.js --theme <light|dark> [--cache <dir>] [--force] <file.md ...>
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const cache = require('./mermaid-cache');

const MERMAID_BUNDLE = path.join(rootDir, 'assets', 'mermaid', 'mermaid.min.js');

const FONT_FAMILY = [
  '"Noto Sans CJK SC"',
  '"Source Han Sans SC"',
  '"Noto Sans SC"',
  '"Microsoft YaHei"',
  '"PingFang SC"',
  'sans-serif',
].join(', ');

function usage() {
  console.error('Usage: node tools/render-mermaid.js --theme <light|dark> [--cache <dir>] [--force] <file.md ...>');
}

function die(message) {
  console.error('Error: ' + message);
  process.exit(1);
}

function loadPuppeteer() {
  if (process.env.MD2PDF_PUPPETEER_PATH) {
    return require(process.env.MD2PDF_PUPPETEER_PATH);
  }
  try {
    return require('puppeteer');
  } catch {
    die('puppeteer not found. Run from a machine with md-to-pdf installed, or set MD2PDF_PUPPETEER_PATH.');
  }
}

function launchOptions() {
  const options = { headless: 'new' };
  if (process.env.MD2PDF_NO_SANDBOX === '1') {
    options.args = ['--no-sandbox', '--disable-dev-shm-usage'];
  }
  if (process.env.MD2PDF_CHROME_PROFILE) {
    options.userDataDir = process.env.MD2PDF_CHROME_PROFILE;
  }
  return options;
}

function parseArgs(argv) {
  const options = { themes: [], files: [], force: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--theme') {
      options.themes.push(argv[i + 1]);
      i += 1;
    } else if (arg === '--cache') {
      process.env.MD2PDF_MERMAID_CACHE = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--force') {
      options.force = true;
    } else if (arg === '-h' || arg === '--help') {
      usage();
      process.exit(0);
    } else if (arg.startsWith('-')) {
      die('unknown option: ' + arg);
    } else {
      options.files.push(arg);
    }
  }
  if (options.themes.length === 0) {
    options.themes = ['light'];
  }
  for (const theme of options.themes) {
    if (theme !== 'light' && theme !== 'dark') {
      die('theme must be light or dark, got: ' + theme);
    }
  }
  if (options.files.length === 0) {
    usage();
    process.exit(1);
  }
  return options;
}

function collectSources(files) {
  const sources = new Set();
  for (const file of files) {
    const markdown = fs.readFileSync(file, 'utf8');
    for (const code of cache.extractBlocks(markdown)) {
      const normalized = cache.normalizeSource(code);
      if (normalized) {
        sources.add(normalized);
      }
    }
  }
  return [...sources];
}

async function renderTheme(browser, theme, codes, force) {
  const pending = [];
  let cached = 0;

  for (const code of codes) {
    const target = cache.svgPathFor(theme, code);
    if (!force && fs.existsSync(target) && fs.statSync(target).size > 0) {
      cached += 1;
      continue;
    }
    pending.push({ code, target });
  }

  if (pending.length === 0) {
    return { rendered: 0, cached, failed: 0 };
  }

  const page = await browser.newPage();
  await page.setContent('<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>');
  await page.addScriptTag({ path: MERMAID_BUNDLE });

  let rendered = 0;
  let failed = 0;

  for (const item of pending) {
    const id = 'mm-' + cache.hashSource(theme, item.code).slice(0, 12);
    try {
      const svg = await page.evaluate(
        async (source, renderId, themeName, fontFamily) => {
          const mermaid = globalThis.mermaid;
          mermaid.initialize({
            startOnLoad: false,
            securityLevel: 'strict',
            theme: themeName,
            look: 'classic',
            fontFamily,
            htmlLabels: false,
            flowchart: { htmlLabels: false, useMaxWidth: true },
            sequence: { useMaxWidth: true },
            gantt: { useMaxWidth: true },
            class: { useMaxWidth: true },
            state: { useMaxWidth: true },
            er: { useMaxWidth: true },
          });
          const { svg: markup } = await mermaid.render(renderId, source);
          return markup;
        },
        item.code,
        id,
        cache.mermaidTheme(theme),
        FONT_FAMILY,
      );

      const cleaned = svg.replace(/^<\?xml[^>]*\?>\s*/, '');
      fs.mkdirSync(path.dirname(item.target), { recursive: true });
      const temp = item.target + '.' + process.pid + '.tmp';
      fs.writeFileSync(temp, cleaned);
      fs.renameSync(temp, item.target);
      rendered += 1;
    } catch (error) {
      failed += 1;
      const firstLine = String(error.message || error).split('\n')[0];
      console.error(`    mermaid [${theme}] failed: ${firstLine}`);
      console.error(`      ${item.code.split('\n')[0]}`);
    }
  }

  await page.close();
  return { rendered, cached, failed };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(MERMAID_BUNDLE)) {
    die('missing assets/mermaid/mermaid.min.js');
  }

  const codes = collectSources(options.files);
  if (codes.length === 0) {
    return;
  }

  const puppeteer = loadPuppeteer();
  const browser = await puppeteer.launch(launchOptions());

  try {
    for (const theme of options.themes) {
      const result = await renderTheme(browser, theme, codes, options.force);
      const parts = [];
      if (result.rendered > 0) parts.push(`${result.rendered} rendered`);
      if (result.cached > 0) parts.push(`${result.cached} cached`);
      if (result.failed > 0) parts.push(`${result.failed} failed`);
      console.log(`    mermaid [${theme}]: ${parts.join(', ')}`);
      if (result.failed > 0) {
        process.exitCode = 1;
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error('Error: ' + (error && error.message ? error.message : error));
  process.exit(1);
});
