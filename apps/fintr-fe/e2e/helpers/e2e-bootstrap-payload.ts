import { buildDashboardApiJson } from "./dashboard-api-mock"

export const DEFAULT_E2E_SPACE_CODE = "test-space"

export const defaultE2eAccountsApiBody = () => ({
  success: true,
  data: [
    {
      id: "acc1",
      name: "Cash",
      balance: "0",
      balanceCurrency: "PHP",
      accountCategory: "cash",
    },
  ],
})

export const defaultProAccessBody = () => ({
  success: true,
  data: {
    pro: false,
    source: "none",
    appUserId: null,
    trialEndsAt: null,
    trialDaysRemaining: 0,
    proExpiresAt: null,
    grantNotice: null,
    features: [],
  },
})

export const e2eProAccessBody = () => ({
  success: true,
  data: {
    pro: true,
    source: "admin" as const,
    appUserId: "e2e-pro",
    trialEndsAt: null,
    trialDaysRemaining: 0,
    proExpiresAt: null,
    grantNotice: null,
    features: [],
  },
})

export function buildE2eSpaceRecord(spaceCode: string) {
  return {
    id: "space-1",
    code: spaceCode,
    name: "Test Space",
    type: "personal",
    currency: "PHP",
    defaultTransactionCurrency: "PHP",
    isPersonal: true,
    isOrganization: false,
    userRole: "owner",
    createdAt: "2020-01-01T00:00:00.000Z",
    updatedAt: "2020-01-01T00:00:00.000Z",
    hasNewInvitation: false,
    isOwner: true,
    ownerId: "e2e-owner",
    memberCount: 1,
    compositionKey: "solo" as const,
  }
}

export function buildE2eSpaceContext(spaceCode: string) {
  return {
    space: buildE2eSpaceRecord(spaceCode),
    permissions: {
      canManageUsers: true,
      canManageSettings: true,
      canViewAnalytics: true,
      canManageBudgets: true,
    },
    features: {
      aiEnabled: true,
      advancedReporting: true,
      teamCollaboration: false,
    },
  }
}

export function minimalBootstrapPayload(spaceCode: string) {
  return {
    spaceId: spaceCode,
    latestSeq: 1,
    snapshotId: "e2e-bootstrap",
    generatedAt: "2020-01-01T00:00:00.000Z",
    totals: {
      transactions: 0,
      loans: 0,
      budgetMonths: 0,
      truncated: false,
    },
    space: {
      id: "space-1",
      name: "Test Space",
      code: spaceCode,
    },
    dashboardShell: buildDashboardApiJson().data.dashboard,
    accounts: [],
    categories: [],
    tags: [],
    entities: [],
    transactions: [],
    monthlyFinancialSummaries: [],
    loans: [],
    budgetsByMonth: {},
  }
}