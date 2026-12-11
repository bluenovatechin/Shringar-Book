# SOFTWARE REQUIREMENTS SPECIFICATION (SRS)

## Makeup Artist Marketplace & Multi-Artist CRM Management Platform

**Document Version:** 1.0  
**Document Type:** Software Requirements Specification  
**Project Type:** Multi-Tenant SaaS Web Application  
**Primary Users:** Makeup Artists, Helper Artists, Clients and Platform Administrators  
**Initial Business Model:** Free platform with future monthly/yearly subscriptions  
**Target Market:** Initially India, with architecture suitable for future expansion.

---

# 1. PROJECT OVERVIEW

## 1.1 Project Introduction

The proposed system is a web-based Makeup Artist Marketplace and Customer Relationship Management (CRM) platform designed to help independent makeup artists manage their professional profiles, discover clients, receive booking enquiries, manage events, collaborate with other artists, maintain calendars, record completed services and generate consolidated client bills.

The platform will provide two major functionalities:

1. **Public Artist Marketplace:** A publicly accessible platform where visitors can discover makeup artists, explore portfolios, view their services and initiate booking enquiries.
2. **Private Artist CRM:** A secure dashboard where registered artists can manage their clients, bookings, calendars, quotations, team collaborations, completed services, payments and financial records.

Each artist will have an independent account and private workspace. Artists can also collaborate with other registered artists as helpers for specific events.

An artist who owns the original client booking will remain responsible for managing the client, coordinating the event and finalizing the consolidated bill.

Helper artists will receive access only to the events assigned to them and the information necessary to perform their assigned work.

The system must be designed as a multi-tenant SaaS application so that multiple independent artists can use the same platform without accessing one another's private information.

## 1.2 Project Objectives

The primary objectives are:

- Provide a public directory of registered makeup artists.
- Allow artists to register and independently manage their professional profiles.
- Provide unique artist usernames and public profile URLs.
- Allow artists to generate personalized booking enquiry links.
- Collect structured client and event requirements through online forms.
- Provide booking approval and rejection functionality.
- Detect booking conflicts automatically.
- Provide calendar and event management.
- Allow independent artists to collaborate on one another's events.
- Maintain service-level records for each event participant.
- Provide customizable quotations and pricing.
- Record completed services and their actual prices.
- Calculate consolidated client bills.
- Record cash and UPI payments manually.
- Generate professional WhatsApp billing messages.
- Provide a foundation for future subscription-based monetization.

## 1.3 Project Scope

The initial release will include:

- Public artist marketplace.
- Artist registration and authentication.
- Artist profile and portfolio management.
- Service category management.
- Custom service management.
- Client enquiry forms.
- Booking management.
- Availability calendar.
- Booking conflict detection.
- Quotation management.
- Helper artist collaboration.
- Event-level permissions.
- Service completion records.
- Billing and payment records.
- WhatsApp message generation.
- Super Admin panel.

Future releases may include online payments, automated WhatsApp API integration, subscription billing and advanced analytics.

---

# 2. USER ROLES AND ACCESS CONTROL

The system shall support the following primary user roles.

## 2.1 Super Administrator

The Super Administrator is responsible for managing the entire platform.

Responsibilities:

- Manage artist accounts.
- View artist registration information.
- Suspend or reactivate artist accounts.
- Manage platform service categories.
- Manage public marketplace settings.
- Monitor reported profiles.
- Manage platform subscriptions when introduced.
- View platform-wide statistics.
- Manage system configurations.
- Handle complaints and support requests.

The Super Administrator must not automatically receive unrestricted access to private client records. Administrative access to sensitive records should be controlled, justified and logged.

## 2.2 Main Artist

A Main Artist is an independent registered artist who owns and manages their own clients and bookings.

Responsibilities:

- Register and log in.
- Create and update their professional profile.
- Manage portfolio images.
- Manage their service offerings and pricing.
- Set available and unavailable dates.
- Generate client enquiry links.
- Receive and manage booking requests.
- Review client requirements.
- Approve or reject booking requests.
- Send quotations.
- Confirm bookings.
- Create and manage events.
- Invite helper artists.
- Assign services to helpers.
- Review helper-submitted service records.
- Finalize the consolidated client bill.
- Record payments.
- Share bills through WhatsApp.

A Main Artist may also work as a helper for another artist.

## 2.3 Helper Artist

A Helper Artist is an independently registered artist who collaborates with another artist on selected events.

A Helper Artist is not a subordinate account or an employee account.

Responsibilities:

- Maintain an independent artist profile.
- Manage their own clients and bookings.
- Receive collaboration invitations.
- Accept or decline event assignments.
- View assigned event details.
- View assigned services and relevant event information.
- Update completed services.
- Submit actual service charges.
- Submit work completion information.
- View the status of their own submitted entries.

Restrictions:

- Cannot take ownership of another artist's original client booking.
- Cannot modify the main artist's finalized quotation.
- Cannot finalize the consolidated client bill.
- Cannot access unrelated client records.
- Cannot view unrelated events.
- Cannot modify other helpers' assignments unless explicitly authorized.

## 2.4 Client / Visitor

Clients will not require a mandatory login account.

They will interact with the system through public booking enquiry links.

Responsibilities:

- View public artist profiles.
- Explore available services.
- Submit booking enquiries.
- Provide personal and event information.
- Review quotations through a secure link, if enabled.
- Communicate with the artist.
- Express acceptance or rejection of a quotation.
- Receive booking confirmation and final bills.

Client access should be limited to their own enquiry or booking information.

---

# 3. PUBLIC ARTIST MARKETPLACE

## 3.1 Public Artist Directory

The system shall provide a publicly accessible artist directory.

Visitors should be able to:

- Browse registered artists.
- Search artists by name or username.
- Filter by service category.
- Filter by location.
- View artist profiles.
- View artist portfolios.
- View available service information.
- Initiate a booking enquiry.

Potential future filters:

- Price range.
- Ratings and reviews.
- Experience.
- Travel availability.
- Specialty services.

## 3.2 Artist Public Profile

Each artist shall have a unique public profile URL.

Example:

`platform.com/artist/artistusername`

The public profile should include:

- Artist display name.
- Unique username.
- Profile photograph.
- Cover photograph.
- Professional biography.
- Location and service areas.
- Contact information according to privacy settings.
- Professional categories.
- Services offered.
- Portfolio images.
- Optional starting prices.
- Booking enquiry button.

The artist should be able to control which profile fields are publicly visible.

Private information such as personal addresses and internal CRM information must never be exposed automatically.

## 3.3 Artist Search

The platform should support:

- Search by artist name.
- Search by username.
- Search by city or location.
- Filter by makeup category.
- Filter by service type.
- Sort by relevant marketplace criteria.

Search results should include artist profile images, names, locations, specialties and profile links.

## 3.4 Public Profile Publication

Artist registration shall activate an account immediately.

However, account activation and public profile visibility should be treated as separate settings.

Recommended default:

- Account becomes active after successful registration.
- Artist completes mandatory profile information.
- Artist chooses to publish their public profile.
- Super Admin can suspend profiles violating platform policies.

---

# 4. ARTIST REGISTRATION AND AUTHENTICATION

## 4.1 Registration

Artists shall be able to create accounts using a registration form.

Required fields:

- Full name.
- Email address.
- Mobile number.
- Password.
- Username.

The system shall validate:

- Email uniqueness.
- Mobile number uniqueness, according to the selected account policy.
- Username uniqueness.
- Password strength.
- Required field completion.

## 4.2 Unique Username

Every artist must have a unique username across the platform.

The system shall:

- Check username availability during registration.
- Prevent duplicate usernames.
- Enforce a defined username format.
- Reserve usernames belonging to suspended or deleted accounts according to the platform's account-retention policy.
- Generate a unique public profile URL.

Username changes should be controlled to avoid breaking existing booking links.

## 4.3 Authentication

The system shall support:

- Secure login.
- Logout.
- Password reset.
- Email or mobile verification.
- Secure session management.
- Account suspension handling.

## 4.4 Profile Completion

After registration, the artist should be directed to a profile-completion process.

The profile should contain:

**Personal information**
- Name.
- Username.
- Profile photograph.
- Biography.
- Contact number.
- Email.
- Address.
- City.
- State.
- Postal code.

**Professional information**
- Experience.
- Professional categories.
- Services offered.
- Portfolio images.
- Service locations.
- Optional social media links.

The system should allow artists to save incomplete profiles and return later.

---

# 5. SERVICE AND CATEGORY MANAGEMENT

## 5.1 Platform Categories

The Super Administrator shall maintain a standardized service category structure.

Initial categories may include:

- Bridal Makeup.
- Party Makeup.
- Engagement Makeup.
- Reception Makeup.
- Hairstyling.
- Mehndi.
- Draping.
- Nail Services.
- Other Beauty Services.

Categories should be configurable through the Admin Panel.

## 5.2 Artist Services

Artists shall be able to select services from the platform categories.

For every service, artists may configure:

- Service name.
- Description.
- Category.
- Standard price.
- Pricing unit.
- Duration.
- Availability.
- Optional images.

## 5.3 Custom Services

Artists may create additional services not included in platform categories.

Custom services must remain associated with the respective artist.

The system must distinguish between:

- Platform-defined categories.
- Artist-defined custom services.

## 5.4 Mehndi Subcategories

The system should support configurable subcategories.

Example:

Mehndi:
- One-side hand.
- Both hands.
- Front and back hand.
- Bridal two-figure.
- Bridal four-figure.
- Full hand.
- Feet.
- Custom design.

Pricing should be configurable independently for each subcategory.

The structure should be flexible enough to support additional categories and nested service options.

---

# 6. CLIENT BOOKING ENQUIRY SYSTEM

## 6.1 Personalized Booking Link

Every artist shall be able to generate a unique client enquiry link.

Example:

`platform.com/book/artistusername/unique-token`

The artist can share this link through:

- WhatsApp.
- SMS.
- Email.
- Social media.
- Direct messages.

The booking link shall automatically identify the associated artist.

## 6.2 Booking Form Configuration

The system should provide a configurable booking form.

The Main Artist should be able to enable or disable optional fields and customize certain questions.

Mandatory information should remain sufficient to evaluate the enquiry.

## 6.3 Client Information

The enquiry form shall collect:

- Client full name.
- Mobile number.
- Optional email address.
- Event address.
- City and location.
- Additional instructions.

## 6.4 Event Information

The form should collect:

- Event name or occasion.
- Event date.
- Start time.
- End time.
- Event location.
- Number of event days, where applicable.
- Additional event notes.

For multi-day events, the form should support multiple event dates or event schedules.

## 6.5 Participant Information

The form should support different participant categories.

Example:

- Bride.
- Side persons.
- Family members.
- Guests.
- Other participants.

For every category, the client should be able to specify the quantity.

## 6.6 Individual Service Requirements

The system should allow service selection for each participant or participant group.

Example:

| Participant | Makeup | Hairstyle | Mehndi |
|---|---|---|---|
| Bride | Yes | Yes | Bridal |
| Side Person 1 | Yes | Yes | No |
| Side Person 2 | Yes | No | No |
| Side Person 3 | No | Yes | No |

The system should support:

- Service selection.
- Service subcategory selection.
- Participant quantity.
- Special requirements.
- Optional reference images.

The system should calculate the total estimated service requirement based on participant quantities.

## 6.7 Enquiry Submission

After submission:

- Generate a unique enquiry ID.
- Associate the enquiry with the correct Main Artist.
- Save all client information.
- Create a new enquiry record.
- Notify the Main Artist.
- Display the enquiry in the artist dashboard.

Clients should receive an acknowledgement that their enquiry has been submitted, without implying that the booking is confirmed.

---

# 7. BOOKING MANAGEMENT SYSTEM

## 7.1 Booking Dashboard

The Main Artist shall have a booking management dashboard.

It should display:

- New enquiries.
- Pending reviews.
- Quotations sent.
- Negotiations.
- Awaiting confirmation.
- Confirmed bookings.
- Completed events.
- Cancelled bookings.

## 7.2 Booking Review

The Main Artist should be able to:

- View complete client requirements.
- Review event dates.
- Review locations.
- Check availability.
- Accept or reject an enquiry.
- Request additional information.
- Add internal notes.
- Prepare quotations.

Rejecting an enquiry should not automatically delete the client record.

## 7.3 Booking Approval

An enquiry and a confirmed booking must be treated as separate entities or clearly distinguishable lifecycle states.

The Main Artist may approve an enquiry after checking availability.

However, approval of availability alone should not automatically imply final commercial confirmation.

## 7.4 Booking Statuses

The system shall support the following statuses:

1. New Enquiry.
2. Under Review.
3. Availability Approved.
4. Quotation Draft.
5. Quotation Sent.
6. Negotiation.
7. Awaiting Client Confirmation.
8. Awaiting Advance Payment, if applicable.
9. Confirmed.
10. Completed.
11. Cancelled.
12. Rejected.

