import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import matter from 'gray-matter';
import hljs from 'highlight.js';
import katex from 'katex';
import { Marked, type Tokens } from 'marked';
import { FENCE_RE, type SingleTheme, svgPathFor } from './mermaid.js';

export interface RenderMarkdownOptions {
  markdown: string;
  filePath: string;
  sourceDir: string;
  outputDir: string;
  theme: SingleTheme;
  linkSuffix: string;
  cacheRoot: string;
}

export interface RenderedDocument {
  title: string;
  html: string;
  frontMatterDest?: string;
}

function escapeAttribute(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function extractTitle(markdownBody: string, filePath: string): string {
  const match = /^#[ \t]+(.+?)[ \t]*$/m.exec(markdownBody);
  if (match && match[1].trim()) {
    return match[1].trim();
  }
  return path.basename(filePath, path.extname(filePath));
}

export function rewriteLinkHtml(
  href: string | null | undefined,
  title: string | null | undefined,
  text: string,
  context: { sourceDir: string; outputDir: string; linkSuffix: string },
): string {
  const titleAttribute = title ? ` title="${escapeAttribute(title)}"` : '';

  if (!href) {
    return text;
  }

  // 不把脚本类 URL 带进 PDF。
  if (/^(?:javascript|vbscript|data):/i.test(href)) {
    return text;
  }

  // 外部链接和已经是绝对地址的链接保持原样。
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href) || href.startsWith('//')) {
    return `<a href="${escapeAttribute(href)}"${titleAttribute}>${text}</a>`;
  }

  // 文档没有标题锚点，保留 # 链接只会得到 localhost 地址，直接退化为文本。
  if (href.startsWith('#')) {
    return text;
  }

  let decoded = href;
  try {
    decoded = decodeURIComponent(href);
  } catch {
    decoded = href;
  }

  const pathPart = decoded.split(/[?#]/, 1)[0];
  if (!pathPart) {
    return text;
  }

  const targetPath = path.resolve(context.sourceDir, pathPart);
  if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
    return text;
  }

  if (pathPart.toLowerCase().endsWith('.md')) {
    // 只有同目录下的 Markdown 才会被一起转换，链接到别处的 .md 只保留文字。
    if (path.dirname(targetPath) !== path.resolve(context.sourceDir)) {
      return text;
    }

    const pdfName = `${path.basename(targetPath).replace(/\.md$/i, '')}${context.linkSuffix}`;
    const pdfPath = path.join(context.outputDir, pdfName);
    return `<a href="${escapeAttribute(pathToFileURL(pdfPath).href)}"${titleAttribute}>${text}</a>`;
  }

  return `<a href="${escapeAttribute(pathToFileURL(targetPath).href)}"${titleAttribute}>${text}</a>`;
}

export function renderMarkdownDocument(options: RenderMarkdownOptions): RenderedDocument {
  const { markdown, filePath, sourceDir, outputDir, theme, linkSuffix, cacheRoot } = options;
  const parsed = matter(markdown);
  const body = parsed.content;
  const frontMatter = parsed.data as Record<string, unknown>;

  const title =
    typeof frontMatter.document_title === 'string' && frontMatter.document_title.trim()
      ? frontMatter.document_title.trim()
      : extractTitle(body, filePath);

  const frontMatterDest =
    typeof frontMatter.dest === 'string' && frontMatter.dest.trim()
      ? frontMatter.dest.trim()
      : undefined;

  const errorColor = theme === 'dark' ? '#ff7b72' : '#cf222e';

  const renderMath = (tex: string, displayMode: boolean): string =>
    katex.renderToString(tex, {
      displayMode,
      throwOnError: false,
      errorColor,
      strict: 'ignore',
      trust: false,
      output: 'html',
    });

  const marked = new Marked();

  marked.use({
    gfm: true,
    breaks: false,
    extensions: [
      {
        name: 'mermaidBlock',
        level: 'block',
        start(src: string) {
          const index = src.indexOf('```mermaid');
          return index === -1 ? undefined : index;
        },
        tokenizer(src: string) {
          const match = FENCE_RE.exec(src);
          if (!match) {
            return undefined;
          }
          return {
            type: 'mermaidBlock',
            raw: match[0],
            text: match[1],
          };
        },
        renderer(token) {
          const rawText = String(token.text ?? '');
          const svgPath = svgPathFor(cacheRoot, theme, rawText);
          try {
            const svg = fs.readFileSync(svgPath, 'utf8');
            if (svg.trim()) {
              return `<figure class="mermaid-figure">${svg}</figure>\n`;
            }
          } catch {
            console.warn(
              `md2pdf: mermaid diagram not pre-rendered for theme "${theme}": ${svgPath}`,
            );
          }
          return `<pre class="mermaid-missing"><code>${escapeHtml(rawText)}</code></pre>\n`;
        },
      },
      {
        name: 'mathBlock',
        level: 'block',
        start(src: string) {
          const index = src.indexOf('$$');
          return index === -1 ? undefined : index;
        },
        tokenizer(src: string) {
          const match = /^\$\$[ \t]*\r?\n?([\s\S]*?)\r?\n?[ \t]*\$\$[ \t]*(?:\n+|$)/.exec(src);
          if (!match) {
            return undefined;
          }
          const text = match[1].trim();
          if (!text) {
            return undefined;
          }
          return {
            type: 'mathBlock',
            raw: match[0],
            text,
          };
        },
        renderer(token) {
          return `${renderMath(String(token.text ?? ''), true)}\n`;
        },
      },
      {
        name: 'mathInline',
        level: 'inline',
        start(src: string) {
          const index = src.search(/\$(?!\$)/);
          return index === -1 ? undefined : index;
        },
        tokenizer(src: string) {
          const match = /^\$(?!\$)(?!\s)((?:\\\$|[^$\n])+?)(?<!\s)\$(?![\d$])/.exec(src);
          if (!match) {
            return undefined;
          }
          const text = match[1].trim();
          if (!text) {
            return undefined;
          }
          return {
            type: 'mathInline',
            raw: match[0],
            text,
          };
        },
        renderer(token) {
          return renderMath(String(token.text ?? ''), false);
        },
      },
    ],
    renderer: {
      link(token: Tokens.Link) {
        const inner = this.parser.parseInline(token.tokens);
        return rewriteLinkHtml(token.href, token.title, inner, {
          sourceDir,
          outputDir,
          linkSuffix,
        });
      },
      code(token: Tokens.Code) {
        const lang = (token.lang || '').trim().split(/\s+/)[0];
        if (lang && hljs.getLanguage(lang)) {
          const highlighted = hljs.highlight(token.text, {
            language: lang,
            ignoreIllegals: true,
          }).value;
          return `<pre><code class="hljs language-${escapeAttribute(lang)}">${highlighted}</code></pre>\n`;
        }
        return `<pre><code class="hljs">${escapeHtml(token.text)}</code></pre>\n`;
      },
    },
  });

  const bodyHtml = marked.parse(body) as string;
  const highlightCss = theme === 'dark' ? 'github-dark.min.css' : 'github.min.css';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" href="/__md2pdf_assets__/katex/katex.min.css">
  <link rel="stylesheet" href="/__md2pdf_assets__/highlight/${highlightCss}">
  <link rel="stylesheet" href="/__md2pdf_styles__/base.css">
  <link rel="stylesheet" href="/__md2pdf_styles__/${theme}.css">
</head>
<body class="theme-${theme}">
${bodyHtml}
</body>
</html>
`;

  return { title, html, frontMatterDest };
}
