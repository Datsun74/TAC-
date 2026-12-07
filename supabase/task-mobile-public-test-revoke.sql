-- Завершення відкритого мобільного тесту.

begin;

drop policy if exists "mobile test can read current tasks" on public.tasks;
drop policy if exists "mobile test can update current tasks" on public.tasks;

revoke select on public.tasks from anon;
revoke update (
  status,
  postponed_until,
  completed_by,
  completed_at,
  rejected_by,
  rejected_at,
  actual_started_at,
  daily_plan_date,
  daily_plan_hour
) on public.tasks from anon;

commit;
