import { NotFoundBody } from "@/components/not-found-body";

// (site)/layout.tsx already renders SiteNav and SiteFooter around (site) routes.
export default function SiteNotFound() {
  return <NotFoundBody />;
}
