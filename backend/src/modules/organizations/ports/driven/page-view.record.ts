import type { AnalyticsSurface } from "@planwise/shared";

export type PageViewRecord = {
  id: string;
  surface: AnalyticsSurface;
  path: string;
  referrerHost?: string;
  visitorId: string;
  sessionId: string;
  authenticated: boolean;
  emailDomain?: string;
  country?: string;
  region?: string;
  createdAt?: Date;
};