The exact transition rules shall be enforced by the backend.

## 7.5 Booking Confirmation

A booking should be considered confirmed only after the Main Artist and Client have mutually agreed on the event requirements and commercial terms.

The artist should have the ability to:

- Confirm manually after offline agreement.
- Send a quotation through a secure client link.
- Receive client acceptance through that link, if the feature is enabled.

The system should record who confirmed the booking and when.

---

# 8. CALENDAR AND AVAILABILITY MANAGEMENT

## 8.1 Artist Calendar

Each artist shall have an independent calendar.

Calendar views should include:

- Monthly view.
- Weekly view.
- Daily view.
- Agenda/list view.

## 8.2 Manual Availability Management

Artists should be able to:

- Mark available dates.
- Mark unavailable dates.
- Block personal dates.
- Set working hours.
- Set preferred working schedules.
- Add unavailable time ranges.
- Add travel or preparation buffers.

## 8.3 Automatic Conflict Detection

The system must automatically check booking conflicts.

Conflict detection should consider:

- Existing confirmed bookings.
- Event start time.
- Event end time.
- Multi-day events.
- Manual blocked periods.
- Configured buffer times.

A booking conflict must be checked against the relevant artist's own calendar.

A helper's availability should also be checked when assigning that helper to an event.

## 8.4 Multiple Events on the Same Day

The system must support multiple events on the same date if their schedules do not overlap.

Example:

Event A: 08:00 AM – 11:00 AM.

Event B: 01:00 PM – 04:00 PM.

Both bookings may be allowed.

The system should prevent overlapping assignments unless an authorized override is provided.

## 8.5 Time and Location Considerations

The architecture should support:

- Event time zones.
- Travel buffers.
- Preparation time.
- Travel time between different locations.

For the initial version, travel time may be manually configured rather than calculated automatically.

## 8.6 Calendar Events

Confirmed bookings should automatically appear in the Main Artist's calendar.

Accepted helper assignments should appear in the Helper Artist's calendar.

Pending enquiries should be displayed separately from confirmed events.

---

# 9. QUOTATION AND PRICING MANAGEMENT

## 9.1 Artist Standard Pricing

Artists should maintain their standard service pricing.

These prices should be used as defaults when preparing quotations.

## 9.2 Customized Quotation

The Main Artist shall be able to generate a customized quotation for each booking.

The quotation should contain:

- Client name.
- Event information.
- Service categories.
- Service descriptions.
- Participant quantities.
- Individual service prices.
- Subcategory prices.
- Discounts, if applicable.
- Additional charges.
- Travel charges.
- Total estimated amount.
- Advance payment terms.
- Payment terms.
- Notes and conditions.

## 9.3 Service-Level Pricing

Every selected service should have an independent price.

Example:

| Service | Quantity | Unit Price | Total |
|---|---:|---:|---:|
| Bridal Makeup | 1 | ₹15,000 | ₹15,000 |
| Bridal Hairstyle | 1 | ₹2,500 | ₹2,500 |
| Side Makeup | 4 | ₹1,500 | ₹6,000 |
| Mehndi | 2 | ₹3,000 | ₹6,000 |

Total quotation: ₹29,500.

## 9.4 Quotation Revision

The Main Artist should be able to:

- Edit quotations.
- Send revised quotations.
- Maintain quotation versions.
- View previously sent quotations.
- Record client acceptance or rejection.

Previously sent quotations should not be silently overwritten.

## 9.5 Optional Client Acceptance

The system should support an optional secure quotation link.

The client may:

- View the quotation.
- Accept the quotation.
- Reject the quotation.
- Request changes.

Client acceptance should be recorded with a timestamp and quotation version.

The final booking status should still follow the agreed confirmation rules.

---

# 10. HELPER ARTIST COLLABORATION SYSTEM

## 10.1 Collaboration Concept

Every registered artist is an independent account holder.

An artist can simultaneously act as:

- Main Artist for their own bookings.
- Helper Artist for another artist's bookings.

The system must not create separate helper accounts for existing artists.

## 10.2 Helper Discovery

The Main Artist should be able to search and select registered artists using:

- Username.
- Artist name.
- Mobile number, where permitted.

## 10.3 Helper Invitation

The Main Artist shall be able to invite a Helper Artist to a specific event.

The invitation should contain:

- Event ID.
- Main Artist information.
- Event date.
- Event location.
- Assigned services.
- Expected working time.
- Compensation details, if shared.
- Additional instructions.

## 10.4 Invitation Status

The invitation shall support:

- Pending.
- Accepted.
- Rejected.
- Cancelled.
- Completed.

Only accepted assignments should be treated as confirmed helper participation.

## 10.5 Multiple Helpers

One event may contain multiple Helper Artists.

Example:

| Artist | Assigned Work |
|---|---|
| Main Artist | Bridal Makeup |
| Helper A | Hairstyling |
| Helper B | Mehndi |
| Helper C | Side Makeup |

The system must support different assignments and pricing for every helper.

## 10.6 Helper Portal

The Helper Artist dashboard should display:

- Assigned events.
- Upcoming assignments.
- Event dates.
- Event location.
- Necessary client contact information.
- Assigned participants.
- Assigned services.
- Special instructions.
- Assignment status.

The Helper Artist should not see:

- The Main Artist's unrelated clients.
- Other unrelated bookings.
- Private CRM notes.
- Complete client financial history.
- Other helpers' confidential compensation details.

## 10.7 Helper Service Completion

The Helper Artist should be able to record:

- Completed service.
- Participant served.
- Service category.
- Service subcategory.
- Quantity.
- Actual price or agreed charge.
- Completion date and time.
- Additional remarks.
- Optional supporting images.

The submitted records should initially have a Pending Approval status.

## 10.8 Main Artist Approval

The Main Artist must have the ability to:

- Review helper submissions.
- Approve submitted services.
- Reject submitted services.
- Request corrections.
- Modify records with an audit trail.
- Approve agreed charges.

Only approved entries should be included in the final consolidated bill.

---

# 11. EVENT SERVICE EXECUTION MANAGEMENT

## 11.1 Event-Level Service Records

Every confirmed event should contain a structured service execution record.

This record should track actual work performed rather than relying only on the original quotation.

## 11.2 Service Execution Details

For every completed service, the system should store:

- Event ID.
- Participant ID or participant category.
- Performing artist ID.
- Service category.
- Service ID.
- Subcategory.
- Quantity.
- Agreed amount.
- Actual amount.
- Completion status.
- Approval status.
- Notes.

## 11.3 Main Artist Work Entries

The Main Artist should also be able to enter their own completed services.

These entries should be available for final billing.

## 11.4 Service Statuses

Service execution records should support:

- Not Started.
- In Progress.
- Completed.
- Submitted.
- Pending Approval.
- Approved.
- Rejected.
- Corrected.

## 11.5 Automatic Calculation

After service entries are approved, the system should calculate:

- Main Artist service total.
- Helper A service total.
- Helper B service total.
- Other helper totals.
- Additional charges.
- Discounts.
- Overall client bill.

The system must prevent duplicate service entries from being counted twice.

---

# 12. FINAL BILLING AND PAYMENT MANAGEMENT

## 12.1 Billing Ownership

The Main Artist is the only user responsible for finalizing and issuing the consolidated client bill.

Helper Artists can submit their completed work and agreed charges, but cannot issue or finalize the Main Artist's client invoice.

## 12.2 Consolidated Bill

The system shall generate one consolidated bill containing all approved service entries.

Example:

| Service | Assigned Artist | Amount |
|---|---|---:|
| Bridal Makeup | Main Artist | ₹15,000 |
| Bridal Hairstyle | Helper A | ₹2,500 |
| Mehndi | Helper B | ₹3,000 |
| Side Makeup | Helper A | ₹4,000 |
| Travel Charges | Main Artist | ₹1,000 |
| **Grand Total** | | **₹25,500** |

## 12.3 Billing Information

The bill should include:

- Platform or artist branding.
- Invoice number.
- Client name.
- Client contact number.
- Event date.
- Event address.
- Service descriptions.
- Performing artist names.
- Quantities.
- Individual amounts.
- Discounts.
- Additional charges.
- Grand total.
- Amount paid.
- Remaining balance.
- Payment details.

## 12.4 Payment Recording

The initial system shall not require an online payment gateway.

The Main Artist should be able to manually record payments.

Supported payment methods:

- Cash.
- UPI.
- Other manually configured payment methods.

Each payment record should contain:

- Payment amount.
- Payment date.
- Payment method.
- Transaction reference, if applicable.
- Notes.
- Recorded by.

## 12.5 Payment Calculations

The system should calculate:

Remaining Balance = Grand Total - Total Payments Received.

It should support:

- Partial payments.
- Advance payments.
- Multiple payment entries.
- Full payment.
- Outstanding balance.
- Refund records, if required.

The system should not assume that generating an invoice means payment has been received.

## 12.6 Invoice Statuses

- Draft.
- Finalized.
- Partially Paid.
- Paid.
- Overdue.
- Cancelled.

Finalized invoices should not be silently edited. Corrections should be handled through an appropriate revision or adjustment process.

---

# 13. WHATSAPP BILL SHARING

## 13.1 WhatsApp Message Generation

The system shall generate a structured WhatsApp message containing the final bill details.

The Main Artist should be able to review the message before sharing.

## 13.2 Example WhatsApp Message

Hello [Client Name],

Thank you for choosing us for your event!

Here is your service summary:

Event Date: 15 February 2027

Event Location: Ahmedabad

SERVICE DETAILS

1. Bridal Makeup – ₹15,000
   By: Main Artist

2. Bridal Hairstyle – ₹2,500
   By: Helper Artist A

3. Mehndi – ₹3,000
   By: Helper Artist B

4. Side Makeup – ₹4,000
   By: Helper Artist A

5. Travel Charges – ₹1,000

----------------------------

Total Amount: ₹25,500

Amount Paid: ₹10,000

Remaining Balance: ₹15,500

Thank you for your trust!

[Main Artist Name]

## 13.3 WhatsApp Integration Method

Initial implementation:

- Generate the bill.
- Generate a formatted WhatsApp message.
- Open WhatsApp using an appropriate share link.
- Pre-fill the client's mobile number and message where supported.
- Allow the Main Artist to review and send.

The system must not falsely mark a message as delivered or read simply because WhatsApp was opened.

Official WhatsApp Business API integration may be introduced in a later release.

---

# 14. CLIENT AND EVENT MANAGEMENT

## 14.1 Client Records

Every Main Artist should have an independent client database.

Client records should include:

- Client name.
- Mobile number.
- Email.
- Address.
- Booking history.
- Event history.
- Internal notes.
- Total business value.
- Outstanding payments.

## 14.2 Client Ownership

The original Main Artist owns the client relationship and booking.

A Helper Artist must not automatically receive ownership of the client by participating in an event.

## 14.3 Event Records

Each event should contain:

- Unique event ID.
- Booking ID.
- Main Artist ID.
- Client ID.
- Event date or date range.
- Start and end time.
- Venue.
- Service requirements.
- Assigned artists.
- Completed services.
- Quotation.
- Final bill.
- Payment records.
- Event status.

## 14.4 Multiple Events Per Client

The system should allow one client to have multiple events.

For example:

- Engagement.
- Haldi.
- Mehndi.
- Wedding.
- Reception.

Each event should be independently manageable and billable.

The Main Artist should also be able to manage multiple clients and events on the same date, subject to availability.

---

# 15. NOTIFICATION SYSTEM

The system should provide in-app notifications.

Initial notifications should include:

- New booking enquiry.
- New client form submission.
- Booking approval or rejection.
- Quotation sent.
- Client quotation response.
- Booking confirmation.
- Booking cancellation.
- Helper invitation.
- Helper invitation acceptance or rejection.
- Upcoming event reminder.
- Helper service submission.
- Service approval or rejection.
- Payment record added.

Future notification channels may include:

- Email.
- SMS.
- WhatsApp Business API.
- Push notifications.

---

# 16. ARTIST DASHBOARD

Every artist shall have a personalized dashboard.

## 16.1 Dashboard Summary

The dashboard should display:

- Total enquiries.
- Pending enquiries.
- Confirmed bookings.
- Upcoming events.
- Today's events.
- Pending helper invitations.
- Upcoming helper assignments.
- Pending service approvals.
- Total invoiced amount.
- Payments received.
- Outstanding balances.

## 16.2 Dashboard Navigation

Recommended navigation:

1. Overview.
2. My Profile.
3. Public Marketplace Profile.
4. Services & Pricing.
5. Clients.
6. Booking Enquiries.
7. Bookings.
8. Calendar.
9. Events.
10. Collaborations.
11. Helpers.
12. Service Records.
13. Quotations.
14. Invoices.
15. Payments.
16. Reports.
17. Notifications.
18. Settings.

