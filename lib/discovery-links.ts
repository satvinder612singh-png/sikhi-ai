// Preserve legacy query links that select specific records or editing tools.
export function discoveryHref(href: string) {
  switch (href) {
    case "/publications": return "/sikhstacks";
    case "/sangat?tab=sikhinterest": return "/sikhinterest";
    default:
      return /^\/articles\/[^/?#]+(?:#discussion)?$/.test(href)
        ? href.replace("/articles/", "/sikhstacks/")
        : href;
  }
}
