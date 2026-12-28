import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Browser } from 'puppeteer-core';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.eot': 'application/vnd.ms-fontobject',
};

function safeJoin(baseDir: string, relativeUrlPath: string): string | undefined {
  let decoded: string;
  try {
    decoded = decodeURIComponent(relativeUrlPath);
  } catch {
    return undefined;
  }
  const normalizedBase = path.resolve(baseDir);
  const candidate = path.resolve(normalizedBase, decoded.replace(/^\/+/, ''));
  if (candidate !== normalizedBase && !candidate.startsWith(normalizedBase + path.sep)) {
    return undefined;
  }
  return candidate;
}

export interface RenderServer {
  port: number;
  setDocument: (html: string, sourceDir: string) => void;
  close: () => Promise<void>;
}

/**
 * 本地仅监听 127.0.0.1 随机端口的静态资源服务，供无头浏览器加载
 * 离线 assets/、styles/ 以及源 Markdown 相对路径图片。
 */
export async function startRenderServer(resourceDir: string): Promise<RenderServer> {
  const assetsDir = path.join(resourceDir, 'assets');
  const stylesDir = path.join(resourceDir, 'styles');

  let currentHtml = '';
  let currentSourceDir = resourceDir;

  const server = http.createServer((req, res) => {
    const rawUrl = req.url || '/';
    const pathname = rawUrl.split(/[?#]/, 1)[0];

    if (pathname === '/__md2pdf_doc__') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(currentHtml);
      return;
    }

    let filePath: string | undefined;
    if (pathname.startsWith('/__md2pdf_assets__/')) {
      filePath = safeJoin(assetsDir, pathname.slice('/__md2pdf_assets__/'.length));
    } else if (pathname.startsWith('/__md2pdf_styles__/')) {
      filePath = safeJoin(stylesDir, pathname.slice('/__md2pdf_styles__/'.length));
    } else {
      filePath = safeJoin(currentSourceDir, pathname);
    }

    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    fs.createReadStream(filePath).pipe(res);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address() as AddressInfo;

  return {
    port: address.port,
    setDocument(html: string, sourceDir: string) {
      currentHtml = html;
      currentSourceDir = sourceDir;
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export async function printHtmlToPdf(
  browser: Browser,
  server: RenderServer,
  options: {
    html: string;
    sourceDir: string;
    destPath: string;
    mediaType?: 'print' | 'screen';
  },
): Promise<void> {
  server.setDocument(options.html, options.sourceDir);
  const page = await browser.newPage();

  try {
    await page.emulateMediaType(options.mediaType ?? 'print');
    await page.goto(`http://127.0.0.1:${server.port}/__md2pdf_doc__`, {
      waitUntil: 'networkidle0',
    });

    await page.pdf({
      path: options.destPath,
      printBackground: true,
      format: 'A4',
      margin: {
        top: '20mm',
        right: '18mm',
        bottom: '20mm',
        left: '18mm',
      },
    });
  } finally {
    await page.close();
  }
}