The navigation should adapt according to user permissions.

---

# 17. SUPER ADMIN PANEL

The platform should have a separate administrative interface.

## 17.1 Admin Dashboard

Display:

- Total registered artists.
- Active artists.
- Suspended accounts.
- Published artist profiles.
- Total booking enquiries.
- Confirmed bookings, where visible in aggregated reporting.
- Platform activity.
- Subscription statistics when enabled.

## 17.2 Artist Management

Admin should be able to:

- Search artists.
- View artist registration status.
- View public profile information.
- Suspend accounts.
- Reactivate accounts.
- Handle reported profiles.
- Manage account restrictions.

## 17.3 Category Management

Admin should be able to:

- Create categories.
- Edit categories.
- Disable categories.
- Create subcategories.
- Configure category visibility.
- Control the marketplace category structure.

## 17.4 Platform Configuration

Admin should manage:

- Website settings.
- Branding.
- Marketplace configuration.
- Notification settings.
- Terms and conditions.
- Privacy policy.
- Subscription configuration.
- Support information.

---

# 18. FUTURE SUBSCRIPTION MANAGEMENT

The platform shall initially be free to use.

However, the system architecture must support future subscription monetization.

Possible future plans:

- Free Plan.
- Monthly Subscription.
- Annual Subscription.
- Premium Artist Plan.

Subscription functionality may include:

- Subscription plans.
- Plan limits.
- Subscription start and end dates.
- Renewal status.
- Trial period.
- Expiry notifications.
- Feature restrictions.
- Payment history.

The database should support subscription records from the beginning, even if subscription payments are not implemented in the initial release.

Account suspension due to subscription expiry should not result in automatic deletion of artist data.

---

# 19. DATABASE ARCHITECTURE REQUIREMENTS

The system should use a relational database with clearly defined relationships.

The following entities are recommended.

## 19.1 Authentication and User Entities

- users
- artist_profiles
- user_roles
- user_verifications
- user_sessions
- account_statuses

## 19.2 Marketplace Entities

- artist_portfolios
- artist_service_areas
- service_categories
- service_subcategories
- artist_services
- artist_service_prices

## 19.3 Client and Booking Entities

- clients
- booking_links
- booking_enquiries
- enquiry_participants
- participant_service_requirements
- bookings
- booking_status_history

## 19.4 Calendar Entities

- artist_availability
- availability_blocks
- calendar_events
- event_schedules
- booking_conflicts

## 19.5 Event and Collaboration Entities

- events
- event_participants
- event_artist_assignments
- helper_invitations
- assigned_services
- service_execution_records
- service_execution_approvals

## 19.6 Quotation and Financial Entities

- quotations
- quotation_items
- quotation_versions
- invoices
- invoice_items
- payments
- payment_adjustments
- refunds

## 19.7 Platform Entities

- notifications
- audit_logs
- platform_settings
- subscription_plans
- artist_subscriptions
- support_tickets
- reports

## 19.8 Important Database Relationships

The architecture should enforce the following relationships:

1. One user can have one independent artist profile.
2. One artist can manage multiple clients.
3. One client can have multiple bookings.
4. One booking can contain multiple events.
5. One event can have multiple assigned artists.
6. One event can contain multiple service requirements.
7. One event can contain multiple completed service records.
8. One service record belongs to one performing artist.
9. One event can have multiple helper assignments.
10. One booking can have multiple quotations.
11. One finalized invoice can contain multiple service items.
12. One invoice can have multiple payment records.

Every private record must contain appropriate ownership information.

The database must enforce tenant isolation and event-level access restrictions at the backend level, not merely by hiding information in the frontend.

---

# 20. CORE BUSINESS RULES

The following rules are mandatory.

**BR-001:** Every artist must have a unique username.

**BR-002:** Artists can activate accounts without prior administrator approval.

**BR-003:** Each artist owns their independent clients and original bookings.

**BR-004:** Helpers must be existing registered artist accounts.

**BR-005:** Helpers can participate in multiple artists' events.

**BR-006:** One artist can be both a Main Artist and a Helper Artist.

**BR-007:** Helpers only receive access to events assigned to them.

**BR-008:** A helper cannot access unrelated client records.

**BR-009:** The Main Artist owns the final client billing process.

**BR-010:** Helper-submitted service entries require Main Artist approval.

**BR-011:** Only approved service records can be included in the final bill.

**BR-012:** Multiple events can occur on one day if schedules do not conflict.

**BR-013:** Manual availability blocks must be respected during booking conflict checks.

**BR-014:** Confirmed bookings must appear in the appropriate artist calendars.

**BR-015:** Pending enquiries must not automatically block a date as a confirmed booking.

**BR-016:** Quotations and confirmed bookings must be treated as different states.

**BR-017:** Payment recording must be independent of invoice generation.

**BR-018:** The final bill must calculate approved services and additional charges accurately.

**BR-019:** WhatsApp sharing must not automatically imply message delivery.

**BR-020:** No artist should be able to access another artist's private CRM records without explicit authorization.

**BR-021:** All important changes to bookings, quotations, approvals and invoices must be auditable.

**BR-022:** Cancelled bookings must not silently delete their associated financial or historical records.

---

# 21. NON-FUNCTIONAL REQUIREMENTS

## 21.1 Security

- Secure password hashing.
- HTTPS communication.
- Role-based access control.
- Tenant-level data isolation.
- Event-level authorization.
- Protection against unauthorized data access.
- Secure booking link tokens.
- Rate limiting.
- Input validation.
- Protection against common web application vulnerabilities.
- Audit logging for sensitive operations.

## 21.2 Performance

Recommended initial performance targets:

- Standard dashboard pages should load within approximately 3 seconds under normal conditions.
- Search results should be returned within approximately 2 seconds under normal conditions.
- Booking form submission should provide a response within approximately 3 seconds under normal conditions.
- Calendar queries should be optimized for date ranges.

These are initial targets and should be validated through load testing.

## 21.3 Scalability

The application should support:

- Multiple independent artists.
- Increasing client records.
- Large portfolio galleries.
- Multiple simultaneous bookings.
- Multiple helpers.
- Future subscription plans.
- Future payment integrations.

## 21.4 Reliability

- Database backup procedures.
- Error logging.
- Monitoring.
- Transaction-safe financial operations.
- Recovery procedures.
- Protection against duplicate submissions.

## 21.5 Responsive Design

The platform should work on:

- Desktop computers.
- Laptops.
- Tablets.
- Android smartphones.
- iPhones.

The artist CRM should be designed with mobile-first usability because artists may frequently update events while working at venues.

## 21.6 Data Privacy

- Clients' personal information must remain private.
- Helpers must only access assigned event information.
- Public artist profiles must not expose private information.
- Data deletion and retention policies must be defined.
- Sensitive information must be protected in transit and at rest where appropriate.

## 21.7 Localization

The initial release should support:

- Indian mobile numbers.
- Indian Rupees (INR).
- Indian date and time conventions.
- Asia/Kolkata timezone as the default.

The architecture should support additional currencies and time zones in the future.

---

# 22. IMPORTANT EDGE CASES

The development team must consider the following scenarios.

1. Two clients submit enquiries for the same date simultaneously.
2. An artist receives a new enquiry after confirming another booking.
3. A helper accepts an event and later cancels their participation.
4. A helper is assigned to two overlapping events.
5. A booking date changes after helper assignments.
6. The Main Artist changes a service after sending a quotation.
7. The client rejects a quotation after it has been revised.
8. A helper submits duplicate service entries.
9. A Main Artist rejects a helper's submitted price.
10. An invoice has already been partially paid when a correction is required.
11. A booking is cancelled after an advance payment.
12. An artist's account is suspended while upcoming bookings exist.
13. An artist changes their username after distributing booking links.
14. An event spans multiple days.
15. Multiple artists collaborate on the same event.
16. A helper leaves an event after completing some assigned services.
17. A client submits an enquiry with incomplete information.
18. A client submits a booking form multiple times.
19. An artist becomes unavailable after receiving a pending enquiry.
20. Two different artists independently book the same helper for overlapping times.

The system should handle these cases without data loss, duplicate billing or unauthorized access.

---

# 23. ACCEPTANCE CRITERIA

The initial release shall be considered functionally acceptable when the following workflows work correctly.

## 23.1 Registration

- An artist can register successfully.
- Duplicate usernames are rejected.
- An artist can log in.
- An artist can complete their profile.
- A public profile can be published.

## 23.2 Marketplace

- Visitors can search for artists.
- Visitors can view public artist profiles.
- Visitors can browse services.
- Visitors can access booking enquiry forms.

## 23.3 Booking

- Artists can generate booking links.
- Clients can submit booking forms without creating accounts.
- Booking information appears in the correct artist dashboard.
- Artists can review and approve or reject enquiries.
- Confirmed bookings appear on calendars.

## 23.4 Calendar

- Artists can block dates manually.
- The system detects conflicting bookings.
- Non-overlapping events on the same date are allowed.
- Helper availability is checked before assignment confirmation.

## 23.5 Collaboration

- A Main Artist can invite another registered artist.
- The helper can accept or reject.
- Accepted assignments appear in the helper dashboard.
- Helpers cannot access unrelated bookings.
- Helpers can submit completed services.
- Main Artists can approve or reject submitted services.

## 23.6 Billing

- The system calculates service totals.
- The system includes approved helper charges.
- The Main Artist can generate the consolidated bill.
- Cash and UPI payments can be recorded.
- Partial and outstanding balances are calculated correctly.

## 23.7 WhatsApp

- The system generates a structured billing message.
- The correct client mobile number is used.
- The Main Artist can review the message.
- WhatsApp opens with the prepared message.
- The invoice remains saved in the CRM.

---

# 24. DEVELOPMENT PHASES

The project should be implemented in structured phases.

## Phase 1: Foundation and Authentication

- Project setup.
- Database architecture.
- User registration.
- Login and authentication.
- Artist profiles.
- Username validation.
- Role and permission system.

## Phase 2: Marketplace

- Public homepage.
- Artist directory.
- Artist profile pages.
- Search and filters.
- Portfolio gallery.
- Service listings.

## Phase 3: Client Enquiry and Booking

- Booking link generation.
- Dynamic client form.
- Client management.
- Booking enquiry dashboard.
- Booking approval workflow.
- Calendar management.
- Availability and conflict detection.

## Phase 4: Quotation and Pricing

- Artist service pricing.
- Custom services.
- Service subcategories.
- Quotation generation.
- Quotation revisions.
- Client quotation acceptance.

## Phase 5: Helper Collaboration

- Artist discovery.
- Collaboration invitations.
- Helper dashboard.
- Event assignments.
- Event-level permissions.
- Helper availability checks.
- Service completion submissions.
- Main Artist approvals.

## Phase 6: Billing and Payments

- Service execution records.
- Consolidated billing.
- Invoice generation.
- Cash and UPI payment records.
- Payment balance calculation.
- Invoice history.

## Phase 7: WhatsApp and Notifications

- WhatsApp message generation.
- WhatsApp sharing.
- In-app notifications.
- Booking reminders.
- Helper assignment notifications.

## Phase 8: Administration and Quality Assurance

- Super Admin dashboard.
- Artist management.
- Category management.
- Platform configuration.
- Security testing.
- Permission testing.
- Calendar conflict testing.
- Billing verification.
- Performance testing.
- Production deployment.

---

# 25. FEATURES RESERVED FOR FUTURE RELEASES

The following are not required for the initial release but should be considered in the architecture.

- Monthly and yearly artist subscriptions.
- Online payment gateway.
- Official WhatsApp Business API.
- Automated SMS notifications.
- Google Calendar synchronization.
- Client login and booking history.
- Artist ratings and reviews.
- Advanced marketplace ranking.
- Automated travel distance calculation.
- Advanced financial reports.
- Expense tracking.
- Helper compensation settlement.
- Automated commission management.
- Mobile applications.
- Multi-language support.
- Advanced analytics.

---

# 26. OPEN ARCHITECTURE DECISIONS

The following points need confirmation before the final database schema and implementation specification are frozen.

These are not reasons to delay architectural planning, but they must be resolved before their respective features are implemented.

1. **Booking confirmation:** Should client quotation acceptance automatically confirm the booking, or should the Main Artist give final confirmation?

2. **Advance payment:** Should an advance payment be mandatory for selected bookings, optional or completely controlled by the artist?

3. **Booking link security:** Should a booking link remain permanently active, or should artists be able to set an expiry date and disable it?

4. **Multiple event schedules:** Should one booking contain multiple events with different dates, times and locations? Recommended: Yes.

5. **Helper compensation:** Should helper compensation be recorded as an internal agreed amount, a client-visible service price, or both separately?

6. **Invoice corrections:** Should finalized invoices be corrected through revisions, credit notes or cancellation and reissue?

7. **Public pricing:** Should artists display their prices publicly or only share them through personalized quotations?

