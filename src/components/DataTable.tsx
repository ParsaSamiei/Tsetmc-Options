import type { ReactNode } from "react";

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Numeric columns keep tabular figures and start alignment (docs/12). */
  numeric?: boolean;
  /** Columns that only appear from this breakpoint up, so phones see the essentials. */
  hideBelow?: "sm" | "md" | "lg";
};

const HIDE: Record<NonNullable<Column<unknown>["hideBelow"]>, string> = {
  sm: "hidden sm:table-cell",
  md: "hidden md:table-cell",
  lg: "hidden lg:table-cell",
};

function widthClass<T>(column: Column<T>): string {
  return [
    column.numeric ? "text-start tabular-nums" : "",
    column.hideBelow ? HIDE[column.hideBelow] : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function DataTable<T>({
  columns,
  rows,
  caption,
}: {
  columns: Column<T>[];
  rows: T[];
  caption?: string;
}) {
  return (
    <div className="border-border bg-surface rounded-panel overflow-x-auto border">
      <table className="w-full min-w-[34rem] border-collapse text-sm leading-[22px]">
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="border-border bg-surface">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={`border-border text-text sticky top-0 border-b px-3 py-2 text-start font-medium ${widthClass(column)}`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={index}
              className="border-border hover:bg-surface-raised border-b last:border-b-0"
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={`border-border px-3 py-2 align-top ${widthClass(column)}`}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
