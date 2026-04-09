import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-xl border border-white/15 bg-black/40 px-3 py-2 text-sm text-white outline-none file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-white/40 focus:border-indigo-500/60 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export { Input };

