export type AppLanguage = "en" | "pa";

export const LANGUAGE_STORAGE_KEY = "learnsikhi_lang_v1";

export interface UiDictionary {
  nav: {
    home: string;
    homeSub: string;
    foundations: string;
    granths: string;
    matriarchs: string;
    games: string;
    news: string;
    inbox: string;
    profile: string;
    signIn: string;
    signOut: string;
    menu: string;
    close: string;
    skipToContent: string;
    search: string;
    sangatRail: string;
  };
  footer: {
    tagline: string;
    description: string;
    exploreHeading: string;
    homeLabel: string;
    copyright: string;
  };
  hero: {
    badge: string;
    title: string;
    description: string;
    viewProfile: string;
    sikhStacksTab: string;
    sangatLoungeTab: string;
    sikhInterestTab: string;
    sikhInterestBadge: string;
    sikhInterestTitle: string;
    uploadArt: string;
    submissionsPaused: string;
  };
  sikhstacks: {
    heading: string;
    subheading: string;
    contributeCta: string;
    closeStudio: string;
    curatedStarterBadge: string;
    signInToPublishTitle: string;
    signInToPublishDesc: string;
    signInToWrite: string;
    dismiss: string;
    backToList: string;
    quickSummary: string;
    fullRead: string;
    minRead: string;
    keyTakeaways: string;
    switchToFullRead: string;
    showPreview: string;
    save: string;
    saved: string;
    reshare: string;
    delete: string;
    readMore: string;
    listenToArticle: string;
    sourceAttribution: string;
    citedReference: string;
    visitExternalLink: string;
    openExternalLink: string;
    openSourceTitle: string;
    openSourceDesc: string;
    contributeGithub: string;
    filterAll: string;
    filterSaved: string;
    translateToPunjabi: string;
    translatingToPunjabi: string;
    translatedBadge: string;
    viewOriginalEnglish: string;
    viewPunjabiTranslation: string;
    translationError: string;
    retryTranslation: string;
  };
  inbox: {
    title: string;
    subtitle: string;
    tabMessages: string;
    tabFriends: string;
    tabRequests: string;
    friendsBadge: string;
    lockedTitle: string;
    lockedDesc: string;
    loadingConversation: string;
    startConversation: string;
    messagesSyncRealtime: string;
    messagePlaceholder: string;
    friendshipRequiredPlaceholder: string;
    noMessagesTitle: string;
    noMessagesDesc: string;
    browseFriendsCta: string;
    youPrefix: string;
    conversationOpened: string;
    connectedFriends: string;
    noFriendsDesc: string;
    messageBtn: string;
    findMembersHeading: string;
    searchPlaceholder: string;
    searchingDirectory: string;
    noProfilesFound: string;
    pending: string;
    accept: string;
    add: string;
    incomingRequests: string;
    noIncomingRequests: string;
    sentRequests: string;
    noOutgoingRequests: string;
    cancel: string;
  };
  profileStudio: {
    eyebrow: string;
    previewMode: string;
    tabIdentity: string;
    tabDashboard: string;
    close: string;
    avatarHeading: string;
    avatarSubheading: string;
    uploadPhoto: string;
    uploadingPhoto: string;
    photoHint: string;
    useHeritageEmblem: string;
    accentBannerLabel: string;
    displayNameLabel: string;
    handleLabel: string;
    roleBadgeLabel: string;
    bioLabel: string;
    bioPlaceholder: string;
    interestsLabel: string;
    customTagPlaceholder: string;
    addTag: string;
    cancel: string;
    saveButton: string;
    savedBanner: string;
    statEssays: string;
    statPins: string;
    statDilPosts: string;
    statSaved: string;
    dashboardHeading: string;
    dashboardEmpty: string;
    publishedLabel: string;
    remove: string;
  };
  categories: Record<string, string>;
  countries: Record<string, string>;
  flyerCategories: Record<string, string>;
}

