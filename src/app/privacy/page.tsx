import type { Metadata } from "next";
import LegalPage, { ContactLine } from "../_components/LegalPage";
import { operatorLine } from "@/lib/site";
import { pageMeta } from "@/lib/seo";
import { GA_ID } from "@/lib/consent";

const title = "Privacy Policy and How We Use Your Data";
const description = "What Shringar Book stores about artists and their clients, why, where it is kept, which cookies we use, and how to see, correct, download or delete it.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/privacy" }) };

export default function PrivacyPage() {
  return (
    <LegalPage
      path="/privacy"
      description={description}
      title="Privacy policy"
      intro={`This page explains what information ${operatorLine} ("we") keeps, why we keep it, who it is shared with, and what you can ask us to do with it. We have written it in plain words. If anything is unclear, ask us.`}
    >
      <h2>Who this covers</h2>
      <ul>
        <li><strong>Artists and helpers</strong> who create an account.</li>
        <li><strong>Clients</strong> who send an enquiry through an artist&apos;s booking form, or whose details an artist adds.</li>
        <li><strong>Visitors</strong> who browse the site.</li>
      </ul>

      <h2>What we keep</h2>
      <p><strong>From artists:</strong> name, mobile number, email, username, password (stored only in scrambled form that nobody can read, including us), city, the profile text, photos and services you add, your prices, and the UPI or bank details you choose to print on bills. We also keep the bookings, events, people, bills, payments and business expenses you record, the helper invitations you send or receive, and any feedback or bug reports you send us. When you pay for a plan we keep the plan, amount, payment method and the transaction (UTR) number you enter, so we can check the payment and answer refund requests. We never ask for or store card details or UPI PINs.</p>
      <p><strong>From clients:</strong> what you type into a booking form: name, mobile number, email if you give it, city, venue, occasion, event dates, the services you need and any notes. Artists may also add or update these details themselves, and record the services done and payments made.</p>
      <p><strong>Technical information:</strong> to keep accounts secure we record when and from which browser and device type you logged in, and we use your network address for a short time to stop repeated login attempts and spam. If the app hits an error, we record the error, the page and the browser type so we can fix it.</p>

      <h2>Why we keep it</h2>
      <ul>
        <li>To run the service: show artists&apos; profiles, deliver enquiries to the right artist, and let artists manage their bookings, helpers and bills.</li>
        <li>To send messages you expect, such as a new enquiry email to an artist, or a password reset link.</li>
        <li>To keep the service safe: stop spam and break-ins, and fix problems.</li>
      </ul>
      <p>We do not sell your information, we do not show advertising, and we do not use tracking or advertising tools.</p>

      <h2>Who can see what</h2>
      <ul>
        <li>A client&apos;s enquiry is seen by the artist it was sent to. Helpers see only the events they are invited to, and never the artist&apos;s prices.</li>
        <li>An artist&apos;s public profile (name, photos, about, services and, if the artist chooses, phone number) is visible to everyone once the artist publishes it.</li>
        <li>Our support team can open an artist&apos;s account in a read-only view to help with a problem. They cannot change anything in that view, and every visit is recorded.</li>
        <li>We may share information if the law requires us to.</li>
      </ul>

      <h2>Services we use to run the site</h2>
      <p>These companies process information on our behalf and only to provide their service to us:</p>
      <ul>
        <li><strong>Vercel</strong>: hosts the website (servers in Singapore).</li>
        <li><strong>Neon</strong>: stores the database (servers in Singapore).</li>
        <li><strong>Brevo</strong>: sends emails such as enquiry alerts and password resets.</li>
        {GA_ID && <li><strong>Google Analytics</strong>: counts visits to the public pages, only if you accept analytics cookies (see below).</li>}
      </ul>
      <p>Because these servers are outside India, your information is transferred to and stored in Singapore.</p>

      <h2 id="cookies">Cookies and storage on your device</h2>
      <p><strong>Needed to work.</strong> When you log in, your browser keeps a login key (in its local storage, not a cookie) so you stay signed in, and the app may keep some pages for offline use. Logging out removes the login key from that browser. These are needed for the service and cannot be switched off.</p>
      {GA_ID ? (
        <>
          <p><strong>Analytics, only if you accept.</strong> On the public pages (not inside the artist app) we ask before using Google Analytics. If you accept, it sets the cookies <code>_ga</code> and <code>_ga_*</code>, kept for up to 2 years, to count visits and see which pages are used. It is not used for advertising, and your IP address is not stored in full. Google may process this data outside India. If you reject, nothing is set. You can change your choice at any time with <strong>Cookie settings</strong> at the bottom of every public page; we also ask again after a year.</p>
        </>
      ) : (
        <p><strong>No tracking.</strong> We do not use advertising or analytics cookies.</p>
      )}

      <h2>How long we keep it</h2>
      <p>We keep an artist&apos;s account and records while the account is open, so their bookings and bills stay available. When an account is deleted, its bookings, clients, bills and photos are deleted with it. If a plan ends and is not renewed, the account and records stay so the artist can renew; they are deleted when the artist asks us to close the account. Records of subscription payments are kept for as long as the law requires for accounts and tax. Login records and error reports are kept only as long as needed for security and fixing problems. Clients who want their details removed can ask the artist, or ask us.</p>

      <h2>Your rights</h2>
      <p>Under India&apos;s Digital Personal Data Protection Act, 2023, you can ask us to:</p>
      <ul>
        <li>tell you what information we hold about you and how it is used,</li>
        <li>correct or complete it,</li>
        <li>delete it, unless we must keep it by law,</li>
        <li>get a copy of it (artists can download all their records from Settings, Download my data),</li>
        <li>and you can name someone to act for you if you are unable to.</li>
      </ul>
      <p>Artists can correct most of their details themselves in the app. For anything else, <ContactLine />. We reply within 30 days. If you are not happy with our answer, you may complain to the Data Protection Board of India.</p>
      <p>If you are in the European Union or the United Kingdom, the GDPR also gives you these rights, plus the right to object to or limit how your information is used, and to complain to your local data protection authority.</p>

      <h2>For artists: your clients&apos; information</h2>
      <p>When you add a client&apos;s details yourself, make sure the client is happy for you to keep them for their booking. Use them only for their booking, and remove them if the client asks.</p>

      <h2>Children</h2>
      <p>Artist accounts are for people aged 18 or over.</p>

      <h2>Security</h2>
      <p>Connections to the site are encrypted, passwords are stored scrambled, every account can only see its own records, and repeated login attempts are blocked. No system is perfect, so use a password you don&apos;t use elsewhere, and log out on shared devices.</p>

      <h2>Changes</h2>
      <p>If we change this policy, we will update the date at the top of this page. For important changes, we will also show a notice in the app.</p>

      <h2>Contact and grievances</h2>
      <p>For questions, requests or complaints about your information, <ContactLine />.</p>
    </LegalPage>
  );
}
