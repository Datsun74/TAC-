"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";

import { createClient } from "@/lib/supabase/client";
import { taskAreaLabels, taskHorizonLabels, taskStatusLabels } from "@/lib/task-options";
import type { Task, TaskHoshinNode, TaskHoshinNodeLevel, TaskHoshinPlan } from "@/types/task";

type HoshinValues = Readonly<{
  action: string;
  metricName: string;
  metricTarget: string;
  ownerName: string;
  executorComment: string;
  proposedMetric: string;
}>;

type PlanRow = {
  task_id: string;
  action: string;
  metric_name: string;
  metric_target: string;
  owner_name: string;
  executor_comment: string;
  proposed_metric: string;
  proposal_author_name: string | null;
  proposal_updated_at: string | null;
  updated_at: string;
};

type NodeRow = PlanRow & {
  id: string;
  parent_id: string | null;
  level: string;
  title: string;
  created_at: string;
};

const emptyValues: HoshinValues = {
  action: "",
  metricName: "",
  metricTarget: "",
  ownerName: "",
  executorComment: "",
  proposedMetric: "",
};

function valuesFromPlan(plan: TaskHoshinPlan | undefined, fallbackOwner: string): HoshinValues {
  if (!plan) return { ...emptyValues, ownerName: fallbackOwner };
  return {
    action: plan.action,
    metricName: plan.metricName,
    metricTarget: plan.metricTarget,
    ownerName: plan.ownerName || fallbackOwner,
    executorComment: plan.executorComment,
    proposedMetric: plan.proposedMetric,
  };
}

function valuesFromNode(node: TaskHoshinNode, fallbackOwner: string): HoshinValues {
  return {
    action: node.action,
    metricName: node.metricName,
    metricTarget: node.metricTarget,
    ownerName: node.ownerName || fallbackOwner,
    executorComment: node.executorComment,
    proposedMetric: node.proposedMetric,
  };
}

function mapPlan(row: PlanRow): TaskHoshinPlan {
  return {
    taskId: row.task_id,
    action: row.action,
    metricName: row.metric_name,
    metricTarget: row.metric_target,
    ownerName: row.owner_name,
    executorComment: row.executor_comment,
    proposedMetric: row.proposed_metric,
    proposalAuthorName: row.proposal_author_name,
    proposalUpdatedAt: row.proposal_updated_at,
    updatedAt: row.updated_at,
  };
}

