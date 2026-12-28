import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';

const KEY_ACTION = PDFName.of('A');
const KEY_SUBTYPE = PDFName.of('Subtype');
const KEY_TYPE = PDFName.of('S');
const KEY_URI = PDFName.of('URI');

const LINK_SUBTYPE = '/Link';
const URI_ACTION = '/URI';

function nameOf(value: unknown): string | undefined {
  if (!value) {
    return undefined;
  }
  if (typeof (value as { asString?: () => string }).asString === 'function') {
    return (value as { asString: () => string }).asString();
  }
  return String(value);
}

function textOf(value: unknown): string {
  if (typeof (value as { decodeText?: () => string }).decodeText === 'function') {
    return String((value as { decodeText: () => string }).decodeText());
  }
  return String(value).replace(/^\((.*)\)$/s, '$1');
}

export function toRelativeHref(pdfDir: string, targetPath: string): string | undefined {
  const relative = path.relative(pdfDir, targetPath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return undefined;
  }
  const encoded = relative.split(path.sep).map(encodeURIComponent).join('/');
  // 必须带 ./ 前缀：像 01-intuition.light.pdf 这种含多个点的相对地址，
  // Chrome 会当成域名解析成 http://01-intuition.light.pdf/。
  return `./${encoded}`;
}

export interface RelativizeResult {
  changed: number;
  keptAbsolute: number;
}

export async function relativizePdfLinks(pdfPath: string): Promise<RelativizeResult> {
  const absolutePdfPath = path.resolve(pdfPath);
  const pdfDir = path.dirname(absolutePdfPath);
  const original = await fs.promises.readFile(absolutePdfPath);
  const doc = await PDFDocument.load(original, { updateMetadata: false });
  const context = doc.context;

  let changed = 0;
  let keptAbsolute = 0;

  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!(annots instanceof PDFArray)) {
      continue;
    }

    for (let index = 0; index < annots.size(); index += 1) {
      const resolved = context.lookup(annots.get(index));
      if (!(resolved instanceof PDFDict)) {
        continue;
      }
      if (nameOf(resolved.lookup(KEY_SUBTYPE)) !== LINK_SUBTYPE) {
        continue;
      }

      const action = resolved.lookup(KEY_ACTION);
      if (!(action instanceof PDFDict)) {
        continue;
      }
      if (nameOf(action.lookup(KEY_TYPE)) !== URI_ACTION) {
        continue;
      }

      const uriValue = action.lookup(KEY_URI);
      if (!uriValue) {
        continue;
      }

      const uri = textOf(uriValue);
      if (!uri.startsWith('file://')) {
        continue;
      }

      let targetPath: string;
      try {
        targetPath = fileURLToPath(uri.split('#')[0]);
      } catch {
        keptAbsolute += 1;
        continue;
      }

      const href = toRelativeHref(pdfDir, path.resolve(targetPath));
      if (!href) {
        keptAbsolute += 1;
        continue;
      }

      action.set(KEY_URI, PDFString.of(href));
      changed += 1;
    }
  }

  if (changed === 0) {
    return { changed, keptAbsolute };
  }

  const bytes = await doc.save();
  const tempPath = `${absolutePdfPath}.links-${process.pid}.tmp`;
  await fs.promises.writeFile(tempPath, bytes);
  await fs.promises.rename(tempPath, absolutePdfPath);

  return { changed, keptAbsolute };
}
