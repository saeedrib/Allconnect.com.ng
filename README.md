# AllConnect Student Support Initiative

**Website:** https://allconnect.com.ng

AllConnect Student Support Initiative is an independent, privately operated Nigerian student-support programme portal. It provides information and an application workflow for eligible students seeking up to **₦115,000 in tuition support or reimbursement**, subject to programme assessment, receipt verification and available funds.

AllConnect is **not a government agency and is not affiliated with NELFUND**. An application or displayed allocation is not a guarantee of approval or payment.

## Project overview

This repository contains the frontend for the AllConnect website and its student/admin portal.

- Public landing page explaining the independent tuition-support programme.
- Supabase email authentication and student application submission.
- Student dashboard with application status, tracking ID, deadline information and a four-stage progress tracker.
- Private tuition-receipt upload and review workflow.
- Withdrawal requests remain locked until the receipt is verified and an administrator confirms that funds have been allocated.
- Admin dashboard is mounted only after the signed-in user's Supabase role is confirmed as `admin`.
- Responsive, mobile-first layout with a sticky student navigation on smaller screens.
- Privacy policy and programme non-affiliation disclaimer.

## Technology

- HTML, CSS and JavaScript
- Supabase Auth, database and private Storage
- Vercel deployment connected to the GitHub repository

The Supabase project URL and publishable/anon key are configured in `app.js`. Never place a Supabase service-role key, private API key, banking credential or user secret in frontend code.

## Advertising placements

The page reserves three labelled `.ad-slot` containers:

1. Landing page
2. Bottom of the student dashboard
3. Application confirmation page

The Monetag site-verification meta tag is retained in `index.html`. The current repository version does not contain a banner-compatible Monetag ad script or zone code inside these containers. Add only the provider's supported banner/native-ad code to these placements; an In-Page Push or vignette script is not a container-bound banner and should not be represented as one.

## Privacy and security

The application may collect applicant identity, institution, NIN, bank-account and tuition-receipt information for programme administration and approved disbursement. The site states that it will never request a BVN, ATM-card details or banking PIN.

Before accepting real applicants, the programme operator must ensure that the privacy notice, lawful basis, retention/deletion process, Supabase Row Level Security, Storage policies and administrator access controls are appropriate and tested. Frontend role checks are not a substitute for database-level security.

## Local development

1. Clone this repository.
2. Serve the project root with a local static web server.
3. Confirm that the Supabase project configuration in `app.js` points to the intended project.
4. Test authentication, student record isolation, receipt upload, admin permissions and withdrawal workflow with separate test accounts.

## Deployment

The production site is hosted at **https://allconnect.com.ng** through Vercel. Commits pushed to the connected deployment branch can trigger a Vercel deployment automatically, depending on the project's Git integration and deployment settings.

After deployment, verify the public landing page, signup/login, student dashboard, receipt upload, confirmation page and admin access. A successful Git push does not by itself confirm that the Vercel build completed successfully.

## Programme and funding notice

The ₦115,000 figure is a maximum support amount, not a promise of payment. Eligibility, approval, final amount and disbursement depend on programme rules, successful checks, verified tuition evidence and available programme funds. The programme operator is responsible for publishing accurate terms and ensuring that funding is actually available before enabling payouts.
