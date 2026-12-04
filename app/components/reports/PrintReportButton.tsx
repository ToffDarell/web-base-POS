'use client';

import { Button } from '@/components/ui/button';
import { Printer } from 'lucide-react';
import type { BranchInfo } from '@/app/lib/pasarabu-data';

export interface PrintReportMeta {
  subtitle?: string;
  branch?: Partial<Pick<BranchInfo, 'name' | 'shortName' | 'address' | 'tinNo' | 'minNo'>>;
  preparedBy?: string;
  thirdSignLabel?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildShortBondPrintHtml(
  sourceHtml: string,
  title: string,
  meta: PrintReportMeta = {},
  inheritedHeadStyles = '',
  htmlClassName = ''
): string {
  const printedAt = new Date().toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });

  const branchName = meta.branch?.name || meta.branch?.shortName || '';
  const branchAddress = meta.branch?.address || '';
  const branchTin = meta.branch?.tinNo || '';
  const subtitle = meta.subtitle || '';
  const preparedBy = meta.preparedBy || '';
  const thirdSignLabel = meta.thirdSignLabel || 'Approved / Received by';

  const safeHtmlClasses = htmlClassName
    .split(/\s+/)
    .filter((cls) => cls && !['dark', 'theme-dark', 'pos-theme-dark', 'supplier-dark'].includes(cls))
    .join(' ');

  const branchMetaParts = [
    branchAddress ? escapeHtml(branchAddress) : '',
    branchTin && branchTin !== '000-000-000-000' ? `TIN: ${escapeHtml(branchTin)}` : ''
  ].filter(Boolean);

  return `<!doctype html>
<html class="${escapeHtml(safeHtmlClasses)} theme-light">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — PASARABU</title>
  ${inheritedHeadStyles}
  <style>
    @page {
      size: letter portrait;
      margin: 12mm 14mm 14mm 14mm;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: var(--font-dm-sans), "Segoe UI", -apple-system, BlinkMacSystemFont, Arial, Helvetica, sans-serif !important;
      font-size: 9.5pt;
      line-height: 1.45;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    .sb-page {
      width: 100%;
      padding: 4px 2px;
      background: #ffffff;
      color: #0f172a;
    }

    /* Official Short Bond Letterhead */
    .sb-letterhead {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 12px;
      margin-bottom: 16px;
      border-bottom: 2px solid #c2410c;
    }
    .sb-brand-block {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      min-width: 0;
    }
    .sb-logo {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      background: #c2410c !important;
      color: #ffffff !important;
      font-weight: 800;
      font-size: 14pt;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      line-height: 1;
    }
    .sb-company {
      font-size: 13pt;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: #0f172a;
      line-height: 1.15;
    }
    .sb-tagline {
      font-size: 7.5pt;
      font-weight: 700;
      color: #047857;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      margin-top: 1px;
    }
    .sb-branch-line {
      font-size: 8.5pt;
      color: #475569;
      margin-top: 3px;
    }

    .sb-doc-meta {
      text-align: right;
      flex-shrink: 0;
    }
    .sb-doc-title {
      font-size: 13pt;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.2;
    }
    .sb-doc-subtitle {
      font-size: 8.5pt;
      color: #334155;
      margin-top: 2px;
    }
    .sb-doc-stamp {
      font-size: 7.5pt;
      color: #64748b;
      margin-top: 4px;
      font-variant-numeric: tabular-nums;
    }

    /* Cloned Content Harmonization */
    .sb-content {
      display: block;
      width: 100%;
    }
    .sb-content * {
      max-height: none !important;
      overflow: visible !important;
      font-variant-numeric: tabular-nums;
    }
    .sb-content button,
    .sb-content input,
    .sb-content select,
    .sb-content textarea,
    .sb-content [data-no-print],
    .sb-content .print\\:hidden {
      display: none !important;
    }

    /* Crisp Print Tables */
    .sb-content table {
      width: 100% !important;
      border-collapse: collapse !important;
      font-size: 8.5pt !important;
      margin-top: 6px;
      border: 1px solid #cbd5e1 !important;
    }
    .sb-content thead {
      display: table-header-group;
    }
    .sb-content thead tr,
    .sb-content th {
      background: #f1f5f9 !important;
      color: #334155 !important;
      font-weight: 700 !important;
      border-bottom: 1.5px solid #cbd5e1 !important;
    }
    .sb-content th,
    .sb-content td {
      padding: 6px 8px !important;
      border-bottom: 1px solid #e2e8f0 !important;
      vertical-align: top;
    }
    .sb-content tbody tr:nth-child(even) {
      background: #f8fafc !important;
    }
    .sb-content tfoot td {
      background: #f1f5f9 !important;
      font-weight: 700 !important;
      border-top: 1.5px solid #94a3b8 !important;
    }
    .sb-content tr,
    .sb-content .rounded-xl,
    .sb-content .rounded-lg {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    /* Strip outer wrapper box so content sits flush under letterhead */
    .sb-content > * {
      border: 0 !important;
      border-radius: 0 !important;
      box-shadow: none !important;
      padding: 0 !important;
      margin: 0 !important;
      max-width: 100% !important;
      background: transparent !important;
    }

    /* Report Bars */
    .sb-content .report-bars {
      display: grid;
      gap: 6px;
    }
    .sb-content .report-bars progress {
      width: 100%;
    }

    /* Official Sign-Off Footer */
    .sb-footer {
      margin-top: 28px;
      padding-top: 14px;
      border-top: 1px solid #cbd5e1;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sb-sign-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 24px;
      margin-bottom: 14px;
    }
    .sb-sign-box {
      font-size: 8pt;
      color: #475569;
    }
    .sb-sign-label {
      font-weight: 600;
      color: #334155;
      margin-bottom: 26px;
    }
    .sb-sign-line {
      border-top: 1px solid #64748b;
      padding-top: 4px;
      font-size: 7.5pt;
      color: #64748b;
    }
    .sb-sign-name {
      font-weight: 600;
      color: #0f172a;
      margin-bottom: 1px;
    }
    .sb-bottom-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 7.5pt;
      color: #64748b;
      padding-top: 8px;
      border-top: 1px dashed #e2e8f0;
    }
  </style>
</head>
<body class="${escapeHtml(safeHtmlClasses)} theme-light">
  <div class="sb-page">
    <header class="sb-letterhead">
      <div class="sb-brand-block">
        <span class="sb-logo">P</span>
        <div>
          <div class="sb-company">PASARABU</div>
          <div class="sb-tagline">Retail &amp; Wholesale Store</div>
          ${branchName ? `<div class="sb-branch-line"><strong>${escapeHtml(branchName)}</strong>${branchMetaParts.length ? ` · ${branchMetaParts.join(' · ')}` : ''}</div>` : ''}
        </div>
      </div>
      <div class="sb-doc-meta">
        <div class="sb-doc-title">${escapeHtml(title)}</div>
        ${subtitle ? `<div class="sb-doc-subtitle">${escapeHtml(subtitle)}</div>` : ''}
        <div class="sb-doc-stamp">Printed: ${escapeHtml(printedAt)} · Short Bond (8.5&quot; &times; 11&quot;)</div>
      </div>
    </header>

    <main class="sb-content">
      ${sourceHtml}
    </main>

    <footer class="sb-footer">
      <div class="sb-sign-grid">
        <div class="sb-sign-box">
          <div class="sb-sign-label">Prepared by:</div>
          <div class="sb-sign-line">
            ${preparedBy ? `<div class="sb-sign-name">${escapeHtml(preparedBy)}</div>` : ''}
            Signature over printed name &amp; date
          </div>
        </div>
        <div class="sb-sign-box">
          <div class="sb-sign-label">Checked by:</div>
          <div class="sb-sign-line">
            Branch Manager / Store Auditor
          </div>
        </div>
        <div class="sb-sign-box">
          <div class="sb-sign-label">${escapeHtml(thirdSignLabel)}:</div>
          <div class="sb-sign-line">
            Signature over printed name &amp; date
          </div>
        </div>
      </div>
      <div class="sb-bottom-bar">
        <span>PASARABU POS · System-generated Short Bond report</span>
        <span>${escapeHtml(title)}${branchName ? ` · ${escapeHtml(branchName)}` : ''}</span>
      </div>
    </footer>
  </div>
</body>
</html>`;
}

