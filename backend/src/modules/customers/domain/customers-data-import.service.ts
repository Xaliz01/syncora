import { Injectable } from "@nestjs/common";
import {
  activeDocumentFilter,
  postalAddressFromImportRow,
  type DataImportBulkResult,
  type DataImportDeleteCreatedBody,
  type DataImportDeleteCreatedResult,
  type DataImportResolvedCustomerRef,
  type DataImportRowError,
  type ImportCustomerRow,
  type ImportCustomersBody,
  type ImportCustomerSitesBody,
  type ImportOrderGiverRow,
  type ImportOrderGiversBody,
} from "@planwise/shared";
import { parseOrganizationIdBody } from "@planwise/shared/nest";
import { customerDisplayName } from "./mappers/customer.mapper";
import { AbstractCustomersDataImportService } from "../ports/driving/customers-data-import.service.port";
import { AbstractCustomerRepository } from "../ports/driven/customer.repository.port";
import { AbstractOrderGiverRepository } from "../ports/driven/order-giver.repository.port";

function emptyResult(): DataImportBulkResult {
  return { created: 0, updated: 0, skipped: 0, errors: [], mappings: [] };
}

function validatePersonRow(
  row: ImportCustomerRow | ImportOrderGiverRow,
  rowIndex: number,
): DataImportRowError | null {
  if (!row.externalId?.trim()) {
    return { row: rowIndex, field: "externalId", message: "externalId requis", severity: "error" };
  }
  if (row.kind !== "individual" && row.kind !== "company") {
    return {
      row: rowIndex,
      field: "kind",
      message: 'kind doit être "individual" ou "company"',
      severity: "error",
    };
  }
  if (row.kind === "company" && !row.companyName?.trim()) {
    return {
      row: rowIndex,
      field: "companyName",
      message: "companyName requis pour kind=company",
      severity: "error",
    };
  }
  if (row.kind === "individual" && !row.firstName?.trim() && !row.lastName?.trim()) {
    return {
      row: rowIndex,
      field: "firstName",
      message: "firstName ou lastName requis pour kind=individual",
      severity: "error",
    };
  }
  return null;
}

function personFieldsFromRow(row: ImportCustomerRow | ImportOrderGiverRow) {
  return {
    kind: row.kind,
    firstName: row.firstName?.trim() || undefined,
    lastName: row.lastName?.trim() || undefined,
    companyName: row.companyName?.trim() || undefined,
    legalIdentifier: row.legalIdentifier?.trim() || undefined,
    email: row.email?.trim() || undefined,
    phone: row.phone?.trim() || undefined,
    mobile: row.mobile?.trim() || undefined,
    address: postalAddressFromImportRow(row),
    notes: row.notes?.trim() || undefined,
    importExternalId: row.externalId.trim(),
  };
}

@Injectable()
export class CustomersDataImportService extends AbstractCustomersDataImportService {
  constructor(
    private readonly customers: AbstractCustomerRepository,
    private readonly orderGivers: AbstractOrderGiverRepository,
  ) {
    super();
  }

