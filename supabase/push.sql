-- Cozy Home: run the notify function every minute. Run this once in the SQL Editor, after deploying the function
-- (and after running schema.sql again, which adds the push_sent and push_timers tables).
-- Replace the two values in CAPITALS first:
--   YOUR-PROJECT-REF  the part before .supabase.co in your Project URL
--   YOUR-CRON-SECRET  the same CRON_SECRET you saved in Edge Functions → Secrets
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- the old daily-topic job, replaced by notify
select cron.unschedule('cozy-daily-topic') where exists (select 1 from cron.job where jobname = 'cozy-daily-topic');
select cron.unschedule('cozy-notify') where exists (select 1 from cron.job where jobname = 'cozy-notify');
select cron.schedule('cozy-notify', '* * * * *', $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/notify',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR-CRON-SECRET'),
    body := '{}'::jsonb
  );
$$);
