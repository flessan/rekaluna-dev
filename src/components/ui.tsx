import { cloneElement, isValidElement, useId, useRef, type ReactElement, type ReactNode } from "react";
import { Icon } from "../lib/icons";
import clsx from "clsx";

/* ------------------------------------------------------------------
   Small, shared interface pieces. Everything here is keyboard usable
   and sized for touch (minimum 40px hit area).
------------------------------------------------------------------- */

export function SectionHeading({
  title,
  hint,
  action,
  id,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex items-end justify-between gap-3 mb-3">
      <div className="min-w-0">
        <h2 id={id} className="label">{title}</h2>
        {hint && <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{hint}</p>}
      </div>
      {action}
    </div>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  icons,
  className,
  size = "md",
}: {
  options: readonly { value: T; label: string; icon?: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  icons?: boolean;
  className?: string;
  size?: "sm" | "md";
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % options.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + options.length) % options.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    const target = options[next];
    if (!target) return;
    onChange(target.value);
    const buttons = ref.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons?.[next]?.focus();
  };

  return (
    <div
      ref={ref}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={clsx(
        "inline-flex rounded-lg border p-0.5 w-full",
        size === "sm" ? "text-[11px]" : "text-xs",
        className,
      )}
      style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={clsx(
              "flex-1 rounded-md font-medium transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap",
              size === "sm" ? "px-2 py-1.5" : "px-3 py-2",
              active
                ? "bg-[color:var(--brand)] text-white shadow-sm"
                : "text-muted hover:text-[color:var(--ink)] hover:bg-[color:var(--surface-3)]",
            )}
          >
            {icons && option.icon && <Icon name={option.icon} size="sm" />}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer py-1">
      <input
        type="checkbox"
        className="sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch mt-0.5" data-on={checked} aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {hint && <span className="block text-[12px] text-muted mt-0.5 leading-relaxed">{hint}</span>}
      </span>
    </label>
  );
}

/**
 * A labelled form row. The label is a real <label> so clicking it focuses
 * the control, and screen readers announce the pair together.
 */
export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  const id = useId();
  const labelId = `${id}-label`;
  const controlId = `${id}-control`;

  const child = isValidElement(children) ? children as ReactElement<Record<string, unknown>> : null;
  const isNativeControl =
    !!child &&
    typeof child.type === "string" &&
    ["input", "select", "textarea"].includes(child.type as string);

  const content = child
    ? cloneElement(child, {
        id: (child.props.id as string | undefined) ?? (isNativeControl ? controlId : undefined),
        "aria-labelledby": (child.props["aria-labelledby"] as string | undefined) ?? labelId,
      })
    : children;

  return (
    <div className={className}>
      {isNativeControl ? (
        <label htmlFor={controlId} className="label mb-1.5 block">{label}</label>
      ) : (
        <div id={labelId} className="label mb-1.5">{label}</div>
      )}
      {content}
      {hint && <p className="text-[11.5px] text-muted mt-1.5 leading-relaxed">{hint}</p>}
    </div>
  );
}

export function EmptyState({
  icon = "folder",
  title,
  hint,
  action,
}: {
  icon?: string;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="text-center py-9 px-5">
      <div
        className="w-11 h-11 mx-auto rounded-xl flex items-center justify-center mb-3"
        style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}
      >
        <Icon name={icon} />
      </div>
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="text-[12.5px] text-muted mt-1.5 leading-relaxed max-w-sm mx-auto">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** A square tile that shows a paper shape at its real proportions. */
export function ShapeTile({
  ratio,
  filled = false,
}: {
  ratio: string;
  filled?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="block mx-auto rounded-[3px] border"
      style={{
        aspectRatio: ratio,
        height: 22,
        borderColor: filled ? "var(--brand)" : "var(--line-strong)",
        background: filled ? "var(--brand)" : "transparent",
      }}
    />
  );
}
