import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { resolveNativeExportHtmlPath } from "./native-export-route";

const existingExportFiles = new Set([
  "/index.html",
  "/auth.html",
  "/auth/index.html",
  "/admin.html",
  "/admin/users.html",
  "/crm/requests.html",
  "/dashboard/home.html",
  "/dashboard/app_settings.html",
]);

const fileExists = (pathname: string): boolean =>
  existingExportFiles.has(pathname);

describe("resolveNativeExportHtmlPath", () => {
  it("serves the matching Next export HTML for Admin instead of the auth shell", () => {
    expect(
      resolveNativeExportHtmlPath({
        pathname: "/admin",
        fileExists,
      }),
    ).toBe("/admin.html");
  });

  it("serves nested Admin and Support pages from their export HTML", () => {
    expect(
      resolveNativeExportHtmlPath({
        pathname: "/admin/users",
        fileExists,
      }),
    ).toBe("/admin/users.html");
    expect(
      resolveNativeExportHtmlPath({
        pathname: "/crm/requests",
        fileExists,
      }),
    ).toBe("/crm/requests.html");
  });

  it("keeps native login on the auth export", () => {
    expect(
      resolveNativeExportHtmlPath({
        pathname: "/auth",
        fileExists,
      }),
    ).toBe("/auth.html");
  });

  it("serves dashboard routes from their export HTML", () => {
    expect(
      resolveNativeExportHtmlPath({
        pathname: "/dashboard/home",
        fileExists,
      }),
    ).toBe("/dashboard/home.html");
  });

  it("falls back to index.html when no export file exists", () => {
    expect(
      resolveNativeExportHtmlPath({
        pathname: "/missing-route",
        fileExists,
      }),
    ).toBe("/index.html");
  });

  it("keeps the site root on index.html", () => {
    expect(
      resolveNativeExportHtmlPath({
        pathname: "/",
        fileExists,
      }),
    ).toBe("/index.html");
  });
});

describe("native bundled HTML routing", () => {
  it("serves Next export HTML for extensionless iOS routes", () => {
    const routerSource = readFileSync(
      path.resolve(__dirname, "../../ios/App/App/FintrHtmlRouter.swift"),
      "utf8",
    );
    const viewControllerSource = readFileSync(
      path.resolve(__dirname, "../../ios/App/App/CapacitorViewController.swift"),
      "utf8",
    );

    expect(viewControllerSource).toContain("FintrHtmlRouter()");
    expect(routerSource).toContain("relativePath + \".html\"");
    expect(routerSource).toContain("relativePath + \"/index.html\"");
  });

  it("serves Next export HTML for extensionless Android routes", () => {
    const androidSource = readFileSync(
      path.resolve(
        __dirname,
        "../../android/app/src/main/java/com/fintr/app/FintrBridgeWebViewClient.java",
      ),
      "utf8",
    );

    expect(androidSource).toContain("serveBundledHtmlRoute");
    expect(androidSource).toContain("\"public\" + normalized + \".html\"");
    expect(androidSource).toContain("\"public\" + normalized + \"/index.html\"");
  });
});
