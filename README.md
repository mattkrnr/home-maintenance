# Home Maintenance

Private tracker for house jobs: things to replace, clean, check, or call someone about.

- App: https://mattkrnr.github.io/home-maintenance/
- Data: Supabase "Personal" — `upkeep_tasks`, `upkeep_log`, function `upkeep_complete()`. Matt only.

## Features
- Repeating tasks roll forward from the day you mark them done; one-time tasks move to Finished (reopen any time).
- Contact (tap to call), product link, notes, and a per-task history with cost and notes.
- Snooze (tomorrow / 3 days / 1 week / 2 weeks) for things that are due.
- Recent activity and spend this year vs last year.
- One-tap list of common house jobs to start from.
- **Email:** edge function `upkeep-nag` (in `supabase/functions/upkeep-nag`) runs daily at 12:37 UTC (pg_cron job `upkeep-nag-daily`). Sends only when something is due or overdue, and again every morning until it's marked done or snoozed.

## Setup
Supabase → Edge Functions → Secrets: `RESEND_API_KEY`.
