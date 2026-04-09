import * as React from "react";
import { cn } from "@/lib/utils";

function Select(props: React.ComponentProps<"select">) {
  const { className, ...rest } = props;
  return (
    <select
      className={cn(
        "flex h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500/60 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...rest}
    />
  );
}

export { Select };

