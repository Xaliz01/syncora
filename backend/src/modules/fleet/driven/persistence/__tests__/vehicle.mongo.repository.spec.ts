import { toPlainRecord } from "../../../../../shared/driven/mongo/mongo-collection.repository";
import type { VehicleRecord } from "../../../ports/driven/vehicle.record";

describe("toPlainRecord", () => {
  it("maps a mongoose vehicle document to a persistence-agnostic record", () => {
    const doc = {
      toObject: () => ({
        _id: { toString: () => "veh-1", _bsontype: "ObjectId" },
        organizationId: "org-1",
        type: "utilitaire",
        registrationNumber: "AA-123-BB",
        vehicleModel: "Kangoo",
        status: "actif",
        isTestData: false,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      }),
    };

    const record = toPlainRecord<VehicleRecord>(doc);
    expect(record.id).toBe("veh-1");
    expect(record.vehicleModel).toBe("Kangoo");
    expect(record.createdAt?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });
});
