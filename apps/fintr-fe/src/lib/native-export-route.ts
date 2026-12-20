/**
 * Capacitor serves `index.html` for every extensionless path. Native builds also
 * copy `auth.html` over `index.html`, so a full reload of `/admin` boots login
 * and authenticated users are sent back to `/dashboard/home`.
 *
 * Map those paths onto the Next static-export HTML files instead.
 */
export function resolveNativeExportHtmlPath(params: {
  pathname: string;
  fileExists: (pathname: string) => boolean;
}): string {
  const pathname = normalizePathname(params.pathname);

  if (pathname === "/") {
    return "/index.html";
  }

  const htmlPath = `${pathname}.html`;
  if (params.fileExists(htmlPath)) {
    return htmlPath;
  }

  const directoryIndexPath = `${pathname}/index.html`;
  if (params.fileExists(directoryIndexPath)) {
    return directoryIndexPath;
  }

  return "/index.html";
}

function normalizePathname(pathname: string): string {
  const withoutQuery = pathname.split("?")[0]?.split("#")[0] ?? "/";
  if (!withoutQuery || withoutQuery === "/") {
    return "/";
  }

  return withoutQuery.endsWith("/")
    ? withoutQuery.slice(0, -1)
    : withoutQuery;
}
