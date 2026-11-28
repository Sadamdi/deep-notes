import { Link } from "react-router";
import { BrandLogo } from "./BrandLogo";

export function Brand({ to = "/" }: { to?: string }) {
  return (
    <Link aria-label="Deep Notes" className="inline-flex w-fit items-center text-navy" to={to}>
      <BrandLogo className="h-7 sm:h-9" />
    </Link>
  );
}
