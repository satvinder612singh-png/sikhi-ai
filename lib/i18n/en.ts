/**
 * Typed English UI dictionary for Learn Sikhi.
 * Scope: interface labels, navigation, search chrome, accessibility controls,
 * and system messages ONLY. Canonical Gurbani and scholarly texts are never
 * translated via UI dictionaries.
 */
export const EN_DICTIONARY = {
  // Navigation
  "nav.home": "Home",
  "nav.home_sub": "Daily Gurbani, Essays & Community",
  "nav.qna": "Q&A",
  "nav.qna_sub": "Ask Scholars & Community",
  "nav.learn": "Learn",
  "nav.learn_sub": "Foundations & Learning Pathways",
  "nav.granths": "Scriptures & Kirtan",
  "nav.granths_sub": "Sri Guru Granth Sahib Ji & Raag Kirtan",
  "nav.nitnem": "Nitnem",
  "nav.dictionary": "Gurbani Dictionary",
  "nav.circles": "Study Circles",
  "nav.matriarchs": "Sikh Women",
  "nav.matriarchs_sub": "Matriarchs & Kaur Heritage",
  "nav.games": "Games",
  "nav.games_sub": "Interactive Quizzes & Study",
  "nav.news": "News & Events",
  "nav.news_sub": "Sikh News & Community Samagams",
  "nav.search": "Search",
  "nav.menu": "Menu",
  "nav.close": "Close",
  "nav.workspace": "Personal Workspace",
  "nav.sign_in": "Sign In",
  "nav.sign_out": "Sign Out",
  "nav.research_studio": "Research Studio",

  // Common actions
  "actions.save": "Save",
  "actions.saved": "Saved",
  "actions.reset_default": "Reset to Default",
  "actions.close": "Close",
  "actions.hide": "Hide",
  "actions.show": "Show",
  "actions.retry": "Try Again",
  "actions.open": "Open",

  // Accessibility & Settings
  "a11y.appearance_selector": "Appearance, language, and accessibility settings",
  "a11y.reading_theme": "Reading Theme",
  "a11y.background_effect": "Background Effect",
  "a11y.reading_text_size": "Reading Text Size",
  "a11y.gurmukhi_size": "Gurmukhi Script Size",
  "a11y.reduced_motion": "Reduced Motion",
  "a11y.reduced_on": "Reduced (On)",
  "a11y.system_default": "System Default",
  "a11y.language_label": "Interface Language",
  "a11y.reset_site_default": "Reset to Site Default",
  "a11y.review_note":
    "Punjabi interface labels marked for community linguistic verification can be updated independently by authorised Visual CMS editors.",

  // Search filters
  "search.placeholder":
    "Search Gurbani, Ang 14, Sikh history, foundations, nitnem, dictionary...",
  "search.all": "All Results",
  "search.gurbani": "Gurbani & Ang",
  "search.foundations": "Foundations",
  "search.history": "History & Personalities",
  "search.granths": "Granths",
  "search.publications": "Publications",
  "search.collections": "Research Collections",
  "search.kirtan": "Raag Kirtan",
  "search.qna": "Q&A",
  "search.pages": "Pages",
  "search.loading": "Searching archives and scripture references...",
  "search.empty": "No matching public records found for this query.",
  "search.filter_source_all": "All Sources",
  "search.filter_source_primary": "Primary Sources Only",
  "search.filter_source_verified": "Scholar Verified",

  // Status & Loading
  "status.loading_banis": "Loading verified Bani from BaniDB archive...",
  "status.load_error": "Could not load external record; showing verified offline archive.",
  "status.saved_guest": "Saved locally on this browser (no sign-in required).",
  "status.saved_workspace": "Synced privately to your Personal Workspace.",

  // Homepage Sanctuary
  "home.welcome_eyebrow": "Welcome to Learn Sikhi · Open Access Learning",
  "home.welcome_heading": "Begin your Sikhi study at your own pace",
  "home.cta_learning_path": "New to Sikhi? Start Learning Path",
  "home.cta_nitnem": "Nitnem",
  "home.cta_gurmukhi": "Gurmukhi Academy",
  "home.cta_dictionary": "Gurbani Dictionary",
  "home.cta_circles": "Study Circles",
  "home.cta_history": "History Timeline",
  "home.cta_exhibitions": "Exhibitions",
  "home.cta_knowledge_graph": "Knowledge Graph",
  "home.cta_digitisation": "Digitisation Studio",
  "home.cta_library": "Digital Library",
  "home.personalise": "Personalise Home",
  "home.continue_study": "Continue Study:",
  "home.today_gurbani": "Today's Gurbani",
  "home.kirtan_day": "Kirtan of the Day",
  "home.sikh_history": "In Sikh History",
  "home.interests_heading": "Recommended For Your Selected Interests",

  // Nitnem Sanctuary
  "nitnem.title": "Nitnem",
  "nitnem.subtitle":
    "The daily Banis for morning, evening and night, with notes on where manuscripts differ. Read at your own pace.",
  "nitnem.morning": "Morning Nitnem",
  "nitnem.evening": "Evening Nitnem",
  "nitnem.night": "Night Nitnem",
  "nitnem.extended": "Extended Daily Baanis",
  "nitnem.custom": "Personal Nitnem",
  "nitnem.tradition_label": "Reading view",
  "nitnem.pad_chhed": "Pad Chhed",
  "nitnem.larivaar": "Larivaar",
  "nitnem.fullscreen": "Focus Fullscreen",
  "nitnem.exit_fullscreen": "Exit Fullscreen (Esc)",
  "nitnem.resume_banner": "Resume Previous Reading",
  "nitnem.transliteration": "Transliteration",
  "nitnem.english": "English Translation",
  "nitnem.punjabi_viakhia": "Punjabi Viakhia",
  "nitnem.word_hint": "Tap any Gurmukhi word in Pad Chhed to explore referenced meanings.",
  "nitnem.reminder_title": "Daily reminder",

  // Gurbani Dictionary
  "dictionary.title": "Referenced Gurbani Dictionary & Vocabulary",
  "dictionary.subtitle":
    "Explore referenced Gurbani vocabulary grounded in Bhai Kahn Singh Nabha's Mahan Kosh and Prof. Sahib Singh's Gurbani grammar.",
  "dictionary.search_placeholder":
    "Search a Gurmukhi word, transliteration, or English concept (e.g. Hukam, ਸਤਿ, ਨਦਰਿ)...",
  "dictionary.save_word": "Save Word to Workspace",
  "dictionary.saved_word": "Saved in Workspace",
  "dictionary.historical_meaning": "Historical & Lexical Meaning (Mahan Kosh Tradition)",
  "dictionary.contextual_meaning": "Contextual Meaning in Gurbani",
  "dictionary.grammar_note": "Grammatical Form",
  "dictionary.occurrences": "Related Gurbani Occurrences",

  // Sangat Study Circles
  "circles.title": "Sangat Study Circles",
  "circles.subtitle":
    "Join or host moderated study circles for Gurbani, Sikh history, Gurmukhi learning, academic research, university societies, and Raag Kirtan.",
  "circles.create": "Create Study Circle",

  // Community feeds (Publications, SikhInterest): loading, empty and error states
  "feed.retry": "Try again",
  "feed.dismiss": "Dismiss",
  "feed.show_all": "Show all",
  "feed.error_body": "This may be a connection problem. Nothing you saved has been lost.",
  "feed.load_more_error": "Older items could not be loaded.",
  "feed.publications_loading": "Loading publications…",
  "feed.publications_empty_title": "No publications yet",
  "feed.publications_empty_body":
    "Essays, Gurmat vichaar, book showcases and community projects appear here once a member publishes them under their own name.",
  "feed.publications_write_first": "Write the first publication",
  "feed.publications_filter_empty": "Nothing has been published in this category yet.",
  "feed.publications_saved_empty": "You have not saved any publications on this device yet.",
  "feed.publications_error_title": "Publications could not be loaded",
  "feed.article_unavailable":
    "That publication is not available. It may have been removed, or it has not been published yet.",
  "feed.save": "Save",
  "feed.saved": "Saved",
  "feed.art_loading": "Loading artworks…",
  "feed.art_empty_title": "No artworks shared yet",
  "feed.art_empty_body":
    "Paintings, calligraphy and photographs appear here when members upload them under their own name.",
  "feed.art_error_title": "Artworks could not be loaded",
} as const;

export type TranslationKey = keyof typeof EN_DICTIONARY;
