"use client";

import { useFormStatus } from "react-dom";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type SubmitButtonProps = Omit<ComponentPropsWithoutRef<"button">, "type"> & {
  children: ReactNode;
  /** Label shown while the form action is in flight. Defaults to `children`. */
  pendingLabel?: ReactNode;
  size?: "sm" | "md";
  variant?: "primary" | "secondary" | "ghost" | "danger";
};

/**
 * Submit button for server-action forms. Reads the enclosing form's pending
 * state via `useFormStatus`, so it automatically shows a spinner and disables
 * itself while the action runs — no per-form state wiring required.
 */
export function SubmitButton({
  children,
  disabled,
  pendingLabel,
  size,
  variant,
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <Button
      {...props}
      aria-busy={pending}
      disabled={disabled || pending}
      size={size}
      type="submit"
      variant={variant}
    >
      {pending ? (
        <>
          <Spinner label="" size="sm" />
          {pendingLabel ?? children}
        </>
      ) : (
        children
      )}
    </Button>
  );
}
