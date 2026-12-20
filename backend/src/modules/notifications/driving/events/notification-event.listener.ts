import { Injectable, Logger } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import type { PlanwiseDomainEvent } from "../../../../shared/driving/http/notify.interceptor";
import {
  ACCOUNT_REGISTERED_EVENT,
  type AccountRegisteredEvent,
} from "../../../../shared/driving/http/account-registered.event";
import {
  ORGANIZATION_CREATED_EVENT,
  type OrganizationCreatedEvent,
} from "../../../../shared/driving/http/organization-created.event";
import type {
  AuthUser,
  CreateNotificationBody,
  NotificationChannel,
  NotificationEntityType,
  NotificationAction,
  NotificationEventType,
  NotificationPreferencesResponse,
} from "@planwise/shared";
import { getEnabledChannels, withNotificationOrganizationId } from "@planwise/shared";
import { AbstractSubscriptionsGatewayService } from "../../../subscriptions/ports/driving/subscriptions.gateway.service.port";
import { AbstractNotificationsService } from "../../ports/driving/notifications.service.port";
import { AbstractNotificationPreferencesService } from "../../ports/driving/notification-preferences.service.port";
import { AbstractPushSubscriptionService } from "../../ports/driving/push-subscription.service.port";
import { AbstractEmailService } from "../../ports/driving/email.service.port";
import { AbstractUsersService } from "../../../users/ports/driving/users.service.port";
const DEFAULT_SIGNUP_ALERT_EMAIL = "mail@benoistbabin.fr";

@Injectable()
export class NotificationEventListener {
  private readonly logger = new Logger(NotificationEventListener.name);

  constructor(
    private readonly notifications: AbstractNotificationsService,
    private readonly preferencesService: AbstractNotificationPreferencesService,
    private readonly push: AbstractPushSubscriptionService,
    private readonly email: AbstractEmailService,
    private readonly users: AbstractUsersService,
    private readonly subscriptionsGateway: AbstractSubscriptionsGatewayService,
  ) {}

  @OnEvent(ACCOUNT_REGISTERED_EVENT, { async: true })
  async handleAccountRegistered(event: AccountRegisteredEvent): Promise<void> {
    const name = event.name?.trim();
    await this.sendOpsAlertEmail({
      subject: "Nouvel utilisateur inscrit",
      body: [
        "Un nouveau compte utilisateur a été créé sur Planwise.",
        "",
        `E-mail : ${event.email}`,
        ...(name ? [`Nom : ${name}`] : []),
        `Id : ${event.userId}`,
      ].join("\n"),
      footer: "Alerte ops Planwise — inscription compte.",
      context: event.email,
    });
  }

  @OnEvent(ORGANIZATION_CREATED_EVENT, { async: true })
  async handleOrganizationCreated(event: OrganizationCreatedEvent): Promise<void> {
    await this.sendOpsAlertEmail({
      subject: "Nouvelle organisation créée",
      body: [
        "Une nouvelle organisation a été créée sur Planwise.",
        "",
        `Nom : ${event.name}`,
        `Id : ${event.organizationId}`,
        ...(event.siret ? [`SIRET : ${event.siret}`] : []),
        ...(event.email ? [`E-mail facturation : ${event.email}`] : []),
        ...(event.createdByEmail ? [`Créée par : ${event.createdByEmail}`] : []),
        ...(event.createdByUserId ? [`Id utilisateur : ${event.createdByUserId}`] : []),
      ].join("\n"),
      footer: "Alerte ops Planwise — création organisation.",
      context: event.name,
    });
  }

  private async sendOpsAlertEmail(params: {
    subject: string;
    body: string;
    footer: string;
    context: string;
  }): Promise<void> {
    const to = (process.env.PLATFORM_SIGNUP_ALERT_EMAIL ?? DEFAULT_SIGNUP_ALERT_EMAIL).trim();
    if (!to.includes("@")) {
      return;
    }

    try {
      const res = await this.email.sendTransactionalEmail(
        to,
        params.subject,
        params.body,
        undefined,
        undefined,
        params.footer,
      );
      if (!res.sent) {
        this.logger.warn(
          `Ops alert email not sent to ${to} (${params.context}): ${res.reason ?? "unknown"}`,
        );
      }
    } catch (err) {
      this.logger.warn(`Failed to send ops alert for ${params.context}`, (err as Error).message);
    }
  }

  @OnEvent("planwise.entity.changed", { async: true })
  async handleEntityChanged(event: PlanwiseDomainEvent): Promise<void> {
    try {
      const hasAccess = await this.organizationHasActiveSubscription(event.organizationId);
      if (!hasAccess) return;

      const userIds = await this.getOrganizationUserIds(event.organizationId);
      if (userIds.length === 0) return;

      const recipientIds = userIds.filter((id) => id !== event.actorId);
      if (recipientIds.length === 0) return;

      const eventType = this.mapToNotificationEventType(event);

      const inAppRecipientIds = await this.filterByChannel(
        recipientIds,
        event.organizationId,
        eventType,
        "in_app",
      );

      if (inAppRecipientIds.length > 0) {
        const body: CreateNotificationBody = {
          organizationId: event.organizationId,
          actorId: event.actorId,
          actorName: event.actorName,
          entityType: event.entityType as NotificationEntityType,
          entityId: event.entityId,
          entityLabel: event.entityLabel,
          action: event.action as NotificationAction,
          relatedEntityType: event.relatedEntityType,
          relatedEntityId: event.relatedEntityId,
          relatedEntityLabel: event.relatedEntityLabel,
          detail: event.detail,
        };

        await this.notifications.createForOrganization(body, inAppRecipientIds);
      }

      if (eventType) {
        await this.sendPushNotifications(event, recipientIds, eventType);
        await this.sendEmailNotifications(event, recipientIds, eventType);
      }
    } catch (err) {
      this.logger.warn(
        `Failed to create notifications for ${event.entityType}:${event.entityId}`,
        (err as Error).message,
      );
    }
  }

