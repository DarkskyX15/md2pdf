import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function hasResources(dir: string): boolean {
  return (
    fs.existsSync(path.join(dir, 'assets', 'katex', 'katex.min.css')) &&
    fs.existsSync(path.join(dir, 'styles', 'base.css'))
  );
}

/**
 * 定位包含 assets/ 与 styles/ 的资源根目录。
 * 同时兼容：
 * 1. 显式环境变量 MD2PDF_RESOURCE_DIR
 * 2. Bun 单文件编译产物（资源与可执行文件同级，且支持软链调用）
 * 3. 开发态 / npm 全局安装态（相对源码或 dist-cli 目录）
 */
export function resolveResourceDir(): string {
  const candidates: string[] = [];

  if (process.env.MD2PDF_RESOURCE_DIR) {
    candidates.push(path.resolve(process.env.MD2PDF_RESOURCE_DIR));
  }

  try {
    const realExec = fs.realpathSync(process.execPath);
    const execDir = path.dirname(realExec);
    candidates.push(execDir);
    candidates.push(path.resolve(execDir, '..'));
  } catch {
    // ignore
  }

  try {
    const currentDir = path.dirname(fileURLToPath(import.meta.url));
    candidates.push(path.resolve(currentDir, '..'));
    candidates.push(path.resolve(currentDir, '..', '..'));
  } catch {
    // ignore
  }

  candidates.push(process.cwd());

  for (const dir of candidates) {
    if (hasResources(dir)) {
      return dir;
    }
  }

  throw new Error(
    `Could not locate assets/ and styles/ directories. Checked:\n  - ${candidates.join('\n  - ')}\nSet MD2PDF_RESOURCE_DIR to override.`,
  );
}

/**
 * 解析 Mermaid 预渲染缓存目录。
 * 优先级：显式参数 > MD2PDF_MERMAID_CACHE > OS 标准用户缓存目录。
 */
export function resolveCacheDir(explicitCacheDir?: string): string {
  if (explicitCacheDir) {
    return path.resolve(explicitCacheDir);
  }
  if (process.env.MD2PDF_MERMAID_CACHE) {
    return path.resolve(process.env.MD2PDF_MERMAID_CACHE);
  }

  if (process.platform === 'win32') {
    const localAppData =
      process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(localAppData, 'md2pdf', 'cache', 'mermaid');
  }

  const xdgCache = process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(xdgCache, 'md2pdf', 'mermaid');
}
