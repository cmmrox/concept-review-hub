import {
  Children,
  cloneElement,
  isValidElement,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";

import { cn } from "@/lib/cn";

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  asChild?: false;
  size?: "sm" | "md";
  variant?: "primary" | "secondary" | "ghost" | "danger";
};

type ButtonLinkProps = {
  asChild: true;
  children: ReactNode;
  className?: string;
  size?: "sm" | "md";
  variant?: "primary" | "secondary" | "ghost" | "danger";
};

const variants = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  secondary: "border border-border bg-background text-foreground hover:bg-muted",
  ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
  danger: "bg-red-700 text-white hover:bg-red-800",
};

const sizes = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
};

export function Button(props: ButtonProps | ButtonLinkProps) {
  const variant = props.variant ?? "primary";
  const size = props.size ?? "md";
  const className = cn(
    "focus-ring inline-flex items-center justify-center gap-2 whitespace-nowrap rounded font-medium transition disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    props.className,
  );

  if (props.asChild) {
    const child = Children.only(props.children);
    if (isValidElement<{ className?: string }>(child)) {
      return cloneElement(child, { className: cn(className, child.props.className) });
    }
    return <span className={className}>{props.children}</span>;
  }

  const buttonProps = { ...props };
  delete buttonProps.asChild;
  delete buttonProps.variant;
  delete buttonProps.size;
  delete buttonProps.className;

  return <button className={className} {...buttonProps} />;
}
