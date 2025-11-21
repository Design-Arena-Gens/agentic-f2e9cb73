/* eslint-disable react-hooks/exhaustive-deps */
"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

type Priority = "High" | "Medium" | "Low";
type Task = {
  id: string;
  title: string;
  dueDateTime: string;
  priority: Priority;
  reminder: string | null;
};

type Message = {
  id: string;
  sender: "assistant" | "user";
  text: string;
};

type AddFlow =
  | { mode: "adding"; step: "askTitle"; draft: Partial<Task> }
  | { mode: "adding"; step: "askDue"; draft: Partial<Task> }
  | { mode: "adding"; step: "askPriority"; draft: Partial<Task> }
  | { mode: "adding"; step: "askReminder"; draft: Partial<Task> }
  | { mode: "adding"; step: "confirm"; draft: Task };

type UpdateFlow =
  | { mode: "updating"; step: "selectTask" }
  | { mode: "updating"; step: "chooseField"; draft: Task }
  | {
      mode: "updating";
      step: "askValue";
      draft: Task;
      field: keyof Omit<Task, "id">;
    }
  | { mode: "updating"; step: "confirm"; draft: Task };

type DeleteFlow =
  | { mode: "deleting"; step: "selectTask" }
  | { mode: "deleting"; step: "confirm"; draft: Task };

type FlowState =
  | { mode: "idle" }
  | AddFlow
  | UpdateFlow
  | DeleteFlow;

const STORAGE_KEY = "whatsapp-task-scheduler";

const priorityLabels: Record<string, Priority> = {
  high: "High",
  h: "High",
  urgent: "High",
  asap: "High",
  medium: "Medium",
  mid: "Medium",
  med: "Medium",
  m: "Medium",
  low: "Low",
  l: "Low",
};

const yesWords = new Set(["yes", "y", "sure", "ok", "okay", "yep", "ya", "affirmative"]);
const noWords = new Set(["no", "n", "nope", "nah", "negative", "none"]);

const systemGreeting =
  "Hi! Ready to help with your tasks. You can say add, update, delete, or view tasks anytime.";

const createId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);

