import { Injectable } from "@nestjs/common";
import type {
  AuthUser,
  CaseSummaryResponse,
  InterventionResponse,
  VehicleResponse,
  TechnicianResponse,
  ArticleResponse,
  UserResponse,
  CustomerResponse,
  OrderGiverResponse,
  PostalAddress,
  PrestationResponse,
  TeamResponse,
  AgenceResponse,
  LocalInvoiceResponse,
} from "@planwise/shared";
import {
  DEFAULT_PAGE_LIMIT,
  LOCAL_INVOICE_KIND_LABELS,
  LOCAL_INVOICE_STATUS_LABELS,
} from "@planwise/shared";
import {
  AbstractSearchService,
  type GlobalSearchResponse,
  type SearchResultItem,
} from "../ports/driving/search.service.port";
import { AbstractCasesService } from "../../cases/ports/driving/cases.service.port";
import { AbstractInterventionsService } from "../../cases/ports/driving/interventions.service.port";
import { AbstractCustomersService } from "../../customers/ports/driving/customers.service.port";
import { AbstractOrderGiversService } from "../../customers/ports/driving/order-givers.service.port";
import { AbstractFleetService } from "../../fleet/ports/driving/fleet.service.port";
import { AbstractTechniciansService } from "../../technicians/ports/driving/technicians.service.port";
import { AbstractTeamsService } from "../../technicians/ports/driving/teams.service.port";
import { AbstractAgencesService } from "../../technicians/ports/driving/agences.service.port";
import { AbstractArticleStockService } from "../../stock/ports/driving/article-stock.service.port";
import { AbstractPrestationService } from "../../stock/ports/driving/prestation.service.port";
import { AbstractInvoicesService } from "../../billing/ports/driving/invoices.service.port";
import { AbstractUsersService } from "../../users/ports/driving/users.service.port";
import { AbstractPermissionsService } from "../../permissions/ports/driving/permissions.service.port";
import {
  canReadSearchEntity,
  resolveCallerPermissions,
  type SearchEntityType,
} from "../../permissions/domain/caller-access";

@Injectable()
export class SearchGatewayService extends AbstractSearchService {
  constructor(
    private readonly casesService: AbstractCasesService,
    private readonly interventionsService: AbstractInterventionsService,
    private readonly customersService: AbstractCustomersService,
    private readonly orderGiversService: AbstractOrderGiversService,
    private readonly fleetService: AbstractFleetService,
    private readonly techniciansService: AbstractTechniciansService,
    private readonly teamsService: AbstractTeamsService,
    private readonly agencesService: AbstractAgencesService,
    private readonly articlesService: AbstractArticleStockService,
    private readonly prestationsService: AbstractPrestationService,
    private readonly invoicesService: AbstractInvoicesService,
    private readonly usersService: AbstractUsersService,
    private readonly permissions: AbstractPermissionsService,
  ) {
    super();
  }

