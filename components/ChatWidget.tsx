"use client";

import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from "react";
import PhoneInput from "@/components/PhoneInput";
import MarkdownMessage from "@/components/MarkdownMessage";

type Message = { id?: number; role: string; content: string };
type Mode = "ai" | "waiting" | "human" | "closed";
type Stage =
    | "quick"
    | "implant"
    | "pain"
    | "doctors"
    | "slots"
    | "contact"
    | "handoff"
    | "success";
type ScenarioAction =
    | "implantation"
    | "pain"
    | "pain-urgent"
    | "pain-bite"
    | "pain-sensitive"
    | "services"
    | "advantages"
    | "warranty"
    | "availability"
    | "booking"
    | "human";
type Slot = {
    id: string;
    service: string;
    date: string;
    time: string;
    specialist: string;
};

const doctors = [
    { category: "Имплантолог", hint: "Имплантация и хирургия" },
    { category: "Терапевт", hint: "Боль, кариес, лечение каналов" },
    { category: "Ортодонт", hint: "Брекеты и элайнеры" },
    { category: "Гигиенист", hint: "Профессиональная чистка" },
];

const interestByDoctor: Record<string, string> = {
    Имплантолог: "Консультация по имплантации",
    Терапевт: "Первичный приём терапевта",
    Ортодонт: "Консультация ортодонта",
    Гигиенист: "Профессиональная гигиена",
};

function requestedTime(value: string) {
    const match = value.match(
        /(?:^|\s|в\s)([01]?\d|2[0-3])(?::([0-5]\d))?(?:\s|$)/i,
    );
    if (!match) return "";
    return `${match[1].padStart(2, "0")}:${match[2] || "00"}`;
}

const formatDay = (value: string) =>
    new Intl.DateTimeFormat("ru-RU", {
        day: "numeric",
        month: "short",
    })
        .format(new Date(`${value}T12:00:00`))
        .replace(".", "");

async function readJson(response: Response) {
    const body = await response.text();
    if (!body)
        return {
            error: response.ok
                ? "Сервер вернул пустой ответ"
                : "Сервис временно недоступен",
        };
    try {
        return JSON.parse(body);
    } catch {
        return { error: "Не удалось обработать ответ сервера" };
    }
}

