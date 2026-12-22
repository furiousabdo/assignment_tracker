// Shared component kit (Radix primitives, shadcn-style composition). Every
// colour, radius and font comes from theme tokens.

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ComponentProps,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { Dialog as RDialog, DropdownMenu as RMenu, Popover as RPopover, Select as RSelect, Switch as RSwitch, Tooltip as RTooltip } from "radix-ui";
import { Check, ChevronDown, X, type LucideIcon } from "lucide-react";
import { keepOpenForWindowFrame } from "@/features/WindowFrame";
import { BackLayer } from "@/lib/back";
import { cn } from "@/lib/utils";

// Buttons ---------------------------------------------------------------------

type Variant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-accent-fg hover:brightness-[1.06] active:brightness-95",
  secondary: "border border-border-strong bg-card text-fg hover:bg-hover",
  soft: "bg-card-2 text-fg hover:bg-hover",
  ghost: "text-muted hover:bg-hover hover:text-fg",
  danger: "bg-danger text-bg hover:brightness-105",
};
const SIZES: Record<Size, string> = {
  sm: "h-8 px-3 text-[0.82rem] gap-1.5 phone:h-10 phone:text-[0.87rem]",
  md: "h-9 px-3.5 text-[0.88rem] gap-2 phone:h-11 phone:text-[0.93rem]",
  lg: "h-11 px-5 text-[0.95rem] gap-2 phone:h-12",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", icon: Icon, className, children, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-md font-medium whitespace-nowrap transition-[background-color,filter,color] duration-150 disabled:pointer-events-none disabled:opacity-45",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...rest}
    >
      {Icon && <Icon size={size === "sm" ? 14 : 16} strokeWidth={1.8} aria-hidden />}
      {children}
    </button>
  );
});

export function Tip({ label, children, side = "bottom" }: { label: ReactNode; children: ReactNode; side?: "top" | "bottom" | "left" | "right" }) {
  return (
    <RTooltip.Root>
      <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
      <RTooltip.Portal>
        <RTooltip.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className="pop z-[90] max-w-72 rounded-sm bg-fg px-2.5 py-1.5 text-[0.76rem] leading-snug text-bg"
        >
          {label}
        </RTooltip.Content>
      </RTooltip.Portal>
    </RTooltip.Root>
  );
}
export const TipProvider = RTooltip.Provider;

export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; size?: number; active?: boolean; tipSide?: "top" | "bottom" | "left" | "right" }
>(function IconButton({ icon: Icon, label, size = 17, active, className, tipSide, ...rest }, ref) {
  return (
    <Tip label={label} side={tipSide}>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted transition-colors hover:bg-hover hover:text-fg disabled:pointer-events-none disabled:opacity-40 phone:size-10",
          active && "text-accent-ink",
          className,
        )}
        {...rest}
      >
        <Icon size={size} strokeWidth={1.7} fill={active ? "currentColor" : "none"} aria-hidden />
      </button>
    </Tip>
  );
});

// Fields ------------------------------------------------------------------------

export const inputClass =
  "w-full rounded-md border border-border-strong bg-card px-3 h-9 phone:h-11 text-[0.9rem] text-fg placeholder:text-subtle transition-colors hover:border-subtle focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/20";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn(inputClass, className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn(inputClass, "h-auto phone:h-auto min-h-20 resize-y py-2 leading-relaxed", className)} {...rest} />;
});

/**
 * Text field that saves by itself: commits after a short pause, on blur, and
 * when it unmounts, so closing a panel mid-typing never loses text.
 */
