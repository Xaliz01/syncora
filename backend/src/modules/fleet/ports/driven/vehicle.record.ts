import type { VehicleStatus, VehicleType } from "@planwise/shared";

export type VehicleRecord = {
  id: string;
  organizationId: string;
  type: VehicleType | string;
  registrationNumber: string;
  brand?: string;
  vehicleModel?: string;
  year?: number;
  color?: string;
  vin?: string;
  mileage?: number;
  status: VehicleStatus | string;
  assignedTeamId?: string;
  deletedAt?: Date | null;
  isTestData: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};
