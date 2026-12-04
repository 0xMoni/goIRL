export const UNSUB_KINDS = {
  reminders: { label: "event reminders", columns: { email_reminders: false } },
  digest: { label: "the Monday digest", columns: { weekly_digest: false } },
  organizers: { label: "new-event alerts from organizers", columns: { organizer_alerts: false } },
  all: {
    label: "all goIRL emails",
    columns: { email_reminders: false, weekly_digest: false, organizer_alerts: false },
  },
} as const;

export type UnsubKind = keyof typeof UNSUB_KINDS;