function mapNode(row: NodeRow): TaskHoshinNode | null {
  if (row.level !== "division" && row.level !== "department") return null;
  return {
    id: row.id,
    taskId: row.task_id,
    parentId: row.parent_id,
    level: row.level,
    title: row.title,
    action: row.action,
    metricName: row.metric_name,
    metricTarget: row.metric_target,
    ownerName: row.owner_name,
    executorComment: row.executor_comment,
    proposedMetric: row.proposed_metric,
    proposalAuthorName: row.proposal_author_name,
    proposalUpdatedAt: row.proposal_updated_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function formatSavedAt(value: string | null) {
  if (!value) return null;
  return new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function ProposalMeta({ author, updatedAt }: Readonly<{ author: string | null; updatedAt: string | null }>) {
  const date = formatSavedAt(updatedAt);
  if (!author && !date) return <p className="mt-1 text-xs leading-5 text-stone-500">Після збереження тут буде видно, хто і коли оновив пропозицію.</p>;
  return <p className="mt-1 text-xs leading-5 text-stone-500">Останню пропозицію оновив(ла) {author ?? "учасник"}{date ? ` · ${date}` : ""}.</p>;
}

function MetricLine({ metricName, metricTarget }: Readonly<{ metricName: string; metricTarget: string }>) {
  if (!metricName && !metricTarget) return <p className="mt-2 text-xs text-stone-500">Метрику ще не визначено</p>;
  return <p className="mt-2 text-xs leading-5 text-stone-600"><span className="font-semibold text-stone-700">{metricName || "Метрика"}</span>{metricTarget ? `: ${metricTarget}` : ""}</p>;
}

function shortText(value: string, fallback: string) {
  const normalized = value.trim();
  if (!normalized) return fallback;
  return normalized.length > 150 ? `${normalized.slice(0, 147)}…` : normalized;
}

function LegacyHoshinRelationshipMap({ nodes, plan, task }: Readonly<{
  nodes: readonly TaskHoshinNode[];
  plan: TaskHoshinPlan | undefined;
  task: Task;
}>) {
  const divisions = nodes.filter((node) => node.level === "division");
  const [selectedDivisionId, setSelectedDivisionId] = useState<string | null>(null);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState<string | null>(null);
  const selectedDivision = divisions.find((division) => division.id === selectedDivisionId) ?? null;
  const departments = selectedDivision ? nodes.filter((node) => node.level === "department" && node.parentId === selectedDivision.id) : [];
  const selectedDepartment = departments.find((department) => department.id === selectedDepartmentId) ?? null;
  const centralOwner = plan?.ownerName || task.createdByName;
  const selectedInfo = selectedDepartment ?? selectedDivision;

  function openDivision(divisionId: string) {
    setSelectedDivisionId(divisionId);
    setSelectedDepartmentId(null);
  }

  function returnToCentral() {
    setSelectedDivisionId(null);
    setSelectedDepartmentId(null);
  }

  return (
    <section className="rounded-3xl border border-violet-200 bg-violet-50/50 p-4 shadow-sm sm:p-5" aria-labelledby="hoshin-map-title">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-violet-800 uppercase">Карта A3</p>
          <h2 className="mt-1 text-xl font-bold text-stone-950" id="hoshin-map-title">Взаємозв’язок цілі, підрозділів і відділів</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-stone-600">Рухайтеся послідовно: центральна карта → підрозділ → його підкарта → відділ → його підкарта. Карта не замінює редагування — вона показує зв’язки на одному екрані.</p>
        </div>
        <span className="w-fit rounded-full bg-white px-3 py-1.5 text-xs font-bold text-violet-900">{divisions.length} підрозділів</span>
      </div>

      <nav aria-label="Навігація картою Хошин" className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <button className={`rounded-lg px-3 py-2 font-semibold transition ${selectedDivision ? "bg-white text-violet-800 hover:bg-violet-100" : "bg-violet-700 text-white"}`} onClick={returnToCentral} type="button">Центральна карта</button>
        {selectedDivision ? <>
          <span aria-hidden="true" className="text-stone-400">›</span>
          <span className="rounded-lg bg-sky-100 px-3 py-2 font-semibold text-sky-900">Підрозділ: {selectedDivision.title}</span>
          <span aria-hidden="true" className="text-stone-400">›</span>
          <button className={`rounded-lg px-3 py-2 font-semibold transition ${selectedDepartment ? "bg-white text-sky-900 hover:bg-sky-100" : "bg-sky-700 text-white"}`} onClick={() => setSelectedDepartmentId(null)} type="button">Підкарта підрозділу</button>
        </> : null}
        {selectedDepartment ? <>
          <span aria-hidden="true" className="text-stone-400">›</span>
          <span className="rounded-lg bg-stone-100 px-3 py-2 font-semibold text-stone-800">Відділ: {selectedDepartment.title}</span>
          <span aria-hidden="true" className="text-stone-400">›</span>
          <span aria-current="page" className="rounded-lg bg-violet-700 px-3 py-2 font-semibold text-white">Підкарта відділу</span>
        </> : null}
      </nav>

      {!selectedDivision ? <div className="mt-5">
        <div className="mx-auto max-w-xl rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-center shadow-sm">
          <p className="text-[11px] font-bold tracking-[0.14em] text-amber-800 uppercase">Центральна ціль</p>
          <a className="mt-1 block font-bold text-stone-950 hover:text-amber-900 hover:underline" href={`#hoshin-central-${task.id}`}>{task.title}</a>
          <p className="mt-1 text-xs text-stone-600">Власник: {centralOwner || "не визначено"}</p>
          <MetricLine metricName={plan?.metricName ?? ""} metricTarget={plan?.metricTarget ?? ""} />
        </div>
        <div aria-hidden="true" className="mx-auto h-6 w-px bg-violet-300" />
        {divisions.length === 0 ? <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-violet-300 bg-white/80 px-4 py-5 text-center text-sm leading-6 text-stone-600">Додайте перший підрозділ нижче — він з’явиться на цій карті та буде пов’язаний із центральною ціллю.</div> : <><div aria-hidden="true" className="relative hidden h-5 md:block"><span className="absolute top-0 right-[12%] left-[12%] h-px bg-violet-300" /></div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {divisions.map((division) => {
            const departmentCount = nodes.filter((node) => node.level === "department" && node.parentId === division.id).length;
            return <button className="relative rounded-2xl border border-sky-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-violet-400 hover:shadow-md focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:outline-none" key={division.id} onClick={() => openDivision(division.id)} type="button">
              <div aria-hidden="true" className="absolute -top-4 left-1/2 h-4 w-px -translate-x-1/2 bg-violet-300 md:hidden" />
              <div aria-hidden="true" className="absolute -top-5 left-1/2 hidden h-5 w-px -translate-x-1/2 bg-violet-300 md:block" />
              <p className="text-[11px] font-bold tracking-[0.12em] text-sky-800 uppercase">Підрозділ · відкрити підкарту</p>
              <span className="mt-1 block text-base font-bold text-stone-950">{division.title}</span>
              <span className="mt-2 block text-xs leading-5 text-stone-600">{shortText(division.action, "Дію ще не описано")}</span>
              <span className="mt-2 block text-xs text-stone-600">Власник: {division.ownerName || "не визначено"}</span>
              <MetricLine metricName={division.metricName} metricTarget={division.metricTarget} />
              <span className="mt-3 flex items-center justify-between border-t border-sky-100 pt-3 text-sm font-bold text-violet-800"><span>{departmentCount} відділів</span><span>Відкрити →</span></span>
            </button>;
          })}
        </div></>}
      </div> : <div className="mt-5">
        <div className="mx-auto max-w-2xl rounded-2xl border-2 border-sky-400 bg-sky-50 p-4 text-center shadow-sm">
          <p className="text-[11px] font-bold tracking-[0.14em] text-sky-800 uppercase">Підкарта підрозділу</p>
          <a className="mt-1 block font-bold text-stone-950 hover:text-sky-800 hover:underline" href={`#hoshin-node-${selectedDivision.id}`}>{selectedDivision.title}</a>
          <p className="mt-1 text-xs text-stone-600">Власник: {selectedDivision.ownerName || "не визначено"}</p>
          <MetricLine metricName={selectedDivision.metricName} metricTarget={selectedDivision.metricTarget} />
        </div>
        <div aria-hidden="true" className="mx-auto h-6 w-px bg-sky-300" />
        {departments.length === 0 ? <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-sky-300 bg-white/80 px-4 py-5 text-center text-sm leading-6 text-stone-600">У цьому підрозділі ще немає відділів. Додайте їх у редакторі нижче.</div> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {departments.map((department) => <button className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-violet-400 hover:shadow-md focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:outline-none ${selectedDepartment?.id === department.id ? "border-violet-500 ring-2 ring-violet-100" : "border-stone-200"}`} key={department.id} onClick={() => setSelectedDepartmentId(department.id)} type="button">
            <p className="text-[11px] font-bold tracking-[0.12em] text-stone-500 uppercase">Відділ · відкрити підкарту</p>
            <span className="mt-1 block text-base font-bold text-stone-950">{department.title}</span>
            <span className="mt-2 block text-xs leading-5 text-stone-600">{shortText(department.action, "Дію ще не описано")}</span>
            <span className="mt-2 block text-xs text-stone-600">Власник: {department.ownerName || "не визначено"}</span>
            <MetricLine metricName={department.metricName} metricTarget={department.metricTarget} />
          </button>)}
        </div>}
      </div>}

      {selectedInfo ? <aside aria-live="polite" className="mt-5 rounded-2xl border border-violet-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-bold tracking-[0.14em] text-violet-800 uppercase">{selectedInfo.level === "division" ? "Підкарта підрозділу" : "Підкарта відділу"} · коротка інформація</p><h3 className="mt-1 text-lg font-bold text-stone-950">{selectedInfo.title}</h3></div><a className="w-fit rounded-lg border border-violet-300 px-3 py-2 text-sm font-bold text-violet-900 hover:bg-violet-50" href={`#hoshin-node-${selectedInfo.id}`}>Редагувати цей рівень</a></div>
        <dl className="mt-3 grid gap-3 text-sm leading-6 sm:grid-cols-2"><div><dt className="font-bold text-stone-900">Що потрібно зробити</dt><dd className="mt-1 text-stone-600">{shortText(selectedInfo.action, "Ще не заповнено")}</dd></div><div><dt className="font-bold text-stone-900">Власник і метрика</dt><dd className="mt-1 text-stone-600">{selectedInfo.ownerName || "Власника ще не вказано"}<br />{selectedInfo.metricName || "Метрика ще не визначена"}{selectedInfo.metricTarget ? `: ${selectedInfo.metricTarget}` : ""}</dd></div><div><dt className="font-bold text-stone-900">Коментар виконавця</dt><dd className="mt-1 text-stone-600">{shortText(selectedInfo.executorComment, "Коментаря поки немає")}</dd></div><div><dt className="font-bold text-stone-900">Запропонована метрика</dt><dd className="mt-1 text-stone-600">{selectedInfo.proposedMetric || "Поки не запропоновано"}</dd></div></dl>
      </aside> : null}
    </section>
  );
}