export function AutoText({
  value,
  onSave,
  multiline,
  required,
  ...rest
}: {
  value: string;
  onSave: (v: string) => void;
  multiline?: boolean;
  required?: boolean;
} & Omit<InputHTMLAttributes<HTMLInputElement> & TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "required">) {
  const [draft, setDraft] = useState(value);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useRef(onSave);
  save.current = onSave;

  useEffect(() => {
    if (pending.current === null) setDraft(value);
  }, [value]);

  const flush = () => {
    clearTimeout(timer.current);
    const v = pending.current;
    pending.current = null;
    if (v === null) return;
    if (required && !v.trim()) return;
    save.current(v);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);

  const props = {
    ...rest,
    value: draft,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      pending.current = e.target.value;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => flushRef.current(), 500);
    },
    onBlur: () => {
      flush();
      if (required && !draft.trim()) setDraft(value);
    },
  };
  return multiline ? <Textarea {...props} /> : <Input {...props} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1.5 block text-[0.8rem] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[0.76rem] text-subtle">{hint}</span>}
    </label>
  );
}

/** Same layout as Field for controls that aren't a single labelable input. */
export function FieldGroup({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("min-w-0", className)}>
      <span className="mb-1.5 block text-[0.8rem] font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[0.76rem] text-subtle">{hint}</span>}
    </div>
  );
}

export interface Option<T extends string = string> {
  value: T;
  label: string;
  color?: string;
}
const NONE = "__none__";

export function Select<T extends string>({
  value,
  onChange,
  options,
  placeholder = "Choose",
  noneLabel,
  className,
  label,
  size = "md",
}: {
  value: T | null;
  onChange: (v: T | null) => void;
  options: readonly Option<T>[];
  placeholder?: string;
  noneLabel?: string;
  className?: string;
  label?: string;
  size?: "sm" | "md";
}) {
  const item = (v: string, text: string, color?: string) => (
    <RSelect.Item
      key={v}
      value={v}
      className="relative flex h-8 phone:h-11 cursor-pointer items-center gap-2 rounded-sm pr-8 pl-2.5 text-[0.87rem] phone:text-[0.95rem] outline-none select-none data-[highlighted]:bg-hover"
    >
      {color && <Dot color={color} />}
      <RSelect.ItemText>{text}</RSelect.ItemText>
      <RSelect.ItemIndicator className="absolute right-2.5 text-accent-ink">
        <Check size={14} />
      </RSelect.ItemIndicator>
    </RSelect.Item>
  );
  const current = options.find((o) => o.value === value);
  return (
    <RSelect.Root value={value ?? (noneLabel ? NONE : "")} onValueChange={(v) => onChange(v === NONE ? null : (v as T))}>
      <RSelect.Trigger
        aria-label={label}
        className={cn(inputClass, "flex cursor-pointer items-center justify-between gap-2 text-left data-[placeholder]:text-subtle", size === "sm" && "h-8 px-2.5 text-[0.82rem] phone:h-10", className)}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          {current?.color && <Dot color={current.color} />}
          <span className="truncate">
            <RSelect.Value placeholder={placeholder} />
          </span>
        </span>
        <ChevronDown size={14} className="shrink-0 text-subtle" />
      </RSelect.Trigger>
      <RSelect.Portal>
        <RSelect.Content position="popper" sideOffset={5} className="pop z-[80] max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1rem)] overflow-hidden rounded-md border border-border-strong bg-card text-fg shadow-soft">
          <RSelect.Viewport className="p-1">
            {noneLabel && item(NONE, noneLabel)}
            {options.map((o) => item(o.value, o.label, o.color))}
          </RSelect.Viewport>
        </RSelect.Content>
      </RSelect.Portal>
    </RSelect.Root>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <RSwitch.Root
      checked={checked}
      onCheckedChange={onChange}
      aria-label={label}
      className="relative h-[1.35rem] w-9 shrink-0 cursor-pointer rounded-full bg-border-strong transition-colors data-[state=checked]:bg-accent"
    >
      <RSwitch.Thumb className="block size-4 translate-x-[3px] rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-[1.05rem]" />
    </RSwitch.Root>
  );
}

