import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer, { type Browser, type LaunchOptions } from 'puppeteer-core';

export interface BrowserSession {
  browser: Browser;
  executablePath: string;
  close: () => Promise<void>;
}

function isExecutableFile(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      return false;
    }
    if (process.platform !== 'win32') {
      fs.accessSync(filePath, fs.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

function findInPath(commands: string[]): string | undefined {
  const pathEnv = process.env.PATH || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const exts =
    process.platform === 'win32'
      ? (process.env.PATHEXT || '.EXE;.CMD;.BAT').split(';').filter(Boolean)
      : [''];

  for (const cmd of commands) {
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir, cmd.endsWith(ext) ? cmd : `${cmd}${ext}`);
        if (isExecutableFile(candidate)) {
          return candidate;
        }
      }
    }
  }
  return undefined;
}

/**
 * 跨平台探测本机已安装的 Chrome / Edge / Chromium 可执行文件路径。
 */
export function detectBrowserPath(explicitPath?: string): string {
  const override = explicitPath || process.env.MD2PDF_CHROME_PATH;
  if (override) {
    const resolved = path.resolve(override);
    if (isExecutableFile(resolved)) {
      return resolved;
    }
    throw new Error(`Specified browser executable not found: ${resolved}`);
  }

  if (process.platform === 'win32') {
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const programFilesX86 =
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localAppData =
      process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');

    const winCandidates = [
      path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(programFiles, 'Chromium', 'Application', 'chrome.exe'),
    ];

    for (const candidate of winCandidates) {
      if (isExecutableFile(candidate)) {
        return candidate;
      }
    }

    const fromPath = findInPath(['chrome', 'msedge', 'chromium']);
    if (fromPath) {
      return fromPath;
    }
  } else if (process.platform === 'darwin') {
    const macCandidates = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ];
    for (const candidate of macCandidates) {
      if (isExecutableFile(candidate)) {
        return candidate;
      }
    }
  } else {
    const fromPath = findInPath([
      'google-chrome',
      'google-chrome-stable',
      'chromium',
      'chromium-browser',
      'microsoft-edge',
      'microsoft-edge-stable',
    ]);
    if (fromPath) {
      return fromPath;
    }

    const linuxCandidates = [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/usr/bin/microsoft-edge',
      '/snap/bin/chromium',
    ];
    for (const candidate of linuxCandidates) {
      if (isExecutableFile(candidate)) {
        return candidate;
      }
    }
  }

  throw new Error(
    'No Chrome, Edge, or Chromium browser found. Install Chrome/Edge/Chromium or specify one with --chrome <path> (or MD2PDF_CHROME_PATH).',
  );
}

export async function launchBrowser(options: {
  chromePath?: string;
  noSandbox?: boolean;
}): Promise<BrowserSession> {
  const executablePath = detectBrowserPath(options.chromePath);
  const args: string[] = [];
  let tempDir: string | undefined;

  if (options.noSandbox) {
    args.push('--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage');
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'md2pdf-chrome-'));
  }

  const launchOpts: LaunchOptions = {
    executablePath,
    headless: true,
    args,
  };

  if (tempDir) {
    launchOpts.userDataDir = path.join(tempDir, 'profile');
  }

  const browser = await puppeteer.launch(launchOpts);

  return {
    browser,
    executablePath,
    close: async () => {
      try {
        await browser.close();
      } finally {
        if (tempDir) {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      }
    },
  };
}