function HoshinA3Card({ children, editHref, level, owner, parentTitle, proposalAuthorName, proposalUpdatedAt, task, title, updatedAt, values }: Readonly<{
  children: readonly TaskHoshinNode[];
  editHref: string;
  level: "central" | TaskHoshinNodeLevel;
  owner: string;
  parentTitle: string | null;
  proposalAuthorName: string | null;
  proposalUpdatedAt: string | null;
  task: Task;
  title: string;
  updatedAt: string;
  values: HoshinValues;
}>) {
  const levelTitle = level === "central" ? "Центральна A3-карта" : level === "division" ? "A3-карта підрозділу" : "A3-карта відділу";
  const relation = level === "central"
    ? "Стратегічна ціль і погоджений каскад її виконання."
    : level === "division"
      ? `Внесок підрозділу «${title}» у досягнення центральної цілі.`
      : `Внесок відділу «${title}» у результат підрозділу «${parentTitle ?? "не визначено"}».`;
  const childLabel = level === "central" ? "Підрозділи, пов’язані з ціллю" : level === "division" ? "Відділи, пов’язані з підрозділом" : "Наступні рівні";

  return (
    <section aria-labelledby="hoshin-a3-title" className="rounded-3xl border-2 border-violet-300 bg-white p-4 shadow-sm sm:p-6" id="hoshin-a3-card">
      <div className="flex flex-col gap-4 border-b border-violet-100 pb-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-violet-800 uppercase">{levelTitle}</p>
          <h3 className="mt-1 text-2xl font-bold text-stone-950" id="hoshin-a3-title">{title}</h3>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-stone-600">{relation}</p>
        </div>
        <a className="w-fit rounded-xl border border-violet-300 bg-violet-50 px-3 py-2 text-sm font-bold text-violet-950 hover:bg-violet-100" href={editHref}>Відкрити редагування</a>
      </div>

      {level === "central" ? <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
        <p className="text-xs font-bold tracking-wide text-amber-900 uppercase">Кінцевий результат стратегічної задачі</p>
        <p className="mt-1 text-sm leading-6 text-stone-700">{task.goal || "Кінцеву мету ще не зазначено у задачі."}</p>
      </div> : <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
        <p className="text-xs font-bold tracking-wide text-sky-900 uppercase">Зв’язок у каскаді</p>
        <p className="mt-1 text-sm leading-6 text-stone-700">{parentTitle ? `Цей рівень напряму підтримує «${parentTitle}».` : "Цей рівень напряму підтримує центральну стратегічну ціль."}</p>
      </div>}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl bg-stone-50 p-4 sm:col-span-2 xl:col-span-1">
          <p className="text-xs font-bold tracking-wide text-stone-500 uppercase">Що потрібно зробити</p>
          <p className="mt-2 text-sm leading-6 text-stone-800">{values.action || "Дію ще не описано."}</p>
        </div>
        <div className="rounded-2xl bg-stone-50 p-4">
          <p className="text-xs font-bold tracking-wide text-stone-500 uppercase">Ключова метрика</p>
          <p className="mt-2 text-sm font-semibold leading-6 text-stone-900">{values.metricName || "Ще не визначено"}</p>
        </div>
        <div className="rounded-2xl bg-stone-50 p-4">
          <p className="text-xs font-bold tracking-wide text-stone-500 uppercase">Ціль метрики</p>
          <p className="mt-2 text-sm font-semibold leading-6 text-stone-900">{values.metricTarget || "Ще не визначено"}</p>
        </div>
        <div className="rounded-2xl bg-stone-50 p-4">
          <p className="text-xs font-bold tracking-wide text-stone-500 uppercase">Власник результату</p>
          <p className="mt-2 text-sm font-semibold leading-6 text-stone-900">{owner || "Не визначено"}</p>
        </div>
        <div className="rounded-2xl border border-sky-100 bg-sky-50/70 p-4 sm:col-span-2">
          <p className="text-xs font-bold tracking-wide text-sky-900 uppercase">Коментар виконавця · ризики й пропозиції</p>
          <p className="mt-2 text-sm leading-6 text-stone-800">{values.executorComment || "Коментаря поки немає."}</p>
          {values.proposedMetric ? <p className="mt-3 border-t border-sky-200 pt-3 text-sm leading-6 text-stone-800"><span className="font-bold">Запропонована метрика: </span>{values.proposedMetric}</p> : null}
        </div>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <div className="rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
          <p className="text-xs font-bold tracking-wide text-violet-900 uppercase">{childLabel}</p>
          {children.length === 0 ? <p className="mt-2 text-sm leading-6 text-stone-600">Поки немає доданих рівнів.</p> : <ul className="mt-2 space-y-2">
            {children.map((child) => <li className="rounded-xl bg-white px-3 py-2 text-sm font-semibold text-stone-800" key={child.id}>{child.title}{child.ownerName ? <span className="ml-2 text-xs font-normal text-stone-500">· {child.ownerName}</span> : null}</li>)}
          </ul>}
        </div>
        <div className="rounded-2xl border border-stone-200 p-4">
          <p className="text-xs font-bold tracking-wide text-stone-500 uppercase">Контекст і актуальність</p>
          <dl className="mt-2 space-y-2 text-sm leading-6 text-stone-700">
            <div><dt className="inline font-bold text-stone-900">Стратегічна задача: </dt><dd className="inline">{task.title}</dd></div>
            <div><dt className="inline font-bold text-stone-900">Контекст: </dt><dd className="inline">{task.projectName ? `Проєкт: ${task.projectName}` : `Простір: ${task.scopeName}`}</dd></div>
            <div><dt className="inline font-bold text-stone-900">Оновлено: </dt><dd className="inline">{formatSavedAt(updatedAt) ?? "ще не збережено"}</dd></div>
          </dl>
          <ProposalMeta author={proposalAuthorName} updatedAt={proposalUpdatedAt} />
        </div>
      </div>
    </section>
  );
}

