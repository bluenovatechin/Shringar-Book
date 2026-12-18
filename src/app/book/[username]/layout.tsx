import type { Metadata } from "next";

// Fixed text: this page is prerendered, and the artist's name shows in the page itself.
export const metadata: Metadata = {
  title: "Send a booking enquiry",
  description: "Send your event dates, venue and the services you need to the artist. Takes under a minute, no account needed.",
  // The artist's profile (/artist/username) is the page search engines should show; this form is
  // reached from there or from the link the artist shares, and still works for anyone with it.
  robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
