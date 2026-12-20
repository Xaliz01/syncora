import type { QuickActionBookmark, QuickActionId } from "@planwise/shared";

export type UserPreferencesRecord = {
  id: string;
  userId: string;
  theme: "light" | "dark";
  sidebarCollapsed: "expanded" | "collapsed";
  voiceFieldEnabled: boolean;
  quickActions?: QuickActionBookmark[];
  quickActionsByOrganizationId?: Record<string, QuickActionBookmark[]>;
  quickActionIds?: QuickActionId[];
  onboardingCompletedOrganizationIds: string[];
  setupGuideDismissedOrganizationIds: string[];
  onboardingProfileCompleted?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