function HoshinRelationshipMap({ nodes, plan, task }: Readonly<{
  nodes: readonly TaskHoshinNode[];
  plan: TaskHoshinPlan | undefined;
  task: Task;
}>) {
  const divisions = nodes.filter((node) => node.level === "division");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  useEffect(() => {
    setSelectedNodeId(null);
  }, [task.id]);
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const selectedDivision = selectedNode?.level === "division"
    ? selectedNode
    : selectedNode?.parentId
      ? divisions.find((division) => division.id === selectedNode.parentId) ?? null
      : null;
  const selectedDepartment = selectedNode?.level === "department" ? selectedNode : null;
  const centralValues = valuesFromPlan(plan, task.createdByName);
  const activeValues = selectedNode ? valuesFromNode(selectedNode, task.createdByName) : centralValues;
  const activeChildren = selectedNode ? nodes.filter((node) => node.parentId === selectedNode.id) : divisions;
  const activeOwner = selectedNode?.ownerName || plan?.ownerName || task.createdByName;
  const activeParentTitle = selectedNode?.level === "department" ? selectedDivision?.title ?? null : selectedNode ? task.title : null;

  return (
    <section aria-labelledby="hoshin-map-title" className="rounded-3xl border border-violet-200 bg-violet-50/50 p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-violet-800 uppercase">Карта A3</p>
          <h2 className="mt-1 text-xl font-bold text-stone-950" id="hoshin-map-title">Повна карта цілі, підрозділів і відділів</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-stone-600">Натисніть рівень на карті — нижче відкриється його повна A3-картка. Так можна пройти зв’язок від центральної цілі до конкретного відділу.</p>
        </div>
        <span className="w-fit rounded-full bg-white px-3 py-1.5 text-xs font-bold text-violet-900">{divisions.length} підрозділів</span>
      </div>

      <nav aria-label="Навігація картою Хошин" className="mt-4 flex flex-wrap items-center gap-2 text-sm">
        <button className={`rounded-lg px-3 py-2 font-semibold transition ${selectedNode ? "bg-white text-violet-800 hover:bg-violet-100" : "bg-violet-700 text-white"}`} onClick={() => setSelectedNodeId(null)} type="button">Центральна A3</button>
        {selectedDivision ? <><span aria-hidden="true" className="text-stone-400">›</span><button className={`rounded-lg px-3 py-2 font-semibold transition ${selectedDepartment ? "bg-white text-sky-900 hover:bg-sky-100" : "bg-sky-700 text-white"}`} onClick={() => setSelectedNodeId(selectedDivision.id)} type="button">Підрозділ: {selectedDivision.title}</button></> : null}
        {selectedDepartment ? <><span aria-hidden="true" className="text-stone-400">›</span><span aria-current="page" className="rounded-lg bg-violet-700 px-3 py-2 font-semibold text-white">Відділ: {selectedDepartment.title}</span></> : null}
      </nav>

      <div className="mt-5">
        <button className={`mx-auto block w-full max-w-xl rounded-2xl border-2 bg-amber-50 p-4 text-center shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:outline-none ${selectedNode ? "border-amber-400" : "border-violet-700 ring-2 ring-violet-200"}`} onClick={() => setSelectedNodeId(null)} type="button">
          <p className="text-[11px] font-bold tracking-[0.14em] text-amber-800 uppercase">Центральна ціль · відкрити A3</p>
          <span className="mt-1 block font-bold text-stone-950">{task.title}</span>
          <span className="mt-2 block text-xs leading-5 text-stone-700">{shortText(centralValues.action, task.goal || "Дію ще не описано")}</span>
          <span className="mt-1 block text-xs text-stone-600">Власник: {plan?.ownerName || task.createdByName || "не визначено"}</span>
          <MetricLine metricName={plan?.metricName ?? ""} metricTarget={plan?.metricTarget ?? ""} />
        </button>
        <div aria-hidden="true" className="mx-auto h-6 w-px bg-violet-300" />

        {divisions.length === 0 ? <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-violet-300 bg-white/80 px-4 py-5 text-center text-sm leading-6 text-stone-600">Додайте перший підрозділ нижче — він з’явиться на цій карті та буде пов’язаний із центральною ціллю.</div> : <>
          <div aria-hidden="true" className="relative hidden h-5 md:block"><span className="absolute top-0 right-[12%] left-[12%] h-px bg-violet-300" /></div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {divisions.map((division) => {
              const departments = nodes.filter((node) => node.level === "department" && node.parentId === division.id);
              const isActiveDivision = selectedNode?.id === division.id || selectedDepartment?.parentId === division.id;
              return <article className="relative rounded-2xl border border-sky-200 bg-white p-3 shadow-sm" key={division.id}>
                <div aria-hidden="true" className="absolute -top-4 left-1/2 h-4 w-px -translate-x-1/2 bg-violet-300 md:hidden" />
                <div aria-hidden="true" className="absolute -top-5 left-1/2 hidden h-5 w-px -translate-x-1/2 bg-violet-300 md:block" />
                <button className={`w-full rounded-xl p-2 text-left transition hover:bg-sky-50 focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:outline-none ${isActiveDivision ? "bg-sky-50 ring-2 ring-sky-200" : ""}`} onClick={() => setSelectedNodeId(division.id)} type="button">
                  <p className="text-[11px] font-bold tracking-[0.12em] text-sky-800 uppercase">Підрозділ · відкрити A3</p>
                  <span className="mt-1 block text-base font-bold text-stone-950">{division.title}</span>
                  <span className="mt-2 block text-xs leading-5 text-stone-600">{shortText(division.action, "Дію ще не описано")}</span>
                  <span className="mt-2 block text-xs text-stone-600">Власник: {division.ownerName || "не визначено"}</span>
                  <MetricLine metricName={division.metricName} metricTarget={division.metricTarget} />
                  <span className="mt-3 block border-t border-sky-100 pt-3 text-sm font-bold text-violet-800">{departments.length} відділів</span>
                </button>
                <div className="mt-3 border-l-2 border-sky-200 pl-3">
                  <p className="text-[11px] font-bold tracking-wide text-stone-500 uppercase">Пов’язані відділи</p>
                  {departments.length === 0 ? <p className="mt-2 text-xs leading-5 text-stone-500">Ще не додано.</p> : <div className="mt-2 space-y-2">
                    {departments.map((department) => <button className={`w-full rounded-lg border px-2.5 py-2 text-left text-sm font-semibold transition hover:border-violet-400 hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:outline-none ${selectedDepartment?.id === department.id ? "border-violet-500 bg-violet-50 text-violet-950" : "border-stone-200 bg-stone-50 text-stone-800"}`} key={department.id} onClick={() => setSelectedNodeId(department.id)} type="button">{department.title}</button>)}
                  </div>}
                </div>
              </article>;
            })}
          </div>
        </>}
      </div>

      <div className="mt-6">
        <HoshinA3Card
          children={activeChildren}
          editHref={selectedNode ? `#hoshin-node-${selectedNode.id}` : `#hoshin-central-${task.id}`}
          level={selectedNode?.level ?? "central"}
          owner={activeOwner}
          parentTitle={activeParentTitle}
          proposalAuthorName={selectedNode?.proposalAuthorName ?? plan?.proposalAuthorName ?? null}
          proposalUpdatedAt={selectedNode?.proposalUpdatedAt ?? plan?.proposalUpdatedAt ?? null}
          task={task}
          title={selectedNode?.title ?? task.title}
          updatedAt={selectedNode?.updatedAt ?? plan?.updatedAt ?? task.createdAt}
          values={activeValues}
        />
      </div>
    </section>
  );
}

