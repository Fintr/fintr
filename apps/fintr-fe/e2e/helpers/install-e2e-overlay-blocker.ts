import type { Page } from "@playwright/test";

/** Stop dev-only overlays from intercepting Playwright pointer actions. */
export async function installE2eOverlayBlocker(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const blockOverlays = () => {
      document
        .querySelectorAll(
          "#eruda, .eruda-container, .eruda-entry-btn, nextjs-portal",
        )
        .forEach((node) => {
          const element = node as HTMLElement;
          element.style.setProperty("display", "none", "important");
          element.style.setProperty("pointer-events", "none", "important");
        });
    };

    blockOverlays();
    new MutationObserver(blockOverlays).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  });
}