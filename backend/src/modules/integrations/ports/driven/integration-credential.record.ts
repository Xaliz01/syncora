export type IntegrationCredentialRecord = {
  id: string;
  organizationId: string;
  provider: string;
  encryptedToken: string;
  tokenHint?: string;
  authMethod?: "oauth" | "api_token" | "demo";
  encryptedRefreshToken?: string;
  accessTokenExpiresAt?: Date;
  companyId?: string;
  companyName?: string;
  connectedAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
};