function HoshinFields({ values, onChange, disabled }: Readonly<{
  values: HoshinValues;
  onChange: (field: keyof HoshinValues, value: string) => void;
  disabled: boolean;
}>) {
  const inputClassName = "mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none transition placeholder:text-stone-400 focus:border-amber-700 focus:ring-2 focus:ring-amber-100 disabled:cursor-not-allowed disabled:bg-stone-100";
  const labelClassName = "block text-xs font-bold tracking-wide text-stone-700 uppercase";

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <span className={labelClassName}>Що потрібно зробити</span>
        <textarea className={inputClassName} disabled={disabled} maxLength={5000} onChange={(event) => onChange("action", event.target.value)} placeholder="Конкретна дія або результат цього рівня" rows={3} value={values.action} />
      </label>
      <label>
        <span className={labelClassName}>Ключова метрика</span>
        <input className={inputClassName} disabled={disabled} maxLength={160} onChange={(event) => onChange("metricName", event.target.value)} placeholder="Наприклад, частка виконаних етапів" value={values.metricName} />
      </label>
      <label>
        <span className={labelClassName}>Ціль метрики</span>
        <input className={inputClassName} disabled={disabled} maxLength={160} onChange={(event) => onChange("metricTarget", event.target.value)} placeholder="Наприклад, 90 % до 30.06" value={values.metricTarget} />
      </label>
      <label className="sm:col-span-2">
        <span className={labelClassName}>Власник результату</span>
        <input className={inputClassName} disabled={disabled} maxLength={80} onChange={(event) => onChange("ownerName", event.target.value)} placeholder="Хто відповідає за результат" value={values.ownerName} />
      </label>
      <label className="sm:col-span-2 rounded-xl border border-sky-100 bg-sky-50/70 p-3">
        <span className={labelClassName}>Коментар виконавця · catchball</span>
        <textarea className={inputClassName} disabled={disabled} maxLength={5000} onChange={(event) => onChange("executorComment", event.target.value)} placeholder="Що треба уточнити, які є ризики, ресурси або пропозиції" rows={3} value={values.executorComment} />
      </label>
      <label className="sm:col-span-2 rounded-xl border border-sky-100 bg-sky-50/70 p-3">
        <span className={labelClassName}>Запропонована виконавцем метрика</span>
        <input className={inputClassName} disabled={disabled} maxLength={500} onChange={(event) => onChange("proposedMetric", event.target.value)} placeholder="Вимірюваний показник, який пропонує виконавець" value={values.proposedMetric} />
      </label>
    </div>
  );
}

