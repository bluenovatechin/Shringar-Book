import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { ContactLine } from "../_components/LegalPage";
import { operatorLine, SITE } from "@/lib/site";
import { pageMeta } from "@/lib/seo";

const title = "Terms of Use, Subscription and Refunds";
const description = "The rules for using Shringar Book as an artist, helper or client, including the 30-day free trial, subscription plans, payments by UPI and refunds.";
export const metadata: Metadata = { title, description, ...pageMeta({ title, description, path: "/terms" }) };

export default function TermsPage() {
  return (
    <LegalPage
      path="/terms"
      description={description}
      title="Terms of use"
      intro={`These terms apply when you use ${operatorLine}. By creating an account or sending an enquiry you agree to them. Please also read our privacy policy.`}
    >
      <h2>What the service is</h2>
      <p>{SITE.name} is a tool for makeup and mehndi artists to receive enquiries, keep clients and bookings, work with helpers, and make bills. It also lists artists who choose to publish a public profile.</p>
      <p><strong>We are not a party to any booking.</strong> The agreement for a function, its price and its payment is between the artist and the client. We do not take or hold clients&apos; payments, and we do not guarantee any artist&apos;s availability, work or prices.</p>

      <h2>Your account</h2>
      <ul>
        <li>You must be 18 or over to create an artist account, and give your real name and contact details.</li>
        <li>Keep your password private. You are responsible for what happens in your account.</li>
        <li>Tell us straight away if you think someone else has used your account.</li>
      </ul>

      <h2>If you are an artist</h2>
      <ul>
        <li>Keep your profile, services and prices accurate.</li>
        <li>Only upload photos you took or have permission to use.</li>
        <li>Agree work and pay with helpers directly. We are not part of that arrangement.</li>
        <li>Use clients&apos; details only for their bookings, and follow the privacy policy when you add details yourself.</li>
        <li>You are responsible for your own taxes and any registrations your business needs.</li>
      </ul>

      <h2 id="subscription">Subscription for artists</h2>
      <p>Artists use {SITE.name} on one plan that includes every feature. Clients never pay us anything.</p>
      <ul>
        <li><strong>Free trial.</strong> A new artist account gets 30 days free. No payment details are needed to start.</li>
        <li><strong>Plans.</strong> After the trial you can choose 1 month (30 days), 3 months (90 days) or 1 year (365 days). The current price of each plan is shown on the Subscription page in your account before you pay. A price change never affects a plan you have already paid for.</li>
        <li><strong>How to pay.</strong> Pay by UPI or bank transfer to the details shown on the Subscription page, then enter the transaction (UTR) number there. We check the payment and activate your plan, usually within one working day. Your days start from the day we activate it. If you renew before your plan ends, the new days are added after the days you have left.</li>
        <li><strong>No automatic charges.</strong> We never take money from your account by ourselves. A plan ends unless you pay to renew it.</li>
        <li><strong>Reminders.</strong> We remind you in the app and by email 5 days before your trial or plan ends.</li>
        <li><strong>When a plan ends.</strong> You can still log in, but bookings, clients, calendar, bills and reports are paused until you renew. Your data is not deleted: it is all there again as soon as your renewal is approved. Your public profile and booking form may also be paused while your plan is inactive.</li>
        <li><strong>If we close access.</strong> We may close an account&apos;s access for breaking these terms, or for a payment that turns out to be invalid. We will tell you the reason in the app.</li>
      </ul>

      <h2 id="refunds">Refunds</h2>
      <ul>
        <li><strong>Payment we could not verify.</strong> If we cannot match your payment and reject it, we refund the full amount to the account it came from, or activate your plan once you show us the correct transaction number.</li>
        <li><strong>Paid twice or paid the wrong amount.</strong> We refund the extra amount, or add matching days to your plan if you prefer.</li>
        <li><strong>Changed your mind.</strong> You can ask for a full refund within 7 days of your plan being activated. After 7 days, payments for a plan already active are not refunded, but your access continues until the plan ends.</li>
        <li><strong>If we stop the service or close your access without you breaking these terms,</strong> we refund the unused full days of your paid plan.</li>
        <li><strong>How to ask.</strong> Write to us with your username and the transaction number. Approved refunds are sent within 7 working days to the UPI ID or bank account the payment came from.</li>
      </ul>

      <h2>If you are a client</h2>
      <ul>
        <li>Give correct contact details and dates in your enquiry.</li>
        <li>An enquiry is a request. A booking is confirmed only when the artist agrees it with you.</li>
        <li>Pay the artist directly. We will never ask you for card or bank details.</li>
      </ul>

      <h2>Things you must not do</h2>
      <ul>
        <li>Send fake or spam enquiries, or use someone else&apos;s details.</li>
        <li>Copy other artists&apos; photos or pretend to be another artist.</li>
        <li>Upload anything illegal, offensive or misleading.</li>
        <li>Try to get into accounts or data that are not yours, or disrupt the service.</li>
      </ul>

      <h2>What we may do</h2>
      <ul>
        <li>Hide a profile, turn off a booking form, remove photos or content, or suspend an account that breaks these terms or puts others at risk. Where we can, we will tell you why.</li>
        <li>Change, add or remove features. We will try to give notice of changes that affect how you work.</li>
        <li>Pause the service for maintenance.</li>
      </ul>

      <h2>Your content</h2>
      <p>You keep ownership of the photos and text you add. You allow us to store and show them so the service works, for example on your public profile.</p>

      <h2>Availability and responsibility</h2>
      <p>We work to keep the service running and your records safe, but it is provided as it is, and we cannot promise it will always be available or free of errors. Keep your own copy of anything important, such as bills. As far as the law allows, we are not responsible for losses from a booking between an artist and a client, or for indirect losses from using the service.</p>

      <h2>Closing your account</h2>
      <p>You can ask us to close your account at any time. Your records are then deleted as described in the <Link href="/privacy" className="font-semibold text-[#6b0f2b] underline underline-offset-2">privacy policy</Link>. Closing your account does not by itself refund a paid plan; see Refunds above.</p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of India.</p>

      <h2>Changes and contact</h2>
      <p>If we change these terms, we will update the date at the top of this page. For questions, <ContactLine />.</p>
    </LegalPage>
  );
}
