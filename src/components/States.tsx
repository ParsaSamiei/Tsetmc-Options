import type { ReactNode } from "react";

/** Empty and error are separate states from skeleton (docs/08). */
export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="border-border bg-surface rounded-panel border px-4 py-8 text-center">
      <p className="text-text text-sm leading-[22px]">{title}</p>
      {hint ? (
        <p className="text-text-muted mx-auto mt-2 max-w-[36rem] text-xs leading-[18px]">
          {hint}
        </p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  action,
}: {
  message: string;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="border-danger text-danger rounded-panel border px-4 py-4 text-sm leading-[22px]"
    >
      <p>{message}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Button({
  children,
  variant = "secondary",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
}) {
  const tone =
    variant === "primary"
      ? "bg-accent text-on-accent border-accent hover:bg-accent-strong"
      : "border-border text-text hover:bg-surface-raised";
  return (
    <button
      {...rest}
      className={`rounded-control min-h-11 border px-3 text-sm leading-[22px] font-medium transition-colors duration-150 disabled:opacity-50 md:min-h-9 ${tone} ${rest.className ?? ""}`}
    >
      {children}
    </button>
  );
}