export default function ChatWidget() {
    const [open, setOpen] = useState(false);
    const [text, setText] = useState("");
    const [messages, setMessages] = useState<Message[]>([]);
    const [conversationId, setConversationId] = useState<string>();
    const [mode, setMode] = useState<Mode>("ai");
    const [operator, setOperator] = useState("");
    const [stage, setStage] = useState<Stage>("quick");
    const [busy, setBusy] = useState(false);
    const [slots, setSlots] = useState<Slot[]>([]);
    const [doctorCategory, setDoctorCategory] = useState("");
    const [selectedSlot, setSelectedSlot] = useState<Slot>();
    const [interest, setInterest] = useState("Первичная консультация");
    const [urgency, setUrgency] = useState<"standard" | "urgent">("standard");
    const [showScrollDown, setShowScrollDown] = useState(false);
    const [showWelcomeActions, setShowWelcomeActions] = useState(true);
    const abort = useRef<AbortController | null>(null);
    const routing = useRef(false);
    const messagesRef = useRef<HTMLDivElement | null>(null);
    const composerRef = useRef<HTMLTextAreaElement | null>(null);
    const pinnedToBottom = useRef(true);

    const resizeComposer = useCallback((element: HTMLTextAreaElement) => {
        const styles = window.getComputedStyle(element);
        const lineHeight = Number.parseFloat(styles.lineHeight) || 18;
        const verticalChrome =
            Number.parseFloat(styles.paddingTop) +
            Number.parseFloat(styles.paddingBottom) +
            Number.parseFloat(styles.borderTopWidth) +
            Number.parseFloat(styles.borderBottomWidth);
        const maxHeight = lineHeight * 10 + verticalChrome;

        element.style.height = "0px";
        const nextHeight = Math.min(element.scrollHeight, maxHeight);
        element.style.height = `${nextHeight}px`;
        element.style.overflowY =
            element.scrollHeight > maxHeight ? "auto" : "hidden";
    }, []);

    const saveConversation = useCallback((id: string) => {
        setConversationId(id);
        localStorage.setItem("estetika-conversation", id);
    }, []);

    const syncConversation = useCallback(async (id: string) => {
        const response = await fetch(`/api/conversations/${id}`, {
            cache: "no-store",
        });
        if (!response.ok) return;
        const data = await readJson(response);
        if (data.missing || !data.conversation) {
            localStorage.removeItem("estetika-conversation");
            setConversationId(undefined);
            setMessages([]);
            setMode("ai");
            setOperator("");
            setStage("quick");
            setShowWelcomeActions(true);
            return;
        }
        const loadedMessages = (data.messages || []).filter(
            (message: Message, index: number, items: Message[]) =>
                message.id == null ||
                items.findIndex((item) => item.id === message.id) === index,
        );
        setMessages(loadedMessages);
        setShowWelcomeActions(!loadedMessages.length);
        setMode(data.conversation.mode || "ai");
        setOperator(data.conversation.assigned_to || "");
    }, []);

    useEffect(() => {
        const show = () => setOpen(true);
        const showSales = () => {
            setOpen(true);
            setStage("handoff");
        };
        window.addEventListener("open-support-chat", show);
        window.addEventListener("open-sales-chat", showSales);
        const saved = localStorage.getItem("estetika-conversation");
        if (saved) {
            setConversationId(saved);
            void syncConversation(saved);
        }
        return () => {
            window.removeEventListener("open-support-chat", show);
            window.removeEventListener("open-sales-chat", showSales);
        };
    }, [syncConversation]);

    useEffect(() => {
        if (!open || !conversationId || !["waiting", "human"].includes(mode))
            return;
        const timer = window.setInterval(
            () => void syncConversation(conversationId),
            1800,
        );
        return () => window.clearInterval(timer);
    }, [conversationId, mode, open, syncConversation]);

    function scrollToBottom(behavior: ScrollBehavior = "smooth") {
        const container = messagesRef.current;
        if (!container) return;
        container.scrollTo({ top: container.scrollHeight, behavior });
        pinnedToBottom.current = true;
        setShowScrollDown(false);
    }

    function handleScroll() {
        const container = messagesRef.current;
        if (!container) return;
        const distance =
            container.scrollHeight -
            container.scrollTop -
            container.clientHeight;
        const atBottom = distance < 48;
        pinnedToBottom.current = atBottom;
        setShowScrollDown(!atBottom);
    }

    useLayoutEffect(() => {
        if (open) requestAnimationFrame(() => scrollToBottom("auto"));
    }, [open]);

    useEffect(() => {
        if (open && pinnedToBottom.current)
            requestAnimationFrame(() => scrollToBottom("smooth"));
    }, [messages, open, stage]);

    useLayoutEffect(() => {
        if (composerRef.current) resizeComposer(composerRef.current);
    }, [resizeComposer, text]);

    async function loadSlots(category: string) {
        setDoctorCategory(category);
        const response = await fetch(
            `/api/slots?category=${encodeURIComponent(category)}`,
        );
        const data = await readJson(response);
        setSlots(data.slots || []);
        setStage("slots");
    }

    function selectSlot(
        slot: Slot,
        label = `Выбираю ${slot.time}`,
        appendUser = true,
    ) {
        setShowWelcomeActions(false);
        pinnedToBottom.current = true;
        if (appendUser)
            setMessages((items) => [
                ...items,
                { role: "user", content: label },
            ]);
        setSelectedSlot(slot);
        setStage("contact");
    }

    function replacePendingAssistant(content: string) {
        setMessages((items) => {
            const last = items.at(-1);
            if (last?.role === "assistant" && !last.content)
                return [...items.slice(0, -1), { ...last, content }];
            return [...items, { role: "assistant", content }];
        });
    }

    function removePendingAssistant() {
        setMessages((items) => {
            const last = items.at(-1);
            return last?.role === "assistant" && !last.content
                ? items.slice(0, -1)
                : items;
        });
    }

    async function runScenario(
        action: ScenarioAction,
        userMessage?: string,
        category?: string,
        appendUser = true,
        reuseAssistant = false,
        requestedDate?: string,
        requestedSlotTime?: string,
    ) {
        if (busy) return;
        setShowWelcomeActions(false);
        setStage("quick");
        setBusy(true);
        try {
            const response = await fetch("/api/chat/scenario", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    conversationId,
                    action,
                    message: userMessage,
                    category,
                    requestedDate,
                    requestedTime: requestedSlotTime,
                }),
            });
            const data = await readJson(response);
            if (!response.ok)
                throw new Error(data.error || "Не удалось запустить сценарий");
            saveConversation(data.conversationId);
            pinnedToBottom.current = true;
            setMessages((items) => [
                ...items,
                ...(appendUser ? [{ role: "user", content: data.user }] : []),
                ...(reuseAssistant ? [] : [{ role: "assistant", content: "" }]),
            ]);
            // Keep the human "thinking" cue visible long enough to be perceived,
            // then reveal the answer smoothly instead of flashing it instantly.
            await new Promise((resolve) => setTimeout(resolve, 320));
            for (const piece of String(data.assistant).match(/[\s\S]{1,4}/gu) ||
                []) {
                await new Promise((resolve) => setTimeout(resolve, 14));
                setMessages((items) =>
                    items.map((message, index) =>
                        index === items.length - 1
                            ? { ...message, content: message.content + piece }
                            : message,
                    ),
                );
            }
            if (data.next === "implant") {
                setInterest("Консультация по имплантации");
                setDoctorCategory("Имплантолог");
                setStage("implant");
            }
            if (data.next === "pain") {
                setInterest("Острая зубная боль");
                setStage("pain");
            }
            if (data.next === "doctors") setStage("doctors");
            if (data.next === "quick") setStage("quick");
            if (data.next === "handoff") setStage("handoff");
            if (data.next === "slots" && data.category) {
                setUrgency("standard");
                setInterest(
                    interestByDoctor[data.category] ||
                        `Приём: ${data.category}`,
                );
                if (data.slots) {
                    setDoctorCategory(data.category);
                    setSlots(data.slots);
                    setStage("slots");
                } else await loadSlots(data.category);
            }
            if (data.next === "contact" && data.selectedSlot) {
                setDoctorCategory(data.category);
                setSelectedSlot(data.selectedSlot);
                setStage("contact");
            }
            if (data.next === "urgent-slots") {
                setUrgency("urgent");
                setInterest("Острая зубная боль");
                await loadSlots("Терапевт");
            }
            if (data.next === "therapy-slots") {
                setUrgency("standard");
                setInterest("Осмотр терапевта");
                await loadSlots("Терапевт");
            }
        } catch (error) {
            const content =
                error instanceof Error ? error.message : "Ошибка сценария";
            if (reuseAssistant) replacePendingAssistant(content);
            else
                setMessages((items) => [...items, { role: "system", content }]);
        } finally {
            setBusy(false);
        }
    }

    async function send(value = text) {
        const clean = value.trim();
        if (!clean || busy || routing.current) return;
        setShowWelcomeActions(false);
        setText("");
        if (mode === "waiting" || mode === "human") {
            if (!conversationId) return;
            setMessages((items) => [
                ...items,
                { role: "user", content: clean },
            ]);
            await fetch(`/api/conversations/${conversationId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ content: clean }),
            });
            return;
        }
        routing.current = true;
        pinnedToBottom.current = true;
        setMessages((items) => [
            ...items,
            { role: "user", content: clean },
            { role: "assistant", content: "" },
        ]);
        setStage("quick");
        let intent: {
            action?: string;
            category?: string;
            time?: string;
            date?: string;
            routerUnavailable?: boolean;
        } = { action: "answer" };
        try {
            const intentResponse = await fetch("/api/chat/intent", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    conversationId,
                    message: clean,
                    stage,
                    doctorCategory,
                    visibleSlots: slots.map(
                        ({ id, date, time, specialist }) => ({
                            id,
                            date,
                            time,
                            specialist,
                        }),
                    ),
                }),
            });
            if (intentResponse.ok) intent = await readJson(intentResponse);
        } catch {
            // If the router is unavailable, the regular conversational model still
            // answers. Critical actions are never guessed by the client.
        }
        routing.current = false;

        if (intent.action === "show_doctors") {
            setDoctorCategory("");
            return void runScenario(
                "availability",
                clean,
                undefined,
                false,
                true,
            );
        }
        if (intent.action === "show_slots") {
            const preferredTime = requestedTime(intent.time || "");
            const targetCategory = intent.category || doctorCategory;
            return targetCategory
                ? void runScenario(
                      "booking",
                      clean,
                      targetCategory,
                      false,
                      true,
                      intent.date,
                      preferredTime || undefined,
                  )
                : void runScenario(
                      "availability",
                      clean,
                      undefined,
                      false,
                      true,
                  );
        }
        if (intent.action === "select_time") {
            const time = requestedTime(intent.time || clean);
            const matchingVisibleSlots = time
                ? slots.filter((item) => item.time === time)
                : [];
            const inferredDate =
                intent.date ||
                (matchingVisibleSlots.length === 1
                    ? matchingVisibleSlots[0].date
                    : undefined);
            return doctorCategory
                ? void runScenario(
                      "booking",
                      clean,
                      doctorCategory,
                      false,
                      true,
                      inferredDate,
                      time || intent.time,
                  )
                : void runScenario(
                      "availability",
                      clean,
                      undefined,
                      false,
                      true,
                  );
        }
        if (intent.action === "pain_triage")
            return void runScenario("pain", clean, undefined, false, true);
        if (intent.action === "implantation")
            return void runScenario(
                "implantation",
                clean,
                undefined,
                false,
                true,
            );
        if (intent.action === "handoff")
            return void runScenario("human", clean, undefined, false, true);
        if (intent.action === "cancel_flow") {
            pinnedToBottom.current = true;
            setDoctorCategory("");
            replacePendingAssistant(
                "Хорошо, текущий выбор закрыт. Чем ещё помочь?",
            );
            return;
        }

        setBusy(true);
        pinnedToBottom.current = true;
        abort.current = new AbortController();
        try {
            const response = await fetch("/api/chat/message", {
                method: "POST",
                signal: abort.current.signal,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ conversationId, message: clean }),
            });
            if (!response.ok)
                throw new Error(
                    (await readJson(response)).error ||
                        "Сервис временно недоступен",
                );
            const reader = response.body!.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (true) {
                const part = await reader.read();
                if (part.done) break;
                buffer += decoder.decode(part.value, { stream: true });
                const events = buffer.split(/\r?\n\r?\n/);
                buffer = events.pop() || "";
                for (const event of events) {
                    const line = event
                        .split(/\r?\n/)
                        .find((item) => item.startsWith("data: "));
                    if (!line) continue;
                    let data;
                    try {
                        data = JSON.parse(line.slice(6));
                    } catch {
                        continue;
                    }
                    if (data.type === "meta")
                        saveConversation(data.conversationId);
                    if (data.type === "token")
                        setMessages((items) =>
                            items.map((message, index) =>
                                index === items.length - 1
                                    ? {
                                          ...message,
                                          content: message.content + data.text,
                                      }
                                    : message,
                            ),
                        );
                    if (data.type === "error") throw new Error(data.error);
                }
            }
        } catch (error) {
            const message =
                error instanceof Error && error.name === "AbortError"
                    ? "Генерация остановлена."
                    : error instanceof Error
                      ? error.message
                      : "Ошибка ответа";
            setMessages((items) =>
                items.map((item, index) =>
                    index === items.length - 1
                        ? { ...item, content: item.content || message }
                        : item,
                ),
            );
        } finally {
            setBusy(false);
        }
    }

    async function submitBooking(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!selectedSlot) return;
        const fields = new FormData(event.currentTarget);
        const response = await fetch("/api/leads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: fields.get("name"),
                phone: fields.get("phone"),
                comment: fields.get("comment"),
                interest,
                conversationId,
                type: "booking",
                slotId: selectedSlot.id,
                appointmentDate: selectedSlot.date,
                appointmentTime: selectedSlot.time,
                doctorCategory,
                urgency,
            }),
        });
        const data = await readJson(response);
        if (!response.ok)
            return setMessages((items) => [
                ...items,
                {
                    role: "system",
                    content: data.error || "Не удалось создать запись",
                },
            ]);
        saveConversation(data.conversationId);
        await syncConversation(data.conversationId);
        setStage("success");
    }

    async function submitHandoff(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const response = await fetch("/api/handoff", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: fields.get("name"),
                phone: fields.get("phone"),
                reason: fields.get("reason"),
                conversationId,
            }),
        });
        const data = await readJson(response);
        if (!response.ok)
            return setMessages((items) => [
                ...items,
                {
                    role: "system",
                    content: data.error || "Не удалось передать диалог",
                },
            ]);
        saveConversation(data.conversationId);
        setMode("waiting");
        setStage("quick");
        await syncConversation(data.conversationId);
    }

    function chooseDoctor(category: string) {
        void runScenario(
            "booking",
            `Хочу записаться: ${category.toLowerCase()}`,
            category,
        );
    }

    const status =
        mode === "waiting"
            ? "Позвала коллегу · скоро ответим"
            : mode === "human"
              ? `${operator || "Координатор"} отвечает`
              : mode === "closed"
                ? "Диалог завершён"
                : "ИИ ассистент";

    const panelClass = "shrink-0 bg-white m-2 p-2 mt-0 rounded-3xl";
    const inlineButtonClass =
        "min-h-9 shrink-0 whitespace-nowrap rounded-full border border-gray-300/75 bg-white px-3.25 py-1.75 text-center text-[10px] font-medium leading-4 text-gray-900 transition hover:border-blue-200/50 hover:bg-blue-100 hover:text-black active:scale-[0.99] disabled:opacity-50";
    const inputClass =
        "mt-1 w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-300 focus:ring-3 focus:ring-blue-50 focus-visible:outline-none";
    const messageClass = (role: string) =>
        role === "user"
            ? "ml-auto rounded-[22px] rounded-br-md bg-blue-200 text-gray-900"
            : role === "system"
              ? "mx-auto max-w-[92%] rounded-2xl text-center text-xs text-gray-500/90 !text-[13px] rounded-none border-t border-dashed border-gray-300 pt-4"
              : role === "operator"
                ? "rounded-[22px] rounded-bl-md bg-white text-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.06)]"
                : "rounded-[22px] rounded-bl-md bg-white text-slate-800 shadow-[0_8px_24px_rgba(15,23,42,0.06)]";

    const welcomeActions: Array<{
        title: string;
        action: ScenarioAction;
    }> = [
        { title: "Записаться на приём", action: "availability" },
        { title: "Цены и услуги", action: "services" },
        { title: "Болит зуб", action: "pain" },
        { title: "Об имплантации", action: "implantation" },
        { title: "Позвать человека", action: "human" },
    ];

    const showComposer =
        (mode === "ai" &&
            [
                "quick",
                "implant",
                "pain",
                "doctors",
                "slots",
                "success",
            ].includes(stage)) ||
        mode === "waiting" ||
        mode === "human";

    return (
        <div className="pointer-events-none fixed inset-0 z-[70]">
            {/* {!open && (
        <span className="fixed bottom-7.5 right-24 hidden w-fit rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-xl shadow-slate-950/10 sm:block">
          <b className="block text-xs font-semibold text-slate-900">
            Помочь с записью?
          </b>
        </span>
      )} */}

            {open && (
                <section
                    className="pointer-events-auto fixed inset-x-2 bottom-20 top-2 flex flex-col overflow-hidden rounded-4xl border border-slate-200 bg-[#f5f5f5] text-slate-900 shadow-[0_28px_80px_rgba(15,23,42,0.18)] sm:inset-auto sm:bottom-24 sm:right-6 sm:h-[min(720px,calc(100dvh-7.5rem))] sm:w-[440px]"
                    aria-label="Чат с администратором клиники Эстетика"
                >
                    <header className="flex shrink-0 items-center justify-between gap-3 m-2 mb-0 bg-white rounded-4xl border border-gray-200 p-1">
                        <div className="flex itesm-center gap-2">
                            <div className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-600 text-lg font-medium text-white shadow-sm shadow-blue-600/20">
                                {/* <span>E</span> */}
                                <svg
                                    className="size-5 shrink-0 text-white"
                                    viewBox="0 0 24 24"
                                    fill="currentColor"
                                    aria-hidden="true"
                                >
                                    <path d="M12 3C6.48 3 2 7.03 2 12s4.48 9 10 9h8v-9c0-4.97-3.58-9-8-9Z" />
                                </svg>
                                {/* <i className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-white bg-emerald-500" /> */}
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.75">
                                    <b className="block text-[15px] font-semibold tracking-tight text-slate-950">
                                        Ева
                                    </b>
                                    {/* <span
                                        className={`size-1.75 mt-0.5 rounded-full ${mode === "waiting" ? "bg-amber-400" : mode === "human" ? "bg-violet-500" : mode === "closed" ? "bg-slate-400" : "bg-emerald-500"}`}
                                    /> */}
                                </div>
                                <div className="-mt-0.5 font-medium truncate text-[11px] text-slate-500">
                                    {status}
                                </div>
                            </div>
                        </div>

                        <a
                            className="flex size-10 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-gray-200 hover:text-blue-600"
                            aria-label="Позвонить в клинику"
                            href="tel:+74951202020"
                        >
                            <svg
                                className="size-5"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                            >
                                <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2.1Z" />
                            </svg>
                        </a>
                    </header>

                    <div className="relative min-h-0 flex-1">
                        <div
                            ref={messagesRef}
                            className="flex h-full flex-col gap-5 overflow-y-auto px-4 py-5 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin] sm:px-5"
                            onScroll={handleScroll}
                        >
                            {messages.length === 0 && (
                                <>
                                    <div className="flex items-center gap-3 py-1 text-[11px] font-medium text-slate-400 before:h-px before:flex-1 before:bg-slate-200 after:h-px after:flex-1 after:bg-slate-200">
                                        Сегодня
                                    </div>
                                    <div className="flex max-w-[92%] items-end gap-2.5">
                                        {/* <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                                            Е
                                        </span> */}
                                        <div>
                                            <div className="rounded-[22px] rounded-bl-md bg-white px-4 py-3.5 text-sm leading-6 text-slate-700 shadow-[0_8px_24px_rgba(15,23,42,0.06)]">
                                                Здравствуйте! Расскажите, что
                                                вас беспокоит — сориентирую по
                                                стоимости и помогу выбрать
                                                врача.
                                            </div>
                                            <span className="mt-1.5 block pl-1 text-[10px] text-slate-400">
                                                Ева · ИИ ассистент
                                            </span>
                                        </div>
                                    </div>
                                </>
                            )}
                            {messages.length === 0 && showWelcomeActions && (
                                <div className="ml-10 -mt-3 flex w-[calc(100%-2.5rem)] flex-wrap justify-end gap-2">
                                    {welcomeActions.map((item) => (
                                        <button
                                            className={inlineButtonClass}
                                            disabled={busy}
                                            key={item.action}
                                            onClick={() =>
                                                runScenario(item.action)
                                            }
                                        >
                                            {item.title}
                                        </button>
                                    ))}
                                </div>
                            )}
                            {messages.map((message, index) =>
                                message.role === "user" ||
                                message.role === "system" ? (
                                    <div
                                        className={`max-w-[82%] whitespace-pre-wrap px-4 py-3 text-sm leading-5.5 ${messageClass(message.role)}`}
                                        key={
                                            message.id != null
                                                ? `server-${message.id}-${index}`
                                                : `local-${index}-${message.role}`
                                        }
                                    >
                                        {message.content}
                                    </div>
                                ) : (
                                    <div
                                        className="flex max-w-[92%] items-end gap-2.5"
                                        key={
                                            message.id != null
                                                ? `server-${message.id}-${index}`
                                                : `local-${index}-${message.role}`
                                        }
                                    >
                                        {/* <span
                                            className={`flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${message.role === "operator" ? "bg-indigo-100 text-indigo-700" : "bg-blue-600 text-white"}`}
                                        >
                                            {message.role === "operator"
                                                ? (operator || "А")[0]
                                                : "Е"}
                                        </span> */}
                                        <div className="min-w-0">
                                            <div
                                                className={`px-4 py-3 text-sm leading-6 ${messageClass(message.role)}`}
                                            >
                                                {message.content ? (
                                                    <MarkdownMessage
                                                        content={
                                                            message.content
                                                        }
                                                    />
                                                ) : (
                                                    <span
                                                        className="flex h-6 items-center gap-1 mx-auto w-fit"
                                                        aria-label="Ева печатает"
                                                    >
                                                        <i className="size-1.5 rounded-full bg-blue-400 [animation:chat-typing-dot_1.15s_ease-in-out_infinite]" />
                                                        <i className="size-1.5 rounded-full bg-blue-400 [animation:chat-typing-dot_1.15s_ease-in-out_.14s_infinite]" />
                                                        <i className="size-1.5 rounded-full bg-blue-400 [animation:chat-typing-dot_1.15s_ease-in-out_.28s_infinite]" />
                                                    </span>
                                                )}
                                            </div>
                                            <span className="mt-1.5 block pl-1 text-xs text-gray-500/75 font-medium">
                                                {message.role === "operator"
                                                    ? operator || "Координатор"
                                                    : "Ева · ИИ ассистент"}
                                            </span>
                                        </div>
                                    </div>
                                ),
                            )}

                            {mode === "ai" && stage === "implant" && (
                                <div className="ml-10 -mt-3 flex w-[calc(100%-2.5rem)] flex-wrap justify-end gap-2">
                                    <button
                                        className={inlineButtonClass}
                                        disabled={busy}
                                        onClick={() =>
                                            chooseDoctor("Имплантолог")
                                        }
                                    >
                                        Выбрать время
                                    </button>
                                    <button
                                        className={inlineButtonClass}
                                        disabled={busy}
                                        onClick={() => runScenario("warranty")}
                                    >
                                        Гарантии
                                    </button>
                                    <button
                                        className={inlineButtonClass}
                                        disabled={busy}
                                        onClick={() =>
                                            runScenario("advantages")
                                        }
                                    >
                                        Почему клиника
                                    </button>
                                </div>
                            )}

                            {mode === "ai" && stage === "pain" && (
                                <div className="ml-10 -mt-3 flex w-[calc(100%-2.5rem)] flex-wrap justify-end gap-2">
                                    {[
                                        [
                                            "Сильная боль или отёк",
                                            "pain-urgent",
                                        ],
                                        ["Болит при накусывании", "pain-bite"],
                                        [
                                            "Реакция на холодное/горячее",
                                            "pain-sensitive",
                                        ],
                                    ].map(([label, action]) => (
                                        <button
                                            className={inlineButtonClass}
                                            disabled={busy}
                                            key={action}
                                            onClick={() =>
                                                runScenario(
                                                    action as ScenarioAction,
                                                )
                                            }
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {mode === "ai" && stage === "doctors" && (
                                <div className="ml-10 -mt-3 flex w-[calc(100%-2.5rem)] flex-wrap justify-end gap-2">
                                    {doctors.map((doctor) => (
                                        <button
                                            className={inlineButtonClass}
                                            disabled={busy}
                                            key={doctor.category}
                                            onClick={() =>
                                                chooseDoctor(doctor.category)
                                            }
                                        >
                                            {doctor.category}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {mode === "ai" && stage === "slots" && (
                                <div className="ml-10 -mt-3 flex w-[calc(100%-2.5rem)] flex-wrap justify-end gap-2">
                                    {slots.length ? (
                                        slots.map((slot) => (
                                            <button
                                                className={`${inlineButtonClass} p-2 text-left`}
                                                key={slot.id}
                                                onClick={() => selectSlot(slot)}
                                            >
                                                <span className="block whitespace-nowrap text-sm font-medium text-slate-700">
                                                    {formatDay(slot.date)},{" "}
                                                    {slot.time}
                                                </span>
                                            </button>
                                        ))
                                    ) : (
                                        <button
                                            className={inlineButtonClass}
                                            onClick={() => runScenario("human")}
                                        >
                                            Уточнить время у администратора
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                        {showScrollDown && (
                            <button
                                className="absolute bottom-3 right-1/2 translate-x-1/2 flex size-10 items-center justify-center rounded-full bg-gray-50/25 border border-gray-200 backdrop-blur-sm text-black shadow-lg transition hover:bg-blue-50/50"
                                aria-label="Перейти к последнему сообщению"
                                onClick={() => scrollToBottom()}
                            >
                                <svg
                                    className="size-5"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <path d="m6 9 6 6 6-6" />
                                </svg>
                            </button>
                        )}
                    </div>

                    {mode === "ai" && stage === "contact" && selectedSlot && (
                        <form
                            className={`${panelClass} !p-2 max-h-[70%] overflow-y-auto`}
                            onSubmit={submitBooking}
                        >
                            <div className="mb-3 flex items-start justify-between">
                                <span className="px-2 pt-1">
                                    <b className="block text-lg font-semibold">
                                        Остался один шаг
                                    </b>
                                    <small className="mt-1 block text-[13px] text-gray-400">
                                        {formatDay(selectedSlot.date)},{" "}
                                        {selectedSlot.time} ·{" "}
                                        {selectedSlot.service}
                                    </small>
                                </span>
                                <button
                                    type="button"
                                    className="flex size-8 items-center justify-center rounded-3xl text-gray-400 hover:text-gray-700 hover:bg-gray-200"
                                    onClick={() => setStage("slots")}
                                >
                                    <svg
                                        className="size-4"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="2.5"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                    >
                                        <line
                                            x1="18"
                                            y1="6"
                                            x2="6"
                                            y2="18"
                                        ></line>
                                        <line
                                            x1="6"
                                            y1="6"
                                            x2="18"
                                            y2="18"
                                        ></line>
                                    </svg>
                                </button>
                            </div>

                            <label className="px-2 mt-6 block text-[12px] font-medium text-gray-500">
                                Как вас зовут?
                                <input
                                    className={inputClass}
                                    name="name"
                                    autoComplete="name"
                                    placeholder="Анна"
                                    required
                                    minLength={2}
                                />
                            </label>

                            <label className="px-2 mt-3 block text-[12px] font-medium text-gray-500">
                                Телефон для подтверждения
                                <PhoneInput
                                    className={inputClass}
                                    name="phone"
                                    placeholder="+7 (911) 116 91 74"
                                    required
                                />
                            </label>

                            <label className="px-2 mt-3.5 block text-[12px] font-medium text-gray-500">
                                Комментарий, если нужен
                                <input
                                    className={inputClass}
                                    name="comment"
                                    placeholder="Например, болит второй день"
                                    maxLength={600}
                                />
                            </label>

                            <button className="mt-8 mb-2 block rounded-[22px] bg-blue-500 mx-auto px-8 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                                Записаться на консультацию
                            </button>

                            <div className="pt-2.5 pb-3 block text-center text-[11px] max-w-4/5 mx-auto leading-4 text-gray-400 px-4">
                                Нажимая кнопку, вы соглашаетесь на обработку
                                данных для связи по записи.
                            </div>
                        </form>
                    )}

                    {mode === "ai" && stage === "handoff" && (
                        <form
                            className={`${panelClass} !p-2 max-h-[62%] overflow-y-auto`}
                            onSubmit={submitHandoff}
                        >
                            <div className="mb-3 flex items-start justify-between">
                                <span className="px-2 pt-1">
                                    <b className="block text-lg font-semibold">
                                        Укажите ваши данные
                                    </b>
                                    <small className=" block text-[13px] text-gray-400">
                                        Администратор ответит в этом же окне
                                    </small>
                                </span>
                                <button
                                    type="button"
                                    className="flex size-8 items-center justify-center rounded-3xl text-gray-400 hover:text-gray-700 hover:bg-gray-200"
                                    onClick={() => setStage("quick")}
                                >
                                    <svg
                                        className="size-4"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-width="2.5"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                    >
                                        <line
                                            x1="18"
                                            y1="6"
                                            x2="6"
                                            y2="18"
                                        ></line>
                                        <line
                                            x1="6"
                                            y1="6"
                                            x2="18"
                                            y2="18"
                                        ></line>
                                    </svg>
                                </button>
                            </div>
                            <label className="px-2 mt-6 block text-[12px] font-medium text-gray-500">
                                Имя
                                <input
                                    className={inputClass}
                                    name="name"
                                    placeholder="Анна"
                                    required
                                    minLength={2}
                                />
                            </label>
                            <label className="px-2 mt-3 block text-[12px] font-medium text-gray-500">
                                Телефон
                                <PhoneInput
                                    className={inputClass}
                                    name="phone"
                                    placeholder="+7 (911) 116 91 74"
                                    required
                                />
                            </label>
                            <label className="px-2 mt-3.5 block text-[12px] font-medium text-gray-500">
                                Что нужно уточнить?
                                <input
                                    className={inputClass}
                                    name="reason"
                                    placeholder="Коротко опишите вопрос"
                                    maxLength={600}
                                />
                            </label>
                            <button className="mt-8 mb-5 block rounded-[22px] bg-blue-500 mx-auto px-7 py-3 text-sm font-semibold text-white hover:bg-blue-700">
                                Позвать администратора
                            </button>
                            {/* <a
                                className="mt-3 mb-2 block text-center text-[13px] font-semibold text-black"
                                href="tel:+74951202020"
                            >
                                <span className="text-gray-500 !font-normal">Или позвоните:</span> +7 495 120-20-20
                            </a> */}
                        </form>
                    )}

                    {/* {mode === "ai" && stage === "success" && (
                        <div className="max-w-3/4 mx-auto mb-2 flex items-center justify-between gap-1.5 rounded-3xl bg-white py-2 pl-3 pr-4 shadow-sm">
                            <span className="flex size-5.5 shrink-0 items-center justify-center rounded-full text-green-500">
                                <svg
                                    className="size-4.5"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="3"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                >
                                    <polyline points="20 6 9 17 4 12"></polyline>
                                </svg>
                            </span>
                            <div className="block text-[15px] font-medium text-black">
                                Запись создана
                            </div>
                        </div>
                    )} */}

                    {mode === "waiting" && (
                        <div className="shrink-0 flex items-center justify-center gap-1 px-4 pt-0.5 pb-2.5 text-center text-[12px] font-medium font-sans text-gray-500">
                            <i className="mr-1 inline-block size-1.75 rounded-full bg-amber-400" />
                            Администратор скоро подключится.
                        </div>
                    )}

                    {showComposer && (
                        <form
                            className="relative z-10 flex shrink-0 items-end overflow-visible m-2 mt-0 rounded-t-3xl"
                            onSubmit={(event) => {
                                event.preventDefault();
                                void send();
                            }}
                        >
                            <div className="flex w-full items-end gap-2 rounded-3xl border border-slate-200 bg-white p-1.5 shadow-[0_6px_24px_rgba(15,23,42,0.06)] transition focus-within:border-blue-200 focus-within:ring-3 focus-within:ring-blue-50">
                                <textarea
                                    className="max-h-[202px] flex-1 resize-none bg-transparent px-3 py-1.5 text-sm leading-[18px] text-slate-900 outline-none placeholder:text-slate-400 focus-visible:outline-none"
                                    ref={composerRef}
                                    rows={1}
                                    aria-label="Сообщение"
                                    value={text}
                                    onChange={(event) => {
                                        setText(event.target.value);
                                        resizeComposer(event.currentTarget);
                                    }}
                                    onKeyDown={(event) => {
                                        if (
                                            event.key === "Enter" &&
                                            !event.shiftKey &&
                                            !event.nativeEvent.isComposing
                                        ) {
                                            event.preventDefault();
                                            void send();
                                        }
                                    }}
                                    placeholder={
                                        mode === "waiting" || mode === "human"
                                            ? "Напишите администратору…"
                                            : "Введите сообщение…"
                                    }
                                />
                                <button
                                    className="flex size-9 shrink-0 items-center justify-center rounded-3xl bg-blue-600 text-white transition hover:bg-blue-700"
                                    type={busy ? "button" : "submit"}
                                    onClick={() =>
                                        busy && abort.current?.abort()
                                    }
                                    aria-label={
                                        busy
                                            ? "Остановить ответ"
                                            : "Отправить сообщение"
                                    }
                                >
                                    {busy ? (
                                        <span className="size-3 rounded-sm bg-white" />
                                    ) : (
                                        <svg
                                            className="size-5 -rotate-90"
                                            viewBox="0 0 24 24"
                                            fill="none"
                                            stroke="currentColor"
                                            strokeWidth="2"
                                        >
                                            <path d="M5 12h14M13 6l6 6-6 6" />
                                        </svg>
                                    )}
                                </button>
                            </div>
                        </form>
                    )}
                </section>
            )}

            <button
                className={`pointer-events-auto fixed bottom-4 right-4 flex items-center justify-center bg-[#2f80ed] text-white shadow-[0_14px_36px_rgba(47,128,237,0.25)] transition hover:scale-[1.02] hover:bg-[#2775df] sm:bottom-6 sm:right-6 ${
                    open
                        ? "size-15 rounded-full"
                        : "h-12 gap-2.5 rounded-full px-4 sm:h-12 sm:px-4"
                }`}
                aria-label={open ? "Закрыть чат" : "Открыть чат"}
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
            >
                {open ? (
                    <svg
                        className="size-7"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                    >
                        <path d="M18 6 6 18M6 6l12 12" />
                    </svg>
                ) : (
                    <>
                        <svg
                            className="size-6.5 shrink-0 text-white"
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            aria-hidden="true"
                        >
                            <path d="M12 3C6.48 3 2 7.03 2 12s4.48 9 10 9h8v-9c0-4.97-3.58-9-8-9Z" />
                        </svg>
                        <span className="whitespace-nowrap text-sm font-semibold sm:text-[15px]">
                            Задать вопрос
                        </span>
                    </>
                )}
            </button>
        </div>
    );
}