export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [flow, setFlow] = useState<FlowState>({ mode: "idle" });
  const messageEndRef = useRef<HTMLDivElement | null>(null);

  const taskSummary = (task: Task) => {
    const reminder = task.reminder ? ` · Reminder: ${task.reminder}` : "";
    return `${task.title} · Due: ${task.dueDateTime} · Priority: ${task.priority}${reminder}`;
  };

  const pushMessage = (message: Omit<Message, "id">) => {
    setMessages((prev) => [...prev, { ...message, id: createId() }]);
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    try {
      const parsed: Task[] = JSON.parse(raw);
      setTasks(parsed);
    } catch {
      // ignore parse issues
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    if (messages.length === 0) {
      pushMessage({ sender: "assistant", text: systemGreeting });
    }
  }, []);

  useEffect(() => {
    if (!messageEndRef.current) return;
    messageEndRef.current.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const formattedTasks = useMemo(() => {
    if (tasks.length === 0) {
      return "No tasks yet. Want to add one?";
    }
    return tasks
      .map((task, index) => {
        const reminder = task.reminder ? ` · Reminder: ${task.reminder}` : "";
        return `${index + 1}) ${task.title} · ${task.dueDateTime} · ${task.priority}${reminder}`;
      })
      .join("\n");
  }, [tasks]);

  const startAddFlow = () => {
    setFlow({ mode: "adding", step: "askTitle", draft: {} });
    pushMessage({ sender: "assistant", text: "Sure! What is the task?" });
  };

  const startUpdateFlow = () => {
    if (tasks.length === 0) {
      pushMessage({ sender: "assistant", text: "No tasks to update yet. Want to add one?" });
      setFlow({ mode: "idle" });
      return;
    }
    setFlow({ mode: "updating", step: "selectTask" });
    pushMessage({
      sender: "assistant",
      text: `Here are your tasks:\n${formattedTasks}\nWhich one should we edit?`,
    });
  };

  const startDeleteFlow = () => {
    if (tasks.length === 0) {
      pushMessage({ sender: "assistant", text: "No tasks to delete yet. Want to add one?" });
      setFlow({ mode: "idle" });
      return;
    }
    setFlow({ mode: "deleting", step: "selectTask" });
    pushMessage({
      sender: "assistant",
      text: `Here are your tasks:\n${formattedTasks}\nWhich one should we remove?`,
    });
  };

  const showTasks = () => {
    pushMessage({ sender: "assistant", text: formattedTasks });
    setFlow({ mode: "idle" });
  };

  const handledInIdle = (text: string) => {
    const value = text.toLowerCase();
    if (value.includes("add") || value.includes("new") || value.includes("create")) {
      startAddFlow();
      return true;
    }
    if (value.includes("update") || value.includes("edit") || value.includes("change")) {
      startUpdateFlow();
      return true;
    }
    if (value.includes("delete") || value.includes("remove")) {
      startDeleteFlow();
      return true;
    }
    if (value.includes("view") || value.includes("show") || value.includes("list")) {
      showTasks();
      return true;
    }
    return false;
  };

  const handleAssistantPrompt = (text: string) => {
    if (!handledInIdle(text)) {
      pushMessage({
        sender: "assistant",
        text: "I can add, update, delete, or view tasks. Which do you need?",
      });
    }
  };

  const handleAddFlow = (text: string, state: AddFlow) => {
    const draft = { ...state.draft };
    if (state.step === "askTitle") {
      draft.title = text.trim();
      setFlow({ mode: "adding", step: "askDue", draft });
      pushMessage({ sender: "assistant", text: "Got it. What is the due date & time?" });
      return;
    }
    if (state.step === "askDue") {
      draft.dueDateTime = text.trim();
      setFlow({ mode: "adding", step: "askPriority", draft });
      pushMessage({ sender: "assistant", text: "Any priority? (High/Medium/Low)" });
      return;
    }
    if (state.step === "askPriority") {
      const key = text.trim().toLowerCase();
      const priority = priorityLabels[key];
      if (!priority) {
        pushMessage({ sender: "assistant", text: "Please choose High, Medium, or Low." });
        return;
      }
      draft.priority = priority;
      setFlow({ mode: "adding", step: "askReminder", draft });
      pushMessage({ sender: "assistant", text: "Do you want to add a reminder?" });
      return;
    }
    if (state.step === "askReminder") {
      const lower = text.trim().toLowerCase();
      draft.reminder = noWords.has(lower) ? null : text.trim();
      if (!draft.title || !draft.dueDateTime || !draft.priority) {
        setFlow({ mode: "idle" });
        pushMessage({ sender: "assistant", text: "Let's start again. Say add to try once more." });
        return;
      }
      const completedDraft: Task = {
        id: createId(),
        title: draft.title,
        dueDateTime: draft.dueDateTime,
        priority: draft.priority,
        reminder: draft.reminder ?? null,
      };
      setFlow({ mode: "adding", step: "confirm", draft: completedDraft });
      pushMessage({
        sender: "assistant",
        text: `Confirm add?\n${taskSummary(completedDraft)}\nSave it?`,
      });
      return;
    }
    if (state.step === "confirm") {
      const lower = text.trim().toLowerCase();
      if (yesWords.has(lower)) {
        setTasks((prev) => [...prev, state.draft]);
        pushMessage({
          sender: "assistant",
          text: `All set! Saved this task:\n${taskSummary(state.draft)}\nAnything else?`,
        });
      } else {
        pushMessage({ sender: "assistant", text: "Okay, not saved. Need something else?" });
      }
      setFlow({ mode: "idle" });
    }
  };

  const pickTask = (text: string) => {
    const trimmed = text.trim();
    const index = Number.parseInt(trimmed, 10);
    if (!Number.isNaN(index) && index >= 1 && index <= tasks.length) {
      return tasks[index - 1];
    }
    const lower = trimmed.toLowerCase();
    return tasks.find((task) => task.title.toLowerCase().includes(lower)) ?? null;
  };

  const updateFieldForDraft = (
    field: keyof Omit<Task, "id">,
    value: string,
    draft: Task
  ) => {
    if (field === "priority") {
      const priority = priorityLabels[value.trim().toLowerCase()];
      if (!priority) {
        pushMessage({ sender: "assistant", text: "Please choose High, Medium, or Low." });
        return null;
      }
      return { ...draft, priority };
    }
    if (field === "reminder") {
      const lower = value.trim().toLowerCase();
      return {
        ...draft,
        reminder: noWords.has(lower) ? null : value.trim(),
      };
    }
    if (field === "title") {
      return { ...draft, title: value.trim() };
    }
    if (field === "dueDateTime") {
      return { ...draft, dueDateTime: value.trim() };
    }
    return draft;
  };

  const handleUpdateFlow = (text: string, state: UpdateFlow) => {
    if (state.step === "selectTask") {
      const match = pickTask(text);
      if (!match) {
        pushMessage({ sender: "assistant", text: "I couldn't find that task. Try the number shown." });
        return;
      }
      setFlow({ mode: "updating", step: "chooseField", draft: match });
      pushMessage({
        sender: "assistant",
        text: "What would you like to change? (task name, due date, priority, reminder)",
      });
      return;
    }
    if (state.step === "chooseField") {
      const lower = text.trim().toLowerCase();
      const fieldMap: Record<string, keyof Omit<Task, "id">> = {
        name: "title",
        title: "title",
        task: "title",
        "task name": "title",
        due: "dueDateTime",
        "due date": "dueDateTime",
        "due date & time": "dueDateTime",
        "due date and time": "dueDateTime",
        date: "dueDateTime",
        time: "dueDateTime",
        "due time": "dueDateTime",
        when: "dueDateTime",
        priority: "priority",
        reminder: "reminder",
      };
      const chosen = fieldMap[lower];
      if (!chosen) {
        pushMessage({
          sender: "assistant",
          text: "Please pick task name, due date, priority, or reminder.",
        });
        return;
      }
      const prompt: Record<keyof Omit<Task, "id">, string> = {
        title: "What's the new task name?",
        dueDateTime: "What's the new due date & time?",
        priority: "New priority? (High/Medium/Low)",
        reminder: "What should the reminder be? Say no to clear it.",
      };
      setFlow({
        mode: "updating",
        step: "askValue",
        draft: state.draft,
        field: chosen,
      });
      pushMessage({ sender: "assistant", text: prompt[chosen] });
      return;
    }
    if (state.step === "askValue") {
      const updated = updateFieldForDraft(state.field, text, state.draft);
      if (!updated) return;
      setFlow({ mode: "updating", step: "confirm", draft: updated });
      pushMessage({
        sender: "assistant",
        text: `Here's the updated task:\n${taskSummary(updated)}\nSave the changes?`,
      });
      return;
    }
    if (state.step === "confirm") {
      const lower = text.trim().toLowerCase();
      if (yesWords.has(lower)) {
        setTasks((prev) => prev.map((task) => (task.id === state.draft.id ? state.draft : task)));
        pushMessage({
          sender: "assistant",
          text: `Done! Updated task:\n${taskSummary(state.draft)}\nAnything else?`,
        });
      } else {
        pushMessage({
          sender: "assistant",
          text: "No worries. The task stays the same. Need something else?",
        });
      }
      setFlow({ mode: "idle" });
    }
  };

  const handleDeleteFlow = (text: string, state: DeleteFlow) => {
    if (state.step === "selectTask") {
      const match = pickTask(text);
      if (!match) {
        pushMessage({ sender: "assistant", text: "I couldn't find that task. Try the number shown." });
        return;
      }
      setFlow({ mode: "deleting", step: "confirm", draft: match });
      pushMessage({
        sender: "assistant",
        text: `Delete this task?\n${taskSummary(match)}\nShould I remove it?`,
      });
      return;
    }
    if (state.step === "confirm") {
      const lower = text.trim().toLowerCase();
      if (yesWords.has(lower)) {
        setTasks((prev) => prev.filter((task) => task.id !== state.draft.id));
        pushMessage({ sender: "assistant", text: "Deleted. Need anything else?" });
      } else {
        pushMessage({ sender: "assistant", text: "Okay, keeping it. Anything else?" });
      }
      setFlow({ mode: "idle" });
    }
  };

  const processInput = (text: string, currentFlow: FlowState) => {
    const trimmed = text.trim();
    if (trimmed.length === 0) return;
    if (trimmed.toLowerCase() === "cancel") {
      setFlow({ mode: "idle" });
      pushMessage({ sender: "assistant", text: "Cancelled. Need anything else?" });
      return;
    }
    if (currentFlow.mode === "adding") {
      handleAddFlow(trimmed, currentFlow);
      return;
    }
    if (currentFlow.mode === "updating") {
      handleUpdateFlow(trimmed, currentFlow);
      return;
    }
    if (currentFlow.mode === "deleting") {
      handleDeleteFlow(trimmed, currentFlow);
      return;
    }
    handleAssistantPrompt(trimmed);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = inputValue.trim();
    if (!text) return;
    const currentFlow = flow;
    pushMessage({ sender: "user", text });
    setInputValue("");
    processInput(text, currentFlow);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50 via-white to-white px-4 py-8">
      <div className="mx-auto flex w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-emerald-100 bg-white shadow-xl">
        <header className="flex items-center gap-3 bg-emerald-500/10 px-6 py-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 font-semibold text-white">
            AI
          </div>
          <div>
            <p className="text-base font-semibold text-emerald-900">WhatsApp Task Buddy</p>
            <p className="text-sm text-emerald-700">Add • Update • Delete • View</p>
          </div>
        </header>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto bg-emerald-500/5 px-6 py-6">
          {messages.map((message) => {
            const isUser = message.sender === "user";
            return (
              <div
                key={message.id}
                className={`flex ${isUser ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                    isUser
                      ? "bg-emerald-500 text-white"
                      : "bg-white text-emerald-900"
                  }`}
                >
                  {message.text}
                </div>
              </div>
            );
          })}
          <div ref={messageEndRef} />
        </div>
        <form onSubmit={handleSubmit} className="flex items-center gap-3 border-t border-emerald-100 bg-white px-6 py-4">
          <input
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            className="h-12 flex-1 rounded-full border border-emerald-200 bg-emerald-50 px-5 text-sm outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-200"
            placeholder="Type your message… (say cancel anytime)"
          />
          <button
            type="submit"
            className="h-12 rounded-full bg-emerald-500 px-6 text-sm font-semibold text-white transition hover:bg-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-300"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