function CentralPlanEditor({ currentUserName, disabled, onSaved, plan, task }: Readonly<{
  currentUserName: string;
  disabled: boolean;
  onSaved: (plan: TaskHoshinPlan) => void;
  plan: TaskHoshinPlan | undefined;
  task: Task;
}>) {
  const [values, setValues] = useState(() => valuesFromPlan(plan, task.createdByName));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function setField(field: keyof HoshinValues, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setSaved(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    const now = new Date().toISOString();
    const { data, error: saveError } = await createClient()
      .from("task_hoshin_plans")
      .upsert({
        task_id: task.id,
        action: values.action.trim(),
        metric_name: values.metricName.trim(),
        metric_target: values.metricTarget.trim(),
        owner_name: values.ownerName.trim(),
        executor_comment: values.executorComment.trim(),
        proposed_metric: values.proposedMetric.trim(),
        proposal_author_name: currentUserName,
        proposal_updated_at: now,
      }, { onConflict: "task_id" })
      .select("task_id, action, metric_name, metric_target, owner_name, executor_comment, proposed_metric, proposal_author_name, proposal_updated_at, updated_at")
      .single();
    setSaving(false);

    if (saveError || !data) {
      setError(saveError?.message ? `Не вдалося зберегти центральний рівень: ${saveError.message}` : "Не вдалося зберегти центральний рівень. Перевірте налаштування Хошин Канрі у Supabase.");
      return;
    }
    onSaved(mapPlan(data as PlanRow));
    setSaved(true);
  }

  return (
    <form className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5" id={`hoshin-central-${task.id}`} onSubmit={(event) => void save(event)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-[0.14em] text-amber-800 uppercase">F3 · Центральна стратегічна ціль</p>
          <h2 className="mt-1 text-xl font-bold text-stone-950">{task.title}</h2>
          {task.goal ? <p className="mt-1 max-w-3xl text-sm leading-6 text-stone-700">{task.goal}</p> : <p className="mt-1 text-sm text-stone-600">Додайте кінцеву мету в картці стратегічної задачі, щоб команда бачила очікуваний результат.</p>}
        </div>
        <Link className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100" href={`/tasks/${task.id}`}>Відкрити задачу</Link>
      </div>
      <HoshinFields disabled={disabled || saving} onChange={setField} values={values} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="rounded-xl bg-amber-800 px-4 py-2 text-sm font-bold text-white hover:bg-amber-900 disabled:cursor-not-allowed disabled:opacity-60" disabled={disabled || saving} type="submit">{saving ? "Збереження…" : "Зберегти центральний рівень"}</button>
        {error ? <p aria-live="assertive" className="text-sm font-medium text-red-700">{error}</p> : saved ? <p aria-live="polite" className="text-sm font-semibold text-emerald-700">✓ Збережено</p> : <ProposalMeta author={plan?.proposalAuthorName ?? null} updatedAt={plan?.proposalUpdatedAt ?? null} />}
      </div>
    </form>
  );
}

function NodeEditor({ currentUserName, disabled, node, onDeleted, onSaved }: Readonly<{
  currentUserName: string;
  disabled: boolean;
  node: TaskHoshinNode;
  onDeleted: (id: string) => void;
  onSaved: (node: TaskHoshinNode) => void;
}>) {
  const [values, setValues] = useState(() => valuesFromNode(node, currentUserName));
  const [title, setTitle] = useState(node.title);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  function setField(field: keyof HoshinValues, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setSaved(false);
  }

  function setNodeTitle(value: string) {
    setTitle(value);
    setSaved(false);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim().length < 2) {
      setError("Вкажіть назву щонайменше з двох символів.");
      return;
    }
    setSaving(true);
    setError("");
    setSaved(false);
    const { data, error: saveError } = await createClient()
      .from("task_hoshin_nodes")
      .update({
        title: title.trim(),
        action: values.action.trim(),
        metric_name: values.metricName.trim(),
        metric_target: values.metricTarget.trim(),
        owner_name: values.ownerName.trim(),
        executor_comment: values.executorComment.trim(),
        proposed_metric: values.proposedMetric.trim(),
        proposal_author_name: currentUserName,
        proposal_updated_at: new Date().toISOString(),
      })
      .eq("id", node.id)
      .select("id, task_id, parent_id, level, title, action, metric_name, metric_target, owner_name, executor_comment, proposed_metric, proposal_author_name, proposal_updated_at, created_at, updated_at")
      .single();
    setSaving(false);
    if (saveError || !data) {
      setError(saveError?.message ? `Не вдалося зберегти цей рівень: ${saveError.message}` : "Не вдалося зберегти цей рівень. Спробуйте ще раз.");
      return;
    }
    const mapped = mapNode(data as NodeRow);
    if (mapped) {
      onSaved(mapped);
      setSaved(true);
    }
  }

  async function remove() {
    if (!window.confirm(`${node.level === "division" ? "Підрозділ" : "Відділ"} буде видалено разом з усіма вкладеними рівнями. Продовжити?`)) return;
    setSaving(true);
    setError("");
    const { error: deleteError } = await createClient().from("task_hoshin_nodes").delete().eq("id", node.id);
    setSaving(false);
    if (deleteError) {
      setError("Не вдалося видалити рівень.");
      return;
    }
    onDeleted(node.id);
  }

  const levelLabel = node.level === "division" ? "F3 · Підрозділ" : "F3 · Відділ";
  return (
    <form className={`rounded-2xl border p-4 ${node.level === "division" ? "border-sky-200 bg-sky-50/60" : "border-stone-200 bg-white"}`} id={`hoshin-node-${node.id}`} onSubmit={(event) => void save(event)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <label className="min-w-0 flex-1">
          <span className="text-xs font-bold tracking-[0.14em] text-sky-800 uppercase">{levelLabel}</span>
          <input className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-base font-bold text-stone-950 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-100 disabled:bg-stone-100" disabled={disabled || saving} maxLength={160} onChange={(event) => setNodeTitle(event.target.value)} value={title} />
        </label>
        <button className="rounded-lg px-2.5 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50" disabled={disabled || saving} onClick={() => void remove()} type="button">Видалити</button>
      </div>
      <HoshinFields disabled={disabled || saving} onChange={setField} values={values} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-bold text-white hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-60" disabled={disabled || saving} type="submit">{saving ? "Збереження…" : "Зберегти"}</button>
        {error ? <p aria-live="assertive" className="text-sm font-medium text-red-700">{error}</p> : saved ? <p aria-live="polite" className="text-sm font-semibold text-emerald-700">✓ Збережено</p> : <ProposalMeta author={node.proposalAuthorName} updatedAt={node.proposalUpdatedAt} />}
      </div>
    </form>
  );
}

function NodeCreateForm({ currentUserName, disabled, level, parentId, taskId, onCreated }: Readonly<{
  currentUserName: string;
  disabled: boolean;
  level: TaskHoshinNodeLevel;
  parentId: string | null;
  taskId: string;
  onCreated: (node: TaskHoshinNode) => void;
}>) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const label = level === "division" ? "підрозділ" : "відділ";

  function setNodeTitle(value: string) {
    setTitle(value);
    if (error) setError("");
    if (success) setSuccess("");
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim().length < 2) {
      setError(`Вкажіть назву ${label}у щонайменше з двох символів.`);
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    const { data, error: createError } = await createClient()
      .from("task_hoshin_nodes")
      .insert({ task_id: taskId, parent_id: parentId, level, title: title.trim(), owner_name: currentUserName })
      .select("id, task_id, parent_id, level, title, action, metric_name, metric_target, owner_name, executor_comment, proposed_metric, proposal_author_name, proposal_updated_at, created_at, updated_at")
      .single();
    setSaving(false);
    if (createError || !data) {
      setError(createError?.message ? `Не вдалося додати ${label}: ${createError.message}` : `Не вдалося додати ${label}. Перевірте налаштування Хошин Канрі.`);
      return;
    }
    const mapped = mapNode(data as NodeRow);
    if (!mapped) {
      setError("Не вдалося прочитати створений рівень.");
      return;
    }
    setTitle("");
    onCreated(mapped);
    setSuccess(`${level === "division" ? "Підрозділ" : "Відділ"} додано.`);
  }

  return (
    <form className="rounded-xl border border-dashed border-stone-300 bg-white/70 p-3" onSubmit={(event) => void create(event)}>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <label className="min-w-0">
          <span className="sr-only">Назва {label}у</span>
          <input className="min-h-10 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none placeholder:text-stone-400 focus:border-amber-700 focus:ring-2 focus:ring-amber-100 disabled:bg-stone-100" disabled={disabled || saving} maxLength={160} onChange={(event) => setNodeTitle(event.target.value)} placeholder={`Назва ${label}у`} value={title} />
        </label>
        <button className="min-h-10 rounded-lg border border-amber-800 px-3 py-2 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-50" disabled={disabled || saving} type="submit">{saving ? "Додаю…" : `+ ${level === "division" ? "Підрозділ" : "Відділ"}`}</button>
      </div>
      {error ? <p aria-live="assertive" className="mt-2 text-xs font-medium text-red-700">{error}</p> : null}
      {success ? <p aria-live="polite" className="mt-2 text-xs font-semibold text-emerald-700">✓ {success}</p> : null}
    </form>
  );
}

