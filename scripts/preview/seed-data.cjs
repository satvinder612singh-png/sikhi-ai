/* SYNTHETIC preview content. Nothing here is scripture, a quotation, a translation or a
 * historical claim: it is app-tour material clearly labelled SAMPLE, so you can try every
 * feature without any real data. Real Gurbani in the reader comes live from BaniDB. */
const PASSWORD = "PreviewPass!2026";
const accounts = [
  { uid: "preview-founder", role: "founder", email: "founder@preview.example.test", name: "Preview Founder" },
  { uid: "preview-editor", role: "page_editor", email: "editor@preview.example.test", name: "Preview Page Editor" },
  { uid: "preview-scholar", role: "scholar", email: "scholar@preview.example.test", name: "Preview Scholar" },
  { uid: "preview-member", role: "member", email: "member@preview.example.test", name: "Preview Member" },
];
const sampleMembers = ["Sample Seeker", "Sample Student", "Sample Volunteer", "Sample Reader", "Sample Musician", "Sample Teacher"]
  .map((name, i) => ({ uid: `sample-member-${i + 1}`, role: "member", email: `sample${i + 1}@preview.example.test`, name }));

const src = [{ title: "Synthetic preview data", url: "https://example.org/synthetic-preview", accessed: "2026-12-11", supports: "SAMPLE content for local preview only." }];
const base = { category: "Preview tour", language: "en", difficulty: "beginner", sources: src };
const quiz = (n, question, options, correctIndex, explanation) => ({ ...base, id: `sample-quiz-${n}`, kind: "quiz", question, options, correctIndex, explanation });
const card = (n, front, back) => ({ ...base, id: `sample-card-${n}`, kind: "flashcard", front, back });
const lesson = (n, title, body) => ({ ...base, id: `sample-lesson-${n}`, kind: "lesson", title, body });

const items = [
  lesson(1, "SAMPLE lesson: finding your way around", "This is sample text for the preview. Use the navigation bar to open Explore, Learn, Granths and Nitnem. Lessons in this academy are synthetic: they show how a lesson looks, with headings, paragraphs and progress tracking."),
  lesson(2, "SAMPLE lesson: what Founder modes do", "Content mode edits words. Design mode changes colours, fonts and spacing. Management mode changes navigation and pages. This lesson is placeholder text."),
  lesson(3, "SAMPLE lesson: drafts and publishing", "Changes are saved as a draft first. Publishing makes them public. Rollback restores an earlier published version. Placeholder text for the preview."),
  lesson(4, "SAMPLE lesson: the recycle bin", "Deleting a page moves it to the recycle bin. You can restore it, or delete it forever after typing a confirmation. Placeholder text for the preview."),
  quiz(1, "SAMPLE: Which Founder mode changes colours and fonts?", ["Content", "Design", "Management"], 1, "Design mode controls colours, fonts and spacing (sample explanation)."),
  quiz(2, "SAMPLE: What happens when you delete a page?", ["It is gone forever", "It moves to the recycle bin", "It is emailed to you"], 1, "Deleted pages go to the recycle bin first (sample explanation)."),
  quiz(3, "SAMPLE: What makes a change public?", ["Saving a draft", "Publishing", "Changing theme"], 1, "Only publishing makes changes public (sample explanation)."),
  quiz(4, "SAMPLE: Which theme is a light theme?", ["Obsidian", "Ivory", "Indigo"], 1, "Ivory is one of the four light themes (sample explanation)."),
  quiz(5, "SAMPLE: Where can you change reading size in the Granth reader?", ["Reading comfort", "Footer", "Login page"], 0, "The Reading comfort control holds size, surface and focus mode (sample explanation)."),
  quiz(6, "SAMPLE: Which role can edit pages but not publish site-wide design?", ["Page editor", "Visitor", "Founder"], 0, "Page editors have limited rights (sample explanation)."),
  card(1, "SAMPLE: Content mode", "Edit words and text on a page."),
  card(2, "SAMPLE: Design mode", "Change colours, fonts, spacing and backgrounds."),
  card(3, "SAMPLE: Management mode", "Change navigation, pages and permissions."),
  card(4, "SAMPLE: Draft", "A saved change that is not public yet."),
  card(5, "SAMPLE: Rollback", "Restore an earlier published version."),
  card(6, "SAMPLE: Reading comfort", "Text size, reading surface and distraction-free mode in the reader."),
];
const pathways = [
  { id: "sample-path-tour", title: "SAMPLE pathway: tour of the site", description: "A short synthetic pathway of lessons, quizzes and flashcards.", language: "en", difficulty: "beginner", steps: ["sample-lesson-1", "sample-quiz-1", "sample-card-1", "sample-quiz-4", "sample-card-2"] },
  { id: "sample-path-founder", title: "SAMPLE pathway: Founder tools", description: "Synthetic practice for drafts, publishing and the recycle bin.", language: "en", difficulty: "intermediate", steps: ["sample-lesson-2", "sample-lesson-3", "sample-lesson-4", "sample-quiz-2", "sample-quiz-3", "sample-card-4", "sample-card-5"] },
];

