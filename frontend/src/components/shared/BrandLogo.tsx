import { cn } from "@/lib/utils";

/** The wordmark as a mask, so it takes the text colour of its parent. The link around it carries the name. */
export function BrandLogo({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("brand-logo", className)} />;
}