function DivisionTree({ currentUserName, departments, disabled, division, onCreated, onDeleted, onSaved }: Readonly<{
  currentUserName: string;
  departments: readonly TaskHoshinNode[];
  disabled: boolean;
  division: TaskHoshinNode;
  onCreated: (node: TaskHoshinNode) => void;
  onDeleted: (id: string) => void;
  onSaved: (node: TaskHoshinNode) => void;
}>) {
  return (
    <article className="rounded-3xl border border-sky-200 bg-sky-50/40 p-3 sm:p-4">
      <NodeEditor currentUserName={currentUserName} disabled={disabled} key={division.id} node={division} onDeleted={onDeleted} onSaved={onSaved} />
      <div className="mt-4 border-l-2 border-sky-200 pl-3 sm:pl-5">
        <div className="mb-3 flex items-center gap-2"><span className="text-sm font-bold text-stone-900">Відділи</span><span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-stone-600">{departments.length}</span></div>
        <div className="space-y-3">
          {departments.map((department) => <NodeEditor currentUserName={currentUserName} disabled={disabled} key={department.id} node={department} onDeleted={onDeleted} onSaved={onSaved} />)}
          <NodeCreateForm currentUserName={currentUserName} disabled={disabled} level="department" onCreated={onCreated} parentId={division.id} taskId={division.taskId} />
        </div>
      </div>
    </article>
  );
}

