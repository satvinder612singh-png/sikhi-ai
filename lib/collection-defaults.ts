/** The entries that ship with the site, by collection. Kept apart so that only the editor loads them together. */
import { TOPIC_DEFAULTS } from "@/lib/collections";
import { HERITAGE_EXHIBITION_ITEMS } from "@/lib/heritage-exhibitions";
import { INDEPENDENT_ARCHIVES } from "@/lib/independent-archives";
import { getPublicKhojiLibrary } from "@/lib/khoji/public-library";
import { MATRIARCH_PROFILES } from "@/lib/matriarchs";
import { HERITAGE_ATLAS_LOCATIONS } from "@/lib/sikh-heritage-atlas";
import { SIKH_HISTORY_TIMELINE } from "@/lib/sikh-history-data";
import { SIKHI_SOURCES } from "@/lib/sikhi-sources";
import { SITE_LINKS } from "@/lib/site-structure";

export function collectionDefaults(name: string): { id: string }[] {
  switch (name) {
    case "timeline": return SIKH_HISTORY_TIMELINE;
    case "places": return HERITAGE_ATLAS_LOCATIONS;
    case "sources": return SIKHI_SOURCES;
    case "archives": return INDEPENDENT_ARCHIVES;
    case "women": return MATRIARCH_PROFILES;
    case "exhibitions": return HERITAGE_EXHIBITION_ITEMS;
    case "khoji": return getPublicKhojiLibrary().records;
    case "links": return SITE_LINKS;
    case "topics": return TOPIC_DEFAULTS;
    default: return [];
  }
}
