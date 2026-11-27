/* global acquireVsCodeApi */
(function () {
  'use strict';
  const vscode = acquireVsCodeApi();
  const app = document.getElementById('app');

  let state = {
    name: '',
    summary: null,
    pageSize: 100,
    page: 0,
    total: 0,
    rows: [],
    selected: null,
    tab: 'entries',
    req: 0,
  };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function swatchImg(hex) {
    if (!hex || !/^#[0-9a-fA-F]{3,8}$/.test(hex)) return '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12"><rect width="12" height="12" rx="2" fill="${hex}" stroke="#888888" stroke-width="1"/></svg>`;
    return `<img class="swatch" alt="${esc(hex)}" src="data:image/svg+xml,${encodeURIComponent(svg)}" />`;
  }

  function post(msg) {
    state.req += 1;
    vscode.postMessage({ ...msg, req: state.req });
  }

  function fmtSize(n) {
    if (n >= 1048576) return `${(n / 1048576).toFixed(1)} MB`;
    if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${n} B`;
  }

  function renderShell() {
    const s = state.summary;
    const m = s.meta || {};
    const errChip = s.findingErrors > 0 ? `<span class="chip bad"><b>Errors:</b> ${s.findingErrors}</span>` : '<span class="chip"><b>Errors:</b> 0</span>';
    const warnChip = s.findingWarnings > 0 ? `<span class="chip warn"><b>Warnings:</b> ${s.findingWarnings}</span>` : '';

    app.innerHTML = `
      <div class="top">
        <div class="title">
          <span class="name">${esc(state.name)}</span>
          <span class="kind">${esc(m.format)} · darkMode: ${esc(m.darkMode)} · important: ${esc(m.important)} · ${s.totalLines} lines · ${fmtSize(s.fileSize)} · 100% offline</span>
        </div>
        <div class="summary">
          <span class="chip"><b>Colors:</b> ${s.colorCount}</span>
          <span class="chip"><b>Spacing:</b> ${s.spacingCount}</span>
          <span class="chip"><b>Fonts:</b> ${s.fontCount}</span>
          <span class="chip"><b>Screens:</b> ${s.screenCount}</span>
          <span class="chip"><b>Content:</b> ${s.contentCount}</span>
          <span class="chip"><b>Plugins:</b> ${s.pluginCount}</span>
          <span class="chip"><b>Safelist:</b> ${s.safelistCount}</span>
          ${errChip}${warnChip}
        </div>
        <div class="toolbar">
          <input id="q" type="search" placeholder="Filter by color, font, breakpoint, glob, plugin..." />
          <select id="kindFilter">
            <option value="">All sections</option>
            <option value="color">Colors</option>
            <option value="spacing">Spacing</option>
            <option value="font">Fonts</option>
            <option value="screen">Screens / Breakpoints</option>
            <option value="content">Content Globs</option>
            <option value="plugin">Plugins</option>
            <option value="safelist">Safelist</option>
            <option value="config">Core Flags</option>
            <option value="findings">With Findings</option>
          </select>
          <button id="filterBtn" type="button">Filter</button>
          <span class="sep"></span>
          <div id="protools"></div>
        </div>
        <div class="tabs">
          <button class="tab on" data-tab="entries" type="button">All Entries (${s.rowCount})</button>
          <button class="tab" data-tab="tokens" type="button">Theme Tokens (${s.colorCount + s.spacingCount + s.fontCount + s.screenCount})</button>
          <button class="tab" data-tab="content" type="button">Content & Plugins (${s.contentCount + s.pluginCount + s.safelistCount})</button>
          <button class="tab" data-tab="findings" type="button">Static Findings (${(s.findings || []).length})</button>
        </div>
        <div id="hint" class="hint"></div>
      </div>
      <div class="main">
        <div id="leftPane" class="tablewrap"></div>
        <div id="detail" class="detail"><p class="muted">Select an entry to inspect its properties and static findings.</p></div>
      </div>
      <div class="pager">
        <button id="prev" type="button">Prev</button>
        <span id="pageInfo"></span>
        <button id="next" type="button">Next</button>
      </div>
    `;

    const q = document.getElementById('q');
    const kSel = document.getElementById('kindFilter');
    const runFilter = () => {
      state.page = 0;
      post({ type: 'filter', filter: { text: q.value, kind: kSel.value } });
    };
    document.getElementById('filterBtn').addEventListener('click', runFilter);
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') runFilter(); });
    kSel.addEventListener('change', runFilter);

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach((b) => b.classList.remove('on'));
        btn.classList.add('on');
        state.tab = btn.dataset.tab;
        renderPane();
      });
    });

    document.getElementById('prev').addEventListener('click', () => {
      if (state.page > 0) { state.page -= 1; loadPage(); }
    });
    document.getElementById('next').addEventListener('click', () => {
      if ((state.page + 1) * state.pageSize < state.total) { state.page += 1; loadPage(); }
    });
  }

  function loadPage() {
    post({ type: 'page', from: state.page * state.pageSize, n: state.pageSize });
  }

  function bindRowClicks(left) {
    left.querySelectorAll('tbody tr[data-idx]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const idx = Number(tr.dataset.idx);
        state.selected = idx;
        left.querySelectorAll('tbody tr').forEach((row) => row.classList.toggle('sel', Number(row.dataset.idx) === idx));
        post({ type: 'detail', index: idx });
      });
    });
  }

  function renderPane() {
    const left = document.getElementById('leftPane');
    const pager = document.querySelector('.pager');
    const s = state.summary;

    if (state.tab === 'tokens') {
      pager.style.display = 'none';
      const rows = [];
      for (const c of (s.colors || [])) {
        rows.push(`<tr><td class="num">${c.line}</td><td><strong>color</strong></td><td>${esc(c.scope)}</td><td><code>${esc(c.key)}</code></td><td>${swatchImg(c.hex)}<code>${esc(c.value)}</code></td></tr>`);
      }
      for (const sp of (s.spacing || [])) {
        rows.push(`<tr><td class="num">${sp.line}</td><td><strong>spacing</strong></td><td>${esc(sp.scope)}</td><td><code>${esc(sp.key)}</code></td><td><code>${esc(sp.value)}</code></td></tr>`);
      }
      for (const fn of (s.fonts || [])) {
        rows.push(`<tr><td class="num">${fn.line}</td><td><strong>fontFamily</strong></td><td>${esc(fn.scope)}</td><td><code>${esc(fn.key)}</code></td><td><code>${esc(fn.value)}</code></td></tr>`);
      }
      for (const sc of (s.screens || [])) {
        rows.push(`<tr><td class="num">${sc.line}</td><td><strong>screen</strong></td><td>${esc(sc.scope)}</td><td><code>${esc(sc.key)}</code></td><td><code>${esc(sc.value)}</code></td></tr>`);
      }
      left.innerHTML = `<table id="grid">
        <thead><tr><th class="num">Line</th><th>Category</th><th>Scope</th><th>Token</th><th>Value</th></tr></thead>
        <tbody>${rows.join('') || '<tr><td colspan="5" class="muted">No custom theme tokens declared.</td></tr>'}</tbody>
      </table>`;
      return;
    }

    if (state.tab === 'content') {
      pager.style.display = 'none';
      const rows = [];
      for (const c of (s.contentGlobs || [])) {
        rows.push(`<tr><td class="num">${c.line}</td><td><strong>content</strong></td><td><code>${esc(c.glob)}</code></td><td>glob</td></tr>`);
      }
      for (const pl of (s.plugins || [])) {
        rows.push(`<tr><td class="num">${pl.line}</td><td><strong>plugin</strong></td><td><code>${esc(pl.name)}</code></td><td>plugin</td></tr>`);
      }
      for (const sf of (s.safelist || [])) {
        rows.push(`<tr><td class="num">${sf.line}</td><td><strong>safelist</strong></td><td><code>${esc(sf.entry)}</code></td><td>${esc(sf.variants || sf.kind)}</td></tr>`);
      }
      left.innerHTML = `<table id="grid">
        <thead><tr><th class="num">Line</th><th>Section</th><th>Entry</th><th>Detail</th></tr></thead>
        <tbody>${rows.join('') || '<tr><td colspan="4" class="muted">No content globs, plugins or safelist rules declared.</td></tr>'}</tbody>
      </table>`;
      return;
    }

    if (state.tab === 'findings') {
      pager.style.display = 'none';
      const fRows = (s.findings || []).map((f) => `<tr>
        <td class="${f.severity === 'error' ? 'bad' : 'warn-text'}"><strong>${esc(f.severity.toUpperCase())}</strong></td>
        <td>${esc(f.category)}</td>
        <td><code>${esc(f.rule)}</code></td>
        <td class="num">${f.line}</td>
        <td><code>${esc(f.target)}</code></td>
        <td>${esc(f.message)}</td>
      </tr>`).join('');
      left.innerHTML = fRows
        ? `<table id="grid"><thead><tr><th>Severity</th><th>Category</th><th>Rule</th><th class="num">Line</th><th>Target</th><th>Finding</th></tr></thead><tbody>${fRows}</tbody></table>`
        : '<p class="muted" style="padding:12px;">No static performance, purge or specificity findings.</p>';
      return;
    }

    pager.style.display = 'flex';
    const body = state.rows.map((r) => {
      const sel = state.selected === r.index ? ' class="sel"' : '';
      const badge = r.badge ? `<span class="badge-muted">${esc(r.badge)}</span>` : '';
      const statusCls = r.errorCount > 0 ? 'bad' : (r.warningCount > 0 ? 'warn-text' : 'ok');
      return `<tr data-idx="${r.index}"${sel}>
        <td class="num">${r.line}</td>
        <td class="${statusCls}"><strong>${esc(r.kind)}</strong>${badge}</td>
        <td><code>${esc(r.name)}</code></td>
        <td>${swatchImg(r.hex)}<code>${esc(r.signature)}</code></td>
        <td>${esc(r.risk)}</td>
      </tr>`;
    }).join('');
    left.innerHTML = `<table id="grid">
      <thead><tr><th class="num">Line</th><th>Category</th><th>Token / Entry</th><th>Value</th><th>Status</th></tr></thead>
      <tbody>${body || '<tr><td colspan="5" class="muted">No matching entries.</td></tr>'}</tbody>
    </table>`;
    bindRowClicks(left);

    const pages = Math.max(1, Math.ceil(state.total / state.pageSize));
    document.getElementById('pageInfo').textContent = `Page ${state.page + 1} of ${pages} (${state.total} items)`;
    document.getElementById('prev').disabled = state.page <= 0;
    document.getElementById('next').disabled = (state.page + 1) * state.pageSize >= state.total;
  }

  function renderDetail(d) {
    const el = document.getElementById('detail');
    if (!d) {
      el.innerHTML = '<p class="muted">No item selected.</p>';
      return;
    }
    const attrRows = (d.attrs || []).map((a) => `<tr><td><strong>${esc(a.key)}</strong></td><td>${a.key === 'Value' && d.hex ? swatchImg(d.hex) : ''}<code>${esc(a.value)}</code></td></tr>`).join('');
    const findHtml = (d.findings && d.findings.length)
      ? '<div class="attr-head"><strong>Static Findings</strong></div>' + d.findings.map((f) => `<div class="error" style="margin:4px 0;padding:6px 10px;"><strong>${esc(f.rule)}</strong>: ${esc(f.message)}</div>`).join('')
      : '';
    const rawHtml = d.raw ? `<div class="attr-head"><strong>Source</strong></div><pre class="trace">${esc(d.raw)}</pre>` : '';

    el.innerHTML = `
      <div class="dhead"><strong>Line ${d.line}: ${esc(d.name)}</strong><span>${esc(d.badge || '')}</span></div>
      <table class="splits"><thead><tr><th>Property</th><th>Value</th></tr></thead><tbody>${attrRows}</tbody></table>
      ${findHtml}${rawHtml}
    `;
  }

  window.addEventListener('message', (ev) => {
    const m = ev.data;
    if (!m || typeof m !== 'object') return;
    switch (m.type) {
      case 'init':
        if (m.error) {
          app.innerHTML = `<div class="error"><strong>Could not open ${esc(m.name)}</strong><p>${esc(m.error)}</p></div>`;
          return;
        }
        state.name = m.name;
        state.summary = m.summary;
        state.pageSize = m.pageSize || 100;
        state.page = 0;
        renderShell();
        loadPage();
        return;
      case 'pageResult':
        state.total = m.total;
        state.rows = m.rows || [];
        renderPane();
        if (state.rows.length && state.selected == null) {
          state.selected = state.rows[0].index;
          post({ type: 'detail', index: state.selected });
        }
        return;
      case 'filterResult':
        state.total = m.count;
        document.getElementById('hint').textContent = m.count < m.total ? `Showing ${m.count} of ${m.total} items.` : '';
        loadPage();
        return;
      case 'detailResult':
        renderDetail(m.detail);
        return;
      case 'zovoAlso': {
        const anchor = m.anchor && document.getElementById(m.anchor);
        if (anchor && m.html) {
          const old = document.querySelector('.zovo-also');
          if (old) old.remove();
          anchor.insertAdjacentHTML('afterend', m.html);
        }
        return;
      }
      case 'hint':
        if (document.getElementById('hint')) document.getElementById('hint').textContent = m.text || '';
        return;
      default:
    }
  });

  post({ type: 'ready' });
})();
