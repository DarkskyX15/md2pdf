import fs from 'node:fs';
import path from 'node:path';
import { launchBrowser } from '../browser.js';
import { resolveCacheDir, resolveResourceDir } from '../paths.js';
import { renderMarkdownDocument } from '../pipeline/markdown.js';
import {
  collectMermaidSources,
  preRenderMermaidTheme,
  type SingleTheme,
} from '../pipeline/mermaid.js';
import { printHtmlToPdf, startRenderServer } from '../pipeline/pdf.js';
import { relativizePdfLinks } from '../pipeline/relativize-links.js';

export type ThemeOption = 'light' | 'dark' | 'both';

export interface PdfCommandOptions {
  outDir?: string;
  theme: ThemeOption;
  noClobber: boolean;
  dryRun: boolean;
  noSandbox: boolean;
  relativeLinks: boolean;
  chromePath?: string;
  cacheDir?: string;
  sources: string[];
  cwd?: string;
}

export interface ResolvedPlan {
  mdFiles: string[];
  planned: string[];
  skipped: string[];
  destination: string;
  destinationExists: boolean;
  themes: SingleTheme[];
}

function isMarkdownFile(fileName: string): boolean {
  return fileName.toLowerCase().endsWith('.md');
}

function baseNameKey(filePath: string): string {
  const base = path.basename(filePath).replace(/\.md$/i, '');
  return process.platform === 'win32' ? base.toLowerCase() : base;
}

function baseNameDisplay(filePath: string): string {
  return path.basename(filePath).replace(/\.md$/i, '');
}

function listFirstLevelMarkdown(dirAbs: string): string[] {
  const entries = fs.readdirSync(dirAbs, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && isMarkdownFile(entry.name))
    .map((entry) => path.join(dirAbs, entry.name))
    .sort((a, b) => a.localeCompare(b));
}

function checkDirectoryWritable(targetDir: string): void {
  let probe = path.resolve(targetDir);
  while (!fs.existsSync(probe)) {
    const parent = path.dirname(probe);
    if (parent === probe) {
      break;
    }
    probe = parent;
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(probe);
  } catch {
    throw new Error(
      `destination is not writable: ${targetDir} (use --out to pick another directory)`,
    );
  }

  if (!stat.isDirectory()) {
    throw new Error(
      `destination parent is not a directory: ${targetDir} (use --out to pick another directory)`,
    );
  }

  try {
    fs.accessSync(probe, fs.constants.W_OK);
  } catch {
    throw new Error(
      `destination is not writable: ${targetDir} (use --out to pick another directory)`,
    );
  }
}

