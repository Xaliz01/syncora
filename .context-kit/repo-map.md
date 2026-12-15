# Repo Map

Generated: 2026-12-15T18:40:30.475Z

## Modules

| Module | Imports | Controllers | Providers |
|--------|---------|-------------|-----------|
| AccountModule | 2 | 0 | 1 |
| AdminModule | 5 | 0 | 2 |
| AgencesModule | 1 | 0 | 1 |
| AiCopilotModule | 7 | 0 | 4 |
| AnalyticsModule | 1 | 0 | 1 |
| AppModule | 39 | 1 | 4 |
| AssistantModule | 1 | 0 | 2 |
| AuthModule | 8 | 0 | 5 |
| BillingDomainModule | 2 | 0 | 1 |
| BillingModule | 8 | 0 | 2 |
| CasesModule | 11 | 0 | 15 |
| CustomersDomainModule | 1 | 0 | 3 |
| CustomersModule | 2 | 0 | 2 |
| DataImportModule | 7 | 0 | 3 |
| DatabaseModule | 0 | 0 | 0 |
| DocumentsDomainModule | 1 | 0 | 2 |
| DocumentsModule | 8 | 0 | 1 |
| ExportsModule | 8 | 0 | 3 |
| FleetDomainModule | 1 | 0 | 1 |
| FleetModule | 2 | 0 | 2 |
| GatewayHttpModule | 2 | 0 | 2 |
| IntegrationsDomainModule | 2 | 0 | 6 |
| IntegrationsModule | 5 | 0 | 2 |
| NotificationSchedulersModule | 5 | 0 | 2 |
| NotificationsDomainModule | 1 | 0 | 5 |
| NotificationsModule | 3 | 0 | 2 |
| OrderGiversModule | 2 | 0 | 2 |
| OrganizationsDomainModule | 1 | 0 | 4 |
| OrganizationsModule | 3 | 0 | 3 |
| PermissionsModule | 1 | 0 | 1 |
| PlatformModule | 10 | 0 | 10 |
| SearchModule | 8 | 0 | 1 |
| StockDomainModule | 1 | 0 | 5 |
| StockModule | 2 | 0 | 2 |
| SubscriptionsDomainModule | 3 | 0 | 1 |
| SubscriptionsModule | 3 | 0 | 3 |
| TeamsModule | 1 | 0 | 1 |
| TechniciansDomainModule | 1 | 0 | 4 |
| TechniciansModule | 5 | 0 | 2 |
| TrialTestDataModule | 10 | 0 | 4 |
| UsersModule | 1 | 0 | 6 |
| ProbeModule | 0 | 1 | 0 |

## Controllers & Routes

### HealthController `/`

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `//health` | getHealth | - |

### AccountController `/account`

Guards: JwtAuthGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| PUT | `/account/name` | updateName | - |
| POST | `/account/change-password` | changePassword | - |
| GET | `/account/preferences` | getPreferences | - |
| PUT | `/account/preferences` | updatePreferences | - |
| POST | `/account/onboarding-profile` | completeOnboardingProfile | - |
| GET | `/account/support/crisp-identity` | getCrispIdentity | - |
| GET | `/account/sessions` | listSessions | - |
| DELETE | `/account/sessions/:sessionId` | revokeSession | - |
| POST | `/account/sessions/revoke-others` | revokeOtherSessions | - |

### AdminController `/admin`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/admin/permissions/catalog` | getPermissionsCatalog | profiles.read |
| POST | `/admin/users/invite` | inviteUser | users.invite |
| GET | `/admin/users` | listOrganizationUsers | users.read |
| GET | `/admin/users/:userId` | getOrganizationUser | users.read |
| POST | `/admin/users/:userId/deactivate` | deactivateOrganizationUser | users.deactivate |
| POST | `/admin/users/:userId/reactivate` | reactivateOrganizationUser | users.deactivate |
| PUT | `/admin/users/:userId/permissions` | assignUserPermissions | users.manage_permissions, users.assign_profile |
| POST | `/admin/permission-profiles` | createPermissionProfile | profiles.create |
| GET | `/admin/permission-profiles` | listPermissionProfiles | profiles.read |
| GET | `/admin/permission-profiles/:profileId` | getPermissionProfile | profiles.read |
| PATCH | `/admin/permission-profiles/:profileId` | updatePermissionProfile | profiles.update |
| DELETE | `/admin/permission-profiles/:profileId` | deletePermissionProfile | profiles.delete |
| GET | `/admin/invitations` | listInvitations | users.invite |
| POST | `/admin/invitations/:invitationId/resend` | resendInvitation | users.invite |
| PATCH | `/admin/invitations/:invitationId` | updatePendingInvitation | users.invite |
| DELETE | `/admin/invitations/:invitationId` | cancelInvitation | users.invite |

### AgencesGatewayController `/fleet/agences`

Guards: JwtAuthGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/fleet/agences` | createAgence | agences.create |
| GET | `/fleet/agences` | listAgences | agences.read, teams.read |
| GET | `/fleet/agences/:agenceId` | getAgence | agences.read, teams.read |
| PATCH | `/fleet/agences/:agenceId` | updateAgence | agences.update |
| DELETE | `/fleet/agences/:agenceId` | deleteAgence | agences.delete |

### AiCopilotController `/ai/copilot`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/ai/copilot/sessions` | createSession | - |
| POST | `/ai/copilot/sessions/:sessionId/decide` | decide | - |
| GET | `/ai/copilot/sessions` | listSessions | - |
| GET | `/ai/copilot/sessions/:sessionId/audio` | audio | - |
| GET | `/ai/copilot/sessions/:sessionId` | getSession | - |
| GET | `/ai/copilot/quota` | quota | - |

### AnalyticsGatewayController `/analytics`

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/analytics/pageview` | trackPageview | - |

### AppController `/`

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `//health` | getHealth | - |

### AssistantController `/assistant`

Guards: JwtAuthGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/assistant/chat` | chat | - |

### AuthController `/auth`

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/auth/register` | register | - |
| POST | `/auth/register-account` | registerAccount | - |
| POST | `/auth/verify-email` | verifyEmail | - |
| POST | `/auth/resend-email-verification` | resendEmailVerification | - |
| POST | `/auth/forgot-password` | forgotPassword | - |
| POST | `/auth/reset-password` | resetPassword | - |
| POST | `/auth/login` | login | - |
| POST | `/auth/accept-invitation` | acceptInvitation | - |
| POST | `/auth/resolve-invitation` | resolveInvitation | - |
| POST | `/auth/create-organization` | createOrganization | - |
| POST | `/auth/switch-organization` | switchOrganization | - |
| GET | `/auth/me` | me | - |
| POST | `/auth/logout` | logout | - |
| GET | `/auth/onboarding/me` | onboardingMe | - |

### BillingController `/billing`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/billing/invoices/stats` | getStats | billing.invoices.read |
| GET | `/billing/invoices` | listInvoices | billing.invoices.read |
| GET | `/billing/invoices/:id/pdf` | getInvoicePdf | billing.invoices.read |
| GET | `/billing/invoices/:id` | getInvoice | billing.invoices.read |
| POST | `/billing/cases/:caseId/invoices/preview-pdf` | previewInvoice | billing.invoices.create |
| POST | `/billing/cases/:caseId/invoices` | createInvoice | billing.invoices.create |
| POST | `/billing/invoices/:id/finalize` | finalizeInvoice | billing.invoices.finalize |
| POST | `/billing/invoices/:id/paid` | markPaid | billing.invoices.finalize |
| POST | `/billing/invoices/:id/cancel` | cancelInvoice | billing.invoices.finalize |
| POST | `/billing/invoices/:id/credit` | creditInvoice | billing.invoices.finalize |
| POST | `/billing/invoices/:id/send` | sendInvoice | billing.invoices.send |

