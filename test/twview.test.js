'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const {
  parseTailwindConfig,
  buildAuditMarkdown,
  buildDiffMarkdown,
  buildDesignTokensMarkdown,
  buildDesignTokensCsv,
} = require('../src/twview');
const { TailwindViewModel } = require('../src/view');
const { editorHtml, csp } = require('../src/html');

const tsSample = fs.readFileSync(path.join(__dirname, '..', 'samples', 'tailwind.config.ts'), 'utf8');
const jsSample = fs.readFileSync(path.join(__dirname, '..', 'samples', 'tailwind.config.js'), 'utf8');
const cleanSample = fs.readFileSync(path.join(__dirname, '..', 'samples', 'clean.tailwind.config.mjs'), 'utf8');

test('parseTailwindConfig parses theme tokens, hex colors, content globs, plugins, safelist and findings', () => {
  const p = parseTailwindConfig(tsSample, 'tailwind.config.ts');
  assert.equal(p.meta.format, 'TypeScript (ESM)');
  assert.equal(p.meta.darkMode, 'class');
  assert.equal(p.meta.important, 'true');
  assert.equal(p.colors.length, 4);
  assert.equal(p.colors.find((c) => c.key === 'brand').hex, '#0EA5E9');
  assert.equal(p.spacing.length, 2);
  assert.equal(p.fonts.length, 2);
  assert.equal(p.screens.length, 2);
  assert.equal(p.contentGlobs.length, 3);
  assert.equal(p.plugins.length, 2);
  assert.equal(p.safelist.length, 2);

  const rules = new Set(p.findings.map((f) => f.rule));
  assert.ok(rules.has('broad-content-glob'));
  assert.ok(rules.has('broad-safelist-regex'));
  assert.ok(rules.has('important-global-true'));
});

test('parseTailwindConfig catches deprecated purge key and missing content paths', () => {
  const p = parseTailwindConfig(jsSample, 'tailwind.config.js');
  const rules = new Set(p.findings.map((f) => f.rule));
  assert.ok(rules.has('missing-content-paths'));
  assert.ok(rules.has('deprecated-purge-key'));
  assert.ok(rules.has('broad-safelist-regex'));
});

test('clean.tailwind.config.mjs produces zero static findings', () => {
  const p = parseTailwindConfig(cleanSample, 'clean.tailwind.config.mjs');
  assert.equal(p.findings.length, 0);
  assert.equal(p.stats.findingErrors, 0);
  assert.equal(p.stats.findingWarnings, 0);
  assert.equal(p.colors.length, 2);
});

test('TailwindViewModel filters by kind, findings and text', () => {
  const p = parseTailwindConfig(tsSample, 'tailwind.config.ts');
  const vm = new TailwindViewModel(p, 'tailwind.config.ts', tsSample.length);
  assert.equal(vm.totalCount(), p.rows.length);
  assert.equal(vm.setFilter({ kind: 'color' }), 4);
  assert.equal(vm.setFilter({ kind: 'plugin' }), 2);
  assert.ok(vm.setFilter({ kind: 'findings' }) >= 2);
  assert.ok(vm.setFilter({ text: 'jetbrains' }) >= 1);
  const d = vm.detail(1);
  assert.ok(d && d.name && Array.isArray(d.attrs));
});

test('audit, diff, and design token Markdown/CSV builders produce valid output', () => {
  const left = parseTailwindConfig(tsSample, 'tailwind.config.ts');
  const right = parseTailwindConfig(cleanSample, 'clean.tailwind.config.mjs');
  const audit = buildAuditMarkdown([{ fileName: 'tailwind.config.ts', parsed: left }]);
  assert.ok(audit.includes('# Tailwind CSS Performance, Purge and v4-Readiness Audit'));
  assert.ok(audit.includes('broad-content-glob'));

  const diff = buildDiffMarkdown('tailwind.config.ts', left, 'clean.tailwind.config.mjs', right);
  assert.ok(diff.includes('Color Token Changes'));
  assert.ok(diff.includes('Breakpoint Changes'));

  const md = buildDesignTokensMarkdown(left, 'tailwind.config.ts');
  assert.ok(md.includes('## Colors'));
  assert.ok(md.includes('#0EA5E9'));

  const csv = buildDesignTokensCsv(left);
  assert.ok(csv.startsWith('Category,Scope,Token,Value,Line\n'));
  assert.ok(csv.includes('brand,#0EA5E9'));
});

test('editorHtml enforces strict CSP with nonce', () => {
  const c = csp('vscode-webview:', 'abc123');
  assert.ok(c.includes("default-src 'none'"));
  assert.ok(c.includes("script-src 'nonce-abc123'"));
  const html = editorHtml({ cspSource: 'vscode-webview:', script: 'v.js', styleUri: 'v.css', title: 'tailwind.config.ts', nonce: 'abc123' });
  assert.ok(html.includes('nonce="abc123"'));
  assert.ok(html.includes('zovoTwview.getPro'));
});
