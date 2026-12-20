import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Model, Types } from "mongoose";
import type { PostalAddress } from "@planwise/shared";
import {
  AbstractCustomerRepository,
  type CustomerFindOptions,
  type CustomerQuery,
} from "../../ports/driven/customer.repository.port";
import type {
  CustomerContactRecord,
  CustomerRecord,
  CustomerSiteRecord,
} from "../../ports/driven/customer.record";
import type { CustomerDocument } from "./customer.schema";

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

export function toCustomerRecord(doc: CustomerDocument): CustomerRecord {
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
    sites: (doc.sites ?? []).map(
      (site): CustomerSiteRecord => ({
        id: site._id.toString(),
        label: site.label,
        address: toAddress(site.address)!,
        isDefault: site.isDefault,
        notes: site.notes,
        importExternalId: site.importExternalId,
      }),
    ),
    contacts: (doc.contacts ?? []).map(
      (contact): CustomerContactRecord => ({
        id: contact._id.toString(),
        name: contact.name,
        role: contact.role,
        phone: contact.phone,
        mobile: contact.mobile,
        email: contact.email,
        notes: contact.notes,
      }),
    ),
    notes: doc.notes,
    deletedAt: doc.deletedAt,
    isTestData: doc.isTestData === true,
    importExternalId: doc.importExternalId,
    createdAt: doc.get("createdAt") as Date | undefined,
    updatedAt: doc.get("updatedAt") as Date | undefined,
  };
}

@Injectable()
export class MongoCustomerRepository extends AbstractCustomerRepository {
  constructor(
    @InjectModel("Customer", "customers")
    private readonly customerModel: Model<CustomerDocument>,
  ) {
    super();
  }

  async create(data: Record<string, unknown>): Promise<CustomerRecord> {
    const doc = await this.customerModel.create(data);
    return toCustomerRecord(doc);
  }

  async find(query: CustomerQuery, options?: CustomerFindOptions): Promise<CustomerRecord[]> {
    let cursor = this.customerModel.find(query);
    if (options?.sort) cursor = cursor.sort(options.sort);
    if (options?.skip != null) cursor = cursor.skip(options.skip);
    if (options?.limit != null) cursor = cursor.limit(options.limit);
    const docs = await cursor.exec();
    return docs.map(toCustomerRecord);
  }

  async count(query: CustomerQuery): Promise<number> {
    return this.customerModel.countDocuments(query).exec();
  }

  async findOne(query: CustomerQuery): Promise<CustomerRecord | null> {
    const doc = await this.customerModel.findOne(query).exec();
    return doc ? toCustomerRecord(doc) : null;
  }

  async findOneAndUpdate(
    query: CustomerQuery,
    update: Record<string, unknown>,
  ): Promise<CustomerRecord | null> {
    const doc = await this.customerModel.findOneAndUpdate(query, update, { new: true }).exec();
    return doc ? toCustomerRecord(doc) : null;
  }

  async save(record: CustomerRecord): Promise<CustomerRecord> {
    const doc = await this.customerModel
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
            sites: record.sites.map((site) => ({
              _id: site.id,
              label: site.label,
              address: site.address,
              isDefault: site.isDefault,
              notes: site.notes,
              importExternalId: site.importExternalId,
            })),
            contacts: record.contacts.map((contact) => ({
              _id: contact.id,
              name: contact.name,
              role: contact.role,
              phone: contact.phone,
              mobile: contact.mobile,
              email: contact.email,
              notes: contact.notes,
            })),
            importExternalId: record.importExternalId,
            isTestData: record.isTestData,
          },
        },
        { new: true },
      )
      .exec();
    if (!doc) {
      throw new Error("Client introuvable");
    }
    return toCustomerRecord(doc);
  }

  async deleteMany(query: CustomerQuery): Promise<number> {
    const res = await this.customerModel.deleteMany(query).exec();
    return res.deletedCount ?? 0;
  }

  async updateMany(query: CustomerQuery, update: Record<string, unknown>): Promise<void> {
    await this.customerModel.updateMany(query, update).exec();
  }

  isValidId(id: string): boolean {
    return Types.ObjectId.isValid(id);
  }

  newId(): string {
    return new Types.ObjectId().toString();
  }
}