### CasesController `/cases`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/cases/templates` | createTemplate | case_templates.create |
| GET | `/cases/templates` | listTemplates | case_templates.read |
| GET | `/cases/templates/:templateId` | getTemplate | case_templates.read |
| PATCH | `/cases/templates/:templateId` | updateTemplate | case_templates.update |
| DELETE | `/cases/templates/:templateId` | deleteTemplate | case_templates.delete |
| POST | `/cases/intervention-types` | createInterventionType | intervention_types.create |
| GET | `/cases/intervention-types` | listInterventionTypes | intervention_types.read |
| GET | `/cases/intervention-types/:typeId` | getInterventionType | intervention_types.read |
| PATCH | `/cases/intervention-types/:typeId` | updateInterventionType | intervention_types.update |
| DELETE | `/cases/intervention-types/:typeId` | deleteInterventionType | intervention_types.delete |
| POST | `/cases/items` | createCase | cases.create |
| GET | `/cases/items` | listCases | cases.read |
| GET | `/cases/items/:caseId` | getCase | cases.read |
| PATCH | `/cases/items/:caseId` | updateCase | cases.update |
| DELETE | `/cases/items/:caseId` | deleteCase | cases.delete |
| PUT | `/cases/items/:caseId/todos` | updateTodo | cases.update |
| GET | `/cases/items/:caseId/history` | listCaseHistory | cases.read |
| POST | `/cases/comments` | createComment | comments.create |
| GET | `/cases/comments` | listComments | comments.read |
| PATCH | `/cases/comments/:commentId` | updateComment | comments.update |
| DELETE | `/cases/comments/:commentId` | deleteComment | comments.delete |
| POST | `/cases/interventions` | createIntervention | interventions.create |
| GET | `/cases/interventions` | listInterventions | interventions.read |
| GET | `/cases/interventions/:interventionId` | getIntervention | interventions.read |
| PATCH | `/cases/interventions/:interventionId` | updateIntervention | interventions.update |
| DELETE | `/cases/interventions/:interventionId` | deleteIntervention | interventions.delete |
| POST | `/cases/interventions/:interventionId/start` | startIntervention | interventions.update |
| POST | `/cases/interventions/:interventionId/complete` | completeIntervention | interventions.update |
| POST | `/cases/interventions/:interventionId/sign` | signIntervention | interventions.sign |
| GET | `/cases/interventions/:interventionId/report` | generateInterventionReport | interventions.read |
| POST | `/cases/quotes` | createQuote | quotes.create |
| GET | `/cases/quotes` | listQuotes | quotes.read |
| GET | `/cases/quotes/:quoteId` | getQuote | quotes.read |
| PATCH | `/cases/quotes/:quoteId` | updateQuote | quotes.update |
| DELETE | `/cases/quotes/:quoteId` | deleteQuote | quotes.delete |
| POST | `/cases/quotes/preview-pdf` | previewQuotePdf | quotes.read |
| GET | `/cases/quotes/:quoteId/pdf` | generateQuotePdf | quotes.read |
| POST | `/cases/quotes/:quoteId/send` | sendQuote | quotes.send |
| GET | `/cases/dashboard` | getDashboard | cases.read |
| GET | `/cases/dashboard/todo-cases` | getDashboardTodoCases | cases.read |
| GET | `/cases/dashboard/stat-cases` | getDashboardStatCases | cases.read |

### CustomersController `/customers`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/customers` | createCustomer | customers.create |
| GET | `/customers` | listCustomers | customers.read |
| GET | `/customers/:customerId` | getCustomer | customers.read |
| PATCH | `/customers/:customerId` | updateCustomer | customers.update |
| DELETE | `/customers/:customerId` | deleteCustomer | customers.delete |
| POST | `/customers/:customerId/sites` | createSite | customers.update |
| PATCH | `/customers/:customerId/sites/:siteId` | updateSite | customers.update |
| DELETE | `/customers/:customerId/sites/:siteId` | deleteSite | customers.update |
| POST | `/customers/:customerId/contacts` | createContact | customers.update |
| PATCH | `/customers/:customerId/contacts/:contactId` | updateContact | customers.update |
| DELETE | `/customers/:customerId/contacts/:contactId` | deleteContact | customers.update |

### DataImportController `/imports`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/imports/runs` | listRuns | data_import.read |
| POST | `/imports/runs/:id/rollback` | rollbackRun | data_import.run |
| POST | `/imports/suggest-mapping` | suggestMapping | data_import.run |
| POST | `/imports/validate` | validate | data_import.run |
| POST | `/imports/run` | run | data_import.run |

### DocumentsController `/documents`

Guards: JwtAuthGuard, SubscriptionAccessGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/documents/upload/:entityType/:entityId` | upload | - |
| GET | `/documents/download/:key` | downloadFile | - |
| GET | `/documents/:documentId/download-url` | getDownloadUrl | - |
| DELETE | `/documents/:documentId` | deleteDocument | - |
| GET | `/documents/:entityType/:entityId` | listByEntity | - |

### ExportsController `/exports`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/exports/cases/:caseId/pdf` | exportCaseSummary | exports.cases |
| GET | `/exports/cases` | exportCasesList | exports.cases |
| GET | `/exports/users` | exportUsersList | exports.users |
| GET | `/exports/customers` | exportCustomersList | exports.customers |
| GET | `/exports/interventions` | exportInterventionsList | exports.interventions |
| GET | `/exports/technicians-activity` | exportTechniciansActivity | exports.reporting |
| GET | `/exports/mileage-report` | exportMileageReport | exports.reporting |
| GET | `/exports/dashboard-todo-cases` | exportDashboardTodoCases | exports.cases |
| GET | `/exports/invoices` | exportInvoicesList | exports.billing |
| GET | `/exports/reporting/preview` | previewReport | exports.reporting, exports.cases, exports.interventions, exports.customers, exports.users, exports.billing |
| GET | `/exports/reporting/stats` | getReportingStats | exports.reporting, exports.cases |

### FleetController `/fleet`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/fleet/vehicles` | createVehicle | fleet.vehicles.create, vehicles.create |
| GET | `/fleet/vehicles` | listVehicles | fleet.vehicles.read, vehicles.read |
| GET | `/fleet/vehicles/:vehicleId` | getVehicle | fleet.vehicles.read, vehicles.read |
| PATCH | `/fleet/vehicles/:vehicleId` | updateVehicle | fleet.vehicles.update, vehicles.update |
| DELETE | `/fleet/vehicles/:vehicleId` | deleteVehicle | fleet.vehicles.delete, vehicles.delete |
| PUT | `/fleet/vehicles/:vehicleId/assign-team` | assignTeam | vehicles.update, fleet.vehicles.assign |
| DELETE | `/fleet/vehicles/:vehicleId/assign-team` | unassignTeam | vehicles.update, fleet.vehicles.assign |

