import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger";
type Size = "sm" | "md" | "lg" | "xl";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors " +
  "disabled:pointer-events-none disabled:opacity-55 select-none";

const variants: Record<Variant, string> = {
  primary: "bg-forest-700 text-cream-50 hover:bg-forest-800 active:bg-forest-900 shadow-soft",
  secondary: "bg-sage-400 text-forest-900 hover:bg-sage-500 hover:text-cream-50 active:bg-sage-600",
  outline: "border border-forest-700/25 bg-white text-forest-700 hover:bg-cream-100 active:bg-cream-200",
  ghost: "text-forest-700 hover:bg-sage-100 active:bg-sage-200",
  danger: "bg-clay-600 text-white hover:bg-clay-600/90",
};

// Rider screens use "lg" and "xl": big targets that are easy to hit on the move.
const sizes: Record<Size, string> = {
  sm: "h-9 px-4 text-sm",
  md: "h-11 px-5 text-sm",
  lg: "h-13 px-6 text-base",
  xl: "h-16 px-7 text-lg w-full",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}

type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}