8. **Client communication:** Should clients receive an acknowledgement and quotation link through email/SMS, or will communication initially be handled through WhatsApp and the artist?

9. **Artist account suspension:** What should happen to existing confirmed bookings when an artist's account is suspended?

10. **Subscription restrictions:** When paid plans are introduced, which features should be limited by subscription tier?

Recommended defaults should be selected and documented before implementation.

---

# 27. FINAL SYSTEM ARCHITECTURE PRINCIPLES

The following principles are mandatory for the development team.

**1. Multi-Tenant Architecture**

Every artist must have an independent data ownership boundary.

**2. Independent Artist Accounts**

An artist can independently manage clients while also collaborating with other artists.

**3. Event-Level Collaboration**

Collaboration permissions should be granted only for specific assigned events.

**4. Main Artist Ownership**

The original booking owner controls client communication, quotations and consolidated billing.

**5. Approval-Based Financial Records**

Helper-submitted service records must be approved before being included in final billing.

**6. Separation of Enquiry, Booking and Event**

A client enquiry, a confirmed booking and an event execution record are different concepts and should not be incorrectly merged into one database record.

**7. Auditability**

Important changes must retain historical records.

**8. Future-Ready Architecture**

The initial system should support future subscription management, payment integrations, notifications and marketplace expansion without requiring a complete rewrite.

---

# 28. PROJECT COMPLETION DEFINITION

The initial project will be considered complete when a registered artist can:

1. Create an account.
2. Publish a professional marketplace profile.
3. Add services and pricing.
4. Generate a client enquiry link.
5. Receive a client booking enquiry.
6. Review the client's requirements.
7. Check availability and booking conflicts.
8. Approve or reject the enquiry.
9. Generate and share a quotation.
10. Confirm a mutually agreed booking.
11. Assign other registered artists to the event.
12. Allow helpers to view their assigned event information.
13. Record completed services.
14. Review and approve helper submissions.
15. Generate a consolidated invoice.
16. Record cash or UPI payments.
17. Calculate the remaining balance.
18. Generate and share a professional WhatsApp bill.
19. Maintain the complete booking and financial history.

At the same time, visitors must be able to discover artists through the public marketplace, and the Super Administrator must be able to manage the platform.

**END OF SOFTWARE REQUIREMENTS SPECIFICATION – VERSION 1.0** # TECHNICAL SYSTEM ARCHITECTURE, DATABASE DESIGN & UI/UX FUNCTIONAL SPECIFICATION

## Makeup Artist Marketplace & Multi-Artist CRM Platform

**Document Version:** 1.0  
**Reference Document:** SRS Version 1.0  
**Document Type:** Technical Architecture + Database Design + UI/UX Specification  
**Application Type:** Multi-Tenant SaaS Web Application  
**Target Platform:** Responsive Web Application  
**Initial Currency:** INR (₹)  
**Default Timezone:** Asia/Kolkata  
**Initial Payment Mode:** Manually recorded Cash and UPI  
**Architecture:** Modular, Role-Based, Multi-Tenant System

---

# DOCUMENT 2: SYSTEM ARCHITECTURE & DATABASE DESIGN

# 1. SYSTEM ARCHITECTURE OVERVIEW

## 1.1 Architecture Objective

The application must be developed using a scalable architecture that supports multiple independent makeup artists, public artist discovery, private CRM management, event collaboration, quotations, invoices and future subscription functionality.

The application must separate:

1. Public marketplace functionality.
2. Private artist CRM functionality.
3. Helper collaboration functionality.
4. Client enquiry functionality.
5. Financial and billing functionality.
6. Administrative functionality.

All modules should communicate through controlled backend services.

## 1.2 Recommended Technology Stack

The following is a recommended implementation stack. Equivalent technologies may be used if they meet the same requirements.

| Layer | Recommended Technology |
|---|---|
| Frontend | Next.js + React |
| Programming Language | TypeScript |
| UI Styling | Tailwind CSS |
| Component Library | shadcn/ui |
| Backend | NestJS or structured Next.js API backend |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Secure session-based authentication |
| Image Storage | AWS S3 or compatible object storage |
| Image Optimization | Image CDN |
| Background Jobs | Redis + BullMQ, when needed |
| API Format | REST API |
| Validation | Zod or equivalent |
| Deployment | Managed cloud infrastructure |
| Version Control | Git |
| API Documentation | OpenAPI / Swagger |

### Technology Selection Principles

- Use PostgreSQL as the primary relational database.
- Use TypeScript across frontend and backend.
- Use reusable UI components.
- Keep business logic separate from UI components.
- Use database transactions for financial and booking operations.
- Use object storage for portfolio images and documents.
- Avoid storing image files directly inside database records.
- Use a modular backend architecture.
- Maintain API documentation.

## 1.3 High-Level System Architecture

The architecture should follow this structure:

```text
                 PUBLIC USERS
                      |
                      v
             PUBLIC MARKETPLACE
                      |
                      v
              CLIENT BOOKING FORMS
                      |
                      v
              APPLICATION FRONTEND
                      |
           -------------------------
           |           |           |
           v           v           v
       ARTIST CRM   HELPER CRM   ADMIN PANEL
           |           |           |
           -------------------------
                      |
                      v
                BACKEND API
                      |
      -----------------------------------
      |         |          |            |
      v         v          v            v
   AUTH      BOOKING   COLLABORATION  BILLING
   SERVICE   SERVICE     SERVICE      SERVICE
      |         |          |            |
      -----------------------------------
                      |
                      v
                PostgreSQL
                      |
          --------------------------
          |            |           |
          v            v           v
       STORAGE      NOTIFICATIONS  BACKGROUND
       SERVICE       SERVICE        JOBS
          |
          v
      IMAGE / DOCUMENT STORAGE
```

## 1.4 Application Modules

The backend should be divided into independent functional modules.

| Module | Responsibility |
|---|---|
| Authentication | Registration, login, logout, password reset |
| User Management | Accounts, roles and account status |
| Artist Profile | Professional details and public profiles |
| Marketplace | Search, filters and artist discovery |
| Service Management | Categories, subcategories and artist services |
| Client Management | Client records and history |
| Booking Management | Enquiries, approvals and bookings |
| Calendar | Availability, events and conflicts |
| Event Management | Event details and schedules |
| Collaboration | Helper invitations and assignments |
| Service Execution | Completed service records |
| Quotation | Customized quotations and versions |
| Billing | Invoice generation |
| Payment | Manual cash and UPI records |
| Notifications | In-app notifications |
| WhatsApp | Message generation and sharing |
| Administration | Platform-level management |
| Subscription | Future subscription functionality |
| Audit | Historical activity and security records |

---

# 2. MULTI-TENANT ARCHITECTURE

## 2.1 Tenant Concept

Every independent artist account should function as an individual tenant.

Example:

- Artist A has their own clients and bookings.
- Artist B has their own clients and bookings.
- Artist C has their own clients and bookings.

All three artists use the same platform and database infrastructure, but their private data must remain separated.

## 2.2 Tenant Ownership

Each private CRM record should contain an appropriate owner or tenant reference.

Example:

```text
Artist A
  |
  |-- Clients
  |-- Bookings
  |-- Events
  |-- Quotations
  |-- Invoices
  |-- Payments

Artist B
  |
  |-- Clients
  |-- Bookings
  |-- Events
  |-- Quotations
  |-- Invoices
  |-- Payments
```

## 2.3 Important Collaboration Exception

An artist may participate in another artist's event.

For example:

Artist A owns Booking 101.

Artist B is invited to provide hairstyling.

Artist B must receive permission to access only the assigned event information.

Artist B must not receive ownership of Booking 101.

The database must distinguish:

- Record ownership.
- Event ownership.
- Event assignment.
- Assigned service responsibility.

## 2.4 Tenant Security Rules

Every private API request must verify:

1. Authenticated user.
2. User account status.
3. User role.
4. Tenant ownership.
5. Event assignment, where applicable.
6. Specific operation permissions.

Do not rely on frontend restrictions alone.

The backend must independently enforce all permissions.

Recommended additional protection: PostgreSQL Row-Level Security for sensitive tenant-owned tables, alongside application-level authorization.

---

# 3. DATABASE DESIGN

## 3.1 Database Naming Convention

Use:

- Lowercase table names.
- Snake_case column names.
- UUID primary keys.
- Foreign keys for relationships.
- Created and updated timestamps.
- Appropriate indexes.
- Soft deletion where historical records must be retained.

Recommended standard columns:

```text
id UUID PRIMARY KEY
created_at TIMESTAMPTZ
updated_at TIMESTAMPTZ
```

Use `deleted_at` for records that require soft deletion.

Money should use `NUMERIC(12,2)` or equivalent exact decimal storage, never floating-point calculations.

All financial records should store their currency explicitly or inherit it from a clearly defined invoice-level currency.

## 3.2 Authentication and User Tables

### Table: users

Stores all registered accounts.

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| full_name | VARCHAR(150) | User name |
| username | VARCHAR(50) | Unique username |
| email | VARCHAR(255) | Email |
| phone | VARCHAR(20) | Mobile number |
| password_hash | TEXT | Hashed password |
| status | ENUM | Active, Suspended, Deleted |
| email_verified_at | TIMESTAMPTZ | Verification time |
| phone_verified_at | TIMESTAMPTZ | Verification time |
| last_login_at | TIMESTAMPTZ | Last login |
| created_at | TIMESTAMPTZ | Creation time |
| updated_at | TIMESTAMPTZ | Update time |

Important constraints:

- Unique normalized username.
- Unique normalized email, if email is required.
- Unique normalized phone, if one account per phone is required.
- Password must never be stored as plain text.

### Table: roles

| Column | Type |
|---|---|
| id | UUID |
| name | VARCHAR(50) |
| description | TEXT |

Initial roles:

- SUPER_ADMIN
- ARTIST

A registered ARTIST can perform both Main Artist and Helper Artist functions depending on event assignments.

Do not create separate user accounts or authentication roles for Main Artist and Helper Artist.

### Table: user_roles

| Column | Type |
|---|---|
| id | UUID |
| user_id | UUID |
| role_id | UUID |

### Table: artist_profiles

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | Artist account |
| display_name | VARCHAR(150) | Public name |
| bio | TEXT | Biography |
| profile_image | TEXT | Image storage key |
| cover_image | TEXT | Cover storage key |
| address | TEXT | Private address |
| city | VARCHAR(100) | City |
| state | VARCHAR(100) | State |
| postal_code | VARCHAR(20) | Postal code |
| country | VARCHAR(100) | Country |
| experience_years | INTEGER | Experience |
| public_profile_status | ENUM | Draft, Published, Hidden |
| is_verified | BOOLEAN | Verification status |
| created_at | TIMESTAMPTZ | Creation |
| updated_at | TIMESTAMPTZ | Update |

Unique constraint: One artist profile per user.

### Table: artist_portfolios

| Column | Type |
|---|---|
| id | UUID |
| artist_id | UUID |
| image_key | TEXT |
| title | VARCHAR(150) |
| description | TEXT |
| display_order | INTEGER |
| is_public | BOOLEAN |

### Table: artist_service_areas

Stores areas where an artist is willing to provide services.

| Column | Type |
|---|---|
| id | UUID |
| artist_id | UUID |
| city | VARCHAR(100) |
| state | VARCHAR(100) |
| postal_code | VARCHAR(20) |
| travel_available | BOOLEAN |

---

# 4. SERVICE DATABASE

### Table: service_categories

Stores platform-level service categories.

| Column | Type |
|---|---|
| id | UUID |
| name | VARCHAR(150) |
| slug | VARCHAR(150) |
| description | TEXT |
| image_key | TEXT |
| status | ENUM |
| display_order | INTEGER |

### Table: service_subcategories

Stores nested services.

| Column | Type |
|---|---|
| id | UUID |
| category_id | UUID |
| parent_id | UUID, nullable |
| name | VARCHAR(150) |
| description | TEXT |
| status | ENUM |

The `parent_id` allows flexible nested structures.

### Table: artist_services

| Column | Type |
|---|---|
| id | UUID |
| artist_id | UUID |
| category_id | UUID, nullable |
| subcategory_id | UUID, nullable |
| custom_service_name | VARCHAR(150), nullable |
| description | TEXT |
| standard_price | NUMERIC(12,2) |
| pricing_unit | VARCHAR(50) |
| estimated_duration_minutes | INTEGER |
| is_custom | BOOLEAN |
| is_active | BOOLEAN |

Example pricing units:

- Per person.
- Per hand.
- Per figure.
- Per event.
- Per hour.
- Custom.

### Table: artist_service_prices

Stores optional detailed pricing for different service variants.

| Column | Type |
|---|---|
| id | UUID |
| artist_service_id | UUID |
| variant_name | VARCHAR(150) |
| price | NUMERIC(12,2) |
| unit | VARCHAR(50) |