  async importCustomers(body: ImportCustomersBody): Promise<DataImportBulkResult> {
    const organizationId = parseOrganizationIdBody(body.organizationId);
    const result = emptyResult();
    for (let i = 0; i < body.rows.length; i += 1) {
      const row = body.rows[i]!;
      const rowNum = i + 2;
      const err = validatePersonRow(row, rowNum);
      if (err) {
        result.errors.push(err);
        result.skipped += 1;
        continue;
      }
      const externalId = row.externalId.trim();
      try {
        const existing = await this.customers.findOne({
          organizationId,
          importExternalId: externalId,
          ...activeDocumentFilter,
        });
        const fields = personFieldsFromRow(row);
        if (existing) {
          Object.assign(existing, fields);
          const saved = await this.customers.save(existing);
          result.updated += 1;
          result.mappings.push({ externalId, id: saved.id, action: "updated" });
        } else {
          const doc = await this.customers.create({
            organizationId,
            ...fields,
            sites: [],
            contacts: [],
          });
          result.created += 1;
          result.mappings.push({ externalId, id: doc.id, action: "created" });
        }
      } catch (e) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          message: e instanceof Error ? e.message : "Erreur import client",
          severity: "error",
        });
      }
    }
    return result;
  }

  async importCustomerSites(body: ImportCustomerSitesBody): Promise<DataImportBulkResult> {
    const organizationId = parseOrganizationIdBody(body.organizationId);
    const result = emptyResult();
    for (let i = 0; i < body.rows.length; i += 1) {
      const row = body.rows[i]!;
      const rowNum = i + 2;
      if (!row.externalId?.trim()) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          field: "externalId",
          message: "externalId requis",
          severity: "error",
        });
        continue;
      }
      if (!row.customerExternalId?.trim()) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          field: "customerExternalId",
          message: "customerExternalId requis",
          severity: "error",
        });
        continue;
      }
      if (!row.label?.trim()) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          field: "label",
          message: "label requis",
          severity: "error",
        });
        continue;
      }
      const address = postalAddressFromImportRow(row);
      if (!address) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          field: "addressLine1",
          message: "adresse complète requise (addressLine1, postalCode, city)",
          severity: "error",
        });
        continue;
      }
      const customerId = body.customerIdByExternalId[row.customerExternalId.trim()];
      if (!customerId) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          field: "customerExternalId",
          message: `Client inconnu : ${row.customerExternalId}`,
          severity: "error",
        });
        continue;
      }
      try {
        const customer = await this.customers.findOne({
          _id: customerId,
          organizationId,
          ...activeDocumentFilter,
        });
        if (!customer) {
          result.skipped += 1;
          result.errors.push({
            row: rowNum,
            message: `Client introuvable : ${customerId}`,
            severity: "error",
          });
          continue;
        }
        const externalId = row.externalId.trim();
        const existingSite = customer.sites.find((s) => s.importExternalId === externalId);
        if (existingSite) {
          existingSite.label = row.label.trim();
          existingSite.address = address;
          existingSite.isDefault = row.isDefault === true;
          existingSite.notes = row.notes?.trim() || undefined;
          await this.customers.save(customer);
          result.updated += 1;
          result.mappings.push({ externalId, id: existingSite.id, action: "updated" });
        } else {
          const siteId = this.customers.newId();
          customer.sites.push({
            id: siteId,
            label: row.label.trim(),
            address,
            isDefault: row.isDefault === true,
            notes: row.notes?.trim() || undefined,
            importExternalId: externalId,
          });
          await this.customers.save(customer);
          result.created += 1;
          result.mappings.push({ externalId, id: siteId, action: "created" });
        }
      } catch (e) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          message: e instanceof Error ? e.message : "Erreur import site",
          severity: "error",
        });
      }
    }
    return result;
  }

  async importOrderGivers(body: ImportOrderGiversBody): Promise<DataImportBulkResult> {
    const organizationId = parseOrganizationIdBody(body.organizationId);
    const result = emptyResult();
    for (let i = 0; i < body.rows.length; i += 1) {
      const row = body.rows[i]!;
      const rowNum = i + 2;
      const err = validatePersonRow(row, rowNum);
      if (err) {
        result.errors.push(err);
        result.skipped += 1;
        continue;
      }
      const externalId = row.externalId.trim();
      try {
        const existing = await this.orderGivers.findOne({
          organizationId,
          importExternalId: externalId,
          ...activeDocumentFilter,
        });
        const fields = personFieldsFromRow(row);
        if (existing) {
          Object.assign(existing, fields);
          const saved = await this.orderGivers.save(existing);
          result.updated += 1;
          result.mappings.push({ externalId, id: saved.id, action: "updated" });
        } else {
          const doc = await this.orderGivers.create({ organizationId, ...fields });
          result.created += 1;
          result.mappings.push({ externalId, id: doc.id, action: "created" });
        }
      } catch (e) {
        result.skipped += 1;
        result.errors.push({
          row: rowNum,
          message: e instanceof Error ? e.message : "Erreur import donneur d'ordre",
          severity: "error",
        });
      }
    }
    return result;
  }

  async resolveCustomerIds(
    organizationId: string,
    externalIds: string[],
  ): Promise<Record<string, DataImportResolvedCustomerRef>> {
    const orgId = parseOrganizationIdBody(organizationId);
    const ids = [...new Set(externalIds.map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) return {};
    const docs = await this.customers.find({
      organizationId: orgId,
      importExternalId: { $in: ids },
      ...activeDocumentFilter,
    });
    const map: Record<string, DataImportResolvedCustomerRef> = {};
    for (const doc of docs) {
      if (doc.importExternalId) {
        map[doc.importExternalId] = {
          id: doc.id,
          displayName: customerDisplayName(doc),
        };
      }
    }
    return map;
  }

  async resolveSiteIds(
    organizationId: string,
    externalIds: string[],
  ): Promise<Record<string, string>> {
    const orgId = parseOrganizationIdBody(organizationId);
    const ids = [...new Set(externalIds.map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) return {};
    const docs = await this.customers.find({
      organizationId: orgId,
      "sites.importExternalId": { $in: ids },
      ...activeDocumentFilter,
    });
    const map: Record<string, string> = {};
    for (const doc of docs) {
      for (const site of doc.sites) {
        if (site.importExternalId && ids.includes(site.importExternalId)) {
          map[site.importExternalId] = site.id;
        }
      }
    }
    return map;
  }

  async resolveOrderGiverIds(
    organizationId: string,
    externalIds: string[],
  ): Promise<Record<string, string>> {
    const orgId = parseOrganizationIdBody(organizationId);
    const ids = [...new Set(externalIds.map((id) => id.trim()).filter(Boolean))];
    if (ids.length === 0) return {};
    const docs = await this.orderGivers.find({
      organizationId: orgId,
      importExternalId: { $in: ids },
      ...activeDocumentFilter,
    });
    const map: Record<string, string> = {};
    for (const doc of docs) {
      if (doc.importExternalId) map[doc.importExternalId] = doc.id;
    }
    return map;
  }

  async deleteCreated(body: DataImportDeleteCreatedBody): Promise<DataImportDeleteCreatedResult> {
    const organizationId = parseOrganizationIdBody(body.organizationId);
    const objectIds = [
      ...new Set(
        (body.ids ?? []).map((id) => id.trim()).filter((id) => this.customers.isValidId(id)),
      ),
    ];
    if (objectIds.length === 0) return { deleted: 0 };

    let deleted = 0;
    const chunkSize = 500;
    for (let i = 0; i < objectIds.length; i += chunkSize) {
      const chunk = objectIds.slice(i, i + chunkSize);
      if (body.entity === "customers") {
        deleted += await this.customers.deleteMany({ organizationId, _id: { $in: chunk } });
      } else if (body.entity === "order_givers") {
        deleted += await this.orderGivers.deleteMany({ organizationId, _id: { $in: chunk } });
      } else if (body.entity === "customer_sites") {
        const customers = await this.customers.find({
          organizationId,
          "sites._id": { $in: chunk },
        });
        const chunkSet = new Set(chunk);
        let matched = 0;
        for (const customer of customers) {
          for (const site of customer.sites) {
            if (chunkSet.has(site.id)) matched += 1;
          }
        }
        await this.customers.updateMany(
          { organizationId, "sites._id": { $in: chunk } },
          { $pull: { sites: { _id: { $in: chunk } } } },
        );
        deleted += matched;
      } else {
        throw new Error(`Entité non gérée : ${body.entity}`);
      }
    }

    return { deleted };
  }
}
