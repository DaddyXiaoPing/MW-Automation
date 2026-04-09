import * as React from "react";
import { cn } from "@/lib/utils";

type CalendarProps = Omit<React.ComponentProps<"input">, "type">;

function Calendar({ className, ...props }: CalendarProps) {
  return (
    <input
      type="date"
      className={cn(
        "h-10 w-full rounded-xl border border-white/20 bg-black/40 px-3 py-2 text-sm text-white [color-scheme:dark] outline-none focus:border-indigo-500/60",
        className,
      )}
      {...props}
    />
  );
}

export { Calendar };