/** Round completion control. */
export function CheckCircle({ checked, onChange, label, color, size = 19, className }: { checked: boolean; onChange: () => void; label: string; color?: string; size?: number; className?: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      style={{ width: size, height: size, borderColor: color ?? "var(--subtle)", background: checked ? (color ?? "var(--accent)") : undefined }}
      className={cn("tap group/check inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border-[1.6px] transition-colors", className)}
    >
      <Check size={size * 0.62} strokeWidth={3} className={cn("transition-opacity", checked ? "text-card opacity-100" : "text-muted opacity-0 group-hover/check:opacity-60")} />
    </button>
  );
}

export function SelectBox({ checked, onChange, label }: { checked: boolean | "mixed"; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onChange();
      }}
      className={cn("tap inline-flex size-4 phone:size-5 shrink-0 cursor-pointer items-center justify-center rounded-[4px] border border-border-strong transition-colors hover:border-accent", checked && "border-accent bg-accent text-accent-fg")}
    >
      {checked === true && <Check size={11} strokeWidth={3.2} />}
      {checked === "mixed" && <span className="h-[2px] w-2 bg-current" />}
    </button>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: { value: T; onChange: (v: T, pressed: HTMLElement) => void; options: { value: T; label: string; icon?: LucideIcon }[]; label: string; className?: string }) {
  return (
    <RadioGroup label={label} className={cn("no-bar inline-flex max-w-full overflow-x-auto rounded-md bg-card-2 p-[3px]", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          onClick={(e) => onChange(o.value, e.currentTarget)}
          className={cn(
            "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-sm px-3 text-[0.82rem] phone:h-9 phone:flex-1 phone:justify-center phone:text-[0.87rem] font-medium whitespace-nowrap text-muted transition-colors hover:text-fg",
            value === o.value && "bg-card text-fg shadow-sm",
          )}
        >
          {o.icon && <o.icon size={14} strokeWidth={1.8} aria-hidden />}
          {o.label}
        </button>
      ))}
    </RadioGroup>
  );
}

/** 1–5 scale shown as five ticks. */
export function Scale({ value, onChange, label, low = "Low", high = "High" }: { value: number; onChange: (v: number) => void; label: string; low?: string; high?: string }) {
  return (
    <RadioGroup label={label} className="flex h-9 items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          tabIndex={value === n ? 0 : -1}
          aria-label={`${n} of 5${n === 1 ? `, ${low}` : n === 5 ? `, ${high}` : ""}`}
          onClick={() => onChange(n)}
          className="group flex h-full flex-1 cursor-pointer items-center"
        >
          <span className={cn("h-1.5 w-full rounded-full transition-colors group-hover:bg-accent/60", n <= value ? "bg-accent" : "bg-border-strong")} />
        </button>
      ))}
      <span className="w-7 text-right text-[0.8rem] text-muted tabular">{value}/5</span>
    </RadioGroup>
  );
}