  async search(user: AuthUser, query: string): Promise<GlobalSearchResponse> {
    const normalizedQuery = query.toLowerCase().trim();
    if (!normalizedQuery) {
      return { query, results: [], counts: {} };
    }

    const granted = await resolveCallerPermissions(this.permissions, user);
    const whenAllowed = <T>(type: SearchEntityType, task: () => Promise<T[]>): Promise<T[]> =>
      canReadSearchEntity(granted, type) ? task() : Promise.resolve([]);

    const [
      cases,
      interventions,
      customers,
      orderGivers,
      vehicles,
      technicians,
      teams,
      agences,
      articles,
      prestations,
      invoices,
      users,
    ] = await Promise.allSettled([
      whenAllowed("case", () => this.fetchCases(user, normalizedQuery)),
      whenAllowed("intervention", () => this.fetchInterventions(user, normalizedQuery)),
      whenAllowed("customer", () => this.fetchCustomers(user, normalizedQuery)),
      whenAllowed("order_giver", () => this.fetchOrderGivers(user, normalizedQuery)),
      whenAllowed("vehicle", () => this.fetchVehicles(user)),
      whenAllowed("technician", () => this.fetchTechnicians(user)),
      whenAllowed("team", () => this.fetchTeams(user)),
      whenAllowed("agence", () => this.fetchAgences(user)),
      whenAllowed("article", () => this.fetchArticles(user, normalizedQuery)),
      whenAllowed("prestation", () => this.fetchPrestations(user, normalizedQuery)),
      whenAllowed("invoice", () => this.fetchInvoices(user, normalizedQuery)),
      whenAllowed("user", () => this.fetchUsers(user)),
    ]);

    const results: SearchResultItem[] = [];

    for (const c of this.settled(cases)) {
      const assigneeNames = c.assignees?.map((a) => a.name).filter(Boolean) ?? [];
      const assigneesText = assigneeNames.join(" ");
      if (
        this.matches(
          normalizedQuery,
          c.caseNumber,
          c.reference,
          c.importExternalId,
          c.title,
          assigneesText,
          c.customer?.displayName,
          c.status,
          ...(c.tags ?? []),
        )
      ) {
        const assigneePart = assigneeNames.length ? ` · ${assigneeNames.join(", ")}` : "";
        results.push({
          id: c.id,
          type: "case",
          title: c.title,
          subtitle: `${this.caseStatusLabel(c.status)} · ${this.casePriorityLabel(c.priority)}${assigneePart}`,
          url: `/cases/${c.id}`,
        });
      }
    }

    for (const i of this.settled(interventions)) {
      if (
        this.matches(
          normalizedQuery,
          i.title,
          i.description,
          i.assigneeName,
          i.assignedTeamName,
          i.caseTitle,
          i.status,
        )
      ) {
        const who =
          [i.assigneeName, i.assignedTeamName ? `Équipe : ${i.assignedTeamName}` : undefined]
            .filter(Boolean)
            .join(" · ") || "";
        results.push({
          id: i.id,
          type: "intervention",
          title: i.title,
          subtitle: `${this.interventionStatusLabel(i.status)}${i.caseTitle ? ` · Dossier : ${i.caseTitle}` : ""}${who ? ` · ${who}` : ""}`,
          url: `/cases/${i.caseId}`,
        });
      }
    }

    for (const customer of this.settled(customers)) {
      const addressFields = this.addressSearchFields(customer.address, customer.sites);
      if (
        this.matches(
          normalizedQuery,
          customer.displayName,
          customer.companyName,
          customer.firstName,
          customer.lastName,
          customer.email,
          customer.phone,
          customer.mobile,
          customer.legalIdentifier,
          ...addressFields,
        )
      ) {
        const kindLabel = customer.kind === "company" ? "Entreprise" : "Particulier";
        const addressHint = this.formatAddressHint(customer.address, customer.sites);
        const detail = [customer.email, customer.legalIdentifier, addressHint]
          .filter(Boolean)
          .join(" · ");
        results.push({
          id: customer.id,
          type: "customer",
          title: customer.displayName,
          subtitle: detail ? `${kindLabel} · ${detail}` : kindLabel,
          url: `/customers/${customer.id}`,
        });
      }
    }

    for (const orderGiver of this.settled(orderGivers)) {
      const addressFields = this.addressSearchFields(orderGiver.address);
      if (
        this.matches(
          normalizedQuery,
          orderGiver.displayName,
          orderGiver.companyName,
          orderGiver.firstName,
          orderGiver.lastName,
          orderGiver.email,
          orderGiver.phone,
          orderGiver.mobile,
          orderGiver.legalIdentifier,
          ...addressFields,
        )
      ) {
        const kindLabel = orderGiver.kind === "company" ? "Entreprise" : "Particulier";
        const addressHint = this.formatAddressHint(orderGiver.address);
        const detail = [orderGiver.email, orderGiver.legalIdentifier, addressHint]
          .filter(Boolean)
          .join(" · ");
        results.push({
          id: orderGiver.id,
          type: "order_giver",
          title: orderGiver.displayName,
          subtitle: detail
            ? `Donneur d'ordre · ${kindLabel} · ${detail}`
            : `Donneur d'ordre · ${kindLabel}`,
          url: `/order-givers/${orderGiver.id}`,
        });
      }
    }

    for (const v of this.settled(vehicles)) {
      if (
        this.matches(
          normalizedQuery,
          v.registrationNumber,
          v.brand,
          v.model,
          v.type,
          v.vin,
          v.color,
        )
      ) {
        results.push({
          id: v.id,
          type: "vehicle",
          title: `${v.brand ?? ""} ${v.model ?? ""} – ${v.registrationNumber}`.trim(),
          subtitle: `${v.type} · ${this.vehicleStatusLabel(v.status)}`,
          url: `/fleet/vehicles/${v.id}`,
        });
      }
    }

    for (const t of this.settled(technicians)) {
      if (this.matches(normalizedQuery, t.firstName, t.lastName, t.email, t.phone, t.speciality)) {
        results.push({
          id: t.id,
          type: "technician",
          title: `${t.firstName} ${t.lastName}`,
          subtitle: `${t.speciality ?? "Technicien"}${t.email ? ` · ${t.email}` : ""}`,
          url: `/fleet/technicians/${t.id}`,
        });
      }
    }

    for (const team of this.settled(teams)) {
      if (this.matches(normalizedQuery, team.name, team.agenceName)) {
        results.push({
          id: team.id,
          type: "team",
          title: team.name,
          subtitle: team.agenceName ? `Agence : ${team.agenceName}` : "Équipe",
          url: `/fleet/teams/${team.id}`,
        });
      }
    }

    for (const agence of this.settled(agences)) {
      if (
        this.matches(normalizedQuery, agence.name, agence.city, agence.postalCode, agence.address)
      ) {
        results.push({
          id: agence.id,
          type: "agence",
          title: agence.name,
          subtitle: [agence.postalCode, agence.city].filter(Boolean).join(" ") || "Agence",
          url: `/fleet/agences/${agence.id}`,
        });
      }
    }

    for (const a of this.settled(articles)) {
      if (this.matches(normalizedQuery, a.name, a.reference, a.description)) {
        results.push({
          id: a.id,
          type: "article",
          title: `${a.name} (${a.reference})`,
          subtitle: `Stock : ${a.stockQuantity} ${a.unit}`,
          url: `/settings/stock/articles/${a.id}`,
        });
      }
    }

    for (const p of this.settled(prestations)) {
      if (this.matches(normalizedQuery, p.name, p.reference, p.description)) {
        const priceLabel = Number.isFinite(p.defaultPrice)
          ? `${p.defaultPrice.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € HT`
          : undefined;
        const subtitle = [priceLabel, p.unit].filter(Boolean).join(" · ") || "Prestation";
        results.push({
          id: p.id,
          type: "prestation",
          title: `${p.name} (${p.reference})`,
          subtitle,
          url: `/settings/prestations?q=${encodeURIComponent(p.reference || p.name)}`,
        });
      }
    }

    for (const invoice of this.settled(invoices)) {
      const lineLabels = invoice.lines?.map((line) => line.label) ?? [];
      if (
        this.matches(
          normalizedQuery,
          invoice.number,
          invoice.draftNumber,
          invoice.caseTitle,
          invoice.customer?.displayName,
          invoice.customer?.email,
          invoice.customer?.legalIdentifier,
          LOCAL_INVOICE_KIND_LABELS[invoice.kind],
          LOCAL_INVOICE_STATUS_LABELS[invoice.status],
          ...lineLabels,
        )
      ) {
        const amountLabel = Number.isFinite(Number.parseFloat(invoice.amountHt))
          ? `${Number.parseFloat(invoice.amountHt).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € HT`
          : undefined;
        const subtitle = [
          LOCAL_INVOICE_KIND_LABELS[invoice.kind],
          LOCAL_INVOICE_STATUS_LABELS[invoice.status],
          invoice.customer?.displayName,
          amountLabel,
        ]
          .filter(Boolean)
          .join(" · ");
        results.push({
          id: invoice.id,
          type: "invoice",
          title: invoice.number ?? invoice.draftNumber ?? "Facture",
          subtitle,
          url: `/cases/${invoice.caseId}`,
        });
      }
    }

    for (const u of this.settled(users)) {
      if (this.matches(normalizedQuery, u.name, u.email)) {
        results.push({
          id: u.id,
          type: "user",
          title: u.name ?? u.email,
          subtitle: `${u.email} · ${u.role === "admin" ? "Administrateur" : "Membre"}`,
          url: `/users/${u.id}`,
        });
      }
    }

    const counts: Record<string, number> = {};
    for (const r of results) {
      counts[r.type] = (counts[r.type] ?? 0) + 1;
    }

    return { query, results, counts };
  }

