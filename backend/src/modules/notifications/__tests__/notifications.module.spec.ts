import { MODULE_METADATA } from "@nestjs/common/constants";
import { NotificationsModule } from "../notifications.module";
import { AbstractNotificationPreferencesRepository } from "../ports/driven/notification-preferences.repository.port";
import { AbstractNotificationRepository } from "../ports/driven/notification.repository.port";
import { AbstractSentReminderRepository } from "../ports/driven/sent-reminder.repository.port";

describe("NotificationsModule", () => {
  it("exports the notification repositories used by the reminder schedulers", () => {
    const exported = Reflect.getMetadata(MODULE_METADATA.EXPORTS, NotificationsModule) as unknown[];
    expect(exported).toContain(AbstractNotificationPreferencesRepository);
    expect(exported).toContain(AbstractNotificationRepository);
    expect(exported).toContain(AbstractSentReminderRepository);
  });
});