This allows an artist to define different prices for bridal makeup, party makeup, one-side mehndi, two-side mehndi and other variants.

---

# 5. CLIENT AND BOOKING DATABASE

### Table: clients

Each client record belongs to the Main Artist who created or owns the relationship.

| Column | Type |
|---|---|
| id | UUID |
| owner_artist_id | UUID |
| full_name | VARCHAR(150) |
| phone | VARCHAR(20) |
| email | VARCHAR(255) |
| address | TEXT |
| city | VARCHAR(100) |
| notes | TEXT |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |

The same real-world client may have separate CRM records under different artists. Do not merge their private records automatically.

### Table: booking_links

| Column | Type |
|---|---|
| id | UUID |
| artist_id | UUID |
| token_hash | TEXT |
| title | VARCHAR(150) |
| form_configuration | JSONB |
| expires_at | TIMESTAMPTZ |
| is_active | BOOLEAN |
| created_at | TIMESTAMPTZ |

Use random, sufficiently long tokens.

Only store a secure token hash in the database where practical.

### Table: booking_enquiries

| Column | Type |
|---|---|
| id | UUID |
| enquiry_number | VARCHAR(50) |
| artist_id | UUID |
| client_id | UUID, nullable |
| booking_link_id | UUID |
| event_name | VARCHAR(150) |
| event_start_date | DATE |
| event_end_date | DATE |
| event_location | TEXT |
| city | VARCHAR(100) |
| start_time | TIME, nullable |
| end_time | TIME, nullable |
| client_notes | TEXT |
| status | ENUM |
| submitted_at | TIMESTAMPTZ |

### Table: enquiry_participants

| Column | Type |
|---|---|
| id | UUID |
| enquiry_id | UUID |
| participant_name | VARCHAR(150), nullable |
| participant_type | VARCHAR(100) |
| quantity | INTEGER |
| notes | TEXT |

### Table: participant_service_requirements

| Column | Type |
|---|---|
| id | UUID |
| participant_id | UUID |
| service_category_id | UUID, nullable |
| subcategory_id | UUID, nullable |
| custom_service_name | VARCHAR(150), nullable |
| quantity | INTEGER |
| notes | TEXT |

For group submissions, allow a participant group with a quantity instead of forcing clients to enter every person's name.

### Table: booking_status_history

| Column | Type |
|---|---|
| id | UUID |
| enquiry_id | UUID |
| previous_status | VARCHAR(50) |
| new_status | VARCHAR(50) |
| changed_by | UUID |
| remarks | TEXT |
| created_at | TIMESTAMPTZ |

---

# 6. BOOKING, EVENT AND CALENDAR DATABASE

### Table: bookings

Represents the commercial booking owned by the Main Artist.

| Column | Type |
|---|---|
| id | UUID |
| booking_number | VARCHAR(50) |
| owner_artist_id | UUID |
| client_id | UUID |
| enquiry_id | UUID, nullable |
| status | ENUM |
| confirmation_date | TIMESTAMPTZ |
| confirmed_by | UUID, nullable |
| internal_notes | TEXT |
| created_at | TIMESTAMPTZ |
| updated_at | TIMESTAMPTZ |

### Table: events

Represents individual event schedules within a booking.

| Column | Type |
|---|---|
| id | UUID |
| booking_id | UUID |
| owner_artist_id | UUID |
| event_name | VARCHAR(150) |
| event_date | DATE |
| start_time | TIME |
| end_time | TIME |
| timezone | VARCHAR(50) |
| venue_address | TEXT |
| city | VARCHAR(100) |
| latitude | DECIMAL, nullable |
| longitude | DECIMAL, nullable |
| status | ENUM |
| notes | TEXT |

One booking can have multiple events.

Example:

Booking: Wedding of Client A.

- Event 1: Mehndi.
- Event 2: Haldi.
- Event 3: Wedding.
- Event 4: Reception.

### Table: artist_availability

| Column | Type |
|---|---|
| id | UUID |
| artist_id | UUID |
| availability_date | DATE |
| start_time | TIME, nullable |
| end_time | TIME, nullable |
| status | ENUM |
| notes | TEXT |

### Table: availability_blocks

| Column | Type |
|---|---|
| id | UUID |
| artist_id | UUID |
| start_datetime | TIMESTAMPTZ |
| end_datetime | TIMESTAMPTZ |
| reason | VARCHAR(255) |

### Table: event_artist_assignments

This table controls collaboration and event-level access.

| Column | Type |
|---|---|
| id | UUID |
| event_id | UUID |
| artist_id | UUID |
| assigned_by | UUID |
| assignment_role | ENUM |
| status | ENUM |
| invited_at | TIMESTAMPTZ |
| accepted_at | TIMESTAMPTZ |
| notes | TEXT |

Suggested assignment roles:

- MAIN_ARTIST
- HELPER_ARTIST

Suggested statuses:

- PENDING
- ACCEPTED
- REJECTED
- CANCELLED
- COMPLETED

Add a unique constraint on event and artist combination.

### Table: assigned_services

| Column | Type |
|---|---|
| id | UUID |
| event_assignment_id | UUID |
| artist_service_id | UUID, nullable |
| service_name_snapshot | VARCHAR(150) |
| category_name_snapshot | VARCHAR(150) |
| quantity | INTEGER |
| agreed_amount | NUMERIC(12,2) |
| notes | TEXT |

Store service-name snapshots so historical event records do not change when the artist later renames a service.

---

# 7. SERVICE EXECUTION DATABASE

### Table: service_execution_records

| Column | Type |
|---|---|
| id | UUID |
| event_id | UUID |
| event_assignment_id | UUID |
| assigned_service_id | UUID, nullable |
| participant_id | UUID, nullable |
| performed_by_artist_id | UUID |
| service_name | VARCHAR(150) |
| category_name | VARCHAR(150) |
| subcategory_name | VARCHAR(150) |
| quantity | INTEGER |
| agreed_amount | NUMERIC(12,2) |
| actual_amount | NUMERIC(12,2) |
| status | ENUM |
| approval_status | ENUM |
| submitted_at | TIMESTAMPTZ |
| approved_by | UUID, nullable |
| approved_at | TIMESTAMPTZ, nullable |

### Table: service_execution_history

| Column | Type |
|---|---|
| id | UUID |
| execution_record_id | UUID |
| changed_by | UUID |
| old_values | JSONB |
| new_values | JSONB |
| reason | TEXT |
| created_at | TIMESTAMPTZ |

All financial modifications should be recorded.

---

# 8. QUOTATION DATABASE

### Table: quotations

| Column | Type |
|---|---|
| id | UUID |
| booking_id | UUID |
| owner_artist_id | UUID |
| quotation_number | VARCHAR(50) |
| version_number | INTEGER |
| subtotal | NUMERIC(12,2) |
| discount | NUMERIC(12,2) |
| additional_charges | NUMERIC(12,2) |
| total_amount | NUMERIC(12,2) |
| advance_required | NUMERIC(12,2) |
| currency | VARCHAR(3) |
| status | ENUM |
| valid_until | TIMESTAMPTZ |
| created_at | TIMESTAMPTZ |

### Table: quotation_items

| Column | Type |
|---|---|
| id | UUID |
| quotation_id | UUID |
| service_name | VARCHAR(150) |
| participant_description | TEXT |
| quantity | INTEGER |
| unit_price | NUMERIC(12,2) |
| total_price | NUMERIC(12,2) |
| performing_artist_id | UUID, nullable |

### Table: quotation_responses

| Column | Type |
|---|---|
| id | UUID |
| quotation_id | UUID |
| response | ENUM |
| client_name | VARCHAR(150) |
| responded_at | TIMESTAMPTZ |
| comments | TEXT |

A client response must be associated with the exact quotation version.

---

# 9. INVOICE AND PAYMENT DATABASE

### Table: invoices

| Column | Type |
|---|---|
| id | UUID |
| invoice_number | VARCHAR(50) |
| booking_id | UUID |
| owner_artist_id | UUID |
| client_id | UUID |
| subtotal | NUMERIC(12,2) |
| discount | NUMERIC(12,2) |
| additional_charges | NUMERIC(12,2) |
| grand_total | NUMERIC(12,2) |
| amount_paid | NUMERIC(12,2) |
| balance_due | NUMERIC(12,2) |
| currency | VARCHAR(3) |
| status | ENUM |
| finalized_at | TIMESTAMPTZ |
| created_at | TIMESTAMPTZ |

### Table: invoice_items

| Column | Type |
|---|---|
| id | UUID |
| invoice_id | UUID |
| service_execution_id | UUID, nullable |
| service_name | VARCHAR(150) |
| performing_artist_name | VARCHAR(150) |
| quantity | INTEGER |
| unit_price | NUMERIC(12,2) |
| total_price | NUMERIC(12,2) |

### Table: payments

| Column | Type |
|---|---|
| id | UUID |
| invoice_id | UUID |
| owner_artist_id | UUID |
| amount | NUMERIC(12,2) |
| payment_method | ENUM |
| transaction_reference | VARCHAR(150) |
| payment_date | TIMESTAMPTZ |
| notes | TEXT |
| recorded_by | UUID |
| created_at | TIMESTAMPTZ |

### Financial Rules

- Invoice totals must be calculated on the backend.
- Payment amounts must be validated.
- Payment entries must not be duplicated.
- The balance must be recalculated transactionally.
- Finalized invoices must be immutable.
- Corrections must use revisions or adjustment records.
- Helper compensation and client-facing service prices should be stored separately if they differ.

---

# 10. NOTIFICATION AND AUDIT DATABASE

### Table: notifications

| Column | Type |
|---|---|
| id | UUID |
| recipient_user_id | UUID |
| type | VARCHAR(100) |
| title | VARCHAR(255) |
| message | TEXT |
| related_entity_type | VARCHAR(100) |
| related_entity_id | UUID |
| is_read | BOOLEAN |
| created_at | TIMESTAMPTZ |

### Table: audit_logs

| Column | Type |
|---|---|
| id | UUID |
| actor_user_id | UUID |
| tenant_artist_id | UUID, nullable |
| action | VARCHAR(150) |
| entity_type | VARCHAR(100) |
| entity_id | UUID |
| old_values | JSONB |
| new_values | JSONB |
| ip_address | INET, nullable |
| created_at | TIMESTAMPTZ |

Audit logs should be append-only for ordinary application users.

### Table: subscriptions

| Column | Type |
|---|---|
| id | UUID |
| artist_id | UUID |
| plan_id | UUID |
| start_date | TIMESTAMPTZ |
| end_date | TIMESTAMPTZ |
| status | ENUM |
| created_at | TIMESTAMPTZ |

### Table: subscription_plans

| Column | Type |
|---|---|
| id | UUID |
| name | VARCHAR(100) |
| monthly_price | NUMERIC(12,2) |
| yearly_price | NUMERIC(12,2) |
| features | JSONB |
| status | ENUM |

Subscription payments can be introduced in a later phase.

---

# 11. DATABASE RELATIONSHIP DIAGRAM

The following is the logical entity relationship structure.

```mermaid
erDiagram
    USERS ||--|| ARTIST_PROFILES : owns
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : assigned
    USERS ||--o{ ARTIST_PORTFOLIOS : uploads

    ARTIST_PROFILES ||--o{ ARTIST_SERVICES : provides
    SERVICE_CATEGORIES ||--o{ ARTIST_SERVICES : classifies
    SERVICE_CATEGORIES ||--o{ SERVICE_SUBCATEGORIES : contains

    ARTIST_PROFILES ||--o{ CLIENTS : owns
    ARTIST_PROFILES ||--o{ BOOKING_LINKS : creates
    BOOKING_LINKS ||--o{ BOOKING_ENQUIRIES : receives

    BOOKING_ENQUIRIES ||--o{ ENQUIRY_PARTICIPANTS : contains
    ENQUIRY_PARTICIPANTS ||--o{ PARTICIPANT_SERVICE_REQUIREMENTS : requests

    CLIENTS ||--o{ BOOKINGS : has
    BOOKINGS ||--o{ EVENTS : contains
    EVENTS ||--o{ EVENT_ARTIST_ASSIGNMENTS : assigns
    ARTIST_PROFILES ||--o{ EVENT_ARTIST_ASSIGNMENTS : participates

    EVENT_ARTIST_ASSIGNMENTS ||--o{ ASSIGNED_SERVICES : receives
    EVENTS ||--o{ SERVICE_EXECUTION_RECORDS : records

    BOOKINGS ||--o{ QUOTATIONS : has
    QUOTATIONS ||--o{ QUOTATION_ITEMS : contains

    BOOKINGS ||--o{ INVOICES : generates
    INVOICES ||--o{ INVOICE_ITEMS : contains
    INVOICES ||--o{ PAYMENTS : receives
```

This is a logical diagram. The physical database should also include indexes, unique constraints, check constraints and tenant-isolation policies.

---

# 12. API ARCHITECTURE

