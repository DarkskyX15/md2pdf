import { afterEach, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseCliArgs } from '../app/cli.js';
import { resolvePdfPlan, runPdfCommand } from '../app/commands/pdf.js';
import { extractTitle, renderMarkdownDocument } from '../app/pipeline/markdown.js';
import { extractBlocks, hashSource } from '../app/pipeline/mermaid.js';
import { toRelativeHref } from '../app/pipeline/relativize-links.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('CLI argument parsing', () => {
  test('parses basic pdf command with options and sources', () => {
    const parsed = parseCliArgs([
      'pdf',
      '--theme',
      'both',
      '-o',
      './out',
      '--no-clobber',
      '--dry-run',
      '--no-sandbox',
      '--no-relative-links',
      'a.md',
      'b.md',
    ]);

    expect(parsed.type).toBe('pdf');
    expect(parsed.options.theme).toBe('both');
    expect(parsed.options.outDir).toBe('./out');
    expect(parsed.options.noClobber).toBe(true);
    expect(parsed.options.dryRun).toBe(true);
    expect(parsed.options.noSandbox).toBe(true);
    expect(parsed.options.relativeLinks).toBe(false);
    expect(parsed.options.sources).toEqual(['a.md', 'b.md']);
  });

  test('supports --key=value forms', () => {
    const parsed = parseCliArgs([
      'pdf',
      '--theme=dark',
      '--out=exports',
      '--chrome=/usr/bin/chromium',
      '--cache-dir=/tmp/cache',
    ]);
    expect(parsed.options.theme).toBe('dark');
    expect(parsed.options.outDir).toBe('exports');
    expect(parsed.options.chromePath).toBe('/usr/bin/chromium');
    expect(parsed.options.cacheDir).toBe('/tmp/cache');
  });

  test('rejects invalid theme', () => {
    expect(() => parseCliArgs(['pdf', '--theme', 'sepia'])).toThrow(/theme must be/);
  });

  test('rejects unknown option', () => {
    expect(() => parseCliArgs(['pdf', '--wat'])).toThrow(/unknown option/);
  });
});

describe('Plan resolution', () => {
  test('defaults to in-place destination for single directory source', () => {
    const root = makeTempDir('md2pdf-plan-');
    const docsDir = path.join(root, 'docs');
    fs.mkdirSync(docsDir);
    fs.writeFileSync(path.join(docsDir, 'one.md'), '# One\n');
    fs.writeFileSync(path.join(docsDir, 'two.md'), '# Two\n');

    const plan = resolvePdfPlan({
      theme: 'light',
      noClobber: false,
      dryRun: true,
      noSandbox: false,
      relativeLinks: true,
      sources: [docsDir],
      cwd: root,
    });

    expect(plan.destination).toBe(docsDir);
    expect(plan.planned.length).toBe(2);
  });

  test('detects duplicate basenames across directories', () => {
    const root = makeTempDir('md2pdf-dup-');
    const dirA = path.join(root, 'a');
    const dirB = path.join(root, 'b');
    fs.mkdirSync(dirA);
    fs.mkdirSync(dirB);
    fs.writeFileSync(path.join(dirA, 'same.md'), '# A\n');
    fs.writeFileSync(path.join(dirB, 'same.md'), '# B\n');

    expect(() =>
      resolvePdfPlan({
        theme: 'light',
        noClobber: false,
        dryRun: true,
        noSandbox: false,
        relativeLinks: true,
        sources: [dirA, dirB],
        cwd: root,
      }),
    ).toThrow(/duplicate file name/);
  });

  test('skips existing PDFs when --no-clobber is set', () => {
    const root = makeTempDir('md2pdf-noclobber-');
    fs.writeFileSync(path.join(root, 'a.md'), '# A\n');
    fs.writeFileSync(path.join(root, 'b.md'), '# B\n');
    fs.writeFileSync(path.join(root, 'a.pdf'), 'existing');

    const plan = resolvePdfPlan({
      theme: 'light',
      noClobber: true,
      dryRun: true,
      noSandbox: false,
      relativeLinks: true,
      sources: [root],
      cwd: root,
    });

    expect(plan.skipped).toEqual([path.join(root, 'a.md')]);
    expect(plan.planned).toEqual([path.join(root, 'b.md')]);
  });
});

