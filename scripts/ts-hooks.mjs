import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const PROJECT_ROOT = new URL('../', import.meta.url);
const TS_EXTENSIONS = ['.ts', '.tsx', '.mts'];

function findTsFileUrl(baseUrl) {
  const tryUrls = [baseUrl];
  for (const ext of TS_EXTENSIONS) {
    tryUrls.push(new URL(`${baseUrl.href}${ext}`));
  }
  for (const ext of TS_EXTENSIONS) {
    const slashHref = baseUrl.href.endsWith('/') ? baseUrl.href : `${baseUrl.href}/`;
    tryUrls.push(new URL(`${slashHref}index${ext}`));
  }

  for (const candidate of tryUrls) {
    try {
      const filePath = fileURLToPath(candidate);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        if (TS_EXTENSIONS.some((ext) => filePath.endsWith(ext))) {
          return candidate.href;
        }
      }
    } catch {
      // Ignore invalid paths
    }
  }
  return null;
}

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('@/')) {
    const mappedUrl = new URL(`./src/${specifier.slice(2)}`, PROJECT_ROOT);
    const resolvedTs = findTsFileUrl(mappedUrl);
    if (resolvedTs) {
      return { url: resolvedTs, format: 'module', shortCircuit: true };
    }
  }

  if (
    (specifier.startsWith('./') || specifier.startsWith('../')) &&
    context.parentURL?.startsWith(PROJECT_ROOT.href) &&
    !context.parentURL.includes('/node_modules/')
  ) {
    const candidateUrl = new URL(specifier, context.parentURL);
    const resolvedTs = findTsFileUrl(candidateUrl);
    if (resolvedTs) {
      return { url: resolvedTs, format: 'module', shortCircuit: true };
    }
  }

  return nextResolve(specifier, context);
}

export async function load(url, context, nextLoad) {
  if (
    !url.includes('/node_modules/') &&
    TS_EXTENSIONS.some((ext) => url.endsWith(ext))
  ) {
    const filePath = fileURLToPath(new URL(url));
    const source = fs.readFileSync(filePath, 'utf8');
    const { outputText } = ts.transpileModule(source, {
      fileName: filePath,
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  }

  return nextLoad(url, context);
}
