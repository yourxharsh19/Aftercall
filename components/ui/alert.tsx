import * as React from "react";
import { cn } from "@/lib/utils/cn";

type AlertVariant = "neutral" | "info" | "warning";

const alertStyles: Record<AlertVariant, string> = {
  neutral: "border-neutral-200 bg-neutral-50 text-neutral-800",
  info: "border-blue-200 bg-blue-50/70 text-blue-950",
  warning: "border-amber-200 bg-amber-50/80 text-amber-950",
};

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

export function Alert({
  className,
  variant = "neutral",
  ...props
}: AlertProps) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-lg border px-4 py-3 text-sm leading-relaxed",
        alertStyles[variant],
        className,
      )}
      {...props}
    />
  );
}
