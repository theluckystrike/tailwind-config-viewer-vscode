'use strict';
// Offline static parser and analyzer for tailwind.config.{js,ts,mjs,cjs}.
// Zero Node/Tailwind CLI execution, zero eval, zero network calls.

function lineAt(text, pos) {
  let line = 1;
  for (let i = 0; i < pos && i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function stripCommentsPreserveLines(src) {
  let out = '';
  let i = 0;
  let inStr = null;
  let inRegex = false;
  while (i < src.length) {
    const ch = src[i];
    const nx = src[i + 1];
    if (inStr) {
      out += ch;
      if (ch === '\\' && i + 1 < src.length) {
        out += src[i + 1];
        i += 2;
        continue;
      }
      if (ch === inStr) inStr = null;
      i += 1;
      continue;
    }
    if (inRegex) {
      out += ch;
      if (ch === '\\' && i + 1 < src.length) {
        out += src[i + 1];
        i += 2;
        continue;
      }
      if (ch === '/') inRegex = false;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '/' && nx === '/') {
      while (i < src.length && src[i] !== '\n') { out += ' '; i += 1; }
      continue;
    }
    if (ch === '/' && nx === '*') {
      out += '  ';
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
        out += src[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < src.length) { out += '  '; i += 2; }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function findBalanced(src, openIdx, openCh, closeCh) {
  let depth = 0;
  let inStr = null;
  for (let i = openIdx; i < src.length; i += 1) {
    const ch = src[i];
    if (inStr) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === openCh) depth += 1;
    else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findPropertyBlock(src, propName, openCh, closeCh, startFrom = 0) {
  const re = new RegExp(`(?:^|[\\s,{;])${propName}\\s*:\\s*\\${openCh}`, 'gm');
  re.lastIndex = startFrom;
  const m = re.exec(src);
  if (!m) return null;
  const openIdx = m.index + m[0].length - 1;
  const closeIdx = findBalanced(src, openIdx, openCh, closeCh);
  if (closeIdx === -1) return null;
  return {
    start: openIdx,
    end: closeIdx,
    line: lineAt(src, m.index),
    body: src.slice(openIdx + 1, closeIdx),
    raw: src.slice(openIdx, closeIdx + 1),
  };
}

function splitTopLevelItems(body) {
  const items = [];
  let depthBrace = 0;
  let depthBrack = 0;
  let depthParen = 0;
  let inStr = null;
  let start = 0;
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (inStr) {
      if (ch === '\\') { i += 1; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depthBrace += 1;
    else if (ch === '}') depthBrace -= 1;
    else if (ch === '[') depthBrack += 1;
    else if (ch === ']') depthBrack -= 1;
    else if (ch === '(') depthParen += 1;
    else if (ch === ')') depthParen -= 1;
    else if (ch === ',' && depthBrace === 0 && depthBrack === 0 && depthParen === 0) {
      const seg = body.slice(start, i);
      if (seg.trim()) items.push({ text: seg, offset: start });
      start = i + 1;
    }
  }
  const tail = body.slice(start);
  if (tail.trim()) items.push({ text: tail, offset: start });
  return items;
}

function unquote(s) {
  const t = String(s || '').trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'")) || (t.startsWith('`') && t.endsWith('`'))) {
    return t.slice(1, -1);
  }
  return t;
}

function isHexColor(val) {
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(String(val || '').trim());
}

function extractFlatObjectEntries(body, baseOffset, fullSrc, prefix = '') {
  const out = [];
  const items = splitTopLevelItems(body);
  for (const item of items) {
    const trimmed = item.text.trim();
    const colonIdx = (() => {
      let inStr = null;
      let d = 0;
      for (let i = 0; i < trimmed.length; i += 1) {
        const ch = trimmed[i];
        if (inStr) {
          if (ch === '\\') { i += 1; continue; }
          if (ch === inStr) inStr = null;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { inStr = ch; continue; }
        if (ch === '{' || ch === '[' || ch === '(') d += 1;
        else if (ch === '}' || ch === ']' || ch === ')') d -= 1;
        else if (ch === ':' && d === 0) return i;
      }
      return -1;
    })();
    if (colonIdx === -1) continue;
    const rawKey = trimmed.slice(0, colonIdx).trim();
    const key = unquote(rawKey);
    const valRaw = trimmed.slice(colonIdx + 1).trim();
    const absPos = baseOffset + item.offset + item.text.indexOf(trimmed);
    const line = lineAt(fullSrc, absPos);
    const fullKey = prefix ? (key === 'DEFAULT' ? prefix : `${prefix}-${key}`) : key;

    if (valRaw.startsWith('{') && valRaw.endsWith('}')) {
      const inner = valRaw.slice(1, -1);
      const innerStart = absPos + trimmed.indexOf(valRaw) + 1;
      const nested = extractFlatObjectEntries(inner, innerStart, fullSrc, fullKey);
      if (nested.length) {
        out.push(...nested);
      } else {
        out.push({ key: fullKey, value: valRaw, line, raw: trimmed });
      }
    } else if (valRaw.startsWith('[') && valRaw.endsWith(']')) {
      const arrItems = splitTopLevelItems(valRaw.slice(1, -1)).map((x) => unquote(x.text));
      out.push({ key: fullKey, value: arrItems.join(', '), line, raw: trimmed });
    } else {
      out.push({ key: fullKey, value: unquote(valRaw), line, raw: trimmed });
    }
  }
  return out;
}

function parseScalarProp(src, propName) {
  const re = new RegExp(`(?:^|[\\s,{;])${propName}\\s*:\\s*([^,\\n}\\]]+)`, 'm');
  const m = re.exec(src);
  if (!m) return null;
  const val = unquote(m[1].trim());
  return { value: val, line: lineAt(src, m.index), raw: `${propName}: ${m[1].trim()}` };
}

function parseTailwindConfig(bufOrStr, fileName = 'tailwind.config.js') {
  const raw = Buffer.isBuffer(bufOrStr) ? bufOrStr.toString('utf8') : String(bufOrStr || '');
  const totalLines = raw ? raw.split(/\r?\n/).length : 0;
  const clean = stripCommentsPreserveLines(raw);

  const ext = (fileName.match(/\.([a-z]+)$/i) || ['', 'js'])[1].toLowerCase();
  const format = ext === 'ts' ? 'TypeScript (ESM)' : (ext === 'mjs' ? 'ESM (.mjs)' : (ext === 'cjs' ? 'CommonJS (.cjs)' : (/export\s+default\b/.test(clean) ? 'JavaScript (ESM)' : 'JavaScript (CJS)')));

  // Dark mode
  let darkMode = 'media (default)';
  let darkModeLine = 1;
  const dmArr = findPropertyBlock(clean, 'darkMode', '[', ']');
  if (dmArr) {
    const parts = splitTopLevelItems(dmArr.body).map((x) => unquote(x.text));
    darkMode = parts.join(', ');
    darkModeLine = dmArr.line;
  } else {
    const dmScalar = parseScalarProp(clean, 'darkMode');
    if (dmScalar) {
      darkMode = dmScalar.value;
      darkModeLine = dmScalar.line;
    }
  }

  const importantProp = parseScalarProp(clean, 'important');
  const prefixProp = parseScalarProp(clean, 'prefix');

  // Content globs (and deprecated purge key)
  const contentGlobs = [];
  let hasContentKey = false;
  const contentArr = findPropertyBlock(clean, 'content', '[', ']');
  if (contentArr) {
    hasContentKey = true;
    for (const item of splitTopLevelItems(contentArr.body)) {
      const t = item.text.trim();
      const val = unquote(t);
      if (val) {
        contentGlobs.push({
          glob: val,
          line: lineAt(clean, contentArr.start + 1 + item.offset),
          raw: t,
        });
      }
    }
  } else {
    const contentObj = findPropertyBlock(clean, 'content', '{', '}');
    if (contentObj) {
      hasContentKey = true;
      const filesArr = findPropertyBlock(contentObj.body, 'files', '[', ']');
      if (filesArr) {
        for (const item of splitTopLevelItems(filesArr.body)) {
          const val = unquote(item.text.trim());
          if (val) {
            contentGlobs.push({
              glob: val,
              line: lineAt(clean, contentObj.start + 1 + filesArr.start + 1 + item.offset),
              raw: item.text.trim(),
            });
          }
        }
      }
    }
  }

  let purgeKey = null;
  const purgeArr = findPropertyBlock(clean, 'purge', '[', ']');
  const purgeObj = !purgeArr ? findPropertyBlock(clean, 'purge', '{', '}') : null;
  if (purgeArr || purgeObj) {
    const p = purgeArr || purgeObj;
    purgeKey = { line: p.line, raw: p.raw.slice(0, 140) };
  }

  // Theme tokens: colors, spacing, fontFamily, screens (both direct under theme and inside theme.extend)
  const colors = [];
  const spacing = [];
  const fonts = [];
  const screens = [];

  const themeBlock = findPropertyBlock(clean, 'theme', '{', '}');
  if (themeBlock) {
    const extendBlock = findPropertyBlock(themeBlock.body, 'extend', '{', '}');
    const scopes = [];
    if (extendBlock) {
      scopes.push({ scope: 'extend', body: extendBlock.body, baseOffset: themeBlock.start + 1 + extendBlock.start + 1 });
      // Also parse non-extend keys by blanking out extend block
      const withoutExtend = themeBlock.body.slice(0, extendBlock.start) + ' '.repeat(extendBlock.end - extendBlock.start + 1) + themeBlock.body.slice(extendBlock.end + 1);
      scopes.unshift({ scope: 'override', body: withoutExtend, baseOffset: themeBlock.start + 1 });
    } else {
      scopes.push({ scope: 'override', body: themeBlock.body, baseOffset: themeBlock.start + 1 });
    }

    for (const sc of scopes) {
      const colBlk = findPropertyBlock(sc.body, 'colors', '{', '}');
      if (colBlk) {
        for (const e of extractFlatObjectEntries(colBlk.body, sc.baseOffset + colBlk.start + 1, clean)) {
          colors.push({ ...e, scope: sc.scope, hex: isHexColor(e.value) ? e.value : null });
        }
      }
      const spBlk = findPropertyBlock(sc.body, 'spacing', '{', '}');
      if (spBlk) {
        for (const e of extractFlatObjectEntries(spBlk.body, sc.baseOffset + spBlk.start + 1, clean)) {
          spacing.push({ ...e, scope: sc.scope });
        }
      }
      const ffBlk = findPropertyBlock(sc.body, 'fontFamily', '{', '}');
      if (ffBlk) {
        for (const e of extractFlatObjectEntries(ffBlk.body, sc.baseOffset + ffBlk.start + 1, clean)) {
          fonts.push({ ...e, scope: sc.scope });
        }
      }
      const scrBlk = findPropertyBlock(sc.body, 'screens', '{', '}');
      if (scrBlk) {
        for (const e of extractFlatObjectEntries(scrBlk.body, sc.baseOffset + scrBlk.start + 1, clean)) {
          screens.push({ ...e, scope: sc.scope });
        }
      }
    }
  }

  // Plugins
  const plugins = [];
  const pluginsArr = findPropertyBlock(clean, 'plugins', '[', ']');
  if (pluginsArr) {
    for (const item of splitTopLevelItems(pluginsArr.body)) {
      const t = item.text.trim();
      if (!t) continue;
      const reqMatch = t.match(/require\s*\(\s*['"]([^'"]+)['"]\s*\)/);
      const name = reqMatch ? reqMatch[1] : t.replace(/\s+/g, ' ').slice(0, 80);
      plugins.push({
        name,
        line: lineAt(clean, pluginsArr.start + 1 + item.offset),
        raw: t,
      });
    }
  }

  // Safelist
  const safelist = [];
  const safeArr = findPropertyBlock(clean, 'safelist', '[', ']');
  if (safeArr) {
    for (const item of splitTopLevelItems(safeArr.body)) {
      const t = item.text.trim();
      if (!t) continue;
      const line = lineAt(clean, safeArr.start + 1 + item.offset);
      const patMatch = t.match(/pattern\s*:\s*(\/[^/\n]+\/[gimsuy]*)/);
      const varMatch = t.match(/variants\s*:\s*\[([^\]]*)\]/);
      if (patMatch) {
        safelist.push({
          entry: patMatch[1],
          kind: 'pattern',
          variants: varMatch ? varMatch[1].replace(/['"\s]/g, '') : '',
          line,
          raw: t,
        });
      } else {
        safelist.push({
          entry: unquote(t),
          kind: 'class',
          variants: '',
          line,
          raw: t,
        });
      }
    }
  }

  // Static findings
  const findings = [];
  const addFinding = (severity, category, rule, line, target, message) => {
    findings.push({ severity, category, rule, line, target, message });
  };

  if (!hasContentKey || contentGlobs.length === 0) {
    addFinding(
      'error',
      'content',
      'missing-content-paths',
      1,
      'content',
      'No content globs configured. Tailwind will purge utility classes or emit an empty stylesheet.',
    );
  }

  for (const c of contentGlobs) {
    const g = c.glob.trim();
    if (/^\.?\/?\*\*\/\*(\.\*)?$/.test(g) || /(?:^|\/)\*\*\/\*(?:\.\{[^}]*\})?$/.test(g) && !/(?:src|app|pages|components|lib|views|templates|public)\//i.test(g)) {
      addFinding(
        'error',
        'performance',
        'broad-content-glob',
        c.line,
        g,
        `Overly broad content glob "${g}" scans too many files (including build artifacts or node_modules) and slows down CSS compilation.`,
      );
    } else if (/node_modules/i.test(g) && !g.startsWith('!')) {
      addFinding(
        'warning',
        'performance',
        'broad-content-glob',
        c.line,
        g,
        `Content glob "${g}" scans inside node_modules without a narrow package path, increasing Tailwind scan time.`,
      );
    }
  }

  if (purgeKey) {
    addFinding(
      'warning',
      'v4-readiness',
      'deprecated-purge-key',
      purgeKey.line,
      'purge',
      'Deprecated "purge" key found (Tailwind v2). Rename to "content" for Tailwind v3+ and v4 migration readiness.',
    );
  }

  for (const s of safelist) {
    if (s.kind === 'pattern') {
      const body = s.entry.replace(/^\/|\/[gimsuy]*$/g, '');
      const isBroad = body === '.*' || body === '.+' || /^\^?(?:bg|text|border|p|m|w|h|flex|grid)-?\.?\*?$/.test(body) || /\[a-z0-9-\]\+/i.test(body) || (s.variants && s.variants.split(',').length >= 4);
      if (isBroad) {
        addFinding(
          'warning',
          'bundle-size',
          'broad-safelist-regex',
          s.line,
          s.entry,
          `Broad safelist regex ${s.entry} can generate thousands of unused utility classes and bloat production CSS.`,
        );
      }
    }
  }

  if (importantProp && importantProp.value === 'true') {
    addFinding(
      'warning',
      'specificity',
      'important-global-true',
      importantProp.line,
      'important: true',
      'Global "important: true" marks every Tailwind utility !important, creating CSS specificity conflicts with third-party styles. Prefer a root selector string like "#app".',
    );
  }

  // Build unified rows for the explorer table
  const rows = [];
  let idx = 0;
  const pushRow = (r) => {
    idx += 1;
    const rowFindings = findings.filter((f) => f.line === r.line && (f.target === r.name || f.target === r.signature || r.kind === 'config'));
    const errorCount = rowFindings.filter((f) => f.severity === 'error').length;
    const warningCount = rowFindings.filter((f) => f.severity === 'warning').length;
    rows.push({
      index: idx,
      line: r.line || 1,
      name: r.name,
      kind: r.kind,
      section: r.section,
      signature: r.signature,
      badge: r.badge || '',
      hex: r.hex || null,
      risk: errorCount ? `${errorCount} error${errorCount > 1 ? 's' : ''}` : (warningCount ? `${warningCount} warning${warningCount > 1 ? 's' : ''}` : 'ok'),
      errorCount,
      warningCount,
      raw: r.raw || '',
      findings: rowFindings,
      attrs: r.attrs || [],
    });
  };

  pushRow({
    line: darkModeLine,
    name: 'darkMode',
    kind: 'config',
    section: 'Core',
    signature: darkMode,
    badge: 'core',
    raw: `darkMode: ${JSON.stringify(darkMode)}`,
    attrs: [
      { key: 'Setting', value: 'darkMode' },
      { key: 'Value', value: darkMode },
      { key: 'Format', value: format },
    ],
  });

  if (importantProp) {
    pushRow({
      line: importantProp.line,
      name: 'important: true' === `important: ${importantProp.value}` ? 'important: true' : 'important',
      kind: 'config',
      section: 'Core',
      signature: importantProp.value,
      badge: importantProp.value === 'true' ? 'hazard' : 'core',
      raw: importantProp.raw,
      attrs: [
        { key: 'Setting', value: 'important' },
        { key: 'Value', value: importantProp.value },
      ],
    });
  }

  if (prefixProp) {
    pushRow({
      line: prefixProp.line,
      name: 'prefix',
      kind: 'config',
      section: 'Core',
      signature: prefixProp.value,
      badge: 'core',
      raw: prefixProp.raw,
      attrs: [
        { key: 'Setting', value: 'prefix' },
        { key: 'Value', value: prefixProp.value },
      ],
    });
  }

  if (purgeKey) {
    pushRow({
      line: purgeKey.line,
      name: 'purge',
      kind: 'content',
      section: 'Deprecated',
      signature: 'Deprecated v2 purge key',
      badge: 'deprecated',
      raw: purgeKey.raw,
      attrs: [
        { key: 'Key', value: 'purge' },
        { key: 'Status', value: 'Deprecated in Tailwind v3+' },
      ],
    });
  }

  for (const c of contentGlobs) {
    pushRow({
      line: c.line,
      name: c.glob,
      kind: 'content',
      section: 'Content Globs',
      signature: c.glob,
      badge: 'glob',
      raw: c.raw,
      attrs: [
        { key: 'Glob', value: c.glob },
        { key: 'Line', value: String(c.line) },
      ],
    });
  }

  for (const col of colors) {
    pushRow({
      line: col.line,
      name: col.key,
      kind: 'color',
      section: `theme.${col.scope === 'extend' ? 'extend.' : ''}colors`,
      signature: col.value,
      badge: col.scope,
      hex: col.hex,
      raw: col.raw,
      attrs: [
        { key: 'Token', value: col.key },
        { key: 'Value', value: col.value },
        { key: 'Scope', value: col.scope },
      ],
    });
  }

  for (const sp of spacing) {
    pushRow({
      line: sp.line,
      name: sp.key,
      kind: 'spacing',
      section: `theme.${sp.scope === 'extend' ? 'extend.' : ''}spacing`,
      signature: sp.value,
      badge: sp.scope,
      raw: sp.raw,
      attrs: [
        { key: 'Token', value: sp.key },
        { key: 'Value', value: sp.value },
        { key: 'Scope', value: sp.scope },
      ],
    });
  }

  for (const fn of fonts) {
    pushRow({
      line: fn.line,
      name: fn.key,
      kind: 'font',
      section: `theme.${fn.scope === 'extend' ? 'extend.' : ''}fontFamily`,
      signature: fn.value,
      badge: fn.scope,
      raw: fn.raw,
      attrs: [
        { key: 'Font Family', value: fn.key },
        { key: 'Stack', value: fn.value },
        { key: 'Scope', value: fn.scope },
      ],
    });
  }

  for (const sc of screens) {
    pushRow({
      line: sc.line,
      name: sc.key,
      kind: 'screen',
      section: `theme.${sc.scope === 'extend' ? 'extend.' : ''}screens`,
      signature: sc.value,
      badge: sc.scope,
      raw: sc.raw,
      attrs: [
        { key: 'Breakpoint', value: sc.key },
        { key: 'Width', value: sc.value },
        { key: 'Scope', value: sc.scope },
      ],
    });
  }

  for (const pl of plugins) {
    pushRow({
      line: pl.line,
      name: pl.name,
      kind: 'plugin',
      section: 'Plugins',
      signature: pl.raw.slice(0, 120),
      badge: 'plugin',
      raw: pl.raw,
      attrs: [
        { key: 'Plugin', value: pl.name },
        { key: 'Expression', value: pl.raw },
      ],
    });
  }

  for (const sf of safelist) {
    pushRow({
      line: sf.line,
      name: sf.entry,
      kind: 'safelist',
      section: 'Safelist',
      signature: sf.variants ? `variants: [${sf.variants}]` : sf.kind,
      badge: sf.kind,
      raw: sf.raw,
      attrs: [
        { key: 'Entry', value: sf.entry },
        { key: 'Type', value: sf.kind },
        { key: 'Variants', value: sf.variants || '(none)' },
      ],
    });
  }

  const findingErrors = findings.filter((f) => f.severity === 'error').length;
  const findingWarnings = findings.filter((f) => f.severity === 'warning').length;

  return {
    meta: {
      format,
      darkMode,
      important: importantProp ? importantProp.value : 'false',
      prefix: prefixProp ? prefixProp.value : '(none)',
      hasPurge: !!purgeKey,
    },
    totalLines,
    contentGlobs,
    colors,
    spacing,
    fonts,
    screens,
    plugins,
    safelist,
    findings,
    rows,
    stats: {
      rowCount: rows.length,
      colorCount: colors.length,
      spacingCount: spacing.length,
      fontCount: fonts.length,
      screenCount: screens.length,
      contentCount: contentGlobs.length,
      pluginCount: plugins.length,
      safelistCount: safelist.length,
      findingErrors,
      findingWarnings,
    },
  };
}

function buildAuditMarkdown(entries) {
  const lines = [
    '# Tailwind CSS Performance, Purge and v4-Readiness Audit',
    '',
    `Audited ${entries.length} config file${entries.length === 1 ? '' : 's'} offline (zero Node or Tailwind CLI execution).`,
    '',
  ];
  for (const e of entries) {
    const p = e.parsed;
    const s = p.stats;
    lines.push(`## ${e.fileName}`);
    lines.push('');
    lines.push(`- Format: ${p.meta.format}`);
    lines.push(`- darkMode: \`${p.meta.darkMode}\` | important: \`${p.meta.important}\` | prefix: \`${p.meta.prefix}\``);
    lines.push(`- Tokens: ${s.colorCount} colors, ${s.spacingCount} spacing, ${s.fontCount} fonts, ${s.screenCount} breakpoints`);
    lines.push(`- Content globs: ${s.contentCount} | Plugins: ${s.pluginCount} | Safelist: ${s.safelistCount}`);
    lines.push(`- Findings: ${s.findingErrors} error(s), ${s.findingWarnings} warning(s)`);
    lines.push('');
    if (p.findings.length) {
      lines.push('| Severity | Category | Rule | Line | Target | Detail |');
      lines.push('| --- | --- | --- | ---: | --- | --- |');
      for (const f of p.findings) {
        lines.push(`| ${f.severity.toUpperCase()} | ${f.category} | \`${f.rule}\` | ${f.line} | \`${f.target}\` | ${f.message} |`);
      }
    } else {
      lines.push('No performance, purge, or v4-readiness issues found.');
    }
    lines.push('');
  }
  return lines.join('\n');
}

function buildDiffMarkdown(leftName, left, rightName, right) {
  const lines = [
    `# Tailwind Config Diff: ${leftName} vs ${rightName}`,
    '',
    '## Summary',
    '',
    '| Metric | Left | Right |',
    '| --- | ---: | ---: |',
    `| Colors | ${left.stats.colorCount} | ${right.stats.colorCount} |`,
    `| Spacing | ${left.stats.spacingCount} | ${right.stats.spacingCount} |`,
    `| Fonts | ${left.stats.fontCount} | ${right.stats.fontCount} |`,
    `| Screens | ${left.stats.screenCount} | ${right.stats.screenCount} |`,
    `| Content Globs | ${left.stats.contentCount} | ${right.stats.contentCount} |`,
    `| Plugins | ${left.stats.pluginCount} | ${right.stats.pluginCount} |`,
    `| Safelist | ${left.stats.safelistCount} | ${right.stats.safelistCount} |`,
    `| Findings | ${left.findings.length} | ${right.findings.length} |`,
    '',
  ];

  const diffMap = (title, lArr, rArr, keyFn, valFn) => {
    const lMap = new Map(lArr.map((x) => [keyFn(x), valFn(x)]));
    const rMap = new Map(rArr.map((x) => [keyFn(x), valFn(x)]));
    const keys = [...new Set([...lMap.keys(), ...rMap.keys()])].sort();
    const changes = [];
    for (const k of keys) {
      const lv = lMap.get(k);
      const rv = rMap.get(k);
      if (lv === undefined) changes.push(`| Added | \`${k}\` | - | \`${rv}\` |`);
      else if (rv === undefined) changes.push(`| Removed | \`${k}\` | \`${lv}\` | - |`);
      else if (lv !== rv) changes.push(`| Changed | \`${k}\` | \`${lv}\` | \`${rv}\` |`);
    }
    lines.push(`## ${title}`);
    lines.push('');
    if (changes.length) {
      lines.push('| Change | Key | Left | Right |');
      lines.push('| --- | --- | --- | --- |');
      lines.push(...changes);
    } else {
      lines.push('No differences.');
    }
    lines.push('');
  };

  diffMap('Color Token Changes', left.colors, right.colors, (x) => x.key, (x) => x.value);
  diffMap('Breakpoint Changes', left.screens, right.screens, (x) => x.key, (x) => x.value);
  diffMap('Content Glob Changes', left.contentGlobs, right.contentGlobs, (x) => x.glob, (x) => 'present');
  diffMap('Plugin Changes', left.plugins, right.plugins, (x) => x.name, (x) => 'present');

  return lines.join('\n');
}

function csvCell(v) {
  const s = String(v == null ? '' : v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function buildDesignTokensCsv(parsed) {
  const lines = ['Category,Scope,Token,Value,Line'];
  for (const c of parsed.colors) lines.push([csvCell('color'), csvCell(c.scope), csvCell(c.key), csvCell(c.value), c.line].join(','));
  for (const sp of parsed.spacing) lines.push([csvCell('spacing'), csvCell(sp.scope), csvCell(sp.key), csvCell(sp.value), sp.line].join(','));
  for (const fn of parsed.fonts) lines.push([csvCell('fontFamily'), csvCell(fn.scope), csvCell(fn.key), csvCell(fn.value), fn.line].join(','));
  for (const sc of parsed.screens) lines.push([csvCell('screen'), csvCell(sc.scope), csvCell(sc.key), csvCell(sc.value), sc.line].join(','));
  return lines.join('\n') + '\n';
}

function buildDesignTokensMarkdown(parsed, fileName) {
  const lines = [
    `# Tailwind Design Token Inventory: ${fileName}`,
    '',
    '## Colors',
    '',
    '| Token | Value | Scope | Line |',
    '| --- | --- | --- | ---: |',
    ...(parsed.colors.length ? parsed.colors.map((c) => `| \`${c.key}\` | \`${c.value}\` | ${c.scope} | ${c.line} |`) : ['| (none) | - | - | - |']),
    '',
    '## Fonts',
    '',
    '| Family | Stack | Scope | Line |',
    '| --- | --- | --- | ---: |',
    ...(parsed.fonts.length ? parsed.fonts.map((f) => `| \`${f.key}\` | \`${f.value}\` | ${f.scope} | ${f.line} |`) : ['| (none) | - | - | - |']),
    '',
    '## Breakpoints (Screens)',
    '',
    '| Screen | Width | Scope | Line |',
    '| --- | --- | --- | ---: |',
    ...(parsed.screens.length ? parsed.screens.map((s) => `| \`${s.key}\` | \`${s.value}\` | ${s.scope} | ${s.line} |`) : ['| (none) | - | - | - |']),
    '',
    '## Spacing',
    '',
    '| Token | Value | Scope | Line |',
    '| --- | --- | --- | ---: |',
    ...(parsed.spacing.length ? parsed.spacing.map((s) => `| \`${s.key}\` | \`${s.value}\` | ${s.scope} | ${s.line} |`) : ['| (none) | - | - | - |']),
    '',
  ];
  return lines.join('\n');
}

module.exports = {
  parseTailwindConfig,
  buildAuditMarkdown,
  buildDiffMarkdown,
  buildDesignTokensCsv,
  buildDesignTokensMarkdown,
  isHexColor,
};
