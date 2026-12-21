"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { discoveryHref } from "@/lib/discovery-links";

type Props = Omit<ComponentProps<typeof Link>, "href"> & { href: string; targetHref?: string };

export function DiscoveryLink({ href, targetHref, ...props }: Props) {
  const target = targetHref ? targetHref : discoveryHref(href);
  return <Link {...props} href={target} />;
}