export function TaskHoshinKanri({ currentUserName, initialNodes, initialPlans, setupError, strategicTasks }: Readonly<{
  currentUserName: string;
  initialNodes: readonly TaskHoshinNode[];
  initialPlans: readonly TaskHoshinPlan[];
  setupError: string | null;
  strategicTasks: readonly Task[];
}>) {
  const orderedTasks = useMemo(() => [...strategicTasks].sort((first, second) => first.title.localeCompare(second.title, "uk")), [strategicTasks]);
  const [selectedTaskId, setSelectedTaskId] = useState(orderedTasks[0]?.id ?? "");
  const [plans, setPlans] = useState<readonly TaskHoshinPlan[]>(initialPlans);
  const [nodes, setNodes] = useState<readonly TaskHoshinNode[]>(initialNodes);
  const selectedTask = orderedTasks.find((task) => task.id === selectedTaskId) ?? null;
  const selectedPlan = plans.find((plan) => plan.taskId === selectedTaskId);
  const selectedNodes = nodes.filter((node) => node.taskId === selectedTaskId);
  const divisions = selectedNodes.filter((node) => node.level === "division");
  const disabled = setupError !== null;

  function replacePlan(nextPlan: TaskHoshinPlan) {
    setPlans((previous) => [...previous.filter((plan) => plan.taskId !== nextPlan.taskId), nextPlan]);
  }

  function replaceNode(nextNode: TaskHoshinNode) {
    setNodes((previous) => [...previous.filter((node) => node.id !== nextNode.id), nextNode]);
  }

  function removeNode(id: string) {
    setNodes((previous) => {
      const idsToRemove = new Set<string>([id]);
      let changed = true;
      while (changed) {
        changed = false;
        previous.forEach((node) => {
          if (node.parentId && idsToRemove.has(node.parentId) && !idsToRemove.has(node.id)) {
            idsToRemove.add(node.id);
            changed = true;
          }
        });
      }
      return previous.filter((node) => !idsToRemove.has(node.id));
    });
  }

  if (orderedTasks.length === 0) {
    return <section className="mt-8 rounded-3xl border border-stone-200 bg-white px-6 py-8 shadow-sm"><h2 className="text-xl font-bold text-stone-950">Поки немає стратегічних задач</h2><p className="mt-2 max-w-2xl leading-7 text-stone-600">Блок Хошин Канрі працює лише зі стратегічними задачами. Спершу створіть стратегічну задачу або змініть рівень планування існуючої.</p><Link className="mt-5 inline-flex rounded-xl bg-amber-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-amber-900" href="/tasks/add">+ Стратегічна задача</Link></section>;
  }

  return (
    <div className="mt-8 space-y-6">
      {setupError ? <section className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4"><h2 className="font-bold text-amber-950">Потрібне одноразове підключення</h2><p className="mt-1 text-sm leading-6 text-amber-900">{setupError}</p></section> : null}

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="font-bold text-stone-950">Оберіть центральну стратегічну ціль</h2><p className="mt-1 text-sm text-stone-600">Для кожної стратегічної задачі ведеться окремий каскад.</p></div>
          <label className="min-w-0 sm:w-96"><span className="sr-only">Стратегічна задача</span><select className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm font-semibold text-stone-900 outline-none focus:border-amber-700 focus:ring-2 focus:ring-amber-100" onChange={(event) => setSelectedTaskId(event.target.value)} value={selectedTaskId}>{orderedTasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}</select></label>
        </div>
      </section>

      {selectedTask ? <div className="space-y-6" key={selectedTask.id}>
        <HoshinRelationshipMap nodes={selectedNodes} plan={selectedPlan} task={selectedTask} />
        <CentralPlanEditor currentUserName={currentUserName} disabled={disabled} key={selectedTask.id} onSaved={replacePlan} plan={selectedPlan} task={selectedTask} />
        <section className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold tracking-[0.14em] text-stone-500 uppercase">Каскад цілі</p><h2 className="mt-1 text-xl font-bold text-stone-950">Підрозділи й відділи</h2><p className="mt-1 text-sm leading-6 text-stone-600">Кожний рівень отримує дію, метрику та відповідь виконавця. Це допомагає погодити план до початку виконання.</p></div><span className="rounded-full bg-stone-100 px-3 py-1.5 text-sm font-bold text-stone-700">{divisions.length} підрозд.</span></div>
          <div className="space-y-4">
            {divisions.map((division) => <DivisionTree currentUserName={currentUserName} departments={selectedNodes.filter((node) => node.level === "department" && node.parentId === division.id)} disabled={disabled} division={division} key={division.id} onCreated={replaceNode} onDeleted={removeNode} onSaved={replaceNode} />)}
            <NodeCreateForm currentUserName={currentUserName} disabled={disabled} level="division" onCreated={replaceNode} parentId={null} taskId={selectedTask.id} />
          </div>
        </section>

        <section className="grid gap-3 rounded-2xl border border-stone-200 bg-stone-100 p-4 text-sm leading-6 text-stone-700 sm:grid-cols-3"><div><p className="font-bold text-stone-950">Стратегічна задача</p><p>{taskHorizonLabels[selectedTask.horizon]} · {taskAreaLabels[selectedTask.area]}</p></div><div><p className="font-bold text-stone-950">Контекст</p><p>{selectedTask.projectName ? `Проєкт: ${selectedTask.projectName}` : `Простір: ${selectedTask.scopeName}`}</p></div><div><p className="font-bold text-stone-950">Стан задачі</p><p>{taskStatusLabels[selectedTask.status]}</p></div></section>
      </div> : null}
    </div>
  );
}
