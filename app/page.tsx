import { CommunityHub } from "@/components/community/community-hub";

export const revalidate = 300;

/** The homepage. The community itself lives at /sangat and the full article list at /publications. */
export default function HomePage() {
  return <CommunityHub variant="home" />;
}
