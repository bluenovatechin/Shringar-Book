import type { Metadata } from "next";

// Fixed text: this page is prerendered, and the artist's name shows in the page itself.
export const metadata: Metadata = {
  title: "Send a booking enquiry",
  description: "Send your event dates, venue and the services you need to the artist. Takes under a minute, no account needed.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
