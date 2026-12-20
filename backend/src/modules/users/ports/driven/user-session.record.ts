export type UserSessionRecord = {
  id: string;
  userId: string;
  sessionId: string;
  label: string;
  deviceClass: "desktop" | "mobile";
  userAgent?: string;
  createdAt: Date;
  lastSeenAt: Date;
};