export function printReport(targetId: string, title: string, meta?: PrintReportMeta) {
  const source = document.getElementById(targetId);
  if (!source) return;

  // Serialize live loaded stylesheets inline so Tailwind flex, grid, badges, and fonts always render in print
  const inlineCssBlocks: string[] = [];
  const fallbackLinks: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join('\n');
      if (rules) inlineCssBlocks.push(rules);
    } catch {
      if (sheet.href) {
        fallbackLinks.push(`<link rel="stylesheet" href="${escapeHtml(sheet.href)}" />`);
      }
    }
  }
  const inheritedHeadStyles = [
    ...fallbackLinks,
    inlineCssBlocks.length > 0 ? `<style>${inlineCssBlocks.join('\n')}</style>` : ''
  ]
    .filter(Boolean)
    .join('\n');

  const combinedClasses = `${document.documentElement.className} ${document.body.className}`.trim();

  const frame = document.createElement('iframe');
  frame.title = 'Short bond print preview';
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
  document.body.append(frame);

  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return;
  }

  const html = buildShortBondPrintHtml(
    source.outerHTML,
    title,
    meta,
    inheritedHeadStyles,
    combinedClasses
  );

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      frame.remove();
    };
    win.addEventListener('afterprint', cleanup, { once: true });
    win.focus();
    win.print();
    window.setTimeout(cleanup, 60_000);
  };

  // Wait for linked CSS stylesheets inside the print iframe to finish loading before printing
  const links = Array.from(doc.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]'));
  if (links.length === 0) {
    window.setTimeout(triggerPrint, 80);
    return;
  }

  let settled = false;
  let remaining = links.length;
  const finish = () => {
    if (settled) return;
    settled = true;
    window.setTimeout(triggerPrint, 80);
  };
  const onLinkDone = () => {
    remaining -= 1;
    if (remaining <= 0) finish();
  };
  links.forEach((link) => {
    if (link.sheet) {
      onLinkDone();
    } else {
      link.addEventListener('load', onLinkDone, { once: true });
      link.addEventListener('error', onLinkDone, { once: true });
    }
  });
  window.setTimeout(finish, 900);
}

export function PrintReportButton({
  targetId,
  title,
  subtitle,
  branch,
  preparedBy,
  thirdSignLabel
}: {
  targetId: string;
  title: string;
} & PrintReportMeta) {
  return (
    <Button
      type="button"
      variant="outline"
      className="active:scale-[0.97]"
      onClick={() =>
        printReport(targetId, title, { subtitle, branch, preparedBy, thirdSignLabel })
      }
    >
      <Printer aria-hidden="true" /> Print / PDF · Short bond
    </Button>
  );
}
