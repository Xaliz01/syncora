import type {
  CopilotDecision,
  CopilotProposedAction,
  CopilotSessionStatus,
} from "@planwise/shared";

export type CopilotSessionRecord = {
  id: string;
  organizationId: string;
  userId: string;
  userName: string;
  transcript: string;
  audioAvailable: boolean;
  audioMimeType?: string;
  audioData?: Buffer;
  intent: string;
  status: CopilotSessionStatus;
  decision: CopilotDecision | null;
  message?: string;
  actions: CopilotProposedAction[];
  approxTokens?: number;
  createdAt?: Date;
  updatedAt?: Date;
};