## 12.1 API Standards

Use REST APIs with JSON responses.

Recommended prefix:

`/api/v1/`

Every API should:

- Authenticate requests where required.
- Validate input.
- Check authorization.
- Return consistent error structures.
- Support pagination for large collections.
- Log important operations.
- Use transactions for critical financial and booking operations.

## 12.2 Authentication APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /auth/register | Artist registration |
| POST | /auth/login | Login |
| POST | /auth/logout | Logout |
| POST | /auth/forgot-password | Password reset request |
| POST | /auth/reset-password | Reset password |
| POST | /auth/verify-email | Email verification |
| GET | /auth/me | Current user |

## 12.3 Artist APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /artists/me | Own profile |
| PUT | /artists/me | Update profile |
| GET | /artists/:username | Public artist profile |
| PUT | /artists/me/visibility | Public profile settings |
| POST | /artists/me/portfolio | Upload portfolio |
| DELETE | /artists/me/portfolio/:id | Delete portfolio image |

## 12.4 Marketplace APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /marketplace/artists | Artist listing |
| GET | /marketplace/categories | Categories |
| GET | /marketplace/artists/:username | Public profile |
| GET | /marketplace/search | Artist search |

## 12.5 Service APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /service-categories | Platform categories |
| POST | /artist-services | Create artist service |
| GET | /artist-services | List own services |
| PUT | /artist-services/:id | Update service |
| DELETE | /artist-services/:id | Disable service |

## 12.6 Booking APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /booking-links | Generate booking link |
| GET | /booking-links | List own links |
| POST | /public/book/:token | Submit client enquiry |
| GET | /enquiries | List enquiries |
| GET | /enquiries/:id | View enquiry |
| PATCH | /enquiries/:id/status | Update enquiry |
| POST | /enquiries/:id/convert | Convert to booking |
| GET | /bookings | List bookings |
| GET | /bookings/:id | Booking details |

## 12.7 Calendar APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /calendar | Retrieve calendar |
| POST | /availability | Set availability |
| POST | /availability/blocks | Block dates |
| DELETE | /availability/blocks/:id | Remove block |
| POST | /calendar/check-conflict | Check availability |

## 12.8 Collaboration APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /events/:id/invitations | Invite helper |
| GET | /collaborations | My assignments |
| POST | /collaborations/:id/accept | Accept invitation |
| POST | /collaborations/:id/reject | Reject invitation |
| POST | /collaborations/:id/cancel | Cancel assignment |
| GET | /events/:id/team | Event team |

## 12.9 Service Execution APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /events/:id/service-records | Submit completed service |
| GET | /events/:id/service-records | View service records |
| PATCH | /service-records/:id | Update submission |
| POST | /service-records/:id/approve | Approve entry |
| POST | /service-records/:id/reject | Reject entry |

## 12.10 Quotation and Billing APIs

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /bookings/:id/quotations | Create quotation |
| GET | /quotations/:id | View quotation |
| POST | /quotations/:id/send | Send quotation link |
| POST | /public/quotations/:token/respond | Client response |
| POST | /bookings/:id/invoices | Create invoice |
| POST | /invoices/:id/finalize | Finalize invoice |
| GET | /invoices/:id | Invoice details |
| POST | /invoices/:id/payments | Record payment |
| GET | /invoices/:id/payments | Payment history |
| POST | /invoices/:id/whatsapp-message | Generate WhatsApp message |

## 12.11 Admin APIs

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /admin/dashboard | Platform overview |
| GET | /admin/artists | Artist management |
| PATCH | /admin/artists/:id/status | Suspend/reactivate |
| POST | /admin/categories | Create category |
| PUT | /admin/categories/:id | Update category |
| GET | /admin/reports | Platform reports |

---

# 13. API SECURITY AND VALIDATION

The following rules must be implemented.

1. All private endpoints must require authentication.
2. Public marketplace endpoints may be accessible without authentication.
3. Booking submission must use a valid booking token.
4. Artist APIs must validate tenant ownership.
5. Helper APIs must validate accepted event assignment.
6. Only Main Artists can finalize invoices for their bookings.
7. Only Main Artists can approve helper service entries.
8. Financial calculations must be performed on the backend.
9. All sensitive state changes must be logged.
10. Rate limits must apply to authentication and public enquiry endpoints.
11. Use idempotency keys for sensitive submissions such as payments and booking creation where appropriate.
12. Prevent unauthorized object access by validating every requested resource.

---

# 14. BOOKING CONFLICT DETECTION LOGIC

## 14.1 Conflict Conditions

A new event conflicts with an existing event when:

`New Start < Existing End AND New End > Existing Start`

The calculation must also consider preparation and travel buffers.

Example:

Existing event: 09:00–12:00.

New event: 10:00–13:00.

Result: Conflict.

Existing event: 09:00–12:00.

New event: 13:00–16:00.

Result: No overlap, subject to configured buffers.

## 14.2 Conflict Checking Rules

Check:

- Main Artist availability.
- Helper availability.
- Confirmed event schedules.
- Manual blocked periods.
- Accepted helper assignments.
- Travel and preparation buffers.

Pending enquiries should be displayed as pending, not automatically treated as confirmed events.

## 14.3 Concurrent Booking Protection

Two requests must not be able to confirm overlapping schedules for the same artist simultaneously.

Use transactional validation and appropriate database-level scheduling constraints.

For PostgreSQL, consider exclusion constraints using timestamp ranges for confirmed assignments, with appropriate handling of status and buffer intervals.

---

# 15. FINANCIAL CALCULATION LOGIC

## 15.1 Quotation Calculation

```text
Line Total = Quantity × Unit Price

Subtotal = Sum of Line Totals

Quotation Total =
Subtotal
- Discount
+ Additional Charges
```

## 15.2 Final Invoice Calculation

```text
Approved Service Total =
Sum of Approved Service Records

Invoice Total =
Approved Service Total
- Discount
+ Additional Charges
```

## 15.3 Payment Calculation

```text
Total Paid = Sum of Valid Payment Records

Outstanding Balance =
Invoice Total - Total Paid
```

## 15.4 Helper Compensation

Helper compensation must be tracked separately from the client invoice.

Example:

Client-facing hairstyle service: ₹3,000.

Helper's agreed compensation: ₹2,000.

The Main Artist can charge ₹3,000 to the client while recording ₹2,000 as the helper's agreed compensation.

The platform should never automatically assume that the helper's compensation equals the client-facing price.

---

# 16. FILE AND IMAGE MANAGEMENT

Use object storage for:

- Artist profile pictures.
- Cover photographs.
- Portfolio images.
- Client reference images.
- Event attachments.
- Invoice PDFs, if generated.

Requirements:

- Validate file type.
- Limit file size.
- Generate secure upload URLs.
- Use private storage for non-public documents.
- Use public CDN access only for published images.
- Allow artists to delete or replace portfolio images.
- Restrict client and event attachments to authorized users.

Recommended image formats: WebP, JPEG and PNG.

---

# 17. DEPLOYMENT ARCHITECTURE

Recommended environments:

1. Development.
2. Staging.
3. Production.

Recommended deployment components:

- Frontend application.
- Backend API.
- PostgreSQL database.
- Object storage.
- Background job worker.
- Redis, if required.
- Monitoring and error logging.

Production requirements:

- HTTPS.
- Environment-based configuration.
- Automated database backups.
- Database migration management.
- Error monitoring.
- Access logs.
- Deployment rollback procedures.
- Scheduled backup restoration testing.

Never store production secrets in source code.

---

# 18. TESTING REQUIREMENTS

The development team must implement:

### Unit Testing

Test individual business rules:

- Username uniqueness.
- Booking status changes.
- Pricing calculations.
- Payment calculations.
- Service approvals.
- Conflict detection.

### Integration Testing

Test:

- Registration and login.
- Enquiry submission.
- Booking conversion.
- Helper assignment.
- Quotation creation.
- Invoice generation.
- Payment recording.

### Authorization Testing

Test that:

- Artist A cannot access Artist B's clients.
- Helper A cannot access unrelated events.
- Helper A cannot finalize an invoice.
- Main Artist can approve their helper entries.
- Suspended users cannot perform restricted actions.

### End-to-End Testing

Test the complete lifecycle from artist registration to final WhatsApp bill sharing.

---

# DOCUMENT 3: COMPLETE UI/UX FUNCTIONAL SPECIFICATION

# 19. DESIGN SYSTEM AND GENERAL INTERFACE

## 19.1 Design Objective

The application should have a premium, modern and professional appearance suitable for makeup artists and beauty professionals.

The interface should feel:

- Elegant.
- Minimal.
- Professional.
- Easy to navigate.
- Mobile-friendly.
- Visually organized.

## 19.2 Recommended Design Direction

Suggested design palette:

| Element | Suggested Color |
|---|---|
| Primary | Deep Rose / Burgundy |
| Secondary | Soft Blush |
| Background | Off White |
| Surface | White |
| Text | Charcoal |
| Success | Green |
| Warning | Amber |
| Error | Red |

Use a consistent design system rather than different colors for every screen.

## 19.3 Common Interface Components

The following components should be reusable:

- Sidebar.
- Top navigation.
- Breadcrumbs.
- Page headings.
- Buttons.
- Form inputs.
- Dropdowns.
- Date pickers.
- Calendar.
- Status badges.
- Data tables.
- Search bars.
- Filters.
- Confirmation dialogs.
- Toast notifications.
- Empty states.
- Loading indicators.
- Image uploaders.
- Pagination.
- Mobile navigation.

## 19.4 Responsive Layout

Desktop:

- Fixed or collapsible sidebar.
- Top navigation.
- Main content area.
- Optional contextual side panel.

Mobile:

- Compact top navigation.
- Bottom navigation or slide-out menu.
- Responsive cards.
- Full-width forms.
- Mobile-friendly calendars.
- Touch-friendly buttons.

---

# 20. PUBLIC MARKETPLACE UI

## Screen 1: Public Homepage

Route: `/`

Purpose: Introduce the platform and help visitors discover artists.

Sections:

1. Header.
2. Logo.
3. Navigation.
4. Search bar.
5. Main hero section.
6. Artist discovery section.
7. Service category section.
8. Featured artists.
9. How it works.
10. Artist registration call to action.
11. Footer.

Header buttons:

- Explore Artists.
- Join as Artist.
- Login.

Hero search fields:

- Artist or username.
- City.
- Service category.

Actions:

- Search Artists.
- Explore Categories.

## Screen 2: Artist Directory

Route: `/artists`

Purpose: Display publicly listed artists.

Components:

- Search input.
- Location filter.
- Category filter.
- Sort dropdown.
- Artist card grid.
- Pagination.

Artist card information:

- Profile photograph.
- Artist name.
- Username.
- City.
- Specialties.
- Starting price, if publicly enabled.
- View Profile button.
- Enquire button.

## Screen 3: Artist Public Profile

Route: `/artist/:username`

Sections:

1. Cover image.
2. Profile image.
3. Artist name.
4. Username.
5. Biography.
6. Location.
7. Experience.
8. Service categories.
9. Services and prices.
10. Portfolio gallery.
11. Service areas.
12. Booking enquiry button.

Buttons:

- Send Enquiry.
- View Portfolio.
- Share Profile.

Only publicly enabled information should be displayed.

## Screen 4: Service Category Listing

Route: `/categories/:slug`

Components:

- Category heading.
- Category description.
- Related artists.
- Location filter.
- Search and sorting.

---

# 21. AUTHENTICATION UI

## Screen 5: Artist Registration

Route: `/register`

Fields:

- Full name.
- Username.
- Email.
- Mobile number.
- Password.
- Confirm password.
- Terms acceptance.

Buttons:

- Check Username.
- Register.
- Login.

Validation:

- Username must be unique.
- Email must follow valid format.
- Mobile number must be valid.
- Password must satisfy security requirements.
- Required terms must be accepted.

After registration:

Redirect to profile completion.

## Screen 6: Login

Route: `/login`

Fields:

- Email, mobile or username.
- Password.

Buttons:

- Login.
- Forgot Password.
- Create Account.

## Screen 7: Forgot Password

Route: `/forgot-password`

Fields:

- Registered email or mobile.

Actions:

- Send verification.
- Reset password.

---

# 22. ARTIST PROFILE MANAGEMENT UI

## Screen 8: Profile Completion Wizard

Route: `/dashboard/profile/setup`

Recommended steps:

**Step 1: Basic Information**

- Display name.
- Username.
- Profile photo.
- Cover photo.

**Step 2: Professional Details**

- Biography.
- Experience.
- Specialties.
- Professional categories.

**Step 3: Contact Information**

- Mobile.
- Email.
- Address.
- City.
- State.
- Postal code.

**Step 4: Services**

- Select platform categories.
- Select subcategories.
- Add custom services.
- Set pricing.

**Step 5: Portfolio**