export const UI_TRANSLATIONS: Record<AppLanguage, UiDictionary> = {
  en: {
    nav: {
      home: "Home",
      homeSub: "SikhStacks & SikhInterest",
      foundations: "Foundations of Sikhi",
      granths: "Granths & Kirtan",
      matriarchs: "Sikh Women",
      games: "Sikhi Games",
      news: "Explore & News",
      inbox: "Inbox",
      profile: "Profile",
      signIn: "Sign in",
      signOut: "Sign out",
      menu: "Menu",
      close: "Close",
      skipToContent: "Skip to main content",
      search: "Search",
      sangatRail: "Sangat",
    },
    footer: {
      tagline: "Knowledge • Scholarship • Community",
      description:
        "A safe space for Sikhs and scholars to share knowledge, sources, books, and work together.",
      exploreHeading: "Explore Learn Sikhi",
      homeLabel: "Home — SikhStacks & SikhInterest",
      copyright:
        "© 2026 Learn Sikhi. Built for lifelong learning and Sangat collaboration.",
    },
    hero: {
      badge: "LEARN SIKHI • EDITORIAL & VISUAL COMMONS",
      title: "SikhStacks & SikhInterest",
      description:
        "A safe space for Sikhs and scholars to share knowledge, sources, books, and work together.",
      viewProfile: "View Profile →",
      sikhStacksTab: "SikhStacks",
      sangatLoungeTab: "Sangat Lounge",
      sikhInterestTab: "SikhInterest",
      sikhInterestBadge: "SikhInterest • Visual Heritage Gallery",
      sikhInterestTitle: "Paintings, Gurmukhi Calligraphy & Visual Graphics",
      uploadArt: "+ Upload Art",
      submissionsPaused: "Community Submissions Paused",
    },
    sikhstacks: {
      heading: "SikhStacks Community Publishing",
      subheading:
        "Open to all learners, scholars, authors, and builders—share essays, research, books, Sikh businesses, or open-source resources.",
      contributeCta: "+ Contribute / Write on SikhStacks",
      closeStudio: "Close Studio",
      curatedStarterBadge: "Curated Starter Library",
      signInToPublishTitle: "Sign in to publish on SikhStacks",
      signInToPublishDesc:
        "Anyone can contribute essays, book notes, Sikh businesses, or open-source links. Sign in once and we'll open the writer studio right away.",
      signInToWrite: "Sign In to Write",
      dismiss: "Dismiss",
      backToList: "Back to SikhStacks",
      quickSummary: "Quick Summary",
      fullRead: "Full Read",
      minRead: "min read",
      keyTakeaways: "Key Takeaways",
      switchToFullRead: "Switch to Full Read →",
      showPreview: "Show Preview",
      save: "Save",
      saved: "Saved",
      reshare: "Reshare",
      delete: "Delete",
      readMore: "Read →",
      listenToArticle: "Listen to Article",
      sourceAttribution: "Source & Attribution",
      citedReference: "Cited Reference:",
      visitExternalLink: "Visit External Link",
      openExternalLink: "Open External Link",
      openSourceTitle: "Open-Source Community Platform",
      openSourceDesc:
        "— Built in the open for Sikhs, scholars, writers, and developers to share knowledge together.",
      contributeGithub: "Contribute on GitHub",
      filterAll: "All",
      filterSaved: "Saved",
      translateToPunjabi: "Translate to ਪੰਜਾਬੀ",
      translatingToPunjabi: "Translating to ਪੰਜਾਬੀ…",
      translatedBadge: "ਪੰਜਾਬੀ ਵਿੱਚ ਅਨੁਵਾਦਿਤ",
      viewOriginalEnglish: "View Original English",
      viewPunjabiTranslation: "View ਪੰਜਾਬੀ Translation",
      translationError: "Could not translate right now.",
      retryTranslation: "Retry",
    },
    inbox: {
      title: "Sangat Inbox",
      subtitle: "Friends-only real-time direct messages",
      tabMessages: "Messages",
      tabFriends: "Friends",
      tabRequests: "Requests",
      friendsBadge: "Friends",
      lockedTitle: "Direct Messages Locked",
      lockedDesc:
        "Both members must be accepted Sangat friends before exchanging messages.",
      loadingConversation: "Loading conversation…",
      startConversation: "Start your conversation with",
      messagesSyncRealtime: "Messages sync in real time.",
      messagePlaceholder: "Message",
      friendshipRequiredPlaceholder: "Friendship required to send messages",
      noMessagesTitle: "No direct messages yet",
      noMessagesDesc:
        "Connect with Sangat members first. Once a friend request is accepted, you can message in real time.",
      browseFriendsCta: "Browse Friends & Sangat",
      youPrefix: "You: ",
      conversationOpened: "Conversation opened — say hello!",
      connectedFriends: "Connected Friends",
      noFriendsDesc:
        "No connected friends yet. Click any author's name across LearnSikhi or search Sangat members below to connect!",
      messageBtn: "Message",
      findMembersHeading: "Find Sangat Members",
      searchPlaceholder: "Search by name, @handle, or role…",
      searchingDirectory: "Searching Sangat directory…",
      noProfilesFound: "No matching Sangat profiles found yet.",
      pending: "Pending",
      accept: "Accept",
      add: "Add",
      incomingRequests: "Incoming Requests",
      noIncomingRequests: "No incoming friend requests right now.",
      sentRequests: "Sent Requests",
      noOutgoingRequests: "No outgoing pending requests.",
      cancel: "Cancel",
    },
    profileStudio: {
      eyebrow: "SIKHINTEREST & VICHAAR • PROFILE STUDIO",
      previewMode: "• Preview Mode",
      tabIdentity: "੧ · Avatar & Identity Studio",
      tabDashboard: "੨ · My Blogs, Pins & Saved",
      close: "✕ Close",
      avatarHeading:
        "1. Choose Your Regal Sikh Heritage Emblem or Upload Custom Photo",
      avatarSubheading:
        "Pick from 8 curated Panthic heritage medallions or upload your own portrait/artwork.",
      uploadPhoto: "📷 Upload Profile Photo",
      uploadingPhoto: "Uploading Photo…",
      photoHint: "JPG, PNG or WebP (max 2MB)",
      useHeritageEmblem: "Use Heritage Emblem Instead",
      accentBannerLabel: "Profile Card Accent Banner",
      displayNameLabel: "Display Name *",
      handleLabel: "@handle *",
      roleBadgeLabel: "Role / Title Badge",
      bioLabel: "Researcher & Sangat Bio",
      bioPlaceholder:
        "Share your research interests, favorite Banis, or artistic focus...",
      interestsLabel: "Personal Research & Sangati Interests",
      customTagPlaceholder: "Add custom interest tag...",
      addTag: "+ Add Tag",
      cancel: "Cancel",
      saveButton: "Save Profile Studio →",
      savedBanner:
        "Profile Studio saved and synced across SikhInterest & Vichaar!",
      statEssays: "Published Essays",
      statPins: "SikhInterest Pins",
      statDilPosts: "Dil Di Baat Posts",
      statSaved: "Saved Collection",
      dashboardHeading:
        "Your Published Essays, Pins & Dil Di Baat Reflections",
      dashboardEmpty:
        "You haven't published any custom blogs, pins, or reflections yet. Use the buttons on /sangat to share your first contribution!",
      publishedLabel: "Published",
      remove: "Remove",
    },
    categories: {
      All: "All",
      Saved: "Saved",
      "Research & Essay": "Research & Essay",
      "Philosophy & Vichaar": "Philosophy & Vichaar",
      "Book Showcase": "Book Showcase",
      "Sikh Business / Community": "Sikh Business / Community",
    },
    countries: {
      All: "All",
      UK: "UK",
      Canada: "Canada",
      India: "India",
      USA: "USA",
      Australia: "Australia",
      Europe: "Europe",
    },
    flyerCategories: {
      All: "All",
      "Kirtan Samagam": "Kirtan Samagam",
      Rainsabai: "Rainsabai",
      "Youth Camp": "Youth Camp",
      "Nagar Kirtan": "Nagar Kirtan",
      Katha: "Katha",
      Seva: "Seva",
    },
  },
  pa: {
    nav: {
      home: "ਮੁੱਖ ਪੰਨਾ",
      homeSub: "ਸਿੱਖਸਟੈਕਸ ਅਤੇ ਸਿੱਖਇੰਟਰੈਸਟ",
      foundations: "ਸਿੱਖੀ ਦੀ ਨੀਂਹ",
      granths: "ਗ੍ਰੰਥ ਅਤੇ ਕੀਰਤਨ",
      matriarchs: "ਸਿੱਖ ਬੀਬੀਆਂ",
      games: "ਸਿੱਖੀ ਖੇਡਾਂ",
      news: "ਖੋਜ ਅਤੇ ਖ਼ਬਰਾਂ",
      inbox: "ਇਨਬਾਕਸ",
      profile: "ਪ੍ਰੋਫਾਈਲ",
      signIn: "ਸਾਈਨ ਇਨ",
      signOut: "ਸਾਈਨ ਆਊਟ",
      menu: "ਮੇਨੂ",
      close: "ਬੰਦ ਕਰੋ",
      skipToContent: "ਮੁੱਖ ਸਮੱਗਰੀ 'ਤੇ ਜਾਓ",
      search: "ਖੋਜ",
      sangatRail: "ਸੰਗਤ",
    },
    footer: {
      tagline: "ਗਿਆਨ • ਵਿਦਵਤਾ • ਸੰਗਤ",
      description:
        "ਸਿੱਖਾਂ ਅਤੇ ਵਿਦਵਾਨਾਂ ਲਈ ਗਿਆਨ, ਸਰੋਤ, ਕਿਤਾਬਾਂ ਸਾਂਝੀਆਂ ਕਰਨ ਅਤੇ ਮਿਲ ਕੇ ਕੰਮ ਕਰਨ ਲਈ ਇੱਕ ਸੁਰੱਖਿਅਤ ਮੰਚ।",
      exploreHeading: "ਲਰਨ ਸਿੱਖੀ ਦੀ ਖੋਜ ਕਰੋ",
      homeLabel: "ਮੁੱਖ ਪੰਨਾ — ਸਿੱਖਸਟੈਕਸ ਅਤੇ ਸਿੱਖਇੰਟਰੈਸਟ",
      copyright:
        "© 2026 ਲਰਨ ਸਿੱਖੀ। ਜੀਵਨ-ਭਰ ਸਿੱਖਣ ਅਤੇ ਸੰਗਤ ਸਹਿਯੋਗ ਲਈ ਬਣਾਇਆ ਗਿਆ।",
    },
    hero: {
      badge: "ਲਰਨ ਸਿੱਖੀ • ਸੰਪਾਦਕੀ ਅਤੇ ਦ੍ਰਿਸ਼ ਸਾਂਝ",
      title: "ਸਿੱਖਸਟੈਕਸ ਅਤੇ ਸਿੱਖਇੰਟਰੈਸਟ",
      description:
        "ਸਿੱਖਾਂ ਅਤੇ ਵਿਦਵਾਨਾਂ ਲਈ ਗਿਆਨ, ਸਰੋਤ, ਕਿਤਾਬਾਂ ਸਾਂਝੀਆਂ ਕਰਨ ਅਤੇ ਮਿਲ ਕੇ ਕੰਮ ਕਰਨ ਲਈ ਇੱਕ ਸੁਰੱਖਿਅਤ ਮੰਚ।",
      viewProfile: "ਪ੍ਰੋਫਾਈਲ ਵੇਖੋ →",
      sikhStacksTab: "ਸਿੱਖਸਟੈਕਸ",
      sangatLoungeTab: "ਸੰਗਤ ਲੌਂਜ",
      sikhInterestTab: "ਸਿੱਖਇੰਟਰੈਸਟ",
      sikhInterestBadge: "ਸਿੱਖਇੰਟਰੈਸਟ • ਵਿਰਾਸਤੀ ਦ੍ਰਿਸ਼ ਗੈਲਰੀ",
      sikhInterestTitle: "ਚਿੱਤਰਕਲਾ, ਗੁਰਮੁਖੀ ਲਿਖਾਈ ਅਤੇ ਵਿਰਾਸਤੀ ਕਲਾ",
      uploadArt: "+ ਕਲਾ ਅਪਲੋਡ ਕਰੋ",
      submissionsPaused: "ਕਮਿਊਨਿਟੀ ਪੋਸਟਾਂ ਅਸਥਾਈ ਤੌਰ 'ਤੇ ਬੰਦ ਹਨ",
    },
    sikhstacks: {
      heading: "ਸਿੱਖਸਟੈਕਸ ਕਮਿਊਨਿਟੀ ਪ੍ਰਕਾਸ਼ਨ",
      subheading:
        "ਸਾਰੇ ਸਿੱਖਿਆਰਥੀਆਂ, ਵਿਦਵਾਨਾਂ, ਲੇਖਕਾਂ ਅਤੇ ਸਿਰਜਣਹਾਰਾਂ ਲਈ ਖੁੱਲ੍ਹਾ ਮੰਚ — ਲੇਖ, ਖੋਜ, ਕਿਤਾਬਾਂ, ਸਿੱਖ ਕਾਰੋਬਾਰ ਜਾਂ ਓਪਨ-ਸੋਰਸ ਸਰੋਤ ਸਾਂਝੇ ਕਰੋ।",
      contributeCta: "+ ਸਿੱਖਸਟੈਕਸ 'ਤੇ ਲਿਖੋ / ਯੋਗਦਾਨ ਪਾਓ",
      closeStudio: "ਸਟੂਡੀਓ ਬੰਦ ਕਰੋ",
      curatedStarterBadge: "ਚੁਣੀ ਹੋਈ ਸ਼ੁਰੂਆਤੀ ਲਾਇਬ੍ਰੇਰੀ",
      signInToPublishTitle: "ਸਿੱਖਸਟੈਕਸ 'ਤੇ ਪ੍ਰਕਾਸ਼ਿਤ ਕਰਨ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ",
      signInToPublishDesc:
        "ਕੋਈ ਵੀ ਲੇਖ, ਕਿਤਾਬ ਨੋਟਸ, ਸਿੱਖ ਕਾਰੋਬਾਰ ਜਾਂ ਓਪਨ-ਸੋਰਸ ਲਿੰਕ ਸਾਂਝੇ ਕਰ ਸਕਦਾ ਹੈ। ਇੱਕ ਵਾਰ ਸਾਈਨ ਇਨ ਕਰੋ ਅਤੇ ਲੇਖਕ ਸਟੂਡੀਓ ਤੁਰੰਤ ਖੁੱਲ੍ਹ ਜਾਵੇਗਾ।",
      signInToWrite: "ਲਿਖਣ ਲਈ ਸਾਈਨ ਇਨ ਕਰੋ",
      dismiss: "ਬੰਦ ਕਰੋ",
      backToList: "ਸਿੱਖਸਟੈਕਸ 'ਤੇ ਵਾਪਸ ਜਾਓ",
      quickSummary: "ਸੰਖੇਪ ਸਾਰ",
      fullRead: "ਪੂਰਾ ਲੇਖ",
      minRead: "ਮਿੰਟ ਪੜ੍ਹਨ ਲਈ",
      keyTakeaways: "ਮੁੱਖ ਨੁਕਤੇ",
      switchToFullRead: "ਪੂਰਾ ਲੇਖ ਪੜ੍ਹੋ →",
      showPreview: "ਝਲਕ ਵੇਖੋ",
      save: "ਸੰਭਾਲੋ",
      saved: "ਸੰਭਾਲਿਆ ਗਿਆ",
      reshare: "ਮੁੜ-ਸਾਂਝਾ ਕਰੋ",
      delete: "ਹਟਾਓ",
      readMore: "ਪੜ੍ਹੋ →",
      listenToArticle: "ਲੇਖ ਸੁਣੋ",
      sourceAttribution: "ਸਰੋਤ ਅਤੇ ਹਵਾਲਾ",
      citedReference: "ਹਵਾਲਾ ਸਰੋਤ:",
      visitExternalLink: "ਬਾਹਰੀ ਲਿੰਕ ਖੋਲ੍ਹੋ",
      openExternalLink: "ਬਾਹਰੀ ਲਿੰਕ ਖੋਲ੍ਹੋ",
      openSourceTitle: "ਓਪਨ-ਸੋਰਸ ਕਮਿਊਨਿਟੀ ਪਲੇਟਫਾਰਮ",
      openSourceDesc:
        "— ਸਿੱਖਾਂ, ਵਿਦਵਾਨਾਂ, ਲੇਖਕਾਂ ਅਤੇ ਡਿਵੈਲਪਰਾਂ ਲਈ ਗਿਆਨ ਸਾਂਝਾ ਕਰਨ ਵਾਸਤੇ ਖੁੱਲ੍ਹੇ ਤੌਰ 'ਤੇ ਬਣਾਇਆ ਗਿਆ।",
      contributeGithub: "GitHub 'ਤੇ ਯੋਗਦਾਨ ਪਾਓ",
      filterAll: "ਸਭ",
      filterSaved: "ਸੰਭਾਲੇ ਹੋਏ",
      translateToPunjabi: "ਪੰਜਾਬੀ ਵਿੱਚ ਅਨੁਵਾਦ ਕਰੋ",
      translatingToPunjabi: "ਪੰਜਾਬੀ ਵਿੱਚ ਅਨੁਵਾਦ ਹੋ ਰਿਹਾ ਹੈ…",
      translatedBadge: "ਪੰਜਾਬੀ ਵਿੱਚ ਅਨੁਵਾਦਿਤ",
      viewOriginalEnglish: "ਮੂਲ ਅੰਗਰੇਜ਼ੀ ਵੇਖੋ",
      viewPunjabiTranslation: "ਪੰਜਾਬੀ ਅਨੁਵਾਦ ਵੇਖੋ",
      translationError: "ਇਸ ਸਮੇਂ ਅਨੁਵਾਦ ਨਹੀਂ ਹੋ ਸਕਿਆ।",
      retryTranslation: "ਮੁੜ ਕੋਸ਼ਿਸ਼ ਕਰੋ",
    },
    inbox: {
      title: "ਸੰਗਤ ਇਨਬਾਕਸ",
      subtitle: "ਮਿੱਤਰਾਂ ਵਿਚਕਾਰ ਤੁਰੰਤ ਨਿੱਜੀ ਸੁਨੇਹੇ",
      tabMessages: "ਸੁਨੇਹੇ",
      tabFriends: "ਮਿੱਤਰ",
      tabRequests: "ਬੇਨਤੀਆਂ",
      friendsBadge: "ਮਿੱਤਰ",
      lockedTitle: "ਸਿੱਧੇ ਸੁਨੇਹੇ ਬੰਦ ਹਨ",
      lockedDesc:
        "ਸੁਨੇਹੇ ਭੇਜਣ ਤੋਂ ਪਹਿਲਾਂ ਦੋਵਾਂ ਮੈਂਬਰਾਂ ਦਾ ਸੰਗਤ ਮਿੱਤਰ ਹੋਣਾ ਜ਼ਰੂਰੀ ਹੈ।",
      loadingConversation: "ਗੱਲਬਾਤ ਲੋਡ ਹੋ ਰਹੀ ਹੈ…",
      startConversation: "ਆਪਣੀ ਗੱਲਬਾਤ ਸ਼ੁਰੂ ਕਰੋ:",
      messagesSyncRealtime: "ਸੁਨੇਹੇ ਤੁਰੰਤ ਸਿੰਕ ਹੁੰਦੇ ਹਨ।",
      messagePlaceholder: "ਸੁਨੇਹਾ ਲਿਖੋ",
      friendshipRequiredPlaceholder: "ਸੁਨੇਹਾ ਭੇਜਣ ਲਈ ਮਿੱਤਰਤਾ ਜ਼ਰੂਰੀ ਹੈ",
      noMessagesTitle: "ਅਜੇ ਕੋਈ ਸਿੱਧਾ ਸੁਨੇਹਾ ਨਹੀਂ",
      noMessagesDesc:
        "ਪਹਿਲਾਂ ਸੰਗਤ ਮੈਂਬਰਾਂ ਨਾਲ ਜੁੜੋ। ਮਿੱਤਰਤਾ ਬੇਨਤੀ ਸਵੀਕਾਰ ਹੋਣ ਤੋਂ ਬਾਅਦ ਤੁਸੀਂ ਤੁਰੰਤ ਗੱਲਬਾਤ ਕਰ ਸਕਦੇ ਹੋ।",
      browseFriendsCta: "ਮਿੱਤਰ ਅਤੇ ਸੰਗਤ ਵੇਖੋ",
      youPrefix: "ਤੁਸੀਂ: ",
      conversationOpened: "ਗੱਲਬਾਤ ਸ਼ੁਰੂ ਹੋ ਗਈ — ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ ਆਖੋ!",
      connectedFriends: "ਜੁੜੇ ਹੋਏ ਮਿੱਤਰ",
      noFriendsDesc:
        "ਅਜੇ ਕੋਈ ਜੁੜਿਆ ਹੋਇਆ ਮਿੱਤਰ ਨਹੀਂ। ਜੁੜਨ ਲਈ ਲਰਨ ਸਿੱਖੀ 'ਤੇ ਕਿਸੇ ਵੀ ਲੇਖਕ ਦੇ ਨਾਮ 'ਤੇ ਕਲਿੱਕ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਸੰਗਤ ਮੈਂਬਰ ਖੋਜੋ।",
      messageBtn: "ਸੁਨੇਹਾ",
      findMembersHeading: "ਸੰਗਤ ਮੈਂਬਰ ਲੱਭੋ",
      searchPlaceholder: "ਨਾਮ, @ਹੈਂਡਲ, ਜਾਂ ਭੂਮਿਕਾ ਨਾਲ ਖੋਜੋ…",
      searchingDirectory: "ਸੰਗਤ ਸੂਚੀ ਖੋਜੀ ਜਾ ਰਹੀ ਹੈ…",
      noProfilesFound: "ਅਜੇ ਕੋਈ ਮੇਲ ਖਾਂਦਾ ਸੰਗਤ ਪ੍ਰੋਫਾਈਲ ਨਹੀਂ ਮਿਲਿਆ।",
      pending: "ਬਕਾਇਆ",
      accept: "ਸਵੀਕਾਰ ਕਰੋ",
      add: "ਜੋੜੋ",
      incomingRequests: "ਆਈਆਂ ਬੇਨਤੀਆਂ",
      noIncomingRequests: "ਇਸ ਸਮੇਂ ਕੋਈ ਨਵੀਂ ਮਿੱਤਰਤਾ ਬੇਨਤੀ ਨਹੀਂ ਹੈ।",
      sentRequests: "ਭੇਜੀਆਂ ਬੇਨਤੀਆਂ",
      noOutgoingRequests: "ਕੋਈ ਬਕਾਇਆ ਭੇਜੀ ਬੇਨਤੀ ਨਹੀਂ ਹੈ।",
      cancel: "ਰੱਦ ਕਰੋ",
    },
    profileStudio: {
      eyebrow: "ਸਿੱਖਇੰਟਰੈਸਟ ਅਤੇ ਵਿਚਾਰ • ਪ੍ਰੋਫਾਈਲ ਸਟੂਡੀਓ",
      previewMode: "• ਝਲਕ ਮੋਡ",
      tabIdentity: "੧ · ਅਵਤਾਰ ਅਤੇ ਪਛਾਣ ਸਟੂਡੀਓ",
      tabDashboard: "੨ · ਮੇਰੇ ਲੇਖ, ਪਿੰਨ ਅਤੇ ਸੰਭਾਲੇ",
      close: "✕ ਬੰਦ ਕਰੋ",
      avatarHeading:
        "੧. ਆਪਣਾ ਸਿੱਖ ਵਿਰਾਸਤੀ ਚਿੰਨ੍ਹ ਚੁਣੋ ਜਾਂ ਨਿੱਜੀ ਫੋਟੋ ਅਪਲੋਡ ਕਰੋ",
      avatarSubheading:
        "੮ ਚੁਣੇ ਹੋਏ ਪੰਥਕ ਵਿਰਾਸਤੀ ਚਿੰਨ੍ਹਾਂ ਵਿੱਚੋਂ ਚੁਣੋ ਜਾਂ ਆਪਣੀ ਫੋਟੋ/ਕਲਾ ਅਪਲੋਡ ਕਰੋ।",
      uploadPhoto: "📷 ਪ੍ਰੋਫਾਈਲ ਫੋਟੋ ਅਪਲੋਡ ਕਰੋ",
      uploadingPhoto: "ਫੋਟੋ ਅਪਲੋਡ ਹੋ ਰਹੀ ਹੈ…",
      photoHint: "JPG, PNG ਜਾਂ WebP (ਵੱਧ ਤੋਂ ਵੱਧ 2MB)",
      useHeritageEmblem: "ਵਿਰਾਸਤੀ ਚਿੰਨ੍ਹ ਵਰਤੋ",
      accentBannerLabel: "ਪ੍ਰੋਫਾਈਲ ਕਾਰਡ ਰੰਗ ਪੱਟੀ",
      displayNameLabel: "ਦਿਖਾਉਣ ਵਾਲਾ ਨਾਮ *",
      handleLabel: "@ਹੈਂਡਲ *",
      roleBadgeLabel: "ਭੂਮਿਕਾ / ਉਪਾਧੀ",
      bioLabel: "ਖੋਜਕਾਰ ਅਤੇ ਸੰਗਤ ਜਾਣ-ਪਛਾਣ",
      bioPlaceholder:
        "ਆਪਣੀਆਂ ਖੋਜ ਰੁਚੀਆਂ, ਪਸੰਦੀਦਾ ਬਾਣੀਆਂ ਜਾਂ ਕਲਾ ਬਾਰੇ ਸਾਂਝਾ ਕਰੋ...",
      interestsLabel: "ਨਿੱਜੀ ਖੋਜ ਅਤੇ ਸੰਗਤੀ ਰੁਚੀਆਂ",
      customTagPlaceholder: "ਨਵਾਂ ਰੁਚੀ ਟੈਗ ਜੋੜੋ...",
      addTag: "+ ਟੈਗ ਜੋੜੋ",
      cancel: "ਰੱਦ ਕਰੋ",
      saveButton: "ਪ੍ਰੋਫਾਈਲ ਸਟੂਡੀਓ ਸੰਭਾਲੋ →",
      savedBanner:
        "ਪ੍ਰੋਫਾਈਲ ਸਟੂਡੀਓ ਸੰਭਾਲਿਆ ਗਿਆ ਅਤੇ ਸਿੱਖਇੰਟਰੈਸਟ ਤੇ ਵਿਚਾਰ 'ਤੇ ਸਿੰਕ ਹੋ ਗਿਆ!",
      statEssays: "ਪ੍ਰਕਾਸ਼ਿਤ ਲੇਖ",
      statPins: "ਸਿੱਖਇੰਟਰੈਸਟ ਪਿੰਨ",
      statDilPosts: "ਦਿਲ ਦੀ ਬਾਤ ਪੋਸਟਾਂ",
      statSaved: "ਸੰਭਾਲਿਆ ਸੰਗ੍ਰਹਿ",
      dashboardHeading: "ਤੁਹਾਡੇ ਪ੍ਰਕਾਸ਼ਿਤ ਲੇਖ, ਪਿੰਨ ਅਤੇ ਦਿਲ ਦੀ ਬਾਤ ਵਿਚਾਰ",
      dashboardEmpty:
        "ਤੁਸੀਂ ਅਜੇ ਕੋਈ ਲੇਖ, ਪਿੰਨ ਜਾਂ ਵਿਚਾਰ ਪ੍ਰਕਾਸ਼ਿਤ ਨਹੀਂ ਕੀਤਾ। ਆਪਣਾ ਪਹਿਲਾ ਯੋਗਦਾਨ ਸਾਂਝਾ ਕਰਨ ਲਈ /sangat 'ਤੇ ਬਟਨਾਂ ਦੀ ਵਰਤੋਂ ਕਰੋ।",
      publishedLabel: "ਪ੍ਰਕਾਸ਼ਿਤ",
      remove: "ਹਟਾਓ",
    },
    categories: {
      All: "ਸਭ",
      Saved: "ਸੰਭਾਲੇ ਹੋਏ",
      "Research & Essay": "ਖੋਜ ਅਤੇ ਲੇਖ",
      "Philosophy & Vichaar": "ਫਲਸਫ਼ਾ ਅਤੇ ਵਿਚਾਰ",
      "Book Showcase": "ਕਿਤਾਬ ਜਾਣ-ਪਛਾਣ",
      "Sikh Business / Community": "ਸਿੱਖ ਕਾਰੋਬਾਰ / ਭਾਈਚਾਰਾ",
    },
    countries: {
      All: "ਸਭ",
      UK: "ਯੂ.ਕੇ.",
      Canada: "ਕੈਨੇਡਾ",
      India: "ਭਾਰਤ",
      USA: "ਅਮਰੀਕਾ",
      Australia: "ਆਸਟ੍ਰੇਲੀਆ",
      Europe: "ਯੂਰਪ",
    },
    flyerCategories: {
      All: "ਸਭ",
      "Kirtan Samagam": "ਕੀਰਤਨ ਸਮਾਗਮ",
      Rainsabai: "ਰੈਣ ਸਬਾਈ",
      "Youth Camp": "ਯੂਥ ਕੈਂਪ",
      "Nagar Kirtan": "ਨਗਰ ਕੀਰਤਨ",
      Katha: "ਕਥਾ",
      Seva: "ਸੇਵਾ",
    },
  },
};

export function translateCategory(lang: AppLanguage, value: string): string {
  return UI_TRANSLATIONS[lang].categories[value] ?? value;
}

export function translateCountry(lang: AppLanguage, value: string): string {
  return UI_TRANSLATIONS[lang].countries[value] ?? value;
}

export function translateFlyerCategory(lang: AppLanguage, value: string): string {
  return UI_TRANSLATIONS[lang].flyerCategories[value] ?? value;
}
