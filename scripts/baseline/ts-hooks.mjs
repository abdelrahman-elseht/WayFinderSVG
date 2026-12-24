// Lets plain Node run the app's own TypeScript modules: the tsconfig path aliases, imports without an extension and JSON imports.
// TypeScript is taken from the project (or a global install when the project's packages are not installed).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadTypescript() {
  try { return createRequire(path.join(ROOT, 'package.json'))('typescript'); } catch {
    const globalRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim();
    return createRequire(path.join(globalRoot, 'noop.js'))('typescript');
  }
}
const ts = loadTypescript();

const isFile = file => existsSync(file) && statSync(file).isFile();
const candidates = base => [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
const alias = specifier => {
  if (specifier.startsWith('@wayfinding/')) return path.join(ROOT, 'packages', specifier.slice('@wayfinding/'.length), 'src');
  if (specifier.startsWith('@data/')) return path.join(ROOT, 'data', specifier.slice('@data/'.length));
  if (specifier.startsWith('@content/')) return path.join(ROOT, 'content', specifier.slice('@content/'.length));
  return null;
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    const base = alias(specifier) ?? (specifier.startsWith('.') && context.parentURL?.startsWith('file:')
      ? path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier) : null);
    const found = base && candidates(base).find(isFile);
    return found ? { url: pathToFileURL(found).href, shortCircuit: true } : nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (!url.startsWith('file:') || url.includes('/node_modules/')) return nextLoad(url, context);
    const file = fileURLToPath(url);
    if (file.endsWith('.json')) return { format: 'module', source: `export default ${readFileSync(file, 'utf8')};`, shortCircuit: true };
    if (/\.tsx?$/.test(file)) {
      const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), {
        fileName: file, compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      });
      return { format: 'module', source: outputText, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
