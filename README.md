# Tailwind CSS Config Inspector for VS Code

Inspect `tailwind.config.js`, `tailwind.config.ts`, `tailwind.config.mjs` and `tailwind.config.cjs` files in VS Code without running Node, executing config code, invoking the Tailwind CLI, or calling any cloud service. Tailwind configs often accumulate broad `content: ["**/*"]` globs that slow down builds, deprecated `purge` keys, huge `safelist` regular expressions, or `important: true` specificity overrides. This extension parses JS and TS Tailwind configs statically in plain JavaScript with zero network calls.

![Tailwind CSS Config Inspector showing theme colors with hex swatches, spacing, fonts, breakpoints, content globs, darkMode, plugins, safelist and static findings](images/screenshot.png)

## What it opens

- `tailwind.config.js`, `tailwind.config.ts`, `tailwind.config.mjs` and `tailwind.config.cjs` files (parsed statically without executing code).
- Any matching file via the Command Palette or Explorer context menu (Open in Tailwind CSS Config Inspector).
- Nothing to install, no Tailwind CLI or Node runtime invoked, no cloud or network calls.

## The free part

- Config summary bar: shows file format, `darkMode` strategy, `important` setting, line count, and counts for theme colors, spacing tokens, fonts, breakpoints, content globs, plugins and safelist entries.
- Structured explorer: searchable, filterable table covering theme tokens, content globs, darkMode, plugins, safelist rules and core flags.
- Dedicated tabs for Theme Tokens (with hex color swatches for custom palette colors), Content & Plugins, and Static Findings.
- Static findings: flags overly broad `content` globs (`**/*` or `node_modules`), missing `content` paths, deprecated `purge` keys, broad `safelist` regexes, and `important: true` specificity hazards.

## The Pro tools, with 1 free try

Pro adds the audit, diff and export steps: generate a Markdown Tailwind performance, purge and v4-readiness audit for one file or a folder, compare two `tailwind.config.*` files in Markdown, or export Markdown and CSV color, font, spacing and breakpoint token inventories locally. Your first try of each Pro tool is free. Zovo Pro is USD 19 once, and the team licence is USD 59.

## Why not plain text

Reading a long `tailwind.config.ts` in plain text makes it easy to miss an overly broad `content` glob, a deprecated `purge` array, a catch-all `safelist` regex, or a nested hex color value. A local inspector puts theme tokens with live hex swatches, content globs, plugins and static findings on one screen.

## More tools by Zovo

See full docs and install options at [vscode.zovo.one/extensions/zovo-tailwind-config-viewer/](https://vscode.zovo.one/extensions/zovo-tailwind-config-viewer/), browse all Zovo VS Code extensions at [vscode.zovo.one](https://vscode.zovo.one/), or explore [Zovo Pro](https://vscode.zovo.one/pro/).
