export const publisherCategories = ["sikh_publisher", "gurdwara", "education", "community"] as const;
export type PublisherCategory = (typeof publisherCategories)[number];

export const defaultFeedLimits = {
  enabled: false,
  scheduled: false,
  dailyLimit: 10,
  sourceLimit: 4,
  itemsPerSource: 10,
};

export const feedSettingsId = "feed_collector";
export const feedSchedulerScope = "automation:feeds:collect";
export const feedDailyHardCap = 10;
export const feedLeaseMs = 60_000;
