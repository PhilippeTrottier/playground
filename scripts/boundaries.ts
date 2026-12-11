import { readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import ts from 'typescript';
import postcss from 'postcss';

export async function sourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const file = path.join(directory, entry.name);
    if (entry.name === 'package.json' || entry.name === 'node_modules') throw new Error(`Use the root package manifest and dependencies: ${file}`);
    if (entry.isSymbolicLink()) throw new Error(`Source symlinks are not supported: ${file}`);
    if (entry.isDirectory()) files.push(...await sourceFiles(file));
    else if (/\.(?:[cm]?[jt]sx?|css)$/.test(file)) files.push(file);
  }
  return files;
}

function owner(root: string, file: string): string {
  const relative = path.relative(root, file).replaceAll('\\', '/');
  const parts = relative.split('/');
  if (parts[0] === 'experiments') return `experiment:${parts[1] ?? ''}`;
  if (relative.startsWith('src/shared/')) return 'shared';
  if (relative.startsWith('src/gallery/')) return 'gallery';
  return 'other';
}

export function checkReference(root: string, importer: string, specifier: string): string | undefined {
  const origin = owner(root, importer);
  if (/^(?:https?:|data:|\/\/)/.test(specifier)) return 'Remote code/assets are not allowed in imports.';
  const testSource = /\.test\.tsx?$/.test(importer);
  if (specifier.startsWith('node:') || builtinModules.includes(specifier)) return testSource ? undefined : 'Browser code cannot import Node builtins.';
  const clean = specifier.split(/[?#]/)[0] ?? specifier;
  let target: string | undefined;
  if (clean.startsWith('.')) target = path.resolve(path.dirname(importer), clean);
  else if (clean.startsWith('/')) target = path.join(root, clean);
  else {
    const resolved = ts.resolveModuleName(clean, importer, { moduleResolution: ts.ModuleResolutionKind.Bundler, jsx: ts.JsxEmit.ReactJSX }, ts.sys).resolvedModule;
    if (resolved && !resolved.isExternalLibraryImport) target = resolved.resolvedFileName;
    else if (!resolved && clean.startsWith('@')) {
      // Scoped npm packages are allowed; unresolved aliases will also fail type checking/build.
      return undefined;
    }
  }
  if (!target) return undefined;
  if (!testSource && /\.test(?:\.tsx?)?$/.test(target)) return 'Browser code cannot import test modules.';
  const destination = owner(root, target);
  if (origin.startsWith('experiment:') && destination !== origin && destination !== 'shared') return 'Experiments may import only their own files and src/shared.';
  if (origin === 'shared' && destination !== 'shared') return 'Shared code cannot import experiments or gallery code.';
  if (origin === 'gallery' && destination !== 'gallery' && destination !== 'shared') return 'Gallery code may import only gallery/shared code, never experiments.';
  if (origin.startsWith('experiment:') && clean.endsWith('.css') && !clean.endsWith('.module.css')) return 'Experiment styles must be CSS Modules.';
  return undefined;
}

export async function validateBoundaries(root: string): Promise<void> {
  const files = [...await sourceFiles(path.join(root, 'src')), ...await sourceFiles(path.join(root, 'experiments'))];
  const errors: string[] = [];
  for (const file of files) {
    const text = await readFile(file, 'utf8');
    const relative = path.relative(root, file);
    const experiment = owner(root, file).startsWith('experiment:');
    const report = (message: string): void => { errors.push(`${relative}: ${message}`); };
    const reference = (specifier: string): void => {
      const problem = checkReference(root, file, specifier);
      if (problem) report(`${problem} (${specifier})`);
    };
    if (file.endsWith('.css')) {
      if (experiment && !file.endsWith('.module.css')) report('Experiment styles must be CSS Modules.');
      const css = postcss.parse(text, { from: file });
      css.walkRules((rule) => {
        if (experiment && /:global|:root|(^|[\s,>+~])(?:html|body)(?=[\s,.:#[>+~]|$)/.test(rule.selector)) report('Experiment CSS must not target global document or shell styles.');
        const parent = rule.parent;
        const keyframe = parent?.type === 'atrule' && /keyframes$/.test(parent.name);
        if (experiment && !keyframe && parent?.type !== 'rule' && !/^\s*[.#][a-zA-Z_]/.test(rule.selector)) {
          report('Anchor CSS selectors with a local class or ID; bare element/universal selectors leak outside the experiment.');
        }
        if (experiment && !keyframe && /,\s*(?:[a-zA-Z*]|:global)/.test(rule.selector)) {
          report('Every selector in a comma-separated list must be locally scoped.');
        }
      });
      css.walkAtRules('import', (rule) => {
        const match = /(?:url\(\s*)?["']([^"']+)["']/.exec(rule.params);
        if (match?.[1]) reference(match[1]);
        else report('CSS imports must use a quoted literal path.');
      });
      css.walkDecls((decl) => {
        for (const match of decl.value.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/g)) {
          const value = match[1];
          if (value && !value.startsWith('#') && !value.startsWith('data:image/')) reference(value);
        }
      });
      continue;
    }
    if (!/\.[jt]sx?$/.test(file)) { report('Use TypeScript source, not CJS/MJS modules.'); continue; }
    if (/\.jsx?$/.test(file)) report('Browser application code must use TypeScript.');
    const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    const literal = (node: ts.Node | undefined): void => {
      if (node && ts.isStringLiteralLike(node)) reference(node.text);
      else report('Module and asset references must be literal paths so isolation can be checked.');
    };
    function visit(node: ts.Node): void {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        if (node.moduleSpecifier) literal(node.moduleSpecifier);
      }
      if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) literal(node.moduleReference.expression);
      if (ts.isCallExpression(node)) {
        if (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require')) literal(node.arguments[0]);
        if (node.expression.getText(ast).startsWith('import.meta.glob')) report('Use literal imports; broad import globs can break experiment isolation.');
      }
      if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'URL' && node.arguments?.[1]?.getText(ast) === 'import.meta.url') literal(node.arguments[0]);
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
  if (existsSync(path.join(root, 'experiments', 'package.json'))) errors.push('Use one root package.json.');
  if (errors.length) throw new Error(errors.join('\n'));
}
