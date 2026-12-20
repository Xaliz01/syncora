import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Model } from "mongoose";
import { MongoCollectionRepository } from "../../../../shared/driven/mongo/mongo-collection.repository";
import { AbstractCaseRepository } from "../../ports/driven/case.repository.port";
import type { CaseRecord } from "../../ports/driven/case.record";
import type { CaseDocument } from "./case.schema";
import { isDuplicateKeyError } from "../../domain/utils";

const COUNTERS_COLLECTION = "case_number_counters";

@Injectable()
export class MongoCaseRepository
  extends MongoCollectionRepository<CaseRecord>
  implements AbstractCaseRepository
{
  constructor(@InjectModel("Case", "cases") private readonly caseModel: Model<CaseDocument>) {
    super(caseModel);
  }

  async allocateCaseNumber(organizationId: string, at: Date = new Date()): Promise<string> {
    const year = at.getFullYear();
    const prefix = `${year}-`;
    const latest = await this.caseModel
      .findOne({ organizationId, caseNumber: { $regex: `^${prefix}` } })
      .sort({ caseNumber: -1 })
      .select("caseNumber")
      .lean()
      .exec();
    const current = latest?.caseNumber;
    let maxExisting = 0;
    if (typeof current === "string" && current.startsWith(prefix)) {
      const parsed = Number.parseInt(current.slice(prefix.length), 10);
      if (Number.isFinite(parsed) && parsed > 0) maxExisting = parsed;
    }

    const counters = this.caseModel.db.collection(COUNTERS_COLLECTION);
    let lastError: unknown;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        try {
          await counters.updateOne(
            { organizationId, year },
            { $max: { seq: maxExisting }, $setOnInsert: { organizationId, year } },
            { upsert: true },
          );
        } catch (err) {
          if (!isDuplicateKeyError(err)) throw err;
          await counters.updateOne({ organizationId, year }, { $max: { seq: maxExisting } });
        }

        const updated = await counters.findOneAndUpdate(
          { organizationId, year },
          { $inc: { seq: 1 } },
          { returnDocument: "after" },
        );
        const doc = updated as { seq?: number; value?: { seq?: number } } | null;
        const seq = Number(doc?.seq ?? doc?.value?.seq);
        if (Number.isFinite(seq) && seq > 0) {
          return `${year}-${String(seq).padStart(4, "0")}`;
        }
        throw new Error("case_number_counters returned empty seq");
      } catch (err) {
        lastError = err;
        if (
          !isDuplicateKeyError(err) &&
          !(err instanceof Error && err.message.includes("empty seq"))
        ) {
          throw err;
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error("Failed to allocate case number");
  }
}
