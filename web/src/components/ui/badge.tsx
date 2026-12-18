import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        warm: "border-amber-300 bg-amber-50 text-amber-900",
        draughty: "border-sky-300 bg-sky-50 text-sky-900",
        accessible: "border-emerald-300 bg-emerald-50 text-emerald-900",
        normal: "border-ivory-300 bg-ivory-100 text-navy-800",
        success: "border-emerald-300 bg-sage-100 text-sage-700",
        danger: "border-red-300 bg-red-50 text-red-800",
        warning: "border-amber-300 bg-amber-50 text-amber-800",
        neutral: "border-slate-200 bg-slate-100 text-slate-700",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
