import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import type { PostalAddress } from "@planwise/shared";
import { AbstractOrderGiverRepository } from "../../ports/driven/order-giver.repository.port";
import type {
  CustomerFindOptions,
  CustomerQuery,
} from "../../ports/driven/customer.repository.port";
import type { OrderGiverRecord } from "../../ports/driven/customer.record";
import type { OrderGiverDocument } from "./order-giver.schema";

function toAddress(value: unknown): PostalAddress | undefined {
  if (!value || typeof value !== "object") return undefined;
  const address = value as PostalAddress;
  return {
    line1: address.line1,
    line2: address.line2,
    postalCode: address.postalCode,
    city: address.city,
    country: address.country ?? "FR",
  };
}

export function toOrderGiverRecord(doc: OrderGiverDocument): OrderGiverRecord {
  return {
    id: doc._id.toString(),
    organizationId: doc.organizationId,
    kind: doc.kind,
    firstName: doc.firstName,
    lastName: doc.lastName,
    companyName: doc.companyName,
    legalIdentifier: doc.legalIdentifier,
    email: doc.email,
    phone: doc.phone,
    mobile: doc.mobile,
    address: toAddress(doc.address),
    notes: doc.notes,
    deletedAt: doc.deletedAt,
    isTestData: doc.isTestData === true,
    importExternalId: doc.importExternalId,
    createdAt: doc.get("createdAt") as Date | undefined,
    updatedAt: doc.get("updatedAt") as Date | undefined,
  };
}

@Injectable()
export class MongoOrderGiverRepository extends AbstractOrderGiverRepository {
  constructor(
    @InjectModel("OrderGiver", "customers")
    private readonly orderGiverModel: Model<OrderGiverDocument>,
  ) {
    super();
  }

  async create(data: Record<string, unknown>): Promise<OrderGiverRecord> {
    const doc = await this.orderGiverModel.create(data);
    return toOrderGiverRecord(doc);
  }

  async find(query: CustomerQuery, options?: CustomerFindOptions): Promise<OrderGiverRecord[]> {
    let cursor = this.orderGiverModel.find(query);
    if (options?.sort) cursor = cursor.sort(options.sort);
    if (options?.skip != null) cursor = cursor.skip(options.skip);
    if (options?.limit != null) cursor = cursor.limit(options.limit);
    const docs = await cursor.exec();
    return docs.map(toOrderGiverRecord);
  }

  async count(query: CustomerQuery): Promise<number> {
    return this.orderGiverModel.countDocuments(query).exec();
  }

  async findOne(query: CustomerQuery): Promise<OrderGiverRecord | null> {
    const doc = await this.orderGiverModel.findOne(query).exec();
    return doc ? toOrderGiverRecord(doc) : null;
  }

  async findOneAndUpdate(
    query: CustomerQuery,
    update: Record<string, unknown>,
  ): Promise<OrderGiverRecord | null> {
    const doc = await this.orderGiverModel.findOneAndUpdate(query, update, { new: true }).exec();
    return doc ? toOrderGiverRecord(doc) : null;
  }

  async save(record: OrderGiverRecord): Promise<OrderGiverRecord> {
    const doc = await this.orderGiverModel
      .findOneAndUpdate(
        { _id: record.id },
        {
          $set: {
            kind: record.kind,
            firstName: record.firstName,
            lastName: record.lastName,
            companyName: record.companyName,
            legalIdentifier: record.legalIdentifier,
            email: record.email,
            phone: record.phone,
            mobile: record.mobile,
            address: record.address,
            notes: record.notes,
            importExternalId: record.importExternalId,
            isTestData: record.isTestData,
          },
        },
        { new: true },
      )
      .exec();
    if (!doc) {
      throw new Error("Donneur d'ordre introuvable");
    }
    return toOrderGiverRecord(doc);
  }

  async deleteMany(query: CustomerQuery): Promise<number> {
    const res = await this.orderGiverModel.deleteMany(query).exec();
    return res.deletedCount ?? 0;
  }

  isValidId(id: string): boolean {
    return Types.ObjectId.isValid(id);
  }
}
