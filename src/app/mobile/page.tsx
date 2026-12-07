import { TaskDailyPlanBoard } from "@/components/task-daily-plan-board";
import { getPublicMobileTasks } from "@/lib/tasks";

export default async function MobileTodayPage() {
  const result = await getPublicMobileTasks(["active", "in_work", "in_progress", "completed"]);

  if (result.error) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl items-center bg-stone-50 px-4 py-8 sm:px-6">
        <section className="w-full rounded-3xl border border-amber-200 bg-amber-50 p-6">
          <p className="text-sm font-bold tracking-[0.15em] text-amber-800 uppercase">Задачник · мобільний режим</p>
          <h1 className="mt-3 text-2xl font-bold text-stone-950">Не вдалося завантажити задачі</h1>
          <p className="mt-3 text-sm leading-6 text-stone-700">{result.error}</p>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl bg-stone-50 px-4 py-6 pb-10 sm:px-6 sm:py-10">
      <header className="rounded-3xl bg-stone-950 px-5 py-5 text-white shadow-lg sm:px-7">
        <p className="text-xs font-bold tracking-[0.15em] text-amber-300 uppercase">Задачник · мобільний режим</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Сьогодні</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-stone-300">На комп’ютері плануйте задачі. Тут у дорозі переглядайте розклад, беріть задачу в процес і позначайте виконання.</p>
      </header>
      <TaskDailyPlanBoard memberName="Мобільний тест" publicMode tasks={result.tasks} testMode={false} />
      <p className="mt-6 text-center text-xs leading-5 text-stone-500">Тестовий відкритий екран: усі, хто мають посилання, можуть бачити та змінювати доступні задачі.</p>
    </main>
  );
}
