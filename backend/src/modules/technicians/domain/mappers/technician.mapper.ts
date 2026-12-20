import type { TechnicianRecord } from "../../ports/driven/technician.record";
import type { TechnicianResponse, TechnicianStatus } from "@planwise/shared";

export function toTechnicianResponse(doc: TechnicianRecord): TechnicianResponse {
  return {
    id: doc.id,
    organizationId: doc.organizationId,
    firstName: doc.firstName,
    lastName: doc.lastName,
    email: doc.email,
    phone: doc.phone,
    speciality: doc.speciality,
    status: doc.status as TechnicianStatus,
    userId: doc.userId,
    calendarColor: doc.calendarColor,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString(),
    isTestData: doc.isTestData === true,
  };
}
