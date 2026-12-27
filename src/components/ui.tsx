import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-brand text-brand-ink hover:bg-brand-strong font-semibold",
  secondary: "bg-surface-2 text-ink border border-line hover:border-muted",
  danger: "bg-danger/15 text-danger border border-danger/50 hover:bg-danger/25",
  ghost: "text-muted hover:text-ink underline underline-offset-4",
};

const BASE =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-[17px] transition-colors disabled:opacity-50 disabled:cursor-not-allowed";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={`${BASE} ${VARIANTS[variant]} ${className}`} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={`${BASE} ${VARIANTS[variant]} ${className}`} {...props} />;
}

export function Card({ className = "", ...props }: ComponentProps<"div">) {
  return <div className={`rounded-2xl border border-line bg-surface p-4 ${className}`} {...props} />;
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-4">
      <h1 className="text-2xl font-bold">{children}</h1>
      {sub ? <p className="mt-1 text-muted">{sub}</p> : null}
    </header>
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="font-semibold">
        {label}
      </label>
      {children}
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const inputClass =
  "min-h-12 w-full rounded-xl border border-line bg-surface-2 px-4 text-ink placeholder:text-muted/70 focus:border-brand focus:outline-none";

export function Banner({
  tone,
  title,
  children,
  action,
}: {
  tone: "ok" | "wait" | "bad";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const tones = {
    ok: "border-brand/60 bg-brand/10",
    wait: "border-warning/60 bg-warning/10",
    bad: "border-danger/60 bg-danger/10",
  } as const;
  return (
    <div className={`rounded-2xl border p-4 ${tones[tone]}`} role={tone === "bad" ? "alert" : "status"}>
      <p className="font-semibold">{title}</p>
      {children ? <div className="mt-1 text-muted">{children}</div> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}

export function Badge({ tone, children }: { tone: "ok" | "wait" | "bad" | "neutral"; children: ReactNode }) {
  const tones = {
    ok: "bg-brand/15 text-brand",
    wait: "bg-warning/15 text-warning",
    bad: "bg-danger/15 text-danger",
    neutral: "bg-surface-2 text-muted",
  } as const;
  return <span className={`inline-flex shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-sm font-medium ${tones[tone]}`}>{children}</span>;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <p className="text-lg font-semibold">{title}</p>
      {children ? <div className="text-muted">{children}</div> : null}
      {action}
    </div>
  );
}