  private mapToNotificationEventType(event: PlanwiseDomainEvent): NotificationEventType | null {
    if (event.entityType === "intervention") {
      if (event.detail === "Intervention démarrée") return "intervention_started";
      if (event.detail === "Intervention terminée") return "intervention_completed";
      if (event.detail?.includes("signée") || event.detail?.includes("Signature")) {
        return "intervention_signed";
      }
      if (event.action === "created") return "intervention_assigned";
      return "entity_updated";
    }
    if (event.entityType === "case") {
      if (event.action === "created") return "case_created";
      return "case_status_changed";
    }
    return "entity_updated";
  }

  private async sendPushNotifications(
    event: PlanwiseDomainEvent,
    userIds: string[],
    eventType: NotificationEventType,
  ): Promise<void> {
    for (const userId of userIds) {
      try {
        const prefs = await this.getUserPreferences(userId, event.organizationId);
        const channels = getEnabledChannels(prefs?.preferences, eventType);

        if (channels.includes("push")) {
          const title = this.buildPushTitle(event);
          const body = this.buildPushBody(event);
          await this.push.sendPushToUser(userId, event.organizationId, {
            title,
            body,
            url: this.buildPushUrl(event),
          });
        }
      } catch (err) {
        this.logger.debug(`Push notification skipped for user ${userId}`, (err as Error).message);
      }
    }
  }

  private async getUserPreferences(
    userId: string,
    organizationId: string,
  ): Promise<NotificationPreferencesResponse | null> {
    try {
      return await this.preferencesService.getPreferences(userId, organizationId);
    } catch {
      return null;
    }
  }

  private buildPushTitle(event: PlanwiseDomainEvent): string {
    if (event.entityType === "intervention") {
      if (event.detail === "Intervention démarrée") return "Intervention démarrée";
      if (event.detail === "Intervention terminée") return "Intervention terminée";
      if (event.action === "created") return "Nouvelle intervention";
    }
    if (event.entityType === "case") {
      if (event.action === "created") return "Nouveau dossier";
      return "Dossier modifié";
    }
    return "Planwise";
  }

  private buildPushBody(event: PlanwiseDomainEvent): string {
    const actor = event.actorName ?? "Quelqu'un";
    const label = event.entityLabel ? ` « ${event.entityLabel} »` : "";
    return `${actor} — ${label || event.entityType}`;
  }

  private buildPushUrl(event: PlanwiseDomainEvent): string {
    let path = "/";
    if (event.relatedEntityType === "case" && event.relatedEntityId) {
      path = `/cases/${event.relatedEntityId}`;
    } else if (event.entityType === "case") {
      path = `/cases/${event.entityId}`;
    } else if (event.entityType === "intervention") {
      path = "/my-day";
    }
    return withNotificationOrganizationId(path, event.organizationId);
  }

  private async filterByChannel(
    userIds: string[],
    organizationId: string,
    eventType: NotificationEventType | null,
    channel: NotificationChannel,
  ): Promise<string[]> {
    if (!eventType) return channel === "in_app" ? userIds : [];

    const filtered: string[] = [];
    for (const userId of userIds) {
      try {
        const prefs = await this.getUserPreferences(userId, organizationId);
        const channels = getEnabledChannels(prefs?.preferences, eventType);
        if (channels.includes(channel)) {
          filtered.push(userId);
        }
      } catch {
        if (channel === "in_app") filtered.push(userId);
      }
    }
    return filtered;
  }

  private async sendEmailNotifications(
    event: PlanwiseDomainEvent,
    userIds: string[],
    eventType: NotificationEventType,
  ): Promise<void> {
    for (const userId of userIds) {
      try {
        const prefs = await this.getUserPreferences(userId, event.organizationId);
        const channels = getEnabledChannels(prefs?.preferences, eventType);

        if (channels.includes("email")) {
          const recipient = await this.users.findById(userId, event.organizationId);
          const address = recipient?.email?.trim();
          if (!address) continue;
          const title = this.buildPushTitle(event);
          const body = this.buildPushBody(event);
          await this.email.sendNotificationEmail(address, title, body, this.buildPushUrl(event));
        }
      } catch (err) {
        this.logger.debug(`Email notification skipped for user ${userId}`, (err as Error).message);
      }
    }
  }

  private async organizationHasActiveSubscription(organizationId: string): Promise<boolean> {
    try {
      const user: AuthUser = {
        id: "system",
        email: "",
        organizationId,
        role: "admin",
        status: "active",
        permissions: [],
      };
      const sub = await this.subscriptionsGateway.getCurrentSubscription(user);
      return sub.hasAccess;
    } catch (err) {
      this.logger.debug(
        `Notifications skipped for organization ${organizationId} (subscription check failed)`,
        (err as Error).message,
      );
      return false;
    }
  }

  private async getOrganizationUserIds(organizationId: string): Promise<string[]> {
    try {
      const users = await this.users.listByOrganization(organizationId);
      return users.map((u) => u.id);
    } catch (err) {
      this.logger.warn(
        `Failed to fetch users for organization ${organizationId}`,
        (err as Error).message,
      );
      return [];
    }
  }
}
