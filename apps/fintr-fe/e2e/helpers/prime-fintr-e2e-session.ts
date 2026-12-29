import type { Page } from "@playwright/test"

import { OFFLINE_SYNC_VERSION } from "../../src/lib/local-db/sync-state"
import { primeWeeklyFeedbackDismissed } from "./prime-weekly-feedback-dismissed"

const DEFAULT_E2E_SUB = "auth0|e2e-user"

/**
 * Local priming so boot does not block on tutorial, Pro grant modal, or a stale
 * offline-ready hint without a matching IndexedDB snapshot.
 */
export async function primeFintrE2eSession(
  page: Page,
  options?: {
    spaceCode?: string
    userSub?: string
    pro?: boolean
  },
): Promise<void> {
  const spaceCode = options?.spaceCode ?? "test-space"
  const userSub = options?.userSub ?? DEFAULT_E2E_SUB
  const tutorialCompletedAt = "2020-01-01T00:00:00.000Z"
  const proEnabled = options?.pro === true

  await primeWeeklyFeedbackDismissed(page)

  await page.addInitScript(() => {
    const blockEruda = () => {
      document.querySelectorAll("#eruda, .eruda-container, .eruda-entry-btn").forEach((node) => {
        const element = node as HTMLElement
        element.style.setProperty("display", "none", "important")
        element.style.setProperty("pointer-events", "none", "important")
      })
    }

    blockEruda()
    new MutationObserver(blockEruda).observe(document.documentElement, {
      childList: true,
      subtree: true,
    })
  })

  await page.addInitScript(
    ({ syncVersion, sc, sub, tutorialAt, proAccess }) => {
      window.localStorage.setItem(
        "fintr:offlineSyncReadyVersion",
        String(syncVersion),
      )
      window.localStorage.setItem("spaceCode", sc)
      window.localStorage.setItem(
        `fintr:tutorial-completed:${sub}:desktop`,
        tutorialAt,
      )
      window.localStorage.setItem(
        `fintr:tutorial-completed:${sub}:mobile`,
        tutorialAt,
      )
      window.localStorage.setItem("fintr.proAccess", JSON.stringify(proAccess))
    },
    {
      syncVersion: OFFLINE_SYNC_VERSION,
      sc: spaceCode,
      sub: userSub,
      tutorialAt: tutorialCompletedAt,
      proAccess: proEnabled
        ? {
            pro: true,
            source: "admin",
            appUserId: "e2e-pro",
            trialEndsAt: null,
            trialDaysRemaining: 0,
            proExpiresAt: null,
            grantNotice: null,
            features: [],
          }
        : {
            pro: false,
            source: "none",
            appUserId: null,
            trialEndsAt: null,
            trialDaysRemaining: 0,
            proExpiresAt: null,
            grantNotice: null,
            features: [],
          },
    },
  )
}