describe('Markdown, Mermaid, and link utilities', () => {
  test('extracts title from first H1 or falls back to basename', () => {
    expect(extractTitle('# Hello World\n\nBody', 'doc.md')).toBe('Hello World');
    expect(extractTitle('No heading here', 'fallback-name.md')).toBe('fallback-name');
  });

  test('extracts mermaid blocks and hashes deterministically across CRLF/LF', () => {
    const lf = '```mermaid\ngraph TD;\n  A-->B;\n```\n';
    const crlf = '```mermaid\r\ngraph TD;\r\n  A-->B;\r\n```\r\n';
    expect(extractBlocks(lf).length).toBe(1);
    expect(hashSource('light', extractBlocks(lf)[0])).toBe(
      hashSource('light', extractBlocks(crlf)[0]),
    );
  });

  test('renders KaTeX math and rewrites sibling .md links to file:// URLs', () => {
    const dir = makeTempDir('md2pdf-md-');
    const outDir = path.join(dir, 'out');
    fs.mkdirSync(outDir);
    fs.writeFileSync(path.join(dir, 'other.md'), '# Other\n');

    const rendered = renderMarkdownDocument({
      markdown: '# Title\n\nInline $a^2 + b^2 = c^2$ and [Other](./other.md) and [Missing](./nope.md).\n',
      filePath: path.join(dir, 'index.md'),
      sourceDir: dir,
      outputDir: outDir,
      theme: 'light',
      linkSuffix: '.pdf',
      cacheRoot: path.join(dir, 'cache'),
    });

    expect(rendered.title).toBe('Title');
    expect(rendered.html).toContain('katex');
    expect(rendered.html).toContain('other.pdf');
    expect(rendered.html).not.toContain('nope.md');
  });

  test('converts output-directory target path to ./ relative href', () => {
    const dir = makeTempDir('md2pdf-rel-');
    const target = path.join(dir, '01-intro.light.pdf');
    expect(toRelativeHref(dir, target)).toBe('./01-intro.light.pdf');
    expect(toRelativeHref(dir, path.join(dir, '..', 'outside.pdf'))).toBeUndefined();
  });
});

describe('End-to-end PDF conversion', () => {
  test('converts markdown with KaTeX, Mermaid, and sibling link to PDF', async () => {
    const root = makeTempDir('md2pdf-e2e-');
    const outDir = path.join(root, 'out');
    const cacheDir = path.join(root, 'cache');

    fs.writeFileSync(
      path.join(root, 'chap1.md'),
      `# Chapter 1

Math: $E = mc^2$

$$
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
$$

\`\`\`mermaid
graph LR
  A[Markdown] --> B[PDF]
\`\`\`

Next: [Chapter 2](./chap2.md)
`,
    );
    fs.writeFileSync(path.join(root, 'chap2.md'), '# Chapter 2\n\nBack to [Chapter 1](./chap1.md).\n');

    const code = await runPdfCommand({
      outDir,
      theme: 'light',
      noClobber: false,
      dryRun: false,
      noSandbox: false,
      relativeLinks: true,
      cacheDir,
      sources: [root],
      cwd: root,
    });

    expect(code).toBe(0);
    const pdf1 = path.join(outDir, 'chap1.pdf');
    const pdf2 = path.join(outDir, 'chap2.pdf');
    expect(fs.existsSync(pdf1)).toBe(true);
    expect(fs.existsSync(pdf2)).toBe(true);
    expect(fs.statSync(pdf1).size).toBeGreaterThan(5000);
    expect(fs.statSync(pdf2).size).toBeGreaterThan(5000);
  }, 60_000);
});
