import { DocumentsService } from "../documents.service";
import type { StoredDocumentRecord } from "../../ports/driven/document.record";

describe("DocumentsService lookups", () => {
  const organizationId = "org-1";
  const documentId = "507f1f77bcf86cd799439011";

  function record(overrides: Partial<StoredDocumentRecord> = {}): StoredDocumentRecord {
    return {
      id: documentId,
      organizationId,
      entityType: "case",
      entityId: "case-1",
      originalName: "rapport.pdf",
      mimeType: "application/pdf",
      size: 8,
      storageKey: `${organizationId}/case/case-1/rapport.pdf`,
      uploadedBy: "user-1",
      createdAt: new Date("2026-03-01T00:00:00.000Z"),
      ...overrides,
    };
  }

  function serviceWith(found: StoredDocumentRecord | null) {
    const findOne = jest.fn().mockResolvedValue(found);
    const documents = {
      findOne,
      isValidId: (id: string) => /^[a-f0-9]{24}$/i.test(id),
    };
    const storage = { getDownloadUrl: jest.fn(), upload: jest.fn(), delete: jest.fn() };
    const service = new DocumentsService(documents as never, storage as never);
    return { service, findOne };
  }

  it("does not query an id that is not an ObjectId", async () => {
    const { service, findOne } = serviceWith(null);

    await expect(service.findActiveById(organizationId, "doc-1")).resolves.toBeNull();
    expect(findOne).not.toHaveBeenCalled();
  });

  it("loads an active document only inside the caller organization", async () => {
    const doc = record();
    const { service, findOne } = serviceWith(doc);

    const result = await service.findActiveById(organizationId, documentId);

    expect(findOne).toHaveBeenCalledWith({
      _id: documentId,
      organizationId,
      deletedAt: null,
    });
    expect(result).toEqual(
      expect.objectContaining({
        id: documentId,
        organizationId,
        entityType: "case",
        entityId: "case-1",
      }),
    );
  });

  it("loads an active document by storage key inside the organization", async () => {
    const doc = record();
    const { service, findOne } = serviceWith(doc);

    const result = await service.findActiveByStorageKey(organizationId, doc.storageKey);

    expect(findOne).toHaveBeenCalledWith({
      organizationId,
      storageKey: doc.storageKey,
      deletedAt: null,
    });
    expect(result?.storageKey).toBe(doc.storageKey);
  });
});
