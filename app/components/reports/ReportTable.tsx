import type { ReactNode } from 'react';

interface ReportTableProps {
  headers: string[];
  rows: ReactNode[][];
  empty?: string;
  numericColumns?: number[];
  footer?: ReactNode[];
}

export function ReportTable({
  headers,
  rows,
  empty = 'No records for this selection.',
  numericColumns = [],
  footer
}: ReportTableProps) {
  const numSet = new Set(numericColumns);
  return (
    <div className="overflow-x-auto">
      <table className="report-table">
        <thead>
          <tr>
            {headers.map((header, idx) => (
              <th key={header} className={numSet.has(idx) ? 'report-num' : undefined}>
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length ? (
            rows.map((row, index) => (
              <tr key={index}>
                {row.map((value, column) => (
                  <td key={column} className={numSet.has(column) ? 'report-num' : undefined}>
                    {value}
                  </td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={headers.length} className="py-6 text-center text-muted-foreground">
                {empty}
              </td>
            </tr>
          )}
        </tbody>
        {footer && rows.length > 0 && (
          <tfoot>
            <tr>
              {footer.map((value, column) => (
                <td key={column} className={numSet.has(column) ? 'report-num' : undefined}>
                  {value}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