- Upload images.
- Add image titles.
- Set display order.

**Step 6: Publish Profile**

- Preview profile.
- Select public visibility.
- Publish.

Buttons:

- Previous.
- Save Draft.
- Next.
- Publish Profile.

## Screen 9: Edit Profile

Route: `/dashboard/profile`

Sections:

- Personal information.
- Professional information.
- Contact details.
- Portfolio.
- Service locations.
- Public visibility.

Buttons:

- Save Changes.
- Preview Public Profile.

## Screen 10: Portfolio Manager

Route: `/dashboard/portfolio`

Features:

- Image grid.
- Upload images.
- Edit titles.
- Delete images.
- Reorder images.
- Publish/unpublish images.

---

# 23. ARTIST DASHBOARD UI

## Screen 11: Main Dashboard

Route: `/dashboard`

The dashboard should provide an overview of business operations.

### Summary Cards

- Total Enquiries.
- Pending Requests.
- Confirmed Bookings.
- Upcoming Events.
- Pending Helper Approvals.
- Total Revenue.
- Amount Received.
- Outstanding Amount.

### Dashboard Sections

**Upcoming Events**

Display:

- Client name.
- Event date.
- Event time.
- Location.
- Assigned helpers.
- Booking status.

**Recent Enquiries**

Display:

- Client name.
- Event date.
- Enquiry received.
- Status.
- View button.

**Pending Helper Actions**

Display:

- Helper name.
- Event.
- Submitted services.
- Pending approvals.

**Quick Actions**

Buttons:

- New Booking Link.
- Add Client.
- Add Event.
- Add Service.
- View Calendar.
- Generate Invoice.

---

# 24. SERVICE MANAGEMENT UI

## Screen 12: Service List

Route: `/dashboard/services`

Table columns:

- Service Name.
- Category.
- Subcategory.
- Standard Price.
- Pricing Unit.
- Duration.
- Status.
- Actions.

Buttons:

- Add Service.
- Edit.
- Disable.
- View Pricing.

## Screen 13: Add/Edit Service

Route: `/dashboard/services/new`

Fields:

- Service name.
- Platform category.
- Subcategory.
- Description.
- Price.
- Pricing unit.
- Duration.
- Optional image.
- Active status.

If Custom Service is selected:

- Custom service name becomes mandatory.
- Category association becomes optional.

## Screen 14: Service Pricing Manager

Route: `/dashboard/services/:id/pricing`

Features:

- Add variants.
- Set variant pricing.
- Edit standard pricing.
- Configure quantity units.
- Enable or disable variants.

---

# 25. CLIENT MANAGEMENT UI

## Screen 15: Client List

Route: `/dashboard/clients`

Table columns:

- Client Name.
- Mobile.
- City.
- Total Bookings.
- Last Booking.
- Outstanding Balance.
- Actions.

Features:

- Search.
- Filter.
- Sort.
- Pagination.

Buttons:

- Add Client.
- View.
- Edit.
- View History.

## Screen 16: Add/Edit Client

Route: `/dashboard/clients/new`

Fields:

- Full name.
- Mobile number.
- Email.
- Address.
- City.
- Notes.

Buttons:

- Save Client.
- Cancel.

## Screen 17: Client Details

Route: `/dashboard/clients/:id`

Sections:

- Client profile.
- Booking history.
- Event history.
- Quotations.
- Invoices.
- Payment history.
- Internal notes.

The information must be restricted to the owning artist.

---

# 26. BOOKING LINK MANAGEMENT UI

## Screen 18: Booking Links

Route: `/dashboard/booking-links`

Display:

- Link title.
- Unique URL.
- Created date.
- Submission count.
- Expiration.
- Status.

Buttons:

- Create Link.
- Copy Link.
- Share WhatsApp.
- Edit.
- Disable.

## Screen 19: Create Booking Link

Route: `/dashboard/booking-links/new`

Fields:

- Link title.
- Form description.
- Enabled fields.
- Required fields.
- Expiry date.
- Active status.

Optional settings:

- Allow multiple submissions.
- Ask for event address.
- Ask for participant counts.
- Ask for individual service selections.
- Allow reference image uploads.

Buttons:

- Preview Form.
- Save Link.
- Copy Link.

---

# 27. PUBLIC CLIENT BOOKING FORM UI

## Screen 20: Client Enquiry Form

Route: `/book/:token`

The form should be mobile-first and must not require a client account.

### Section 1: Artist Information

Display:

- Artist profile photograph.
- Artist name.
- Artist specialties.

### Section 2: Client Details

Fields:

- Client name.
- Mobile number.
- Email, optional.

### Section 3: Event Details

Fields:

- Event name.
- Event date.
- Start time.
- End time.
- Event location.
- City.
- Number of event days.

For multi-day events, provide an Add Event Date button.

### Section 4: Participant Details

Allow the client to add participant groups.

Example:

| Participant Type | Quantity |
|---|---:|
| Bride | 1 |
| Side Person | 5 |
| Family Member | 3 |

Buttons:

- Add Participant Group.
- Remove Group.

### Section 5: Service Requirements

For each participant group:

- Makeup checkbox.
- Hairstyle checkbox.
- Mehndi checkbox.
- Other services.
- Subcategory selection.
- Quantity.
- Additional instructions.

### Section 6: Additional Requirements

Fields:

- Reference photographs.
- Special requests.
- Additional comments.

### Section 7: Review and Submit

Display the entered details.

Buttons:

- Edit Details.
- Submit Enquiry.

After submission:

Display a success page with enquiry reference number and acknowledgement.

The success page must clearly state that the request is not yet a confirmed booking.

---

# 28. BOOKING MANAGEMENT UI

## Screen 21: Booking Enquiries

Route: `/dashboard/enquiries`

Use a tab-based interface:

- All.
- New.
- Under Review.
- Availability Approved.
- Quotation Sent.
- Negotiation.
- Awaiting Confirmation.
- Rejected.

Table columns:

- Enquiry Number.
- Client Name.
- Event Date.
- Location.
- Received Date.
- Status.
- Actions.

Actions:

- View.
- Approve Availability.
- Reject.
- Create Quotation.

## Screen 22: Enquiry Details

Route: `/dashboard/enquiries/:id`

Sections:

1. Client information.
2. Event information.
3. Participant counts.
4. Requested services.
5. Reference photographs.
6. Availability information.
7. Internal notes.
8. Status history.

Buttons:

- Approve Availability.
- Reject.
- Request More Information.
- Create Quotation.
- Convert to Booking.

## Screen 23: Booking List

Route: `/dashboard/bookings`

Filters:

- Confirmed.
- Awaiting Confirmation.
- Completed.
- Cancelled.

Display:

- Booking number.
- Client.
- Event count.
- Next event date.
- Total quotation amount.
- Payment status.

## Screen 24: Booking Details

Route: `/dashboard/bookings/:id`

Tabs:

1. Overview.
2. Events.
3. Client.
4. Services.
5. Collaborators.
6. Quotations.
7. Invoices.
8. Payments.
9. Activity History.

Actions:

- Edit Booking.
- Add Event.
- Confirm Booking.
- Cancel Booking.
- Add Helper.
- Create Quotation.

---

# 29. CALENDAR UI

## Screen 25: Artist Calendar

Route: `/dashboard/calendar`

Views:

- Month.
- Week.
- Day.
- Agenda.

Calendar event colors should indicate statuses.

Suggested status distinctions:

- Pending enquiry.
- Confirmed booking.
- Personal unavailable time.
- Helper assignment.

Clicking an event should open its detail panel.

Filters:

- My Bookings.
- Helper Assignments.
- Pending Enquiries.
- Unavailable Periods.

Buttons:

- Block Date.
- Set Availability.
- Add Event.
- Today.

## Screen 26: Availability Manager

Route: `/dashboard/availability`

Features:

- Working hours.
- Weekly availability.
- Specific date availability.
- Blocked periods.
- Travel buffer.
- Preparation buffer.

Buttons:

- Save Availability.
- Add Block.
- Remove Block.

---

# 30. QUOTATION UI

## Screen 27: Create Quotation

Route: `/dashboard/bookings/:id/quotation/new`

Sections:

**Client and Event Details**

Automatically populate from booking information.

**Service Selection**

Allow the Main Artist to add services from the artist service list.

Columns:

- Service.
- Participant.
- Quantity.
- Unit price.
- Total.

**Additional Charges**

- Travel.
- Accommodation.
- Extra charges.
- Discounts.

**Payment Terms**

- Advance amount.
- Remaining payment.
- Due date.
- Terms and conditions.

**Quotation Preview**

Display a printable quotation.

Buttons:

- Save Draft.
- Preview.
- Send Quotation.
- Create New Version.

## Screen 28: Quotation History

Route: `/dashboard/bookings/:id/quotations`

Display:

- Quotation number.
- Version.
- Date.
- Amount.
- Status.
- Client response.

Buttons:

- View.
- Revise.
- Copy Link.

## Screen 29: Public Quotation View

Route: `/quote/:secure-token`

This page is accessible to the client without registration.

Display:

- Artist information.
- Client name.
- Event details.
- Service breakdown.
- Price breakdown.
- Payment terms.
- Total amount.

Buttons:

- Accept Quotation.
- Reject Quotation.
- Request Changes.

Acceptance should require an explicit confirmation action.

The backend must record the accepted quotation version and timestamp.

---

# 31. COLLABORATION UI

## Screen 30: Helper Management

Route: `/dashboard/collaborators`

Display:

- Collaborator name.
- Username.
- Profile image.
- Collaboration history.
- Pending invitations.
- Active assignments.

Buttons:

- Find Artist.
- Invite to Event.
- View Profile.

## Screen 31: Find Helper Artist

Route: `/dashboard/collaborators/search`

Search fields:

- Artist name.
- Username.
- Mobile number, where permitted.

Results:

- Artist photograph.
- Name.
- Username.
- Location.
- Categories.
- Profile link.

Button:

- Invite.

## Screen 32: Send Helper Invitation

Route: `/dashboard/events/:id/invite`

Display:

- Event details.
- Event date.
- Event time.
- Location.
- Artist being invited.

Assignment fields:

- Services to be assigned.
- Participant allocation.
- Expected working time.
- Agreed compensation.
- Additional instructions.

Buttons:

- Send Invitation.
- Cancel.

## Screen 33: Helper Invitation Details

Route: `/dashboard/collaborations/:id`

Display:

- Main Artist.
- Event details.
- Assigned services.
- Expected time.
- Location.
- Compensation information if shared.

Buttons:

- Accept Invitation.
- Reject Invitation.

After acceptance, the event should appear in the Helper Artist's portal.

## Screen 34: Helper Dashboard

Route: `/dashboard/helper`

Summary cards:

- Pending Invitations.
- Upcoming Assignments.
- Today's Events.
- Completed Assignments.
- Pending Service Submissions.

Sections:

- Upcoming events.
- Recent assignments.
- Pending approvals.
- Assignment history.

A helper should not see the Main Artist's full CRM.

---

# 32. EVENT AND SERVICE EXECUTION UI

## Screen 35: Event Details

Route: `/dashboard/events/:id`

Tabs:

- Overview.
- Client Details.
- Schedule.
- Assigned Artists.
- Services.
- Service Execution.
- Billing.
- Activity.

Overview:

- Client name.
- Event date.
- Time.
- Venue.
- Main Artist.
- Assigned helpers.
- Booking status.

## Screen 36: Assigned Service Details

Route: `/dashboard/events/:id/my-assignment`

For helpers, display only their assigned information.

Fields:

- Service name.
- Participant.
- Category.
- Subcategory.
- Quantity.
- Agreed charge.
- Completion status.

Buttons:

- Mark In Progress.
- Mark Completed.
- Submit Service Details.

## Screen 37: Submit Completed Service

Route: `/dashboard/events/:id/service-records/new`

Fields:

- Participant.
- Service.
- Subcategory.
- Quantity.
- Agreed amount.
- Actual charge.
- Completion date.
- Notes.

Buttons:

- Save Draft.
- Submit for Approval.

After submission, status becomes Pending Approval.

## Screen 38: Main Artist Service Approval

Route: `/dashboard/events/:id/service-approvals`

Table columns:

- Helper Artist.
- Service.
- Participant.
- Quantity.
- Submitted Price.
- Submission Date.
- Approval Status.

Buttons:

- Approve.
- Reject.
- Request Correction.
- View Details.

The Main Artist should be able to see the difference between the agreed compensation and submitted actual charges.

---

# 33. BILLING AND INVOICE UI

## Screen 39: Invoice Preparation

Route: `/dashboard/bookings/:id/invoice/new`

Sections:

1. Client details.
2. Event details.
3. Approved Main Artist services.
4. Approved Helper services.
5. Additional charges.
6. Discounts.
7. Invoice calculation.
8. Payment information.

Display:

