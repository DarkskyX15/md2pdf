'use strict';

/**
 * Mermaid 预渲染缓存的共享约定。
 *
 * 渲染脚本（tools/render-mermaid.js）和 md-to-pdf 配置都要用同一套
 * 哈希与路径规则，否则配置找不到已经渲染好的 SVG。
 */

const crypto = require('crypto');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');

// 改动渲染参数（mermaid 版本、htmlLabels、字体等）时递增，让旧缓存自动失效。
const RENDER_VERSION = 2;

const MERMAID_VERSION = '12.4.0';

const THEME_MAP = {
  light: 'default',
  dark: 'dark',
};

function getCacheRoot() {
  return process.env.MD2PDF_MERMAID_CACHE
    ? path.resolve(process.env.MD2PDF_MERMAID_CACHE)
    : path.join(rootDir, '.cache', 'mermaid');
}

function mermaidTheme(theme) {
  return THEME_MAP[theme] || THEME_MAP.light;
}

function normalizeSource(code) {
  return String(code).replace(/\r\n?/g, '\n').trim();
}

function hashSource(theme, code) {
  const payload = [
    'v' + RENDER_VERSION,
    'mermaid-' + MERMAID_VERSION,
    theme,
    normalizeSource(code),
  ].join('\u0000');
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 32);
}

function svgPathFor(theme, code) {
  return path.join(getCacheRoot(), theme, `${hashSource(theme, code)}.svg`);
}


// 与 config/md-to-pdf.config.js 里的 marked 扩展共用同一套围栏规则，
// 保证「哪些块需要预渲染」和「渲染时读哪个缓存」完全一致。
const LOOSE_FENCE = '```mermaid[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n```[ \\t]*(?:\\n+|$)';

// marked 的 block tokenizer 拿到的是以围栏开头的源串，用不带 m 的版本。
const FENCE_RE = new RegExp('^' + LOOSE_FENCE);

// 扫描整篇文档时按行首匹配。
const FENCE_RE_GLOBAL = new RegExp('^' + LOOSE_FENCE, 'gm');

function extractBlocks(markdown) {
  const blocks = [];
  const source = String(markdown).replace(/\r\n?/g, '\n');
  let match;
  FENCE_RE_GLOBAL.lastIndex = 0;
  while ((match = FENCE_RE_GLOBAL.exec(source)) !== null) {
    blocks.push(match[1]);
    if (match[0].length === 0) {
      FENCE_RE_GLOBAL.lastIndex += 1;
    }
  }
  return blocks;
}

module.exports = {
  RENDER_VERSION,
  MERMAID_VERSION,
  getCacheRoot,
  mermaidTheme,
  normalizeSource,
  hashSource,
  svgPathFor,
  FENCE_RE,
  extractBlocks,
};
