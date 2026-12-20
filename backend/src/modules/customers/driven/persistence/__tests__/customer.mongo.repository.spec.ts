import { toCustomerRecord } from "../customer.mongo.repository";
import type { CustomerDocument } from "../customer.schema";

describe("toCustomerRecord", () => {
  it("maps a mongoose document to a persistence-agnostic record", () => {
    const doc = {
      _id: { toString: () => "cust-1" },
      organizationId: "org-1",
      kind: "company",
      companyName: "ACME",
      sites: [
        {
          _id: { toString: () => "site-1" },
          label: "Chantier",
          address: { line1: "1 rue A", postalCode: "75001", city: "Paris", country: "FR" },
          isDefault: true,
        },
      ],
      contacts: [],
      isTestData: false,
      get: (key: string) =>
        key === "createdAt" ? new Date("2026-01-01T00:00:00.000Z") : undefined,
    } as unknown as CustomerDocument;

    const record = toCustomerRecord(doc);
    expect(record.id).toBe("cust-1");
    expect(record.sites[0]?.id).toBe("site-1");
    expect(record.companyName).toBe("ACME");
    expect(record.createdAt?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
  });
});