  /** Chaque mot de la requête doit apparaître dans l’ensemble des champs (ex. « Jean Moulin »). */
  private matches(query: string, ...fields: (string | undefined | null)[]): boolean {
    const haystack = fields
      .filter((f): f is string => Boolean(f && String(f).trim()))
      .join(" ")
      .toLowerCase();
    if (!haystack) return false;
    const tokens = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return false;
    return tokens.every((token) => haystack.includes(token));
  }

  private addressSearchFields(
    address?: PostalAddress | null,
    sites?: Array<{ label?: string; address: PostalAddress }> | null,
  ): string[] {
    const fields: Array<string | undefined> = [];
    if (address) {
      fields.push(address.line1, address.line2, address.postalCode, address.city, address.country);
    }
    for (const site of sites ?? []) {
      fields.push(site.label);
      fields.push(
        site.address.line1,
        site.address.line2,
        site.address.postalCode,
        site.address.city,
        site.address.country,
      );
    }
    return fields.filter((f): f is string => Boolean(f && String(f).trim()));
  }

  private formatAddressHint(
    address?: PostalAddress | null,
    sites?: Array<{ address: PostalAddress }> | null,
  ): string | undefined {
    const primary = address ?? sites?.[0]?.address;
    if (!primary) return undefined;
    const line = [primary.line1, primary.postalCode, primary.city].filter(Boolean).join(", ");
    return line || undefined;
  }

