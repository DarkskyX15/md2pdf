import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Browser } from 'puppeteer-core';

export type SingleTheme = 'light' | 'dark';

// 改动渲染参数（mermaid 版本、htmlLabels、字体等）时递增，让旧缓存自动失效。
export const RENDER_VERSION = 2;
export const MERMAID_VERSION = '12.4.0';

const THEME_MAP: Record<SingleTheme, string> = {
  light: 'default',
  dark: 'dark',
};

const FONT_FAMILY = [
  '"Noto Sans CJK SC"',
  '"Source Han Sans SC"',
  '"Noto Sans SC"',
  '"Microsoft YaHei"',
  '"PingFang SC"',
  'sans-serif',
].join(', ');

const LOOSE_FENCE = '```mermaid[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n```[ \\t]*(?:\\n+|$)';
export const FENCE_RE = new RegExp('^' + LOOSE_FENCE);
const FENCE_RE_GLOBAL = new RegExp('^' + LOOSE_FENCE, 'gm');

export function mermaidTheme(theme: SingleTheme): string {
  return THEME_MAP[theme] ?? THEME_MAP.light;
}

export function normalizeSource(code: string): string {
  return String(code).replace(/\r\n?/g, '\n').trim();
}

export function hashSource(theme: SingleTheme, code: string): string {
  const payload = [
    'v' + RENDER_VERSION,
    'mermaid-' + MERMAID_VERSION,
    theme,
    normalizeSource(code),
  ].join('\u0000');
  return crypto.createHash('sha256').update(payload).digest('hex').slice(0, 32);
}

export function svgPathFor(cacheRoot: string, theme: SingleTheme, code: string): string {
  return path.join(cacheRoot, theme, `${hashSource(theme, code)}.svg`);
}

export function extractBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  const source = String(markdown).replace(/\r\n?/g, '\n');
  FENCE_RE_GLOBAL.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FENCE_RE_GLOBAL.exec(source)) !== null) {
    blocks.push(match[1]);
    if (match[0].length === 0) {
      FENCE_RE_GLOBAL.lastIndex += 1;
    }
  }
  return blocks;
}

export function collectMermaidSources(files: string[]): string[] {
  const sources = new Set<string>();
  for (const file of files) {
    const markdown = fs.readFileSync(file, 'utf8');
    for (const code of extractBlocks(markdown)) {
      const normalized = normalizeSource(code);
      if (normalized) {
        sources.add(normalized);
      }
    }
  }
  return [...sources];
}

export interface MermaidBatchResult {
  rendered: number;
  cached: number;
  failed: number;
}

export async function preRenderMermaidTheme(
  browser: Browser,
  options: {
    theme: SingleTheme;
    codes: string[];
    cacheRoot: string;
    resourceDir: string;
    force?: boolean;
  },
): Promise<MermaidBatchResult> {
  const { theme, codes, cacheRoot, resourceDir, force = false } = options;
  const mermaidBundle = path.join(resourceDir, 'assets', 'mermaid', 'mermaid.min.js');
  if (!fs.existsSync(mermaidBundle)) {
    throw new Error(`missing assets/mermaid/mermaid.min.js in ${resourceDir}`);
  }

  const pending: Array<{ code: string; target: string }> = [];
  let cached = 0;

  for (const code of codes) {
    const target = svgPathFor(cacheRoot, theme, code);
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
  let rendered = 0;
  let failed = 0;

  try {
    await page.setContent(
      '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>',
    );
    await page.addScriptTag({ path: mermaidBundle });

    for (const item of pending) {
      const id = 'mm-' + hashSource(theme, item.code).slice(0, 12);
      try {
        const svg = await page.evaluate(
          async (source: string, renderId: string, themeName: string, fontFamily: string) => {
            const mermaid = (globalThis as unknown as {
              mermaid: {
                initialize: (cfg: Record<string, unknown>) => void;
                render: (id: string, text: string) => Promise<{ svg: string }>;
              };
            }).mermaid;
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
          mermaidTheme(theme),
          FONT_FAMILY,
        );

        const cleaned = svg.replace(/^<\?xml[^>]*\?>\s*/, '');
        fs.mkdirSync(path.dirname(item.target), { recursive: true });
        const temp = `${item.target}.${process.pid}.tmp`;
        fs.writeFileSync(temp, cleaned, 'utf8');
        fs.renameSync(temp, item.target);
        rendered += 1;
      } catch (error) {
        failed += 1;
        const msg = error instanceof Error ? error.message : String(error);
        const firstLine = msg.split('\n')[0];
        console.error(`    mermaid [${theme}] failed: ${firstLine}`);
        console.error(`      ${item.code.split('\n')[0]}`);
      }
    }
  } finally {
    await page.close();
  }

  return { rendered, cached, failed };
}