- Total approved services.
- Total additional charges.
- Discount.
- Grand total.
- Advance amount.
- Previous payments.
- Remaining balance.

Buttons:

- Save Draft.
- Preview Invoice.
- Finalize Invoice.

Only the Main Artist should have permission to finalize the invoice.

## Screen 40: Invoice List

Route: `/dashboard/invoices`

Filters:

- All.
- Draft.
- Finalized.
- Partially Paid.
- Paid.
- Overdue.

Columns:

- Invoice Number.
- Client.
- Event.
- Invoice Date.
- Total.
- Amount Paid.
- Balance.
- Status.

Actions:

- View.
- Record Payment.
- Share WhatsApp.
- Download PDF.

## Screen 41: Invoice Details

Route: `/dashboard/invoices/:id`

Display:

- Invoice information.
- Client information.
- Service breakdown.
- Performing artist names.
- Amounts.
- Total.
- Payment history.
- Remaining balance.

Buttons:

- Download PDF.
- Record Payment.
- Share on WhatsApp.

Finalized invoices should not provide a normal unrestricted edit action.

## Screen 42: Record Payment

Route: `/dashboard/invoices/:id/payments/new`

Fields:

- Payment amount.
- Payment method.
- Payment date.
- UPI transaction reference.
- Notes.

Buttons:

- Save Payment.
- Cancel.

After successful submission, automatically recalculate the outstanding balance.

## Screen 43: WhatsApp Bill Sharing

Route: `/dashboard/invoices/:id/share`

Display:

- Client mobile number.
- Invoice summary.
- WhatsApp message preview.

Buttons:

- Edit Message.
- Copy Message.
- Open WhatsApp.

The WhatsApp action must use the correct mobile number and encoded message.

The invoice should remain unchanged unless explicitly edited through an authorized invoice correction workflow.

---

# 34. NOTIFICATION UI

## Screen 44: Notification Center

Route: `/dashboard/notifications`

Display:

- New enquiries.
- Booking status changes.
- Helper invitations.
- Helper acceptance.
- Service submissions.
- Service approvals.
- Upcoming events.
- Payment updates.

Features:

- Mark as read.
- Mark all as read.
- Filter by notification type.
- Open related record.

---

# 35. REPORTING UI

## Screen 45: Business Reports

Route: `/dashboard/reports`

Report categories:

- Booking report.
- Client report.
- Event report.
- Service report.
- Revenue report.
- Payment report.
- Outstanding balance report.
- Helper collaboration report.

Filters:

- Date range.
- Booking status.
- Event category.
- Service category.

Reports should distinguish invoiced amounts from payments actually received.

---

# 36. SUPER ADMIN UI

## Screen 46: Admin Dashboard

Route: `/admin`

Summary cards:

- Total Artists.
- Active Artists.
- Suspended Artists.
- Published Profiles.
- Total Enquiries.
- Total Confirmed Bookings.
- Subscription Statistics.

Charts:

- Artist registration growth.
- Category distribution.
- Monthly platform activity.

Sensitive business figures should only be displayed if permitted by the platform's privacy policy.

## Screen 47: Artist Administration

Route: `/admin/artists`

Columns:

- Artist Name.
- Username.
- Email.
- Mobile.
- Registration Date.
- Account Status.
- Public Profile Status.

Actions:

- View.
- Suspend.
- Reactivate.
- Review Profile.

## Screen 48: Category Administration

Route: `/admin/categories`

Features:

- Create category.
- Edit category.
- Add subcategory.
- Disable category.
- Set display order.
- Manage category images.

## Screen 49: Platform Settings

Route: `/admin/settings`

Sections:

- General settings.
- Branding.
- Marketplace settings.
- Service categories.
- Account policies.
- Notification settings.
- Subscription settings.
- Privacy and legal information.

---

# 37. SETTINGS AND ACCOUNT MANAGEMENT UI

## Screen 50: Artist Settings

Route: `/dashboard/settings`

Sections:

- Account information.
- Password and security.
- Notification preferences.
- Public profile visibility.
- Booking preferences.
- Availability settings.
- Default quotation terms.
- Default invoice details.
- Account deactivation.

## Screen 51: Security and Sessions

Route: `/dashboard/settings/security`

Features:

- Change password.
- Active sessions.
- Logout from other devices.
- Account verification status.
- Login history, where available.

---

# 38. NAVIGATION STRUCTURE

## Main Artist Portal

```text
Dashboard
│
├── My Profile
│   ├── Personal Information
│   ├── Professional Information
│   └── Portfolio
│
├── Marketplace Profile
│
├── Services & Pricing
│   ├── Service List
│   ├── Add Service
│   └── Pricing Variants
│
├── Clients
│   ├── Client List
│   ├── Add Client
│   └── Client History
│
├── Bookings
│   ├── Enquiries
│   ├── Confirmed Bookings
│   └── Booking History
│
├── Booking Links
│
├── Calendar
│   └── Availability
│
├── Events
│   ├── Event List
│   ├── Event Details
│   └── Service Execution
│
├── Collaborations
│   ├── Find Artists
│   ├── Invitations
│   └── Active Helpers
│
├── Quotations
│
├── Invoices
│
├── Payments
│
├── Reports
│
├── Notifications
│
└── Settings
```

## Helper Artist Portal

The helper portal uses the same authenticated account and dashboard infrastructure, but its navigation and data visibility depend on assigned permissions.

```text
Dashboard
│
├── My Profile
│
├── My Own Clients
│
├── My Own Bookings
│
├── My Own Calendar
│
├── Collaboration Invitations
│
├── Assigned Events
│
├── Assigned Services
│
├── Service Submissions
│
├── Submission History
│
└── Settings
```

The helper must also retain access to their own independent CRM data.

## Super Admin Portal

```text
Admin Dashboard
│
├── Artist Management
├── Account Management
├── Marketplace Management
├── Category Management
├── Reports
├── Support Management
├── Subscription Management
├── Platform Configuration
└── Audit Logs
```

---

# 39. COMPLETE USER JOURNEYS

## Journey A: New Artist Registration

1. Artist opens the website.
2. Clicks Join as Artist.
3. Enters registration details.
4. System checks username uniqueness.
5. System creates account.
6. Artist completes profile.
7. Artist adds services.
8. Artist uploads portfolio.
9. Artist publishes profile.
10. Artist enters CRM dashboard.

Expected result: Artist has an active account and public profile.

## Journey B: Client Booking Enquiry

1. Artist generates booking link.
2. Artist shares link with client.
3. Client opens link.
4. Client fills in personal details.
5. Client enters event information.
6. Client selects participant quantities.
7. Client selects required services.
8. Client submits form.
9. System creates enquiry.
10. Main Artist receives notification.
11. Enquiry appears in CRM.

Expected result: A structured enquiry is created under the correct Main Artist.

## Journey C: Booking Confirmation

1. Main Artist opens enquiry.
2. Reviews client requirements.
3. Checks calendar.
4. Approves availability.
5. Creates quotation.
6. Sends quotation link.
7. Client reviews quotation.
8. Client and Main Artist agree.
9. Booking is confirmed according to the confirmation workflow.
10. Events are created.
11. Calendar is updated.

Expected result: Confirmed booking and event schedules are saved.

## Journey D: Helper Collaboration

1. Main Artist opens an event.
2. Searches for helper artist.
3. Selects registered artist.
4. Assigns services.
5. Defines expected time and agreed compensation.
6. Sends invitation.
7. Helper receives notification.
8. Helper accepts invitation.
9. Assignment appears in helper dashboard.
10. Helper completes work.
11. Helper submits service details.
12. Main Artist approves entries.

Expected result: The helper can manage assigned work without obtaining ownership of the original client.

## Journey E: Final Billing

1. Main Artist opens event service records.
2. Reviews their own completed work.
3. Reviews approved helper work.
4. Checks service quantities.
5. Checks actual charges.
6. Adds additional charges.
7. Applies discounts if necessary.
8. Creates invoice.
9. Finalizes invoice.
10. Records cash or UPI payments.
11. System calculates outstanding balance.
12. Main Artist previews WhatsApp message.
13. Opens WhatsApp.
14. Sends bill to client.

Expected result: One consolidated invoice represents all approved event services.

---

# 40. GLOBAL BUSINESS VALIDATION RULES

The frontend and backend must use consistent validation rules.

| Operation | Validation |
|---|---|
| Registration | Unique username and valid credentials |
| Profile publication | Required public profile fields |
| Booking enquiry | Valid link and required client fields |
| Booking confirmation | Valid status and schedule |
| Event creation | Valid dates and times |
| Helper assignment | Valid artist and available schedule |
| Service submission | Valid assigned event and service |
| Service approval | Main Artist authorization |
| Quotation | Valid quantities and prices |
| Invoice creation | Approved service entries |
| Invoice finalization | Main Artist authorization |
| Payment | Positive valid amount and invoice ownership |
| WhatsApp sharing | Valid client contact and prepared message |

---

# 41. UI/UX ACCEPTANCE CHECKLIST

The UI implementation will be considered complete when:

- All public marketplace pages work.
- Artist registration and login work.
- Profile setup and editing work.
- Portfolio management works.
- Service management works.
- Booking links can be created and shared.
- Clients can submit enquiries.
- Artists can manage enquiries.
- Calendars display correct schedules.
- Availability blocking works.
- Booking conflicts are detected.
- Quotations can be generated.
- Clients can respond through secure quotation links.
- Helpers can be invited.
- Helpers can accept or reject assignments.
- Helpers can see their assigned events.
- Helpers can submit service completion records.
- Main Artists can approve helper records.
- Invoices can be generated.
- Payments can be recorded.
- WhatsApp messages can be prepared.
- Admin management works.
- All screens work on desktop and mobile.
- Unauthorized data is never exposed through the interface or API.

---

# 42. DEVELOPMENT IMPLEMENTATION INSTRUCTIONS

The development team must follow these instructions.

1. Build the application in modules rather than one large component or controller.
2. Complete the database schema and relationships before implementing business workflows.
3. Implement authentication and permissions before CRM modules.
4. Implement tenant isolation from the beginning.
5. Keep Main Artist and Helper Artist as functional roles within the same independent artist account.
6. Separate bookings, events, event assignments and service execution records.
7. Implement booking conflict checks on the backend.
8. Store historical pricing snapshots.
9. Use database transactions for booking confirmation and billing.
10. Make financial calculations on the backend.
11. Maintain audit logs for important changes.
12. Create reusable UI components.
13. Follow the defined route structure.
14. Document all APIs.
15. Test each module before integrating the next.
16. Never use mock data as a substitute for a completed backend integration.
17. Never expose private client data through public artist endpoints.
18. Never allow a helper to access unrelated CRM records.
19. Preserve historical records when artists update their profiles or services.
20. Keep subscription functionality extensible, even while the initial release is free.

---

# 43. FINAL DELIVERABLES EXPECTED FROM DEVELOPMENT

The completed project should contain:

### A. Frontend

- Public marketplace.
- Artist registration and authentication.
- Main Artist CRM.
- Helper Artist portal.
- Client enquiry forms.
- Client quotation pages.
- Super Admin panel.
- Responsive design.

### B. Backend

- Authentication APIs.
- Artist profile APIs.
- Marketplace APIs.
- Service APIs.
- Booking APIs.
- Calendar APIs.
- Collaboration APIs.
- Event management APIs.
- Quotation APIs.
- Billing APIs.
- Payment APIs.
- Notification APIs.
- Admin APIs.

### C. Database

- Complete PostgreSQL schema.
- Foreign key relationships.
- Unique constraints.
- Indexes.
- Database migrations.
- Tenant isolation policies.
- Audit records.

### D. Documentation

- API documentation.
- Database ERD.
- Deployment guide.
- Environment configuration guide.
- User role and permission matrix.
- Testing documentation.
- Backup and recovery instructions.

### E. Testing

- Unit tests.
- Integration tests.
- Authorization tests.
- Booking conflict tests.
- Financial calculation tests.
- End-to-end workflow tests.
- Responsive UI tests.

---

# 44. FINAL ARCHITECTURAL DIRECTIVE

The platform must be developed as an independent-artist collaboration ecosystem.

The Main Artist is the owner of their original client relationship and commercial booking.

The Helper Artist remains an independent artist with their own account, clients, bookings, services and calendar.

When a helper accepts an assignment, the platform grants limited access to the assigned event and the information necessary to complete the assigned services.

Once the event is completed, helpers submit their service records. The Main Artist reviews those records, approves the applicable charges and generates one consolidated client invoice.

The system must preserve the distinction between:

- Client ownership.
- Booking ownership.
- Event ownership.
- Artist assignment.
- Service responsibility.
- Helper compensation.
- Client-facing pricing.
- Final billing.
- Actual payments received.

This distinction is the foundation of the entire business logic and must be maintained throughout the database, backend APIs, frontend interfaces and permission system.

**END OF DOCUMENT 2 & DOCUMENT 3**
