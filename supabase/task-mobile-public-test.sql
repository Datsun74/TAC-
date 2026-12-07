-- Тимчасовий відкритий доступ лише для екрана /mobile.
-- Виконуйте в Supabase SQL Editor тільки на період тестування.
-- Після тесту виконайте supabase/task-mobile-public-test-revoke.sql.

begin;

grant usage on schema public to anon;
grant select on public.tasks to anon;
grant update (
  status,
  postponed_until,
  completed_by,
  completed_at,
  rejected_by,
  rejected_at,
  actual_started_at,
  daily_plan_date,
  daily_plan_hour
) on public.tasks to anon;

drop policy if exists "mobile test can read current tasks" on public.tasks;
drop policy if exists "mobile test can update current tasks" on public.tasks;

-- Показуються лише задачі, потрібні для щоденного екрана:
-- «У процесі», заплановані на сьогодні/завтра, строки сьогодні/завтра
-- та задачі з простроченим стартом.
create policy "mobile test can read current tasks"
on public.tasks
for select
to anon
using (
  status = 'in_progress'
  or daily_plan_date between current_date and current_date + 1
  or (
    status in ('active', 'in_work', 'in_progress')
    and due_date between current_date and current_date + 1
  )
  or (
    status in ('active', 'in_work')
    and planned_start_date < current_date
  )
);

-- Із цього екрана можна лише взяти задачу в процес, запланувати її
-- на сьогодні/завтра та позначити виконаною.
create policy "mobile test can update current tasks"
on public.tasks
for update
to anon
using (
  status = 'in_progress'
  or daily_plan_date between current_date and current_date + 1
  or (
    status in ('active', 'in_work', 'in_progress')
    and due_date between current_date and current_date + 1
  )
  or (
    status in ('active', 'in_work')
    and planned_start_date < current_date
  )
)
with check (
  status in ('in_progress', 'completed')
  and (daily_plan_date is null or daily_plan_date between current_date and current_date + 1)
);

commit;