const P = (id, text) => ({ id, type: "paragraph", text });
const H = (id, text, level = 2) => ({ id, type: "heading", level, text });
const IMG = (id, name, alt, caption) => ({ id, type: "image", imageUrl: "/preview-art/" + name, alt, text: caption });
const cardOf = (title, text, href, name) => ({ title, text, href, imageUrl: "/preview-art/" + name });
const pages = [
  { slug: "sample-welcome", title: "Sample welcome page", template: "landing", blocks: [
    H("h", "A calm place to learn"), P("p", "This sample page is built from simple blocks: headings, text, images, cards, buttons, notes and lists. Open it in editing mode and change anything, or add a new section from the menu that appears under each section."),
    IMG("i", "sunrise.svg", "Abstract sunrise over layered hills", "Sample artwork: original illustration for this preview."),
    { id: "c", type: "cards", cards: [
      cardOf("Learn", "Try the sample lessons, quizzes and flashcards.", "/learn", "book.svg"),
      cardOf("Explore", "Browse every section of the site in one place.", "/explore", "river.svg"),
      cardOf("Sangat", "See how the community area looks with sample members.", "/sangat", "circle.svg") ] },
    { id: "n", type: "callout", tone: "calm", text: "SAMPLE note: everything on this page is placeholder content for the local preview." },
    { id: "b", type: "button", text: "Start learning", href: "/learn" } ] },
  { slug: "sample-article", title: "Sample article", template: "article", blocks: [
    H("t", "A sample article layout"), { id: "l", type: "callout", tone: "calm", text: "SAMPLE summary: a short introduction sits here so readers know what to expect." },
    IMG("i", "lamp.svg", "Abstract lamp glowing in a quiet room", "Sample artwork."),
    P("b", "SAMPLE body text. This is placeholder writing to show how a longer article reads: comfortable line length, generous spacing and clear headings. Replace it with your own words."),
    H("h2", "A second heading", 3), P("b2", "SAMPLE second paragraph. Articles can mix text, images, lists and notes."),
    { id: "s", type: "list", items: ["Synthetic preview data (no real source)"] } ] },
  { slug: "sample-faq", title: "Sample FAQ", template: "faq", blocks: [
    H("h", "Frequently asked questions"), H("q1", "SAMPLE question one?", 3), P("a1", "SAMPLE answer one."), H("q2", "SAMPLE question two?", 3), P("a2", "SAMPLE answer two."),
    H("q3", "SAMPLE question three?", 3), P("a3", "SAMPLE answer three.") ] },
  { slug: "sample-gallery", title: "Sample gallery", template: "gallery", blocks: [
    H("h", "Sample gallery"), P("p", "Original abstract artwork, free to reuse (CC0)."),
    { id: "c", type: "cards", cards: [
      cardOf("Sunrise", "Layered hills at first light.", "", "sunrise.svg"), cardOf("Open book", "A book with a soft glow.", "", "book.svg"), cardOf("Lamp", "A lamp in a quiet room.", "", "lamp.svg"),
      cardOf("Pattern", "Gold geometry on indigo.", "", "lattice.svg"), cardOf("Circle", "Friends sitting together.", "", "circle.svg"), cardOf("Valley", "A river valley at dawn.", "", "river.svg") ] } ] },
  { slug: "sample-hidden-draft", title: "Sample hidden page", template: "blank", hidden: true, blocks: [
    H("h", "Hidden page"), P("p", "Not public. Only signed-in Founders and Page Editors can preview this at /p/sample-hidden-draft.") ] },
  { slug: "sample-retired", title: "Sample retired page", template: "blank", blocks: [H("h", "Retired page"), P("p", "This page is deleted by the seed so the recycle bin has an item to restore.")] },
];

/** Founder-style edits to REAL pages so the preview shows direct editing results straight away. */
const sections = {
  "custom.preview-home-note": { order: 3, custom: { label: "Sample welcome note", anchor: "home.heritage", blocks: [
    { id: "a", type: "callout", tone: "calm", text: "SAMPLE note from the Founder: this section was added after the heritage band. In editing mode, hover it to move, hide, duplicate or delete it." } ] } },
  "custom.preview-home-cards": { order: 4, custom: { label: "Sample weekly sangat", anchor: "custom.preview-home-note", blocks: [
    H("h", "This week in the sangat (sample events)"),
    { id: "c", type: "cards", cards: [ cardOf("Morning study circle", "Sample event, Saturday 7am: a gentle start to the day with shared reading and tea.", "/circles", "sunrise.svg"), cardOf("Evening reading", "Sample event, Wednesday 7pm: read a short passage together, in your own language.", "/granths", "lamp.svg"), cardOf("Open discussion", "Sample event, Sunday 4pm: open discussion where every question is welcome.", "/sangat", "circle.svg") ] } ] } },
  "custom.preview-explore-note": { order: 1, custom: { label: "Sample explore tip", anchor: "explore.hero", blocks: [
    { id: "a", type: "callout", tone: "info", text: "SAMPLE tip: use the cards below to jump into any part of the site." } ] } },
};
const announcement = { enabled: true, text: "SAMPLE: this is a local preview with synthetic content.", href: "/p/sample-welcome" };

module.exports = { PASSWORD, accounts, sampleMembers, items, pathways, pages, sections, announcement };
