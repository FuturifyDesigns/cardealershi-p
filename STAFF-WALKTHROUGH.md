# Santa Motors staff walkthrough

Open the staff portal at https://futurifydesigns.github.io/cardealershi-p/admin/. Each staff member signs in with their own assigned email. On the password reminder screen, choose **Set password** or **Skip for now**. Skipping applies to that sign-in. The reminder returns on future sign-ins until the temporary password is changed.

## Buyer enquiry to payment

1. From a vehicle page, choose **Enquire now** and submit the contact form. A general enquiry can also start from **Contact us**.
2. In the workspace, an Owner or Manager opens **Leads & requests**, chooses an active salesperson and enters a follow-up date. Save the lead. The system creates or links the buyer's customer profile and assigns it alongside the lead. The assigned salesperson can then open it.
3. Open the lead and choose **Create quote**. Confirm the customer, vehicle, salesperson, agreed price and payment type. Save the quote. Open it in **Sales & quotes** and download the quotation as PDF or Word.
4. Set the deal to **Reserved** to record a deposit. Open the deal, select **Record payment**, and enter the amount, method and reference. Download the receipt from **Payment history**. A customer statement shows the total paid and balance.
5. For an instalment deal, the Accountant, Manager or Owner can schedule an instalment on the deal. Outstanding amounts due within three days appear under **Reminders**. Past-due amounts are labelled **Overdue**.
6. Set the deal to **Sold** when the sale is finalised. Download the sales contract from the deal. The vehicle is removed from live public results. Owner and Manager can review vehicle, deal and payment activity under **Audit trail**.

## Seller submission to showroom

1. From **Contact us**, find **Sell your vehicle**, then choose **List my car in the showroom** or **Request a valuation only**. Enter contact details and upload up to eight JPEG, PNG or WebP photos.
2. An Owner or Manager opens **Showroom submissions** and reviews the private photos and details. Choose **Prepare showroom listing** if the vehicle has been approved.
3. Fill in the listing information and retain only the submitted photos approved for publication. Choose **Approve & publish**. The listing becomes available while the seller's original contact information stays in the staff workspace. Choose **Decline request** for submissions that should be closed.

## Staff access

| Role | Workspace access |
| --- | --- |
| Owner | Operations, reports, audit and public branding |
| Manager | Operational stock, seller review, routing leads, reports, audit and managing Salesperson or Accountant accounts |
| Accountant | Finance, instalments and reports |
| Salesperson | Assigned buyer leads, customers and deals, and payments on those deals. Vehicle selection is available in quotes. |

## Branding and company email

An Owner can save the public address, phone, WhatsApp, email and the optional opening times, map pin or company line in **Settings**. Use a precise address or latitude and longitude for the map location when confirmed. Publish a licence statement only once the dealership confirms the wording.

Staff login emails do not create mailboxes. The dealership will need control of its domain and a mail provider account to create addresses such as sales@ and support@. Set up the provider's MX, SPF, DKIM and DMARC records, verify the sending address, and connect a server-side mail provider for outbound email. For the optional Node server, use its existing SMTP environment variables. Hosted Supabase still needs a mail-provider integration before sending staff email or customer reminders. Follow-ups and instalment due dates are visible in the workspace.

Before production handover, confirm the new Owner can sign in, then disable legacy shared demo logins. Use the dealership domain over HTTPS and share each temporary password privately with the assigned staff member.