  private settled<T>(result: PromiseSettledResult<T[]>): T[] {
    return result.status === "fulfilled" ? result.value : [];
  }

  private caseStatusLabel(status: string): string {
    const map: Record<string, string> = {
      draft: "Brouillon",
      open: "Ouvert",
      in_progress: "En cours",
      waiting: "En attente",
      completed: "Terminé",
      cancelled: "Annulé",
    };
    return map[status] ?? status;
  }

  private casePriorityLabel(priority: string): string {
    const map: Record<string, string> = {
      low: "Basse",
      medium: "Moyenne",
      high: "Haute",
      urgent: "Urgente",
    };
    return map[priority] ?? priority;
  }

  private interventionStatusLabel(status: string): string {
    const map: Record<string, string> = {
      planned: "Planifiée",
      in_progress: "En cours",
      completed: "Terminée",
      cancelled: "Annulée",
    };
    return map[status] ?? status;
  }

  private vehicleStatusLabel(status: string): string {
    const map: Record<string, string> = {
      actif: "Actif",
      maintenance: "Maintenance",
      hors_service: "Hors service",
    };
    return map[status] ?? status;
  }

  private fetchCases(user: AuthUser, search: string): Promise<CaseSummaryResponse[]> {
    return this.casesService
      .listCases(user.organizationId, { search, limit: DEFAULT_PAGE_LIMIT, offset: 0 })
      .then((response) => response.cases);
  }

  private fetchInterventions(user: AuthUser, search: string): Promise<InterventionResponse[]> {
    return this.interventionsService
      .listInterventions(user.organizationId, { search, limit: DEFAULT_PAGE_LIMIT, offset: 0 })
      .then((response) => response.interventions);
  }

  private fetchCustomers(user: AuthUser, search: string): Promise<CustomerResponse[]> {
    return this.customersService
      .listCustomers(user.organizationId, { search, limit: DEFAULT_PAGE_LIMIT, offset: 0 })
      .then((response) => response.customers);
  }

  private fetchOrderGivers(user: AuthUser, search: string): Promise<OrderGiverResponse[]> {
    return this.orderGiversService
      .listOrderGivers(user.organizationId, { search, limit: DEFAULT_PAGE_LIMIT, offset: 0 })
      .then((response) => response.orderGivers);
  }

  private fetchVehicles(user: AuthUser): Promise<VehicleResponse[]> {
    return this.fleetService.listVehicles(user.organizationId);
  }

  private fetchTechnicians(user: AuthUser): Promise<TechnicianResponse[]> {
    return this.techniciansService.listTechnicians(user.organizationId);
  }

  private fetchTeams(user: AuthUser): Promise<TeamResponse[]> {
    return this.teamsService.listTeams(user.organizationId);
  }

  private fetchAgences(user: AuthUser): Promise<AgenceResponse[]> {
    return this.agencesService.listAgences(user.organizationId);
  }

  private fetchArticles(user: AuthUser, search: string): Promise<ArticleResponse[]> {
    return this.articlesService
      .listArticles(user.organizationId, { search, limit: DEFAULT_PAGE_LIMIT, offset: 0 })
      .then((response) => response.articles);
  }

  private fetchPrestations(user: AuthUser, search: string): Promise<PrestationResponse[]> {
    return this.prestationsService
      .listPrestations(user.organizationId, { search, limit: DEFAULT_PAGE_LIMIT, offset: 0 })
      .then((response) => response.prestations);
  }

  private fetchInvoices(user: AuthUser, search: string): Promise<LocalInvoiceResponse[]> {
    return this.invoicesService
      .listInvoices(user.organizationId, { search, limit: DEFAULT_PAGE_LIMIT, offset: 0 })
      .then((response) => response.invoices ?? []);
  }

  private fetchUsers(user: AuthUser): Promise<UserResponse[]> {
    return this.usersService.listByOrganization(user.organizationId);
  }
}
