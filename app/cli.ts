#!/usr/bin/env node
import pkg from '../package.json' with { type: 'json' };
import {
  type PdfCommandOptions,
  runPdfCommand,
  type ThemeOption,
} from './commands/pdf.js';

export interface ParsedCli {
  help: boolean;
  version: boolean;
  type?: string;
  options: PdfCommandOptions;
}

export function formatUsage(): string {
  return `Usage: mdconv <type> [options] [source ...]

Types:
  pdf               Convert Markdown files to PDF

Options:
  -o, --out <dir>                 Output directory (default: single source directory,
                                  otherwise the current working directory)
  -t, --theme <light|dark|both>   Theme, default light
      --no-clobber                Skip documents whose PDF already exists in the output directory
      --dry-run                   Print the resolved work without converting or writing files
      --no-sandbox                Launch browser with --no-sandbox (containers / CI)
      --no-relative-links         Keep absolute file:// links instead of relative links
      --chrome <path>             Explicit path to Chrome / Edge / Chromium executable
      --cache-dir <dir>           Override Mermaid pre-render cache directory
  -v, --version                   Show version
  -h, --help                      Show help

Source:
  A directory (its first-level *.md files) or explicit .md files.
  Defaults to the current working directory.

Examples:
  mdconv pdf
  mdconv pdf --theme both ./notes
  mdconv pdf --out ./exports ./notes
  mdconv pdf a.md b.md`;
}

export function parseCliArgs(argv: string[]): ParsedCli {
  let help = false;
  let version = false;
  let type: string | undefined;
  let outDir: string | undefined;
  let theme: ThemeOption = 'light';
  let noClobber = false;
  let dryRun = false;
  let noSandbox = false;
  let relativeLinks = true;
  let chromePath: string | undefined;
  let cacheDir: string | undefined;
  const sources: string[] = [];

  const requireValue = (flag: string, index: number): string => {
    if (index + 1 >= argv.length) {
      throw new Error(`option ${flag} requires an argument`);
    }
    return argv[index + 1];
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '-h' || arg === '--help') {
      help = true;
      continue;
    }
    if (arg === '-v' || arg === '--version') {
      version = true;
      continue;
    }
    if (arg === '-o' || arg === '--out') {
      outDir = requireValue(arg, i);
      i += 1;
      continue;
    }
    if (arg.startsWith('--out=')) {
      outDir = arg.slice('--out='.length);
      continue;
    }
    if (arg === '-t' || arg === '--theme') {
      const value = requireValue(arg, i);
      i += 1;
      if (value !== 'light' && value !== 'dark' && value !== 'both') {
        throw new Error(`theme must be light, dark or both, got: ${value}`);
      }
      theme = value;
      continue;
    }
    if (arg.startsWith('--theme=')) {
      const value = arg.slice('--theme='.length);
      if (value !== 'light' && value !== 'dark' && value !== 'both') {
        throw new Error(`theme must be light, dark or both, got: ${value}`);
      }
      theme = value;
      continue;
    }
    if (arg === '--no-clobber') {
      noClobber = true;
      continue;
    }
    if (arg === '--dry-run') {
      dryRun = true;
      continue;
    }
    if (arg === '--no-sandbox') {
      noSandbox = true;
      continue;
    }
    if (arg === '--no-relative-links') {
      relativeLinks = false;
      continue;
    }
    if (arg === '--chrome') {
      chromePath = requireValue(arg, i);
      i += 1;
      continue;
    }
    if (arg.startsWith('--chrome=')) {
      chromePath = arg.slice('--chrome='.length);
      continue;
    }
    if (arg === '--cache-dir') {
      cacheDir = requireValue(arg, i);
      i += 1;
      continue;
    }
    if (arg.startsWith('--cache-dir=')) {
      cacheDir = arg.slice('--cache-dir='.length);
      continue;
    }
    if (arg === '--') {
      for (let j = i + 1; j < argv.length; j += 1) {
        if (!type) {
          type = argv[j];
        } else {
          sources.push(argv[j]);
        }
      }
      break;
    }
    if (arg.startsWith('-')) {
      throw new Error(`unknown option: ${arg} (see --help)`);
    }

    if (!type) {
      type = arg;
    } else {
      sources.push(arg);
    }
  }

  return {
    help,
    version,
    type,
    options: {
      outDir,
      theme,
      noClobber,
      dryRun,
      noSandbox,
      relativeLinks,
      chromePath,
      cacheDir,
      sources,
    },
  };
}

export async function main(argv: string[]): Promise<number> {
  let parsed: ParsedCli;
  try {
    parsed = parseCliArgs(argv);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${msg}`);
    return 1;
  }

  if (parsed.help) {
    console.log(formatUsage());
    return 0;
  }

  if (parsed.version) {
    console.log(`mdconv ${pkg.version}`);
    return 0;
  }

  if (!parsed.type) {
    console.error(formatUsage());
    console.error('Error: missing output type (supported: pdf)');
    return 1;
  }

  if (parsed.type !== 'pdf') {
    console.error(`Error: unsupported type: ${parsed.type} (supported: pdf)`);
    return 1;
  }

  try {
    return await runPdfCommand(parsed.options);
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${msg}`);
    return 1;
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).then((code) => {
    process.exit(code);
  });
}
