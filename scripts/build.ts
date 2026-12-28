import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outBase = path.join(rootDir, 'dist-pkg');

interface BuildTarget {
  id: 'windows' | 'linux';
  bunTarget: string;
  folderName: string;
  binaryName: string;
}

const TARGETS: Record<'windows' | 'linux', BuildTarget> = {
  windows: {
    id: 'windows',
    bunTarget: 'bun-windows-x64',
    folderName: 'mdconv-windows-x64',
    binaryName: 'mdconv.exe',
  },
  linux: {
    id: 'linux',
    bunTarget: 'bun-linux-x64',
    folderName: 'mdconv-linux-x64',
    binaryName: 'mdconv',
  },
};

function copyDir(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function copyRuntimeResources(targetDir: string): void {
  // 仅拷贝浏览器渲染所需的离线静态资源与样式
  const katexDest = path.join(targetDir, 'assets', 'katex');
  fs.mkdirSync(katexDest, { recursive: true });
  fs.copyFileSync(
    path.join(rootDir, 'assets', 'katex', 'katex.min.css'),
    path.join(katexDest, 'katex.min.css'),
  );
  fs.copyFileSync(
    path.join(rootDir, 'assets', 'katex', 'LICENSE'),
    path.join(katexDest, 'LICENSE'),
  );
  copyDir(path.join(rootDir, 'assets', 'katex', 'fonts'), path.join(katexDest, 'fonts'));

  copyDir(
    path.join(rootDir, 'assets', 'highlight'),
    path.join(targetDir, 'assets', 'highlight'),
  );
  copyDir(
    path.join(rootDir, 'assets', 'mermaid'),
    path.join(targetDir, 'assets', 'mermaid'),
  );
  copyDir(path.join(rootDir, 'styles'), path.join(targetDir, 'styles'));
}

async function buildTarget(target: BuildTarget): Promise<void> {
  const targetDir = path.join(outBase, target.folderName);
  const outfile = path.join(targetDir, target.binaryName);

  fs.rmSync(targetDir, { recursive: true, force: true });
  fs.mkdirSync(targetDir, { recursive: true });

  console.log(`Building ${target.folderName} (${target.bunTarget})...`);
  const proc = Bun.spawn(
    [
      'bun',
      'build',
      path.join(rootDir, 'app', 'cli.ts'),
      '--compile',
      `--target=${target.bunTarget}`,
      `--outfile=${outfile}`,
    ],
    {
      cwd: rootDir,
      stdout: 'inherit',
      stderr: 'inherit',
    },
  );

  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`bun build failed for ${target.folderName} with exit code ${exitCode}`);
  }

  copyRuntimeResources(targetDir);
  console.log(`Done: ${targetDir}`);
}

async function main(): Promise<void> {
  const arg = process.argv.find((a) => a.startsWith('--target='));
  const value = arg ? arg.slice('--target='.length) : 'all';

  const list: BuildTarget[] =
    value === 'windows'
      ? [TARGETS.windows]
      : value === 'linux'
        ? [TARGETS.linux]
        : value === 'all'
          ? [TARGETS.windows, TARGETS.linux]
          : (() => {
              throw new Error(`Unsupported --target value: ${value} (expected windows|linux|all)`);
            })();

  for (const target of list) {
    await buildTarget(target);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