export function resolvePdfPlan(options: PdfCommandOptions): ResolvedPlan {
  const callerDir = path.resolve(options.cwd ?? process.cwd());
  const rawSources = options.sources.length > 0 ? options.sources : [callerDir];

  const mdFiles: string[] = [];
  const sourceDirs: string[] = [];
  let usedExplicitFiles = false;

  for (const rawSource of rawSources) {
    const resolved = path.resolve(callerDir, rawSource);
    if (!fs.existsSync(resolved)) {
      throw new Error(`source is not a directory or .md file: ${rawSource}`);
    }
    const stat = fs.statSync(resolved);
    if (stat.isDirectory()) {
      const dirFiles = listFirstLevelMarkdown(resolved);
      if (dirFiles.length > 0) {
        mdFiles.push(...dirFiles);
        sourceDirs.push(resolved);
      }
    } else if (stat.isFile() && isMarkdownFile(resolved)) {
      usedExplicitFiles = true;
      mdFiles.push(resolved);
      sourceDirs.push(path.dirname(resolved));
    } else {
      throw new Error(`source is not a directory or .md file: ${rawSource}`);
    }
  }

  const themes: SingleTheme[] =
    options.theme === 'both' ? ['light', 'dark'] : [options.theme];

  if (mdFiles.length === 0) {
    return {
      mdFiles: [],
      planned: [],
      skipped: [],
      destination: options.outDir ? path.resolve(callerDir, options.outDir) : callerDir,
      destinationExists: true,
      themes,
    };
  }

  // 同名输出文件冲突检测
  const seenBase = new Map<string, string>();
  for (const mdFile of mdFiles) {
    const key = baseNameKey(mdFile);
    const prev = seenBase.get(key);
    if (prev) {
      throw new Error(
        `duplicate file name: ${prev} and ${mdFile} would both write ${baseNameDisplay(mdFile)}.pdf`,
      );
    }
    seenBase.set(key, mdFile);
  }

  const uniqueDirs = [...new Set(sourceDirs)];
  let destination: string;
  if (options.outDir) {
    destination = path.resolve(callerDir, options.outDir);
  } else if (usedExplicitFiles) {
    destination = callerDir;
  } else if (uniqueDirs.length === 1) {
    destination = uniqueDirs[0];
  } else {
    destination = callerDir;
  }

  checkDirectoryWritable(destination);
  const destinationExists = fs.existsSync(destination) && fs.statSync(destination).isDirectory();

  const suffixes = options.theme === 'both' ? ['.light.pdf', '.dark.pdf'] : ['.pdf'];
  const planned: string[] = [];
  const skipped: string[] = [];

  if (options.noClobber) {
    for (const mdFile of mdFiles) {
      const base = baseNameDisplay(mdFile);
      const allExist = suffixes.every((suffix) => {
        const candidate = path.join(destination, `${base}${suffix}`);
        return fs.existsSync(candidate) && fs.statSync(candidate).isFile();
      });
      if (allExist) {
        skipped.push(mdFile);
      } else {
        planned.push(mdFile);
      }
    }
  } else {
    planned.push(...mdFiles);
  }

  return {
    mdFiles,
    planned,
    skipped,
    destination,
    destinationExists,
    themes,
  };
}

