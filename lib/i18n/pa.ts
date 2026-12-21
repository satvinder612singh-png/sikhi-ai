import type { TranslationKey } from "./en";

/**
 * Punjabi (Gurmukhi script) interface dictionary.
 * Canonical Gurbani, Ardaas, and scholarly citations remain untouched.
 */
export const PA_DICTIONARY: Partial<Record<TranslationKey, string>> = {
  // Navigation
  "nav.home": "ਮੁੱਖ ਪੰਨਾ",
  "nav.home_sub": "ਰੋਜ਼ਾਨਾ ਗੁਰਬਾਣੀ, ਲੇਖ ਅਤੇ ਸੰਗਤ",
  "nav.qna": "ਸਵਾਲ-ਜਵਾਬ",
  "nav.qna_sub": "ਵਿਦਵਾਨਾਂ ਅਤੇ ਸੰਗਤ ਨਾਲ ਵਿਚਾਰ",
  "nav.learn": "ਸਿੱਖਿਆ",
  "nav.learn_sub": "ਮੂਲ ਸਿਧਾਂਤ ਅਤੇ ਅਧਿਐਨ ਮਾਰਗ",
  "nav.granths": "ਬਾਣੀ ਅਤੇ ਕੀਰਤਨ",
  "nav.granths_sub": "ਸ੍ਰੀ ਗੁਰੂ ਗ੍ਰੰਥ ਸਾਹਿਬ ਜੀ ਅਤੇ ਰਾਗ ਕੀਰਤਨ",
  "nav.nitnem": "ਨਿਤਨੇਮ ਅਸਥਾਨ",
  "nav.dictionary": "ਗੁਰਬਾਣੀ ਕੋਸ਼",
  "nav.circles": "ਅਧਿਐਨ ਸਮੂਹ",
  "nav.matriarchs": "ਸਿੱਖ ਬੀਬੀਆਂ",
  "nav.matriarchs_sub": "ਇਤਿਹਾਸਕ ਬੀਬੀਆਂ ਅਤੇ ਵਿਰਾਸਤ",
  "nav.games": "ਖੇਡਾਂ",
  "nav.games_sub": "ਗੁਰਮੁਖੀ ਅਤੇ ਸਿੱਖਿਆ ਅਭਿਆਸ",
  "nav.news": "ਖ਼ਬਰਾਂ ਅਤੇ ਸਮਾਗਮ",
  "nav.news_sub": "ਸਿੱਖ ਖ਼ਬਰਾਂ ਅਤੇ ਸੰਗਤੀ ਸਮਾਗਮ",
  "nav.search": "ਖੋਜ",
  "nav.menu": "ਮੀਨੂ",
  "nav.close": "ਬੰਦ ਕਰੋ",
  "nav.workspace": "ਨਿੱਜੀ ਅਧਿਐਨ ਖਾਤਾ",
  "nav.sign_in": "ਲੌਗ ਇਨ",
  "nav.sign_out": "ਬਾਹਰ ਆਓ",
  "nav.research_studio": "ਖੋਜ ਸਟੂਡੀਓ",

  // Common actions
  "actions.save": "ਸੰਭਾਲੋ",
  "actions.saved": "ਸੰਭਾਲਿਆ ਗਿਆ",
  "actions.reset_default": "ਮੂਲ ਰੂਪ ਬਹਾਲ ਕਰੋ",
  "actions.close": "ਬੰਦ ਕਰੋ",
  "actions.hide": "ਲੁਕਾਓ",
  "actions.show": "ਦਿਖਾਓ",
  "actions.retry": "ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ",
  "actions.open": "ਖੋਲ੍ਹੋ",

  // Accessibility & Settings
  "a11y.appearance_selector": "ਰੂਪ, ਭਾਸ਼ਾ ਅਤੇ ਪਹੁੰਚ ਸੈਟਿੰਗਾਂ",
  "a11y.reading_theme": "ਪੜ੍ਹਨ ਵਾਲਾ ਥੀਮ",
  "a11y.background_effect": "ਪਿਛੋਕੜ ਪ੍ਰਭਾਵ",
  "a11y.reading_text_size": "ਲਿਖਤ ਦਾ ਆਕਾਰ",
  "a11y.gurmukhi_size": "ਗੁਰਮੁਖੀ ਅੱਖਰ ਆਕਾਰ",
  "a11y.reduced_motion": "ਘੱਟ ਹਿਲਜੁਲ (ਮੋਸ਼ਨ)",
  "a11y.reduced_on": "ਘੱਟ (ਚਾਲੂ)",
  "a11y.system_default": "ਸਿਸਟਮ ਮੂਲ",
  "a11y.language_label": "ਇੰਟਰਫੇਸ ਭਾਸ਼ਾ",
  "a11y.reset_site_default": "ਮੂਲ ਸੈਟਿੰਗ ਬਹਾਲ ਕਰੋ",
  "a11y.review_note":
    "ਇੰਟਰਫੇਸ ਦੇ ਪੰਜਾਬੀ ਅਨੁਵਾਦ ਅਧਿਕਾਰਤ ਸੰਪਾਦਕਾਂ ਵੱਲੋਂ ਵਿਜ਼ੂਅਲ CMS ਰਾਹੀਂ ਸੁਤੰਤਰ ਤੌਰ 'ਤੇ ਸੁਧਾਰੇ ਜਾ ਸਕਦੇ ਹਨ।",

  // Search filters
  "search.placeholder":
    "ਗੁਰਬਾਣੀ, ਅੰਗ ੧੪, ਸਿੱਖ ਇਤਿਹਾਸ, ਨਿਤਨੇਮ ਜਾਂ ਗੁਰਬਾਣੀ ਕੋਸ਼ ਖੋਜੋ...",
  "search.all": "ਸਭ ਨਤੀਜੇ",
  "search.gurbani": "ਗੁਰਬਾਣੀ ਅਤੇ ਅੰਗ",
  "search.foundations": "ਮੂਲ ਸਿਧਾਂਤ",
  "search.history": "ਇਤਿਹਾਸ ਅਤੇ ਸ਼ਖ਼ਸੀਅਤਾਂ",
  "search.granths": "ਗ੍ਰੰਥ ਸਾਹਿਬ",
  "search.publications": "ਪ੍ਰਕਾਸ਼ਨ",
  "search.collections": "ਖੋਜ ਸੰਗ੍ਰਹਿ",
  "search.kirtan": "ਰਾਗ ਕੀਰਤਨ",
  "search.qna": "ਸਵਾਲ-ਜਵਾਬ",
  "search.pages": "ਪੰਨੇ",
  "search.loading": "ਖੋਜ ਕੀਤੀ ਜਾ ਰਹੀ ਹੈ...",
  "search.empty": "ਇਸ ਖੋਜ ਲਈ ਕੋਈ ਜਨਤਕ ਰਿਕਾਰਡ ਨਹੀਂ ਮਿਲਿਆ।",
  "search.filter_source_all": "ਸਾਰੇ ਸਰੋਤ",
  "search.filter_source_primary": "ਕੇਵਲ ਪ੍ਰਾਇਮਰੀ ਸਰੋਤ",
  "search.filter_source_verified": "ਵਿਦਵਾਨ-ਪ੍ਰਮਾਣਿਤ",

  // Status & Loading
  "status.loading_banis": "ਬਾਣੀਡੀਬੀ (BaniDB) ਸਰੋਤ ਤੋਂ ਪ੍ਰਮਾਣਿਤ ਬਾਣੀ ਲੋਡ ਹੋ ਰਹੀ ਹੈ...",
  "status.load_error": "ਬਾਹਰੀ ਸਰੋਤ ਉਪਲਬਧ ਨਹੀਂ; ਪ੍ਰਮਾਣਿਤ ਸੰਗ੍ਰਹਿ ਦਿਖਾਇਆ ਜਾ ਰਿਹਾ ਹੈ।",
  "status.saved_guest": "ਇਸ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਨਿੱਜੀ ਤੌਰ 'ਤੇ ਸੰਭਾਲਿਆ ਗਿਆ।",
  "status.saved_workspace": "ਤੁਹਾਡੇ ਨਿੱਜੀ ਅਧਿਐਨ ਖਾਤੇ ਵਿੱਚ ਸੰਭਾਲਿਆ ਗਿਆ।",

  // Homepage Sanctuary
  "home.welcome_eyebrow": "ਲਰਨ ਸਿੱਖੀ · ਖੁੱਲ੍ਹਾ ਅਧਿਐਨ ਅਸਥਾਨ",
  "home.welcome_heading": "ਆਪਣੀ ਰਫ਼ਤਾਰ ਅਨੁਸਾਰ ਸਿੱਖੀ ਅਧਿਐਨ ਸ਼ੁਰੂ ਕਰੋ",
  "home.cta_learning_path": "ਨਵੇਂ ਸਿਖਿਆਰਥੀ? ਅਧਿਐਨ ਮਾਰਗ ਸ਼ੁਰੂ ਕਰੋ",
  "home.cta_nitnem": "ਨਿਤਨੇਮ ਅਸਥਾਨ",
  "home.cta_gurmukhi": "ਗੁਰਮੁਖੀ ਅਕੈਡਮੀ",
  "home.cta_dictionary": "ਗੁਰਬਾਣੀ ਕੋਸ਼",
  "home.cta_circles": "ਅਧਿਐਨ ਸਮੂਹ",
  "home.cta_history": "ਇਤਿਹਾਸ ਸਮਾਂ-ਰੇਖਾ",
  "home.cta_exhibitions": "ਵਿਰਾਸਤੀ ਪ੍ਰਦਰਸ਼ਨੀਆਂ",
  "home.cta_knowledge_graph": "ਗਿਆਨ ਜਾਲ (ਗ੍ਰਾਫ਼)",
  "home.cta_digitisation": "ਹੱਥ-ਲਿਖਤ ਡਿਜੀਟਾਈਜ਼ੇਸ਼ਨ",
  "home.cta_library": "ਡਿਜੀਟਲ ਲਾਇਬ੍ਰੇਰੀ",
  "home.personalise": "ਮੁੱਖ ਪੰਨਾ ਸਜਾਓ",
  "home.continue_study": "ਅਧਿਐਨ ਜਾਰੀ ਰੱਖੋ:",
  "home.today_gurbani": "ਅੱਜ ਦਾ ਗੁਰਬਾਣੀ ਵਾਕ",
  "home.kirtan_day": "ਅੱਜ ਦਾ ਕੀਰਤਨ",
  "home.sikh_history": "ਸਿੱਖ ਇਤਿਹਾਸ ਵਿੱਚ",
  "home.interests_heading": "ਤੁਹਾਡੀਆਂ ਚੁਣੀਆਂ ਰੁਚੀਆਂ ਅਨੁਸਾਰ",

  // Nitnem Sanctuary
  "nitnem.title": "ਨਿੱਜੀ ਨਿਤਨੇਮ ਅਸਥਾਨ",
  "nitnem.subtitle":
    "ਸਵੇਰ, ਸ਼ਾਮ, ਰਾਤ, ਵਿਸਥਾਰਤ ਅਤੇ ਨਿੱਜੀ ਬਾਣੀਆਂ ਦਾ ਸੁਤੰਤਰ ਅਧਿਐਨ, ਇਤਿਹਾਸਕ ਪਾਠ ਭੇਦਾਂ ਅਤੇ ਪ੍ਰਮਾਣਿਤ ਸਰੋਤਾਂ ਸਮੇਤ।",
  "nitnem.morning": "ਅੰਮ੍ਰਿਤਵੇਲਾ ਨਿਤਨੇਮ",
  "nitnem.evening": "ਸੰਧਿਆ ਨਿਤਨੇਮ",
  "nitnem.night": "ਰਾਤ ਦਾ ਨਿਤਨੇਮ",
  "nitnem.extended": "ਵਿਸਥਾਰਤ ਰੋਜ਼ਾਨਾ ਬਾਣੀਆਂ",
  "nitnem.custom": "ਨਿੱਜੀ ਨਿਤਨੇਮ",
  "nitnem.tradition_label": "ਅਧਿਐਨ ਅਤੇ ਇਤਿਹਾਸਕ ਭੇਦ ਢੰਗ",
  "nitnem.pad_chhed": "ਪਦ ਛੇਦ",
  "nitnem.larivaar": "ਲੜੀਵਾਰ",
  "nitnem.fullscreen": "ਪੂਰੀ ਸਕ੍ਰੀਨ ਪਾਠ",
  "nitnem.exit_fullscreen": "ਪੂਰੀ ਸਕ੍ਰੀਨ ਬੰਦ (Esc)",
  "nitnem.resume_banner": "ਪਿਛਲਾ ਪਾਠ ਜਾਰੀ ਰੱਖੋ",
  "nitnem.transliteration": "ਉਚਾਰਨ (ਰੋਮਨ)",
  "nitnem.english": "ਅੰਗਰੇਜ਼ੀ ਅਨੁਵਾਦ",
  "nitnem.punjabi_viakhia": "ਪੰਜਾਬੀ ਵਿਆਖਿਆ",
  "nitnem.word_hint": "ਅਰਥ ਅਤੇ ਵਿਆਕਰਣ ਵੇਖਣ ਲਈ ਪਦ ਛੇਦ ਵਿੱਚ ਕਿਸੇ ਵੀ ਗੁਰਮੁਖੀ ਸ਼ਬਦ 'ਤੇ ਕਲਿੱਕ ਕਰੋ।",
  "nitnem.reminder_title": "ਸਥਾਨਕ ਯਾਦ-ਦਹਾਨੀ (ਵਿਕਲਪਿਕ)",

  // Gurbani Dictionary
  "dictionary.title": "ਪ੍ਰਮਾਣਿਤ ਗੁਰਬਾਣੀ ਸ਼ਬਦ-ਕੋਸ਼",
  "dictionary.subtitle":
    "ਭਾਈ ਕਾਨ੍ਹ ਸਿੰਘ ਨਾਭਾ ਦੇ ਮਹਾਨ ਕੋਸ਼ ਅਤੇ ਪ੍ਰੋ. ਸਾਹਿਬ ਸਿੰਘ ਜੀ ਦੇ ਗੁਰਬਾਣੀ ਵਿਆਕਰਣ 'ਤੇ ਆਧਾਰਿਤ ਪ੍ਰਮਾਣਿਤ ਅਰਥ।",
  "dictionary.search_placeholder":
    "ਗੁਰਮੁਖੀ ਸ਼ਬਦ, ਉਚਾਰਨ ਜਾਂ ਅਰਥ ਖੋਜੋ (ਜਿਵੇਂ: ਹੁਕਮੁ, ਸਤਿ, Hukam)...",
  "dictionary.save_word": "ਸ਼ਬਦ ਖਾਤੇ ਵਿੱਚ ਸੰਭਾਲੋ",
  "dictionary.saved_word": "ਖਾਤੇ ਵਿੱਚ ਸੰਭਾਲਿਆ",
  "dictionary.historical_meaning": "ਇਤਿਹਾਸਕ ਅਤੇ ਕੋਸ਼ਗਤ ਅਰਥ (ਮਹਾਨ ਕੋਸ਼ ਪਰੰਪਰਾ)",
  "dictionary.contextual_meaning": "ਗੁਰਬਾਣੀ ਪ੍ਰਸੰਗਿਕ ਅਰਥ",
  "dictionary.grammar_note": "ਵਿਆਕਰਣਕ ਰੂਪ",
  "dictionary.occurrences": "ਸੰਬੰਧਿਤ ਗੁਰਬਾਣੀ ਪ੍ਰਮਾਣ",

  // Sangat Study Circles
  "circles.title": "ਸੰਗਤ ਅਧਿਐਨ ਸਮੂਹ",
  "circles.subtitle":
    "ਗੁਰਬਾਣੀ, ਸਿੱਖ ਇਤਿਹਾਸ, ਗੁਰਮੁਖੀ, ਅਕਾਦਮਿਕ ਖੋਜ, ਯੂਨੀਵਰਸਿਟੀ ਸੁਸਾਇਟੀਆਂ ਅਤੇ ਰਾਗ ਕੀਰਤਨ ਲਈ ਸੁਰੱਖਿਅਤ ਅਧਿਐਨ ਸਮੂਹ।",
  "circles.create": "ਨਵਾਂ ਸਮੂਹ ਬਣਾਓ",

  // Community feeds (Publications, SikhInterest): loading, empty and error states
  "feed.retry": "ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ",
  "feed.dismiss": "ਬੰਦ ਕਰੋ",
  "feed.show_all": "ਸਭ ਦਿਖਾਓ",
  "feed.error_body": "ਇਹ ਕਨੈਕਸ਼ਨ ਦੀ ਸਮੱਸਿਆ ਹੋ ਸਕਦੀ ਹੈ। ਤੁਹਾਡਾ ਸੰਭਾਲਿਆ ਕੁਝ ਵੀ ਗੁਆਚਿਆ ਨਹੀਂ।",
  "feed.load_more_error": "ਪੁਰਾਣੀਆਂ ਚੀਜ਼ਾਂ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀਆਂ।",
  "feed.publications_loading": "ਲਿਖਤਾਂ ਲੋਡ ਹੋ ਰਹੀਆਂ ਹਨ…",
  "feed.publications_empty_title": "ਹਾਲੇ ਕੋਈ ਲਿਖਤ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਈ",
  "feed.publications_empty_body":
    "ਜਦੋਂ ਕੋਈ ਮੈਂਬਰ ਆਪਣੇ ਨਾਮ ਹੇਠ ਲੇਖ, ਗੁਰਮਤਿ ਵਿਚਾਰ, ਕਿਤਾਬਾਂ ਜਾਂ ਸੰਗਤੀ ਪ੍ਰੋਜੈਕਟ ਪ੍ਰਕਾਸ਼ਿਤ ਕਰਦਾ ਹੈ, ਉਹ ਇੱਥੇ ਦਿਖਾਈ ਦਿੰਦੇ ਹਨ।",
  "feed.publications_write_first": "ਪਹਿਲੀ ਲਿਖਤ ਲਿਖੋ",
  "feed.publications_filter_empty": "ਇਸ ਸ਼੍ਰੇਣੀ ਵਿੱਚ ਹਾਲੇ ਕੁਝ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਇਆ।",
  "feed.publications_saved_empty": "ਤੁਸੀਂ ਇਸ ਡਿਵਾਈਸ 'ਤੇ ਹਾਲੇ ਕੋਈ ਲਿਖਤ ਨਹੀਂ ਸੰਭਾਲੀ।",
  "feed.publications_error_title": "ਲਿਖਤਾਂ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀਆਂ",
  "feed.article_unavailable":
    "ਇਹ ਲਿਖਤ ਉਪਲਬਧ ਨਹੀਂ ਹੈ। ਸ਼ਾਇਦ ਇਹ ਹਟਾ ਦਿੱਤੀ ਗਈ ਹੈ, ਜਾਂ ਹਾਲੇ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਹੋਈ।",
  "feed.save": "ਸੰਭਾਲੋ",
  "feed.saved": "ਸੰਭਾਲਿਆ",
  "feed.art_loading": "ਕਲਾ-ਕ੍ਰਿਤਾਂ ਲੋਡ ਹੋ ਰਹੀਆਂ ਹਨ…",
  "feed.art_empty_title": "ਹਾਲੇ ਕੋਈ ਕਲਾ-ਕ੍ਰਿਤ ਸਾਂਝੀ ਨਹੀਂ ਕੀਤੀ ਗਈ",
  "feed.art_empty_body":
    "ਜਦੋਂ ਮੈਂਬਰ ਆਪਣੇ ਨਾਮ ਹੇਠ ਚਿੱਤਰ, ਸੁੰਦਰ ਲਿਖਾਈ ਜਾਂ ਤਸਵੀਰਾਂ ਅੱਪਲੋਡ ਕਰਦੇ ਹਨ, ਉਹ ਇੱਥੇ ਦਿਖਾਈ ਦਿੰਦੀਆਂ ਹਨ।",
  "feed.art_error_title": "ਕਲਾ-ਕ੍ਰਿਤਾਂ ਲੋਡ ਨਹੀਂ ਹੋ ਸਕੀਆਂ",
};

/**
 * UI strings flagged for dedicated human Panjabi linguistic review.
 * Editors can override any Visual CMS slot's `textPa` independently.
 */
export const PA_STRINGS_REQUIRING_HUMAN_REVIEW = new Set<TranslationKey>([
  "search.filter_source_primary",
  "search.filter_source_verified",
  "nitnem.tradition_label",
  "dictionary.historical_meaning",
  "a11y.review_note",
  // Community feed state messages: machine-assisted draft, awaiting a Panjabi reviewer.
  "feed.retry",
  "feed.dismiss",
  "feed.show_all",
  "feed.error_body",
  "feed.load_more_error",
  "feed.publications_loading",
  "feed.publications_empty_title",
  "feed.publications_empty_body",
  "feed.publications_write_first",
  "feed.publications_filter_empty",
  "feed.publications_saved_empty",
  "feed.publications_error_title",
  "feed.article_unavailable",
  "feed.save",
  "feed.saved",
  "feed.art_loading",
  "feed.art_empty_title",
  "feed.art_empty_body",
  "feed.art_error_title",
]);
