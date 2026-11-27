import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { Button } from "./button";

interface ErrorAlertProps {
  title: string;
  message: string;
  onRetry?: () => void;
  children?: ReactNode;
}

export function ErrorAlert({ title, message, onRetry, children }: ErrorAlertProps) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-xl border border-danger-border bg-danger-soft p-4 sm:flex-row sm:items-start"
    >
      <AlertTriangle className="size-5 shrink-0 text-danger" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-semibold text-danger">{title}</p>
        <p className="mt-0.5 text-text">{message}</p>
        {children}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCw className="size-3.5" aria-hidden />
          Try again
        </Button>
      )}
    </div>
  );
}
