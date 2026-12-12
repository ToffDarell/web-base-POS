'use client';

/**
 * Prints an HTML slip or report using an isolated hidden iframe in the main window
 * so Chrome opens a full-size centered Print Preview (never a cramped popup window)
 * and centers the content cleanly on both thermal rolls and A4 / Print-to-PDF pages.
 */
export function printHtmlDocument(
  title: string,
  bodyHtml: string,
  variant: 'receipt' | 'report' = 'receipt'
) {
  let iframe = document.getElementById('pasarabu-print-frame') as HTMLIFrameElement | null;
  if (!iframe) {
    iframe = document.createElement('iframe');
    iframe.id = 'pasarabu-print-frame';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);
  }

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  const baseStyles =
    variant === 'receipt'
      ? `
        @page { size: auto; margin: 4mm; }
        *, *::before, *::after { box-sizing: border-box; }
        html, body {
          width: 100%;
          margin: 0;
          padding: 0;
          background: #ffffff;
          color: #000000;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 10.5px;
          line-height: 1.18;
        }
        .print-page {
          width: 100%;
          display: flex;
          justify-content: center;
          padding: 0;
        }
        .print-slip {
          width: 76mm;
          max-width: 100%;
          margin: 0 auto;
        }
        h2, h3, p { margin: 1px 0; text-align: center; }
        h2 { font-size: 11.5px; letter-spacing: 0.03em; text-transform: uppercase; }
        h3 { font-size: 11.5px; font-weight: 800; letter-spacing: 0.06em; }
        hr.solid { border: none; border-top: 1px solid #000; margin: 3px 0; }
        hr.dash { border: none; border-top: 1px dashed #333; margin: 3px 0; }
        table { width: 100%; border-collapse: collapse; }
        td, th { padding: 0.5px 0; vertical-align: top; }
        .qty { width: 24%; text-align: left; }
        .x { width: 32%; text-align: left; }
        .r { text-align: right; white-space: nowrap; }
        .bold, .b { font-weight: 700; }
        .big { font-size: 12px; font-weight: 800; }
        .small { font-size: 9.5px; }
      `
      : `
        @page { size: auto; margin: 12mm; }
        *, *::before, *::after { box-sizing: border-box; }
        html, body {
          width: 100%;
          margin: 0;
          padding: 0;
          background: #ffffff;
          color: #111111;
          font-family: Arial, Helvetica, sans-serif;
          font-size: 12px;
          line-height: 1.45;
        }
        .print-page {
          width: 100%;
          max-width: 960px;
          margin: 0 auto;
          padding: 8px;
        }
        h1 { font-size: 17px; margin: 0 0 4px; text-align: center; }
        p { margin: 2px 0; color: #334155; text-align: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 14px; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
        th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
        .r { text-align: right; }
      `;

  const innerWrapped =
    variant === 'receipt'
      ? `<div class="print-page"><div class="print-slip">${bodyHtml}</div></div>`
      : `<div class="print-page">${bodyHtml}</div>`;

  doc.open();
  doc.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>${baseStyles}</style>
</head>
<body>${innerWrapped}</body>
</html>`);
  doc.close();

  setTimeout(() => {
    iframe?.contentWindow?.focus();
    iframe?.contentWindow?.print();
  }, 150);
}
