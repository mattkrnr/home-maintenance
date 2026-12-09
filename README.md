# Home Upkeep

Private tracker for house jobs: things to replace, clean, check, or call someone about. Repeating tasks roll forward from the day you mark them done; one-time tasks move to Finished.

- App: https://mattkrnr.github.io/home-maintenance/
- Data: Supabase "Personal" — `upkeep_tasks`, `upkeep_log`, function `upkeep_complete()`. Matt only.
- Email: edge function `upkeep-nag` (source in `supabase/functions/upkeep-nag`), run daily at 12:37 UTC by pg_cron job `upkeep-nag-daily`. Sends only when something is due or overdue, and again every morning until it's marked done. Needs the edge function secret `RESEND_API_KEY`.
