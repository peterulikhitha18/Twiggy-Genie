import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-[#F5EFE6] text-[#57534E] border border-[#E8DFD1]",
        orange: "bg-[#FFF7ED] text-[#EA580C] border border-orange-200",
        safe: "bg-[#DCFCE7] text-[#15803D] border border-green-200",
        warn: "bg-[#FEF3C7] text-[#B45309] border border-amber-200",
        danger: "bg-[#FEE2E2] text-[#B91C1C] border border-red-200",
        info: "bg-[#E0F2FE] text-[#0369A1] border border-sky-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