// Overlays ----------------------------------------------------------------------

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 560,
  hideHeader,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  footer?: ReactNode;
  width?: number;
  hideHeader?: boolean;
}) {
  return (
    <RDialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay fixed inset-0 z-50 bg-black/35" />
        <RDialog.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          onInteractOutside={keepOpenForWindowFrame}
          style={{ maxWidth: width }}
          className="dialog fixed top-[10vh] left-1/2 z-50 flex max-h-[80vh] w-[calc(100vw-2.5rem)] -translate-x-1/2 flex-col rounded-lg border border-border-strong bg-card text-fg shadow-[0_24px_80px_-20px_rgba(0,0,0,0.45)] focus:outline-none phone:top-auto phone:bottom-(--kb) phone:left-0 phone:max-h-[calc(var(--vvh)-env(safe-area-inset-top)-1.5rem)] phone:w-full phone:max-w-none! phone:translate-x-0 phone:rounded-t-[1.35rem] phone:rounded-b-none phone:border-x-0 phone:border-b-0"
        >
          <BackLayer />
          <div className={cn("flex items-start justify-between gap-4 px-6 pt-5 pb-3 phone:px-5", hideHeader && "sr-only")}>
            <div>
              <RDialog.Title className="font-display text-[1.35rem] leading-tight">{title}</RDialog.Title>
              {description && <RDialog.Description className="mt-1.5 text-[0.88rem] leading-relaxed text-muted">{description}</RDialog.Description>}
            </div>
            <RDialog.Close asChild>
              <button aria-label="Close" className="-mr-2 inline-flex size-8 phone:size-10 phone:-mt-1 cursor-pointer items-center justify-center rounded-md text-muted hover:bg-hover hover:text-fg">
                <X size={17} strokeWidth={1.7} />
              </button>
            </RDialog.Close>
          </div>
          {children && <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 pb-5 phone:px-5", !footer && "phone:pb-[calc(1.25rem+env(safe-area-inset-bottom))]")}>{children}</div>}
          {footer && <div className="flex items-center justify-end gap-2 border-t border-border px-6 py-3.5 phone:px-5 phone:pt-3 phone:pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <RDialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <RDialog.Portal>
        <RDialog.Overlay className="overlay fixed inset-0 z-40 bg-black/25" />
        <RDialog.Content
          aria-describedby={undefined}
          onInteractOutside={keepOpenForWindowFrame}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="sheet fixed inset-y-0 right-0 z-40 flex w-[min(640px,94vw)] flex-col border-l border-border-strong bg-card text-fg shadow-[0_0_80px_-20px_rgba(0,0,0,0.5)] focus:outline-none phone:w-full phone:border-l-0 phone:pt-[env(safe-area-inset-top)] phone:pb-(--kb)"
        >
          <BackLayer />
          <RDialog.Title className="sr-only">{title}</RDialog.Title>
          {children}
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}

export interface MenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  danger?: boolean;
  checked?: boolean;
  keepOpen?: boolean;
  color?: string;
}

type MenuEntry = MenuItem | "separator" | { heading: string };

/** Pass a function for `items` in long lists, so they are only built when the menu opens. */
export function Menu({ trigger, items, align = "end", label }: { trigger: ReactNode; items: MenuEntry[] | (() => MenuEntry[]); align?: "start" | "end"; label?: string }) {
  return (
    <RMenu.Root>
      <RMenu.Trigger asChild>{trigger}</RMenu.Trigger>
      <RMenu.Portal>
        <RMenu.Content
          align={align}
          sideOffset={5}
          collisionPadding={10}
          aria-label={label}
          onClick={(e) => e.stopPropagation()}
          className="pop z-[70] max-h-[70vh] min-w-48 overflow-y-auto rounded-md border border-border-strong bg-card p-1 text-fg shadow-soft"
        >
          <MenuItems items={items} />
        </RMenu.Content>
      </RMenu.Portal>
    </RMenu.Root>
  );
}

function MenuItems({ items }: { items: MenuEntry[] | (() => MenuEntry[]) }) {
  return (
    <>
          {(typeof items === "function" ? items() : items).map((it, i) =>
            it === "separator" ? (
              <RMenu.Separator key={i} className="my-1 h-px bg-border" />
            ) : "heading" in it ? (
              <RMenu.Label key={i} className="px-2.5 pt-2 pb-1 text-[0.74rem] font-medium text-subtle">
                {it.heading}
              </RMenu.Label>
            ) : (
              <RMenu.Item
                key={i}
                onSelect={(e) => {
                  if (it.keepOpen) e.preventDefault();
                  it.onSelect();
                }}
                className={cn("flex h-8 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 text-[0.86rem] phone:h-11 phone:text-[0.95rem] outline-none data-[highlighted]:bg-hover", it.danger && "text-danger")}
              >
                {it.icon && <it.icon size={15} strokeWidth={1.7} className={it.danger ? "" : "text-muted"} />}
                {it.color && <Dot color={it.color} />}
                <span className="flex-1">{it.label}</span>
                {it.checked && <Check size={14} className="text-accent-ink" />}
              </RMenu.Item>
            ),
          )}
    </>
  );
}

export function Popover({ trigger, children, align = "end", open, onOpenChange, className }: { trigger: ReactNode; children: ReactNode; align?: "start" | "center" | "end"; className?: string } & Pick<ComponentProps<typeof RPopover.Root>, "open" | "onOpenChange">) {
  return (
    <RPopover.Root open={open} onOpenChange={onOpenChange}>
      <RPopover.Trigger asChild>{trigger}</RPopover.Trigger>
      <RPopover.Portal>
        <RPopover.Content
          align={align}
          sideOffset={6}
          collisionPadding={10}
          className={cn("pop z-[70] max-w-[calc(100vw-1.25rem)] rounded-lg border border-border-strong bg-card p-4 text-fg shadow-soft focus:outline-none", className)}
        >
          {children}
        </RPopover.Content>
      </RPopover.Portal>
    </RPopover.Root>
  );
}

/** Arrow keys move within a radio group and Tab leaves it, as in any native one. */
function roving(e: KeyboardEvent<HTMLElement>) {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  const edge = { Home: 0, End: -1 }[e.key];
  if (step === undefined && edge === undefined) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[role=radio]")];
  const at = all.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const next = all.at(step === undefined ? edge! : (at + step) % all.length)!;
  next.focus();
  next.click();
}

export function RadioGroup({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // With nothing chosen yet, Tab still has to reach the first option.
  useEffect(() => {
    const all = [...(ref.current?.querySelectorAll<HTMLElement>("[role=radio]") ?? [])];
    if (all.length && !all.some((r) => r.tabIndex === 0)) all[0].tabIndex = 0;
  });
  return <div ref={ref} role="radiogroup" aria-label={label} className={className} onKeyDown={roving}>{children}</div>;
}

// Display -------------------------------------------------------------------------

export function Dot({ color, size = 8, className }: { color: string; size?: number; className?: string }) {
  return <span aria-hidden className={cn("inline-block shrink-0 rounded-full", className)} style={{ width: size, height: size, background: color }} />;
}

export function Progress({ value, color, label, className }: { value: number; color?: string; label?: string; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div role="progressbar" aria-valuenow={Math.round(v)} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? "Progress"} className={cn("h-1.5 w-full overflow-hidden rounded-full bg-card-2", className)}>
      <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${v}%`, background: color ?? "var(--accent)" }} />
    </div>
  );
}

export function Ring({ value, size = 56, stroke = 5, color, children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--card-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color ?? "var(--accent)"} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(100, value)) / 100)} className="transition-[stroke-dashoffset] duration-500" opacity={value > 0 ? 1 : 0} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-border-strong bg-card px-1.5 font-sans text-[0.7rem] text-muted">{children}</kbd>;
}

export function PageHeader({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return (
    <header className="mb-7 phone:mb-5">
      {back}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 phone:items-center">
        <div className="min-w-0">
          <h1 className="font-display text-[calc(2rem*var(--display-scale))] leading-[1.12] text-balance">{title}</h1>
          {description && <p className="mt-2 max-w-[62ch] text-[0.94rem] text-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 phone:max-w-full">{actions}</div>}
      </div>
    </header>
  );
}

export function SectionTitle({ children, action, className }: { children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex min-h-8 items-center justify-between gap-4", className)}>
      <h2 className="font-display text-[calc(1.2rem*var(--display-scale))] leading-tight">{children}</h2>
      {action}
    </div>
  );
}

export function LinkButton({ children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={cn("cursor-pointer text-[0.85rem] font-medium text-accent-ink underline-offset-4 hover:underline", className)} {...rest}>
      {children}
    </button>
  );
}

type Art = "tasks" | "books" | "calendar" | "focus" | "notes" | "chart" | "project" | "archive" | "search";

/** Line illustrations for empty states, drawn in theme colours. */
function Illustration({ art }: { art: Art }) {
  const s = { fill: "none", stroke: "var(--muted)", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const a = { fill: "var(--accent-soft)", stroke: "var(--accent)", strokeWidth: 1.5, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  const shapes: Record<Art, ReactNode> = {
    tasks: (
      <>
        <rect x="38" y="14" width="64" height="74" rx="3" {...s} fill="var(--card)" />
        <circle cx="52" cy="34" r="5" {...a} />
        <path d="M49.5 34l2 2 3.4-4M64 34h26M64 52h20M64 70h24" {...s} />
        <circle cx="52" cy="52" r="5" {...s} />
        <circle cx="52" cy="70" r="5" {...s} />
        <path d="M112 78l14-40 6 2-14 40-7 4z" {...a} />
      </>
    ),
    books: (
      <>
        <rect x="34" y="70" width="76" height="14" rx="2" {...a} />
        <rect x="42" y="54" width="62" height="16" rx="2" {...s} fill="var(--card)" />
        <path d="M54 54v16M92 54v16" {...s} />
        <path d="M52 54l8-36 14 3-7 33z" {...s} fill="var(--card)" />
        <path d="M82 54V26h12v28" {...a} />
        <path d="M24 84h98" {...s} />
      </>
    ),
    calendar: (
      <>
        <rect x="34" y="20" width="76" height="66" rx="3" {...s} fill="var(--card)" />
        <path d="M34 38h76M52 12v14M92 12v14" {...s} />
        <rect x="76" y="58" width="16" height="14" rx="2" {...a} />
        <path d="M46 50h6M62 50h6M78 50h6M94 50h6M46 65h6M62 65h6M46 78h6M62 78h6" {...s} />
      </>
    ),
    focus: (
      <>
        <circle cx="72" cy="52" r="34" {...s} fill="var(--card)" />
        <path d="M72 52V18a34 34 0 0 1 32 45z" {...a} />
        <path d="M72 30v22l14 9" {...s} />
        <path d="M66 12h12M72 12v6" {...s} />
      </>
    ),
    notes: (
      <>
        <path d="M38 14h50l16 16v58H38z" {...s} fill="var(--card)" />
        <path d="M88 14v16h16" {...a} />
        <path d="M50 42h40M50 54h40M50 66h26" {...s} />
      </>
    ),
    chart: (
      <>
        <path d="M32 86h82" {...s} />
        <rect x="42" y="60" width="13" height="26" rx="1.5" {...s} fill="var(--card)" />
        <rect x="64" y="44" width="13" height="42" rx="1.5" {...a} />
        <rect x="86" y="28" width="13" height="58" rx="1.5" {...s} fill="var(--card)" />
        <path d="M42 42l24-16 18-2 20-12" {...s} strokeDasharray="3 4" />
      </>
    ),
    project: (
      <>
        <path d="M30 86V44l22-14 22 14v42z" {...s} fill="var(--card)" />
        <path d="M74 86V26l36 14v46z" {...a} />
        <path d="M42 56h8M42 68h8M56 56h8M56 68h8M86 50v24M98 54v20M22 86h98" {...s} />
      </>
    ),
    archive: (
      <>
        <rect x="32" y="22" width="80" height="18" rx="2" {...a} />
        <path d="M38 40v46h68V40" {...s} fill="var(--card)" />
        <path d="M62 54h20" {...s} />
      </>
    ),
    search: (
      <>
        <circle cx="66" cy="46" r="26" {...a} />
        <path d="M85 65l22 22M54 46h24" {...s} />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 144 100" width="144" height="100" aria-hidden>
      {shapes[art]}
    </svg>
  );
}

export function EmptyState({ art, title, description, action, compact }: { art: Art; title: string; description?: string; action?: ReactNode; compact?: boolean }) {
  return (
    <div className={cn("flex flex-col items-center text-center", compact ? "py-7" : "py-16")}>
      <Illustration art={art} />
      <p className="mt-4 font-display text-[1.15rem]">{title}</p>
      {description && <p className="mt-1.5 max-w-[44ch] text-[0.88rem] leading-relaxed text-muted">{description}</p>}
      {action && <div className="mt-5 flex gap-2">{action}</div>}
    </div>
  );
}
