/**
 * Questions and answers shown on the home page and the help page (and given to
 * search engines as FAQ data). Keep every answer true to what the app does today.
 */
export interface Faq { q: string; a: string }

export const ARTIST_FAQ: Faq[] = [
  {
    q: "Is it free?",
    a: "Yes. Creating an artist account, sharing your booking form, keeping clients, inviting helpers and making bills cost nothing.",
  },
  {
    q: "What is my booking form link?",
    a: "Every artist gets a link like /book/your-username. Send it to a client on WhatsApp or Instagram. They open it, fill in their name, occasion, dates, venue and the services they need, and the booking appears in your Clients screen. You find the link on your Home screen and under More.",
  },
  {
    q: "Do my clients need to create an account?",
    a: "No. Clients only fill in the booking form. They never need to sign up or log in.",
  },
  {
    q: "Can I add a booking myself, for a client who called me?",
    a: "Yes. Tap New booking. It opens the same form your clients fill in, so every booking has the same details: dates, events, venue, number of brides and siders, and services.",
  },
  {
    q: "What happens when two bookings fall on the same day?",
    a: "Nothing is blocked, because many artists handle two functions in a day. Before you confirm a booking or accept helper work, the app shows what else you already have on that date and where, so you decide with the full picture.",
  },
  {
    q: "How do helpers and side artists work?",
    a: "Invite another artist on the app by their username for a specific event date, with the work and the pay you agreed. They accept or decline from their own account. Once they accept, they can add the people they made ready and the services they did. You approve each entry, and approved work goes into the client's bill.",
  },
  {
    q: "Can my helpers see my prices?",
    a: "No. Helpers only record who they made ready and which service. Prices are set by the main artist and are never shown to helpers.",
  },
  {
    q: "How is the bill made?",
    a: "When you confirm a booking, its bill is made automatically from the people and services recorded for it, grouped by date and event. You can add travel, a discount or an amount you agreed with the client, record payments by UPI, cash or bank, then send it on WhatsApp or print it as a PDF.",
  },
  {
    q: "Does the client's bill show how much they still owe?",
    a: "No. The client's bill and messages show the total, what has been paid so far, and your UPI or bank details. Only you see the remaining amount, inside the app.",
  },
  {
    q: "Does the app take payments?",
    a: "No. Clients pay you directly, by UPI, cash or bank transfer, the way they do today. You record each payment in the bill to keep track.",
  },
  {
    q: "Can I use it on my phone like an app?",
    a: "Yes. Open the site on your phone and choose Add to Home screen (or Install app). It then opens full screen like any other app, on Android and iPhone.",
  },
  {
    q: "Can I stop clients from booking certain dates?",
    a: "Yes. Block a date in your Calendar and clients can't choose it on your booking form.",
  },
  {
    q: "Who can see my clients and bookings?",
    a: "Only you. Helpers see only the events they were invited to. Clients see your public profile and booking form, never your other clients.",
  },
];

export const CLIENT_FAQ: Faq[] = [
  {
    q: "How do I book an artist?",
    a: "Open the artist's booking link (they can send it to you), or find them under Find an artist. Fill in your name, mobile number, occasion, dates, venue and the services you need, and send it. The artist contacts you to confirm.",
  },
  {
    q: "Is sending an enquiry a confirmed booking?",
    a: "Not yet. It tells the artist your dates and needs. The booking is confirmed once the artist agrees the details with you.",
  },
  {
    q: "How do I pay?",
    a: "You pay the artist directly. Their bill shows their UPI or bank details. The website never asks you for card or bank details.",
  },
];
