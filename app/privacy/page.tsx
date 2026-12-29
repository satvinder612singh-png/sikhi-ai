import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/header";
import { Footer } from "@/components/footer";
import { SANGAT_CHAT_ENABLED } from "@/lib/public-feature-gates";

export const metadata: Metadata = {
  title: "Privacy | LearnSikhi",
  description: "What LearnSikhi stores about you, why, who else is involved, and the choices you have.",
};

/*
 * Every statement here describes what the code actually does (see
 * docs/PRIVACY_DATA_INVENTORY.md). Update both together when data practices change.
 * Still to be supplied by the Founder: who is responsible for the data, a contact
 * address for requests, and how long data is kept after an account is closed. Until
 * then the page says plainly that these are being finalised.
 */

const sections: { title: string; body: React.ReactNode }[] = [
  {
    title: "Using the site without an account",
    body: (
      <>
        <p>You can read Gurbani, lessons, history and articles without signing in. We do not use advertising or analytics trackers.</p>
        <p>Some things are kept only in your own browser and never sent to us: your theme, font and reading settings, the words you highlight as a guest, your learning progress as a guest, the last Kirtan track you played, and the Nitnem reminder (your browser asks for notification permission only if you turn the reminder on).</p>
      </>
    ),
  },
  {
    title: "Your account",
    body: (
      <>
        <p>You can sign in with Google or with an email address and password. Sign-in is handled by Google Firebase Authentication, which keeps your email address and sign-in details. We use your email address only to run your account and to recognise staff accounts.</p>
        <p>Your profile holds what you choose to add: a display name, username, photo, bio, interests, links to your other profiles, and study background. Your email address is not part of your profile.</p>
        <p>Words you highlight while you are signed in are kept with your account. Only you can see them, and you can take them away on your highlights page.</p>
      </>
    ),
  },
  {
    title: "Who can see your profile",
    body: (
      <>
        <p>Your profile is private unless you turn on <strong>Show my profile in the Sangat directory</strong> in your profile settings. If you do, other visitors can find you and see your profile. Turning it off hides it again. Moderators can see profiles when handling reports.</p>
        <p>Things you publish, such as posts, comments, questions, answers, articles and event flyers, show your display name to other visitors wherever they appear.</p>
      </>
    ),
  },
  {
    title: "Private messages",
    body: SANGAT_CHAT_ENABLED ? (
      <p>Direct messages between members who have accepted each other’s friend request are stored so the conversation works. Only the two people in the conversation can open it through the site.</p>
    ) : (
      <p>Private messages, friend requests and the Sangat lounge are switched off for now, so they can’t be opened on the site. Messages and requests that were already sent have not been deleted.</p>
    ),
  },
  {
    title: "Khoj AI and learning games",
    body: (
      <>
        <p>When you ask Khoj AI a question, or play a game that creates new questions, the text you send goes to Google’s Gemini AI service to write the answer. Do not include personal details in your question. Questions are not saved to your account.</p>
        <p>To keep the service fair, we count how many questions each account, or each connection for guests, asks per day. The count is stored against a scrambled form of your account ID or internet address, not the address itself.</p>
      </>
    ),
  },
  {
    title: "Other services your browser talks to",
    body: (
      <ul className="list-disc space-y-1 pl-6">
        <li>Gurbani text is fetched by our server from BaniDB; your browser is not connected to BaniDB.</li>
        <li>Some pictures and historical scans load from Wikimedia Commons and the Internet Archive, and some recordings from Google Drive. Those services see your internet address when your browser loads them.</li>
        {SANGAT_CHAT_ENABLED && <li>Searching for GIFs in the Sangat lounge sends your search words to Giphy or Tenor.</li>}
        <li>The site and its database are hosted by Google (Firebase and Google Cloud).</li>
      </ul>
    ),
  },
  {
    title: "Safety and moderation",
    body: <p>If content is reported, moderators can see the report and the content, and actions they take are recorded. We may restrict accounts that break the community guidelines.</p>,
  },
  {
    title: "Your choices",
    body: (
      <ul className="list-disc space-y-1 pl-6">
        <li>Edit or remove profile details at any time from your profile.</li>
        <li>Choose whether you appear in the Sangat directory.</li>
        <li>Clear what is kept in your browser by clearing this site’s data in your browser settings.</li>
        <li>You can ask for a copy of your data or for your account to be deleted. We are finalising the contact address for these requests, who is responsible for your data, and how long we keep data after an account is closed. We will add them here.</li>
      </ul>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col" style={{ color: "var(--text-primary)" }}>
      <Header solid />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold" style={{ color: "var(--accent-text)" }}>LearnSikhi</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold sm:text-5xl">Privacy</h1>
        <p className="mt-4 text-lg leading-relaxed" style={{ color: "var(--theme-text-muted)" }}>
          What we store about you, why, who else is involved, and the choices you have.
        </p>
        <div className="mt-10 space-y-9">
          {sections.map((s) => (
            <section key={s.title} className="space-y-3 leading-relaxed">
              <h2 className="font-serif text-2xl font-semibold">{s.title}</h2>
              {s.body}
            </section>
          ))}
        </div>
        <p className="mt-12 text-sm" style={{ color: "var(--theme-text-muted)" }}>
          Last updated: 22 December 2026. <Link className="underline" href="/">Back to LearnSikhi</Link>
        </p>
      </main>
      <Footer />
    </div>
  );
}