### IntegrationsController `/integrations`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/integrations/pennylane` | getPennylaneStatus | integrations.pennylane.read |
| GET | `/integrations/billing-availability` | getBillingIntegrationAvailability | exports.billing, exports.reporting, integrations.pennylane.read, integrations.qonto.read, integrations.demo.read |
| POST | `/integrations/pennylane/oauth/start` | startOAuth | integrations.pennylane.configure |
| POST | `/integrations/pennylane/oauth/complete` | completeOAuth | integrations.pennylane.configure |
| POST | `/integrations/pennylane/connect` | connectPennylane | integrations.pennylane.configure |
| DELETE | `/integrations/pennylane` | disconnectPennylane | integrations.pennylane.configure |
| POST | `/integrations/pennylane/cases/:caseId/sync` | syncCase | integrations.pennylane.sync |
| GET | `/integrations/qonto` | getQontoStatus | integrations.qonto.read |
| POST | `/integrations/qonto/oauth/start` | startQontoOAuth | integrations.qonto.configure |
| POST | `/integrations/qonto/oauth/complete` | completeQontoOAuth | integrations.qonto.configure |
| POST | `/integrations/qonto/connect` | connectQonto | integrations.qonto.configure |
| DELETE | `/integrations/qonto` | disconnectQonto | integrations.qonto.configure |
| POST | `/integrations/qonto/cases/:caseId/sync` | syncCaseToQonto | integrations.qonto.sync |
| GET | `/integrations/demo` | getDemoStatus | integrations.demo.read |
| POST | `/integrations/demo/connect` | connectDemo | integrations.demo.configure |
| DELETE | `/integrations/demo` | disconnectDemo | integrations.demo.configure |
| POST | `/integrations/demo/cases/:caseId/sync` | syncCaseToDemo | integrations.demo.sync |
| GET | `/integrations/invoice-syncs/stats` | getOrganizationInvoiceSyncStats | exports.billing, exports.reporting |
| GET | `/integrations/invoice-syncs` | listOrganizationInvoiceSyncs | exports.billing, exports.reporting |
| GET | `/integrations/cases/:caseId/invoice-sync` | getCaseInvoiceSync | integrations.pennylane.read, integrations.qonto.read, integrations.demo.read |
| POST | `/integrations/cases/:caseId/invoice-sync/refresh` | refreshAllCaseInvoiceSyncs | integrations.pennylane.sync, integrations.qonto.sync, integrations.demo.sync |
| POST | `/integrations/cases/:caseId/invoice-sync/:syncId/finalize` | finalizeCaseInvoice | integrations.pennylane.sync, integrations.qonto.sync, integrations.demo.sync |
| POST | `/integrations/cases/:caseId/invoice-sync/:syncId/refresh` | refreshCaseInvoiceSync | integrations.pennylane.sync, integrations.qonto.sync, integrations.demo.sync |
| DELETE | `/integrations/cases/:caseId/invoice-sync/:syncId` | deleteCaseInvoiceSync | integrations.pennylane.sync, integrations.qonto.sync, integrations.demo.sync |

### MaintenanceContractsController `/maintenance-contracts`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/maintenance-contracts` | create | contracts.create |
| GET | `/maintenance-contracts` | list | contracts.read |
| GET | `/maintenance-contracts/:contractId` | get | contracts.read |
| PATCH | `/maintenance-contracts/:contractId` | update | contracts.update |
| DELETE | `/maintenance-contracts/:contractId` | remove | contracts.delete |
| POST | `/maintenance-contracts/:contractId/generate` | generate | contracts.update |
| POST | `/maintenance-contracts/:contractId/schedule-visit` | scheduleVisit | contracts.update |

### NotificationsController `/notifications`

Guards: JwtAuthGuard, SubscriptionAccessGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/notifications` | list | - |
| PATCH | `/notifications/:id/read` | markAsRead | - |
| PATCH | `/notifications/read-all` | markAllAsRead | - |
| GET | `/notifications/unread-count` | getUnreadCount | - |
| GET | `/notifications/preferences` | getPreferences | notifications.manage_preferences |
| PUT | `/notifications/preferences` | updatePreferences | notifications.manage_preferences |
| POST | `/notifications/push-subscriptions` | registerPushSubscription | notifications.manage_preferences |
| DELETE | `/notifications/push-subscriptions` | unregisterPushSubscription | notifications.manage_preferences |
| GET | `/notifications/push-subscriptions` | listPushSubscriptions | notifications.manage_preferences |
| GET | `/notifications/vapid-public-key` | getVapidPublicKey | - |

### OrderGiversController `/order-givers`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/order-givers` | createOrderGiver | order_givers.create |
| GET | `/order-givers` | listOrderGivers | order_givers.read |
| GET | `/order-givers/:orderGiverId` | getOrderGiver | order_givers.read |
| PATCH | `/order-givers/:orderGiverId` | updateOrderGiver | order_givers.update |
| DELETE | `/order-givers/:orderGiverId` | deleteOrderGiver | order_givers.delete |

### OrganizationsController `/organizations`

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/organizations/mine` | listMine | - |
| GET | `/organizations/mine/current` | getMine | organizations.read |
| PATCH | `/organizations/mine` | updateMine | organizations.update |
| GET | `/organizations/siret-lookup` | lookupSiret | - |

### PlatformController `/platform`

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/platform/login` | login | - |
| GET | `/platform/me` | me | - |
| GET | `/platform/organizations` | listOrganizations | - |
| GET | `/platform/organizations/:organizationId` | getOrganization | - |
| POST | `/platform/organizations/:organizationId/extend-trial` | staffExtendTrial | - |
| GET | `/platform/users` | listUsers | - |
| POST | `/platform/users/:userId/send-email` | sendUserEmail | - |
| POST | `/platform/impersonate` | impersonate | - |
| GET | `/platform/integrations` | listIntegrations | - |
| GET | `/platform/cron-jobs` | getCronJobsOverview | - |
| GET | `/platform/cron-runs` | listCronRuns | - |
| GET | `/platform/dashboard` | getDashboard | - |
| GET | `/platform/ops-health` | getOpsHealth | - |
| GET | `/platform/analytics/overview` | getAnalyticsOverview | - |
| GET | `/platform/analytics/landing-visits` | listLandingVisits | - |
| GET | `/platform/analytics/landing-to-app-visits` | listLandingToAppVisits | - |
| GET | `/platform/prospects` | searchProspects | - |
| GET | `/platform/prospects/by-siret` | lookupProspectBySiret | - |
| GET | `/platform/prospects/credits` | getProspectCredits | - |
| GET | `/platform/prospects/tracked` | listTrackedProspects | - |
| POST | `/platform/prospects/outreach/bulk` | sendProspectOutreachBulk | - |
| POST | `/platform/prospects/outreach` | sendProspectOutreach | - |
| GET | `/platform/email-templates` | listEmailTemplates | - |
| POST | `/platform/email-templates` | createEmailTemplate | - |
| POST | `/platform/email-templates/preview` | previewEmailTemplate | - |
| GET | `/platform/email-templates/:id` | getEmailTemplate | - |
| PATCH | `/platform/email-templates/:id` | updateEmailTemplate | - |
| DELETE | `/platform/email-templates/:id` | deleteEmailTemplate | - |
| POST | `/platform/email-templates/:id/set-default` | setDefaultEmailTemplate | - |
| POST | `/platform/prospects/email-not-found` | markProspectEmailNotFound | - |
| POST | `/platform/prospects/note` | saveProspectNote | - |
| POST | `/platform/prospects/manual` | createManualProspect | - |

### SearchController `/search`

Guards: JwtAuthGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/search` | search | - |

### StockController `/stock`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/stock/articles` | createArticle | stock.articles.create |
| GET | `/stock/articles` | listArticles | stock.articles.read |
| GET | `/stock/articles/:articleId` | getArticle | stock.articles.read |
| PATCH | `/stock/articles/:articleId` | updateArticle | stock.articles.update |
| DELETE | `/stock/articles/:articleId` | deleteArticle | stock.articles.delete |
| POST | `/stock/prestations` | createPrestation | prestations.create |
| GET | `/stock/prestations` | listPrestations | prestations.read |
| GET | `/stock/prestations/:prestationId` | getPrestation | prestations.read |
| PATCH | `/stock/prestations/:prestationId` | updatePrestation | prestations.update |
| DELETE | `/stock/prestations/:prestationId` | deletePrestation | prestations.delete |
| POST | `/stock/movements` | createArticleMovement | stock.movements.create |
| GET | `/stock/movements` | listArticleMovements | stock.movements.read |
| POST | `/stock/interventions/:interventionId/articles` | addInterventionArticleUsage | stock.interventions.create |
| GET | `/stock/interventions/:interventionId/usage` | getInterventionUsage | stock.interventions.read |
| GET | `/stock/interventions/:interventionId/prestations` | listInterventionPrestationUsages | stock.interventions.read |
| PUT | `/stock/interventions/:interventionId/prestations` | setInterventionPrestationUsages | stock.interventions.create |
| GET | `/stock/intervention-prestation-usages` | listCaseInterventionPrestationUsages | stock.interventions.read |
| POST | `/stock/locations` | createStockLocation | stock.locations.create |
| GET | `/stock/locations` | listStockLocations | stock.locations.read, stock.interventions.read, stock.interventions.create |
| GET | `/stock/locations/:locationId` | getStockLocation | stock.locations.read |
| PATCH | `/stock/locations/:locationId` | updateStockLocation | stock.locations.update |
| DELETE | `/stock/locations/:locationId` | deleteStockLocation | stock.locations.delete |
| POST | `/stock/transfers` | createStockTransfer | stock.transfers.create |