export async function runPdfCommand(options: PdfCommandOptions): Promise<number> {
  const plan = resolvePdfPlan(options);

  if (plan.mdFiles.length === 0) {
    console.log('no .md files found in the given source, nothing to convert');
    return 0;
  }

  if (!plan.destinationExists) {
    if (options.dryRun) {
      console.log(`would create destination: ${plan.destination}`);
    } else {
      fs.mkdirSync(plan.destination, { recursive: true });
    }
  }

  if (plan.planned.length === 0) {
    console.log('all documents already converted, nothing to do');
    console.log(`  destination: ${plan.destination}`);
    return 0;
  }

  console.log(`mdconv: type=pdf theme=${options.theme}`);
  console.log(`  destination: ${plan.destination}`);
  console.log(`  documents: ${plan.planned.length}`);
  for (const mdFile of plan.planned) {
    console.log(`    - ${mdFile}`);
  }
  for (const mdFile of plan.skipped) {
    console.log(`    - ${mdFile} (skipped, PDF exists)`);
  }

  if (options.dryRun) {
    console.log('dry run: nothing was converted');
    return 0;
  }

  const resourceDir = resolveResourceDir();
  const cacheRoot = resolveCacheDir(options.cacheDir);
  const mediaType = process.env.MD2PDF_MEDIA_TYPE === 'screen' ? 'screen' : 'print';

  const session = await launchBrowser({
    chromePath: options.chromePath,
    noSandbox: options.noSandbox,
  });
  const server = await startRenderServer(resourceDir);

  let mermaidFailed = 0;
  let total = 0;
  let failed = 0;
  const failedItems: string[] = [];
  let linkFailed = 0;
  const linkFailedItems: string[] = [];

  try {
    // 1. Mermaid 预渲染（复用同一浏览器实例）
    const mermaidSources = collectMermaidSources(plan.planned);
    if (mermaidSources.length > 0) {
      console.log('Pre-rendering mermaid diagrams...');
      for (const themeName of plan.themes) {
        try {
          const result = await preRenderMermaidTheme(session.browser, {
            theme: themeName,
            codes: mermaidSources,
            cacheRoot,
            resourceDir,
          });
          const parts: string[] = [];
          if (result.rendered > 0) parts.push(`${result.rendered} rendered`);
          if (result.cached > 0) parts.push(`${result.cached} cached`);
          if (result.failed > 0) parts.push(`${result.failed} failed`);
          console.log(`    mermaid [${themeName}]: ${parts.join(', ')}`);
          if (result.failed > 0) {
            mermaidFailed += 1;
          }
        } catch (error) {
          mermaidFailed += 1;
          const msg = error instanceof Error ? error.message : String(error);
          console.error(`    mermaid [${themeName}] batch failed: ${msg}`);
        }
      }
    }

    // 2. 逐文件 × 逐主题生成 PDF
    for (const mdFile of plan.planned) {
      const base = baseNameDisplay(mdFile);
      const sourceDir = path.dirname(mdFile);
      const markdown = fs.readFileSync(mdFile, 'utf8');

      for (const themeName of plan.themes) {
        const linkSuffix = options.theme === 'both' ? `.${themeName}.pdf` : '.pdf';
        const defaultTarget = path.join(plan.destination, `${base}${linkSuffix}`);

        const rendered = renderMarkdownDocument({
          markdown,
          filePath: mdFile,
          sourceDir,
          outputDir: plan.destination,
          theme: themeName,
          linkSuffix,
          cacheRoot,
        });

        const target = rendered.frontMatterDest
          ? path.resolve(sourceDir, rendered.frontMatterDest)
          : defaultTarget;

        total += 1;
        console.log(`==> [${themeName}] ${mdFile} -> ${target}`);

        // 清理旧产物
        fs.rmSync(target, { force: true });
        fs.mkdirSync(path.dirname(target), { recursive: true });

        try {
          await printHtmlToPdf(session.browser, server, {
            html: rendered.html,
            sourceDir,
            destPath: target,
            mediaType,
          });
        } catch (error) {
          fs.rmSync(target, { force: true });
          failed += 1;
          const msg = error instanceof Error ? error.message : String(error);
          failedItems.push(`${mdFile} (${themeName}): ${msg}`);
          console.error(`    conversion failed: ${msg}`);
          continue;
        }

        if (!fs.existsSync(target)) {
          failed += 1;
          failedItems.push(`${mdFile} (${themeName}): no PDF generated`);
          console.error(`    generated PDF not found: ${target}`);
          continue;
        }

        if (options.relativeLinks) {
          try {
            const { changed, keptAbsolute } = await relativizePdfLinks(target);
            const note =
              keptAbsolute > 0
                ? `, ${keptAbsolute} kept absolute (outside output folder)`
                : '';
            console.log(`    relative links: ${changed}${note}`);
          } catch (error) {
            linkFailed += 1;
            linkFailedItems.push(target);
            const msg = error instanceof Error ? error.message : String(error);
            console.error(`    failed to rewrite relative links: ${target}: ${msg}`);
          }
        }

        console.log('    done');
      }
    }
  } finally {
    await server.close();
    await session.close();
  }

  console.log('');
  if (mermaidFailed > 0) {
    console.error(
      `Warning: ${mermaidFailed} mermaid theme batch(es) failed; diagrams fall back to code blocks`,
    );
  }

  if (linkFailed > 0) {
    console.error(
      `Warning: failed to rewrite relative links in ${linkFailed} PDF(s); links kept as absolute file:// URIs`,
    );
    for (const item of linkFailedItems) {
      console.error(`  not rewritten: ${item}`);
    }
  }

  if (failed > 0) {
    console.log(`Completed: ${total - failed} / ${total} PDF(s)`);
    for (const item of failedItems) {
      console.log(`  failed: ${item}`);
    }
    return 1;
  }

  console.log('mdconv: done');
  console.log(`  converted: ${plan.planned.length} (${total} PDF(s))`);
  if (plan.skipped.length > 0) {
    console.log(`  skipped: ${plan.skipped.length}`);
  }
  return 0;
}
