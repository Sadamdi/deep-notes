import { Link } from "react-router";

export function Brand({ to = "/" }: { to?: string }) {
  return (
    <Link aria-label="Deep Notes — Study Together" className="inline-flex w-fit items-center" to={to}>
      <img alt="Deep Notes — Study Together" className="brand-wordmark-image" src="/assets/brand-wordmark-study-together.png" />
    </Link>
  );
}