### StripeWebhookController `/webhooks`

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/webhooks/stripe` | handleStripe | - |

### SubscriptionsController `/subscriptions`

Guards: JwtAuthGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/subscriptions/current` | getCurrent | - |
| POST | `/subscriptions/checkout-session` | createCheckoutSession | subscriptions.manage_billing |
| POST | `/subscriptions/start-trial` | startTrial | subscriptions.manage_billing |
| POST | `/subscriptions/extend-trial` | extendTrial | subscriptions.manage_billing |
| POST | `/subscriptions/addon-checkout-session` | createAddonCheckoutSession | subscriptions.manage_billing |
| POST | `/subscriptions/billing-portal` | createBillingPortal | subscriptions.manage_billing |
| POST | `/subscriptions/update-addons` | updateSubscriptionAddons | subscriptions.manage_billing |

### TeamsGatewayController `/fleet/teams`

Guards: JwtAuthGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/fleet/teams` | createTeam | teams.create |
| GET | `/fleet/teams` | listTeams | teams.read |
| GET | `/fleet/teams/:teamId` | getTeam | teams.read |
| PATCH | `/fleet/teams/:teamId` | updateTeam | teams.update |
| DELETE | `/fleet/teams/:teamId` | deleteTeam | teams.delete |
| PUT | `/fleet/teams/:teamId/members/:technicianId` | addMember | teams.update |
| DELETE | `/fleet/teams/:teamId/members/:technicianId` | removeMember | teams.update |

### TechniciansController `/fleet/technicians`

Guards: JwtAuthGuard, SubscriptionAccessGuard, RequirePermissionGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| POST | `/fleet/technicians` | createTechnician | fleet.technicians.create, technicians.create |
| GET | `/fleet/technicians` | listTechnicians | fleet.technicians.read, technicians.read |
| GET | `/fleet/technicians/:technicianId` | getTechnician | fleet.technicians.read, technicians.read |
| PATCH | `/fleet/technicians/:technicianId` | updateTechnician | fleet.technicians.update, technicians.update |
| DELETE | `/fleet/technicians/:technicianId` | deleteTechnician | fleet.technicians.delete, technicians.delete |
| POST | `/fleet/technicians/:technicianId/create-account` | createTechnicianAccount | fleet.technicians.create_user, technicians.update |
| PUT | `/fleet/technicians/:technicianId/link-user` | linkTechnicianUser | fleet.technicians.create_user, technicians.update |

### TrialTestDataController `/trial-test-data`

Guards: JwtAuthGuard, AdminRoleGuard

| Method | Path | Handler | Permissions |
|--------|------|---------|-------------|
| GET | `/trial-test-data/status` | getStatus | - |
| POST | `/trial-test-data/inject` | inject | - |
| DELETE | `/trial-test-data` | purge | - |

## Schemas (Entities)

| Schema | Collection | Fields |
|--------|------------|--------|
| InvoiceSequenceDocument | invoice_sequences | _id, organizationId, series, year, lastNumber |
| InvoiceDocument | invoices | _id, organizationId, caseId, quoteId, kind, status, number, draftNumber, invoiceDate, situationNumber, situationPercent, amountHt, amountTtc, lines, customer, seller, creditedInvoiceId, caseTitle, emailSends, interventionIds, finalizedAt, deletedAt |
| CaseHistoryDocument | case_history | _id, organizationId, caseId, actorId, actorName, action, details, changes |
| CaseTemplateDocument | case_templates | _id, organizationId, name, description, steps, deletedAt, isTestData |
| CaseDocument | cases | _id, organizationId, templateId, customerId, orderGiverId, interventionSiteId, caseNumber, reference, title, description, status, billingStatus, priority, assigneeId, assigneeName, assignees, dueDate, tags, steps, interventionCount, deletedAt, isTestData, importExternalId |
| CommentDocument | comments | _id, organizationId, entityType, entityId, caseId, body, authorId, authorName, deletedAt, isTestData |
| CronRunDocument | cron_runs | jobKey, service, status, startedAt, finishedAt, durationMs, stats, errorMessage |
| InterventionTypeDocument | intervention_types | _id, organizationId, name, description, color, deletedAt, isTestData |
| InterventionDocument | interventions | _id, organizationId, caseId, title, description, status, billingStatus, assigneeId, assigneeName, assignedTeamId, assignedTeamName, typeId, typeName, typeColor, scheduledStart, scheduledEnd, startedAt, completedAt, startLocation, endLocation, notes, fieldReport, fieldReportConfirmedAt, signatoryName, signatureData, signedAt, deletedAt, isTestData, importExternalId |
| MaintenanceContractDocument | maintenance_contracts | organizationId, customerId, siteId, templateId, title, description, status, startDate, endDate, recurrenceMonths, nextDueDate, schedulingMode, remindBeforeDays, schedulingPending, reminderSentForDueDate, defaultAssigneeId, defaultTeamId, lastGeneratedAt, lastGeneratedCaseId, lastGeneratedInterventionId, visitHistory, notes, deletedAt, createdAt, updatedAt |
| QuoteDocument | quotes | _id, organizationId, caseId, quoteNumber, subject, notes, status, validUntil, lines, emailSends, deletedAt, isTestData |
| CustomerDocument | customers | _id, organizationId, kind, firstName, lastName, companyName, legalIdentifier, email, phone, mobile, address, sites, contacts, notes, deletedAt, isTestData, importExternalId |
| OrderGiverDocument | order_givers | _id, organizationId, kind, firstName, lastName, companyName, legalIdentifier, email, phone, mobile, address, notes, deletedAt, isTestData, importExternalId |
| DocumentRecord | documents | organizationId, entityType, entityId, originalName, mimeType, size, storageKey, uploadedBy, deletedAt |
| VehicleDocument | vehicles | organizationId, type, registrationNumber, brand, vehicleModel, year, color, vin, mileage, status, assignedTeamId, deletedAt, isTestData |
| CronRunDocument | cron_runs | jobKey, service, status, startedAt, finishedAt, durationMs, stats, errorMessage |
| IntegrationCredentialDocument | integration_credentials | organizationId, provider, encryptedToken, tokenHint, authMethod, encryptedRefreshToken, accessTokenExpiresAt, companyId, companyName, connectedAt |
| IntegrationSyncDocument | integration_syncs | organizationId, provider, caseId, quoteId, invoiceKind, situationNumber, situationPercent, amountHt, externalReference, providerCustomerId, providerInvoiceId, pennylaneCustomerId, pennylaneInvoiceId, draft, remoteStatus, invoiceUrl, invoiceNumber, lastSyncedAt, caseMissingAt, detachedAt |
| CronRunDocument | cron_runs | jobKey, service, status, startedAt, finishedAt, durationMs, stats, errorMessage |
| NotificationPreferencesDocument | notification_preferences | _id, userId, organizationId, preferences |
| NotificationDocument | notifications | _id, organizationId, userId, actorId, actorName, entityType, entityId, entityLabel, action, relatedEntityType, relatedEntityId, relatedEntityLabel, detail, read |
| PushSubscriptionDocument | push_subscriptions | _id, userId, organizationId, endpoint, p256dh, auth |
| SentReminderDocument | sent_reminders | _id, interventionId, userId, leadTime |
| AiQuotaCounterDocument | ai_quota_counters | _id, organizationId, usage, period, count |
| CopilotSessionDocument | copilot_sessions | _id, organizationId, userId, userName, transcript, audioAvailable, audioMimeType, audioData, intent, status, decision, message, actions, approxTokens |
| CronRunDocument | cron_runs | jobKey, service, status, startedAt, finishedAt, durationMs, stats, errorMessage |
| DataImportRunDocument | data_import_runs | organizationId, entity, fileName, createdByUserId, createdAt, status, rolledBackAt, stats, createdResourceIds |
| OrganizationDocument | organizations | name, siret, email, phone, addressLine1, addressLine2, postalCode, city, country, logoDocumentId, legalForm, shareCapital, rcsLabel, vatNumber, invoiceMentions, deletedAt, trialTestData |
| PageViewDocument | page_views | surface, path, referrerHost, visitorId, sessionId, authenticated, emailDomain, country, region, createdAt |
| InvitationDocument | invitations | organizationId, invitedUserId, invitedEmail, invitedName, invitedByUserId, status, invitationToken, profileId, extraPermissions, revokedPermissions, acceptedAt |
| PermissionProfileDocument | permission_profiles | organizationId, name, description, permissions, deletedAt, isTestData |
| UserPermissionAssignmentDocument | user_permission_assignments | organizationId, userId, profileId, extraPermissions, revokedPermissions |
| ArticleDocument | articles | _id, organizationId, name, reference, description, unit, defaultPrice, stockQuantity, reorderPoint, targetStock, isActive, lastMovementAt, locationStocks, deletedAt, isTestData, importExternalId |
| InterventionPrestationUsageDocument | intervention_prestation_usages | _id, organizationId, interventionId, caseId, prestationId, quantity, deletedAt |
| PrestationDocument | prestations | _id, organizationId, name, reference, description, unit, defaultPrice, defaultTvaRate, isActive, deletedAt, isTestData, importExternalId |
| StockLocationDocument | stock_locations | _id, organizationId, name, type, referenceId, address, isDefault, deletedAt, isTestData |
| StockMovementDocument | stock_movements | _id, organizationId, articleId, articleName, articleReference, movementType, quantity, previousStock, newStock, note, reason, interventionId, caseId, locationId, locationName, destinationLocationId, destinationLocationName, actorUserId, actorUserName |
| OrganizationSubscriptionDocument | organization_subscriptions | _id, organizationId, stripeCustomerId, stripeSubscriptionId, stripeStatus, trialEndsAt, trialExtensionCount, currentPeriodEnd, cancelAtPeriodEnd, activeAddons, addonQuantities, addonStripeSubscriptionIds |
| ProcessedStripeEventDocument | processed_stripe_events | _id, eventId |
| TechnicianDocument | technicians | organizationId, firstName, lastName, email, phone, speciality, status, userId, calendarColor, deletedAt, isTestData |
| EmailTemplateDocument | email_templates | name, purpose, subject, body, footer, ctaLabel, ctaUrl, isDefault |
| OrganizationMembershipDocument | organization_memberships | _id, userId, organizationId, role, membershipStatus, deletedAt |
| ProspectOutreachDocument | prospect_outreaches | siren, companyName, email, sentByUserId, sentByEmail, subject, status, sentAt, comment, emailSends |
| SupportImpersonationAuditDocument | support_impersonation_audits | impersonatorUserId, impersonatorEmail, targetUserId, targetEmail, organizationId, reason, startedAt, expiresAt |
| UserPreferencesDocument | user_preferences | userId, theme, sidebarCollapsed, voiceFieldEnabled, quickActions, quickActionsByOrganizationId, quickActionIds, onboardingCompletedOrganizationIds, setupGuideDismissedOrganizationIds, onboardingProfileCompleted |
| UserSessionDocument | user_sessions | _id, userId, sessionId, label, deviceClass, userAgent, createdAt, lastSeenAt |
| UserDocument | users | organizationId, email, passwordHash, name, status, emailVerified, emailVerificationCodeHash, emailVerificationExpiresAt, emailVerificationSentAt, passwordResetTokenHash, passwordResetExpiresAt, passwordResetSentAt, invitedByUserId, deletedAt, lastLoginAt |

## Shared Types (top exports)

| Name | Kind | File |
|------|------|------|
| PlanwiseProcess | type | services/api/src/process-role.ts |
| RouteInfo | interface | tools/context-kit/src/generate-map.ts |
| ControllerInfo | interface | tools/context-kit/src/generate-map.ts |
| ProviderInfo | interface | tools/context-kit/src/generate-map.ts |
| FieldInfo | interface | tools/context-kit/src/generate-map.ts |
| SchemaInfo | interface | tools/context-kit/src/generate-map.ts |
| SharedTypeInfo | interface | tools/context-kit/src/generate-map.ts |
| ModuleInfo | interface | tools/context-kit/src/generate-map.ts |
| RepoMap | interface | tools/context-kit/src/generate-map.ts |
| RepeatedToolCallsConfig | interface | tools/context-kit/src/guard.ts |
| GuardConfig | interface | tools/context-kit/src/guard.ts |
| RecentCall | interface | tools/context-kit/src/guard.ts |
| SessionState | interface | tools/context-kit/src/guard.ts |
| GuardResult | interface | tools/context-kit/src/guard.ts |
| TokenRecord | interface | tools/context-kit/src/token-hook.ts |
| ManagedOrganizationUser | interface | apps/frontend/lib/admin.api.ts |
| InviteOrganizationUserPayload | interface | apps/frontend/lib/admin.api.ts |
| UpdateOrganizationUserPermissionsPayload | interface | apps/frontend/lib/admin.api.ts |
| CreatePermissionProfilePayload | interface | apps/frontend/lib/admin.api.ts |
| ApiRequestOptions | interface | apps/frontend/lib/api-client.ts |
| ApiMethod | type | apps/frontend/lib/api-client.ts |
| ApiErrorVariant | type | apps/frontend/lib/api-errors.ts |
| BanFeatureProperties | interface | apps/frontend/lib/ban-address.ts |
| BanFeature | interface | apps/frontend/lib/ban-address.ts |
| BanSearchResponse | interface | apps/frontend/lib/ban-address.ts |
| CreateTemplatePayload | interface | apps/frontend/lib/cases.api.ts |
| CreateCasePayload | interface | apps/frontend/lib/cases.api.ts |
| UpdateCasePayload | interface | apps/frontend/lib/cases.api.ts |
| UpdateInterventionPayload | interface | apps/frontend/lib/cases.api.ts |
| CreateInterventionTypePayload | type | apps/frontend/lib/cases.api.ts |
| UpdateInterventionTypePayload | type | apps/frontend/lib/cases.api.ts |
| CreateInterventionPayload | type | apps/frontend/lib/cases.api.ts |
| CrispUserIdentity | type | apps/frontend/lib/crisp-client.ts |
| CreateCustomerPayload | interface | apps/frontend/lib/customers.api.ts |
| UpdateCustomerPayload | interface | apps/frontend/lib/customers.api.ts |
| CreateCustomerSitePayload | interface | apps/frontend/lib/customers.api.ts |
| UpdateCustomerSitePayload | interface | apps/frontend/lib/customers.api.ts |
| CreateCustomerContactPayload | interface | apps/frontend/lib/customers.api.ts |
| UpdateCustomerContactPayload | interface | apps/frontend/lib/customers.api.ts |
| CreateVehiclePayload | interface | apps/frontend/lib/fleet.api.ts |
| CreateTechnicianPayload | interface | apps/frontend/lib/fleet.api.ts |
| CreateTeamPayload | interface | apps/frontend/lib/fleet.api.ts |
| CreateAgencePayload | interface | apps/frontend/lib/fleet.api.ts |
| HostRoutingResult | type | apps/frontend/lib/host-routing.ts |
| CreateMaintenanceContractPayload | interface | apps/frontend/lib/maintenance-contracts.api.ts |
| UpdateMaintenanceContractPayload | interface | apps/frontend/lib/maintenance-contracts.api.ts |
| MarketingContentPath | type | apps/frontend/lib/marketing-routes.ts |
| CreateOrderGiverPayload | interface | apps/frontend/lib/order-givers.api.ts |
| UpdateOrderGiverPayload | interface | apps/frontend/lib/order-givers.api.ts |
| OrganizationAddressForm | interface | apps/frontend/lib/organization-address.ts |
| PermissionMetadata | interface | apps/frontend/lib/permissions-catalog.ts |
| CreateQuotePayload | interface | apps/frontend/lib/quotes.api.ts |
| UpdateQuotePayload | interface | apps/frontend/lib/quotes.api.ts |
| SearchResultItem | interface | apps/frontend/lib/search.api.ts |
| GlobalSearchResponse | interface | apps/frontend/lib/search.api.ts |
| CreateArticlePayload | interface | apps/frontend/lib/stock.api.ts |
| UpdateArticlePayload | interface | apps/frontend/lib/stock.api.ts |
| CreateArticleMovementPayload | interface | apps/frontend/lib/stock.api.ts |
| AddInterventionArticleUsagePayload | interface | apps/frontend/lib/stock.api.ts |
| CreateStockLocationPayload | interface | apps/frontend/lib/stock.api.ts |
| ... | ... | (598 more) |

## Providers

### interceptor (3)

- HttpAccessLogInterceptor — `packages/shared/src/http-access-log.interceptor.ts`
- AppVersionInterceptor — `services/api/src/infrastructure/app-version.interceptor.ts`
- NotifyInterceptor — `services/api/src/infrastructure/notify.interceptor.ts`

### service (77)

- AccountService — `services/api/src/domain/account.service.ts`
- AdminService — `services/api/src/domain/admin.service.ts`
- AgencesGatewayService — `services/api/src/domain/agences.service.ts`
- AiCopilotService — `services/api/src/domain/ai-copilot.service.ts`
- AiQuotaService — `services/api/src/domain/ai-quota.service.ts`
- AnalyticsGatewayService — `services/api/src/domain/analytics.gateway.service.ts`
- AssistantService — `services/api/src/domain/assistant.service.ts`
- AuthService — `services/api/src/domain/auth.service.ts`
- BillingGatewayService — `services/api/src/domain/billing.gateway.service.ts`
- CasesGatewayService — `services/api/src/domain/cases.service.ts`
- CustomersGatewayService — `services/api/src/domain/customers.gateway.service.ts`
- DataImportService — `services/api/src/domain/data-import.service.ts`
- DocumentsGatewayService — `services/api/src/domain/documents.service.ts`
- ExportsGatewayService — `services/api/src/domain/exports.service.ts`
- FleetGatewayService — `services/api/src/domain/fleet.service.ts`
- IntegrationsGatewayService — `services/api/src/domain/integrations.service.ts`
- MaintenanceContractsGatewayService — `services/api/src/domain/maintenance-contracts.gateway.service.ts`
- NotificationsGatewayService — `services/api/src/domain/notifications.gateway.service.ts`
- OrderGiversGatewayService — `services/api/src/domain/order-givers.gateway.service.ts`
- OrganizationsGatewayService — `services/api/src/domain/organizations.gateway.service.ts`
- PrometheusOpsHealthService — `services/api/src/domain/prometheus-ops-health.service.ts`
- SearchGatewayService — `services/api/src/domain/search.service.ts`
- StockGatewayService — `services/api/src/domain/stock.service.ts`
- SubscriptionsGatewayService — `services/api/src/domain/subscriptions.gateway.service.ts`
- TeamsGatewayService — `services/api/src/domain/teams.service.ts`
- TechniciansGatewayService — `services/api/src/domain/technicians.service.ts`
- TrialTestDataService — `services/api/src/domain/trial-test-data.service.ts`
- AppService — `services/api/src/services/app.service.ts`
- InvoicesService — `services/api/src/domain/billing/invoices.service.ts`
- CaseHistoryService — `services/api/src/domain/cases/case-history.service.ts`
- CaseTemplatesService — `services/api/src/domain/cases/case-templates.service.ts`
- CasesDataImportService — `services/api/src/domain/cases/cases-data-import.service.ts`
- CasesService — `services/api/src/domain/cases/cases.service.ts`
- CommentsService — `services/api/src/domain/cases/comments.service.ts`
- DashboardService — `services/api/src/domain/cases/dashboard.service.ts`
- InterventionTypesService — `services/api/src/domain/cases/intervention-types.service.ts`
- InterventionsService — `services/api/src/domain/cases/interventions.service.ts`
- MaintenanceContractsService — `services/api/src/domain/cases/maintenance-contracts.service.ts`
- QuotesService — `services/api/src/domain/cases/quotes.service.ts`
- CustomersDataImportService — `services/api/src/domain/customers/customers-data-import.service.ts`
- CustomersService — `services/api/src/domain/customers/customers.service.ts`
- OrderGiversService — `services/api/src/domain/customers/order-givers.service.ts`
- DocumentsService — `services/api/src/domain/documents/documents.service.ts`
- ExportsService — `services/api/src/domain/exports/exports.service.ts`
- FleetService — `services/api/src/domain/fleet/fleet.service.ts`
- IntegrationsService — `services/api/src/domain/integrations/integrations.service.ts`
- EmailService — `services/api/src/domain/notifications/email.service.ts`
- NotificationPreferencesService — `services/api/src/domain/notifications/notification-preferences.service.ts`
- NotificationsService — `services/api/src/domain/notifications/notifications.service.ts`
- PushSubscriptionService — `services/api/src/domain/notifications/push-subscription.service.ts`
- AnalyticsService — `services/api/src/domain/organizations/analytics.service.ts`
- DataImportRunsService — `services/api/src/domain/organizations/data-import-runs.service.ts`
- OrganizationsService — `services/api/src/domain/organizations/organizations.service.ts`
- PermissionsService — `services/api/src/domain/permissions/permissions.service.ts`
- PlatformAuthService — `services/api/src/domain/platform/platform-auth.service.ts`
- PlatformDashboardService — `services/api/src/domain/platform/platform-dashboard.service.ts`
- PlatformDirectoryService — `services/api/src/domain/platform/platform-directory.service.ts`
- PlatformEmailTemplatesService — `services/api/src/domain/platform/platform-email-templates.service.ts`
- PlatformOrgLookupService — `services/api/src/domain/platform/platform-org-lookup.service.ts`
- PlatformProspectsService — `services/api/src/domain/platform/platform-prospects.service.ts`
- PlatformService — `services/api/src/domain/platform/platform.service.ts`
- ArticleStockService — `services/api/src/domain/stock/article-stock.service.ts`
- InterventionPrestationUsageService — `services/api/src/domain/stock/intervention-prestation-usage.service.ts`
- PrestationService — `services/api/src/domain/stock/prestation.service.ts`
- StockDataImportService — `services/api/src/domain/stock/stock-data-import.service.ts`
- StockLocationService — `services/api/src/domain/stock/stock-location.service.ts`
- SubscriptionsService — `services/api/src/domain/subscriptions/subscriptions.service.ts`
- AgencesService — `services/api/src/domain/technicians/agences.service.ts`
- TeamsService — `services/api/src/domain/technicians/teams.service.ts`
- TechniciansService — `services/api/src/domain/technicians/technicians.service.ts`
- TestDataPurgeService — `services/api/src/domain/technicians/test-data-purge.service.ts`
- EmailTemplatesService — `services/api/src/domain/users/email-templates.service.ts`
- ImpersonationAuditService — `services/api/src/domain/users/impersonation-audit.service.ts`
- ProspectOutreachService — `services/api/src/domain/users/prospect-outreach.service.ts`
- UserPreferencesService — `services/api/src/domain/users/user-preferences.service.ts`
- UserSessionsService — `services/api/src/domain/users/user-sessions.service.ts`
- UsersService — `services/api/src/domain/users/users.service.ts`

### other (8)

- NotificationEventListener — `services/api/src/domain/notification-event.listener.ts`
- OrganizationScopedHttpClient — `services/api/src/infrastructure/organization-scoped-http.client.ts`
- AssistantLlmClient — `services/api/src/infrastructure/assistant/llm.client.ts`
- LocalStorageProvider — `services/api/src/infrastructure/storage/local-storage.provider.ts`
- S3StorageProvider — `services/api/src/infrastructure/storage/s3-storage.provider.ts`
- DemoBillingAdapter — `services/api/src/domain/integrations/providers/demo.billing.adapter.ts`
- PennylaneBillingAdapter — `services/api/src/domain/integrations/providers/pennylane.billing.adapter.ts`
- QontoBillingAdapter — `services/api/src/domain/integrations/providers/qonto.billing.adapter.ts`

### guard (8)

- AdminRoleGuard — `services/api/src/infrastructure/admin-role.guard.ts`
- AuthOrOnboardingGuard — `services/api/src/infrastructure/auth-or-onboarding.guard.ts`
- CreateOrganizationGuard — `services/api/src/infrastructure/create-organization.guard.ts`
- JwtAuthGuard — `services/api/src/infrastructure/jwt-auth.guard.ts`
- OnboardingAuthGuard — `services/api/src/infrastructure/onboarding-auth.guard.ts`
- PlatformJwtAuthGuard — `services/api/src/infrastructure/platform-jwt-auth.guard.ts`
- RequirePermissionGuard — `services/api/src/infrastructure/require-permission.guard.ts`
- SubscriptionAccessGuard — `services/api/src/infrastructure/subscription-access.guard.ts`

### scheduler (7)

- CronRunRecorder — `services/api/src/domain/cases/cron-run.recorder.ts`
- MaintenanceContractVisitsScheduler — `services/api/src/domain/cases/maintenance-contract-visits.scheduler.ts`
- InvoiceSyncScheduler — `services/api/src/domain/integrations/invoice-sync.scheduler.ts`
- InterventionReminderScheduler — `services/api/src/domain/notifications/intervention-reminder.scheduler.ts`
- MaintenanceVisitReminderScheduler — `services/api/src/domain/notifications/maintenance-visit-reminder.scheduler.ts`
- TrialTestDataCleanupScheduler — `services/api/src/domain/organizations/trial-test-data-cleanup.scheduler.ts`
- PlatformIntegrationsCronsService — `services/api/src/domain/platform/platform-integrations-crons.service.ts`

### mapper (63)

- toCopilotSessionResponse — `services/api/src/domain/mappers/copilot-session.mapper.ts`
- toInvoiceResponse — `services/api/src/domain/billing/mappers/invoice.mapper.ts`
- toHistoryResponse — `services/api/src/domain/cases/mappers/case-history.mapper.ts`
- toTemplateResponse — `services/api/src/domain/cases/mappers/case-template.mapper.ts`
- resolveAssignees — `services/api/src/domain/cases/mappers/case.mapper.ts`
- computeProgress — `services/api/src/domain/cases/mappers/case.mapper.ts`
- getNextTodo — `services/api/src/domain/cases/mappers/case.mapper.ts`
- toCaseResponse — `services/api/src/domain/cases/mappers/case.mapper.ts`
- toCaseSummary — `services/api/src/domain/cases/mappers/case.mapper.ts`
- toDashboardCaseListItem — `services/api/src/domain/cases/mappers/case.mapper.ts`
- toCommentResponse — `services/api/src/domain/cases/mappers/comment.mapper.ts`
- toInterventionTypeResponse — `services/api/src/domain/cases/mappers/intervention-type.mapper.ts`
- toInterventionResponse — `services/api/src/domain/cases/mappers/intervention.mapper.ts`
- resolveSchedulingMode — `services/api/src/domain/cases/mappers/maintenance-contract.mapper.ts`
- resolveRemindBeforeDays — `services/api/src/domain/cases/mappers/maintenance-contract.mapper.ts`
- resolveVisitHistory — `services/api/src/domain/cases/mappers/maintenance-contract.mapper.ts`
- toMaintenanceContractResponse — `services/api/src/domain/cases/mappers/maintenance-contract.mapper.ts`
- toDashboardMaintenanceVisitItem — `services/api/src/domain/cases/mappers/maintenance-contract.mapper.ts`
- computeLineTotals — `services/api/src/domain/cases/mappers/quote.mapper.ts`
- toQuoteResponse — `services/api/src/domain/cases/mappers/quote.mapper.ts`
- toQuoteSummary — `services/api/src/domain/cases/mappers/quote.mapper.ts`
- customerDisplayName — `services/api/src/domain/customers/mappers/customer.mapper.ts`
- toSiteResponse — `services/api/src/domain/customers/mappers/customer.mapper.ts`
- toContactResponse — `services/api/src/domain/customers/mappers/customer.mapper.ts`
- toCustomerResponse — `services/api/src/domain/customers/mappers/customer.mapper.ts`
- orderGiverDisplayName — `services/api/src/domain/customers/mappers/order-giver.mapper.ts`
- toOrderGiverResponse — `services/api/src/domain/customers/mappers/order-giver.mapper.ts`
- toDocumentResponse — `services/api/src/domain/documents/mappers/document.mapper.ts`
- toVehicleResponse — `services/api/src/domain/fleet/mappers/vehicle.mapper.ts`
- toNotificationPreferencesResponse — `services/api/src/domain/notifications/mappers/notification-preferences.mapper.ts`
- toNotificationResponse — `services/api/src/domain/notifications/mappers/notification.mapper.ts`
- toPushSubscriptionResponse — `services/api/src/domain/notifications/mappers/push-subscription.mapper.ts`
- toDataImportRunSummary — `services/api/src/domain/organizations/mappers/data-import-run.mapper.ts`
- toOrganizationResponse — `services/api/src/domain/organizations/mappers/organization.mapper.ts`
- toProfileResponse — `services/api/src/domain/permissions/mappers/permission.mapper.ts`
- toAssignmentResponse — `services/api/src/domain/permissions/mappers/permission.mapper.ts`
- toInvitationResponse — `services/api/src/domain/permissions/mappers/permission.mapper.ts`
- computeStockStatus — `services/api/src/domain/stock/mappers/article.mapper.ts`
- toArticleResponse — `services/api/src/domain/stock/mappers/article.mapper.ts`
- toInterventionPrestationUsageResponse — `services/api/src/domain/stock/mappers/intervention-prestation-usage.mapper.ts`
- toPrestationResponse — `services/api/src/domain/stock/mappers/prestation.mapper.ts`
- toStockLocationResponse — `services/api/src/domain/stock/mappers/stock-location.mapper.ts`
- toStockMovementResponse — `services/api/src/domain/stock/mappers/stock-movement.mapper.ts`
- mapStripeStatus — `services/api/src/domain/subscriptions/mappers/subscription.mapper.ts`
- computeHasAccess — `services/api/src/domain/subscriptions/mappers/subscription.mapper.ts`
- hasActiveBaseSubscription — `services/api/src/domain/subscriptions/mappers/subscription.mapper.ts`
- isStripeCheckoutConfigured — `services/api/src/domain/subscriptions/mappers/subscription.mapper.ts`
- computeSubscriptionMeta — `services/api/src/domain/subscriptions/mappers/subscription.mapper.ts`
- toSubscriptionResponse — `services/api/src/domain/subscriptions/mappers/subscription.mapper.ts`
- toAgenceResponse — `services/api/src/domain/technicians/mappers/agence.mapper.ts`
- toTeamResponse — `services/api/src/domain/technicians/mappers/team.mapper.ts`
- toTechnicianResponse — `services/api/src/domain/technicians/mappers/technician.mapper.ts`
- toPlatformEmailTemplate — `services/api/src/domain/users/mappers/email-template.mapper.ts`
- toOrganizationMembershipResponse — `services/api/src/domain/users/mappers/membership.mapper.ts`
- toIso — `services/api/src/domain/users/mappers/prospect-outreach.mapper.ts`
- toProspectOutreachResponse — `services/api/src/domain/users/mappers/prospect-outreach.mapper.ts`
- toUserPreferences — `services/api/src/domain/users/mappers/user-preferences.mapper.ts`
- withOrgScopedPreferences — `services/api/src/domain/users/mappers/user-preferences.mapper.ts`
- toUserSessionResponse — `services/api/src/domain/users/mappers/user-session.mapper.ts`
- isEmailVerified — `services/api/src/domain/users/mappers/user.mapper.ts`
- hasValidEmailVerificationOtp — `services/api/src/domain/users/mappers/user.mapper.ts`
- toUserBaseResponse — `services/api/src/domain/users/mappers/user.mapper.ts`
- toAccountUserResponse — `services/api/src/domain/users/mappers/user.mapper.ts`

### port (76)

- AbstractAccountService — `services/api/src/domain/ports/account.service.port.ts`
- AbstractAdminService — `services/api/src/domain/ports/admin.service.port.ts`
- AbstractAgencesGatewayService — `services/api/src/domain/ports/agences.service.port.ts`
- AbstractAiCopilotService — `services/api/src/domain/ports/ai-copilot.service.port.ts`
- AbstractAiQuotaService — `services/api/src/domain/ports/ai-quota.service.port.ts`
- AbstractAnalyticsGatewayService — `services/api/src/domain/ports/analytics.gateway.service.port.ts`
- AbstractAppService — `services/api/src/domain/ports/app.service.port.ts`
- AbstractAssistantService — `services/api/src/domain/ports/assistant.service.port.ts`
- AbstractAuthService — `services/api/src/domain/ports/auth.service.port.ts`
- AbstractBillingGatewayService — `services/api/src/domain/ports/billing.service.port.ts`
- AbstractCasesGatewayService — `services/api/src/domain/ports/cases.service.port.ts`
- AbstractCustomersGatewayService — `services/api/src/domain/ports/customers.service.port.ts`
- AbstractDataImportService — `services/api/src/domain/ports/data-import.service.port.ts`
- AbstractDocumentsGatewayService — `services/api/src/domain/ports/documents.service.port.ts`
- AbstractExportsGatewayService — `services/api/src/domain/ports/exports.service.port.ts`
- AbstractFleetGatewayService — `services/api/src/domain/ports/fleet.service.port.ts`
- AbstractIntegrationsGatewayService — `services/api/src/domain/ports/integrations.service.port.ts`
- AbstractMaintenanceContractsGatewayService — `services/api/src/domain/ports/maintenance-contracts.service.port.ts`
- AbstractNotificationsGatewayService — `services/api/src/domain/ports/notifications.gateway.service.port.ts`
- AbstractOrderGiversGatewayService — `services/api/src/domain/ports/order-givers.service.port.ts`
- AbstractOrganizationsGatewayService — `services/api/src/domain/ports/organizations.service.port.ts`
- AbstractSearchService — `services/api/src/domain/ports/search.service.port.ts`
- AbstractStockGatewayService — `services/api/src/domain/ports/stock.service.port.ts`
- AbstractSubscriptionsGatewayService — `services/api/src/domain/ports/subscriptions.service.port.ts`
- AbstractTeamsGatewayService — `services/api/src/domain/ports/teams.service.port.ts`
- AbstractTechniciansGatewayService — `services/api/src/domain/ports/technicians.service.port.ts`
- AbstractTrialTestDataService — `services/api/src/domain/ports/trial-test-data.service.port.ts`
- AbstractStorageProvider — `services/api/src/infrastructure/storage/storage.port.ts`
- AbstractInvoicesService — `services/api/src/domain/billing/ports/invoices.service.port.ts`
- AbstractCaseHistoryService — `services/api/src/domain/cases/ports/case-history.service.port.ts`
- AbstractCaseTemplatesService — `services/api/src/domain/cases/ports/case-templates.service.port.ts`
- AbstractCasesDataImportService — `services/api/src/domain/cases/ports/cases-data-import.service.port.ts`
- AbstractCasesService — `services/api/src/domain/cases/ports/cases.service.port.ts`
- AbstractCommentsService — `services/api/src/domain/cases/ports/comments.service.port.ts`
- AbstractDashboardService — `services/api/src/domain/cases/ports/dashboard.service.port.ts`
- AbstractInterventionTypesService — `services/api/src/domain/cases/ports/intervention-types.service.port.ts`
- AbstractInterventionsService — `services/api/src/domain/cases/ports/interventions.service.port.ts`
- AbstractQuotesService — `services/api/src/domain/cases/ports/quotes.service.port.ts`
- AbstractCustomersDataImportService — `services/api/src/domain/customers/ports/customers-data-import.service.port.ts`
- AbstractCustomersService — `services/api/src/domain/customers/ports/customers.service.port.ts`
- AbstractOrderGiversService — `services/api/src/domain/customers/ports/order-givers.service.port.ts`
- AbstractDocumentsService — `services/api/src/domain/documents/ports/documents.service.port.ts`
- AbstractExportsService — `services/api/src/domain/exports/ports/exports.service.port.ts`
- AbstractFleetService — `services/api/src/domain/fleet/ports/fleet.service.port.ts`
- AbstractIntegrationsService — `services/api/src/domain/integrations/ports/integrations.service.port.ts`
- AbstractEmailService — `services/api/src/domain/notifications/ports/email.service.port.ts`
- AbstractNotificationPreferencesService — `services/api/src/domain/notifications/ports/notification-preferences.service.port.ts`
- AbstractNotificationsService — `services/api/src/domain/notifications/ports/notifications.service.port.ts`
- AbstractPushSubscriptionService — `services/api/src/domain/notifications/ports/push-subscription.service.port.ts`
- AbstractAnalyticsService — `services/api/src/domain/organizations/ports/analytics.service.port.ts`
- AbstractDataImportRunsService — `services/api/src/domain/organizations/ports/data-import-runs.service.port.ts`
- AbstractOrganizationsService — `services/api/src/domain/organizations/ports/organizations.service.port.ts`
- AbstractPermissionsService — `services/api/src/domain/permissions/ports/permissions.service.port.ts`
- AbstractPlatformAuthService — `services/api/src/domain/ports/platform/platform-auth.service.port.ts`
- AbstractPlatformDashboardService — `services/api/src/domain/ports/platform/platform-dashboard.service.port.ts`
- AbstractPlatformDirectoryService — `services/api/src/domain/ports/platform/platform-directory.service.port.ts`
- AbstractPlatformEmailTemplatesService — `services/api/src/domain/ports/platform/platform-email-templates.service.port.ts`
- AbstractPlatformIntegrationsCronsService — `services/api/src/domain/ports/platform/platform-integrations-crons.service.port.ts`
- AbstractPlatformOrgLookupService — `services/api/src/domain/ports/platform/platform-org-lookup.service.port.ts`
- AbstractPlatformProspectsService — `services/api/src/domain/ports/platform/platform-prospects.service.port.ts`
- AbstractPlatformService — `services/api/src/domain/ports/platform/platform.service.port.ts`
- AbstractPrometheusOpsHealthService — `services/api/src/domain/ports/platform/prometheus-ops-health.service.port.ts`
- AbstractArticleStockService — `services/api/src/domain/stock/ports/article-stock.service.port.ts`
- AbstractInterventionPrestationUsageService — `services/api/src/domain/stock/ports/intervention-prestation-usage.service.port.ts`
- AbstractPrestationService — `services/api/src/domain/stock/ports/prestation.service.port.ts`
- AbstractStockDataImportService — `services/api/src/domain/stock/ports/stock-data-import.service.port.ts`
- AbstractStockLocationService — `services/api/src/domain/stock/ports/stock-location.service.port.ts`
- AbstractAgencesService — `services/api/src/domain/technicians/ports/agences.service.port.ts`
- AbstractTeamsService — `services/api/src/domain/technicians/ports/teams.service.port.ts`
- AbstractTechniciansService — `services/api/src/domain/technicians/ports/technicians.service.port.ts`
- AbstractEmailTemplatesService — `services/api/src/domain/users/ports/email-templates.service.port.ts`
- AbstractImpersonationAuditService — `services/api/src/domain/users/ports/impersonation-audit.service.port.ts`
- AbstractProspectOutreachService — `services/api/src/domain/users/ports/prospect-outreach.service.port.ts`
- AbstractUserPreferencesService — `services/api/src/domain/users/ports/user-preferences.service.port.ts`
- AbstractUserSessionsService — `services/api/src/domain/users/ports/user-sessions.service.port.ts`
- AbstractUsersService — `services/api/src/domain/users/ports/users.service.port.ts`
