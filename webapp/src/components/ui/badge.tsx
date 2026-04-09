import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium capitalize",
  {
    variants: {
      variant: {
        default: "bg-white/10 text-white/90",
        good: "bg-emerald-500/15 text-emerald-200",
        warn: "bg-yellow-500/20 text-yellow-200",
        bad: "bg-red-500/20 text-red-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };

