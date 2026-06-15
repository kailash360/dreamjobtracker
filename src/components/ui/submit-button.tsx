"use client";

import { useFormStatus } from "react-dom";
import type { CSSProperties, ReactNode } from "react";

type SubmitButtonProps = {
  children: ReactNode;
  pendingLabel?: string;
  className?: string;
  style?: CSSProperties;
};

export function SubmitButton({
  children,
  pendingLabel = "Processing...",
  className = "btn btn-primary",
  style,
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <button className={className} type="submit" disabled={pending} style={style}>
      {pending ? <span className="spinner" aria-hidden /> : null}
      {pending ? pendingLabel : children}
    </button>
  );
}
