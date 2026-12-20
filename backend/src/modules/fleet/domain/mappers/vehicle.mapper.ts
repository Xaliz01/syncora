import type { VehicleResponse, VehicleStatus, VehicleType } from "@planwise/shared";
import type { VehicleRecord } from "../../ports/driven/vehicle.record";

export function toVehicleResponse(doc: VehicleRecord): VehicleResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    type: doc.type as VehicleType,
    registrationNumber: doc.registrationNumber,
    brand: doc.brand,
    model: doc.vehicleModel,
    year: doc.year,
    color: doc.color,
    vin: doc.vin,
    mileage: doc.mileage,
    status: doc.status as VehicleStatus,
    assignedTeamId: doc.assignedTeamId,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
