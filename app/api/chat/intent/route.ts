import { z } from "zod";
import { all } from "@/lib/db";

const Input = z.object({
  conversationId: z.string().optional(),
  message: z.string().trim().min(1).max(1800),
  stage: z.string().max(40),
  doctorCategory: z.string().max(80).optional(),
  visibleSlots: z
    .array(
      z.object({
        id: z.string(),
        date: z.string(),
        time: z.string(),
        specialist: z.string(),
      }),
    )
    .max(12)
    .optional(),
});

const categories = [
  "Имплантолог",
  "Терапевт",
  "Ортодонт",
  "Гигиенист",
] as const;

const Decision = z.object({
  action: z.enum([
    "answer",
    "show_doctors",
    "show_slots",
    "select_time",
    "pain_triage",
    "implantation",
    "handoff",
    "cancel_flow",
  ]),
  category: z.string().max(80).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  time: z.string().max(10).optional(),
});

function todayInMoscow() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Moscow",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function parseDecision(content: string) {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = Decision.safeParse(JSON.parse(match[0]));
    if (!parsed.success) return null;
    const category = parsed.data.category
      ? categories.find(
          (item) => item.toLowerCase() === parsed.data.category?.toLowerCase(),
        )
      : undefined;
    return { ...parsed.data, category };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const parsed = Input.safeParse(await request.json());
  if (!parsed.success)
    return Response.json({ action: "answer" }, { status: 400 });

  if (
    process.env.DEMO_MODE === "true" ||
    !process.env.OPENROUTER_API_KEY ||
    !process.env.OPENROUTER_MODEL
  ) {
    return Response.json({ action: "answer" });
  }

  const history = parsed.data.conversationId
    ? all(
        "SELECT role,content FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT 12",
        parsed.data.conversationId,
      ).reverse()
    : [];
  const clinicDoctors = all(
    "SELECT DISTINCT service AS category,specialist FROM slots ORDER BY service,specialist",
  );

  try {
    const upstream = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
          "X-Title": "Estetika Dental AI Router",
        },
        body: JSON.stringify({
          model: process.env.OPENROUTER_MODEL,
          temperature: 0,
          max_tokens: 400,
          tools: [
            {
              type: "function",
              function: {
                name: "choose_action",
                description:
                  "Выбрать единственное следующее действие интерфейса стоматологического AI-ассистента.",
                parameters: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    action: {
                      type: "string",
                      enum: [
                        "answer",
                        "show_doctors",
                        "show_slots",
                        "select_time",
                        "pain_triage",
                        "implantation",
                        "handoff",
                        "cancel_flow",
                      ],
                    },
                    category: {
                      type: "string",
                      enum: [
                        "Имплантолог",
                        "Терапевт",
                        "Ортодонт",
                        "Гигиенист",
                      ],
                    },
                    time: { type: "string" },
                    date: {
                      type: "string",
                      description:
                        "Желаемая календарная дата в формате YYYY-MM-DD, если пользователь назвал дату или день недели.",
                    },
                  },
                  required: ["action"],
                },
              },
            },
          ],
          tool_choice: "required",
          parallel_tool_calls: false,
          messages: [
            {
              role: "system",
              content:
                `Вы диспетчер инструментов AI-администратора стоматологии. Сегодня в Москве ${todayInMoscow()}. По смыслу текущего сообщения, истории и состоянию интерфейса вызовите choose_action ровно один раз. Не отвечайте пользователю. Если человек сообщает о зубной боли, отёке или другом остром симптоме и не знает, какой врач нужен, всегда выбирайте pain_triage — даже если в том же сообщении он спрашивает, какие врачи есть или к кому записаться. Сначала нужно уточнить симптом, затем интерфейс подберёт направление. Прямая команда записать к уже понятному врачу или направлению требует show_slots. Если пользователь назвал день недели, относительную или явную дату, вычислите ближайшую подходящую календарную дату и верните date в формате YYYY-MM-DD. «В среду в 10 часов» требует date ближайшей среды и time «10:00». Если названы желаемые дата или время при просьбе записаться, обязательно верните их вместе с show_slots. Если специализация не повторена в текущей фразе, возьмите её из ближайшего контекста: после обсуждения цены имплантации фраза «запиши на консультацию» означает show_slots с категорией «Имплантолог»; после разговора об Ирине Соколовой вопрос «когда к ней можно?» означает show_slots с категорией «Ортодонт». «Какие ещё врачи?» без симптомов означает show_doctors, а «напиши привет» — answer. answer — обычный разговор или информационный вопрос; show_doctors — показать выбор врачей, в том числе при отказе от текущего; show_slots — запись или расписание конкретной категории; select_time — выбор одного из уже видимых времён; pain_triage — боль, отёк или просьба помочь выбрать врача по симптому; implantation — информационный вопрос об имплантации, после которого уместны профильные действия; handoff — передача человеку; cancel_flow — явная отмена текущего сценария без просьбы выбрать другого врача. Вопрос о доступности конкретного врача всегда требует show_slots. Определяйте категорию врача по справочнику и истории. handoff выбирайте только при прямой просьбе о человеке либо если с учётом текущего сообщения есть минимум два отдельных сообщения пользователя подряд о повторном непонимании. Учитывайте местоимения и отрицания. Никогда не придумывайте категорию или время.`,
            },
            ...history.map((item) => ({
              role: item.role === "assistant" ? "assistant" : "user",
              content: String(item.content),
            })),
            {
              role: "user",
              content: JSON.stringify({
                message: parsed.data.message,
                ui: {
                  stage: parsed.data.stage,
                  doctorCategory: parsed.data.doctorCategory || null,
                  visibleSlots: parsed.data.visibleSlots || [],
                },
                clinicDoctors,
              }),
            },
          ],
        }),
      },
    );
    let decision: ReturnType<typeof parseDecision> = null;
    if (upstream.ok) {
      const data = await upstream.json();
      const message = data.choices?.[0]?.message;
      const toolArguments = message?.tool_calls?.find(
        (call: any) => call?.function?.name === "choose_action",
      )?.function?.arguments;
      decision = parseDecision(
        typeof toolArguments === "string"
          ? toolArguments
          : toolArguments
            ? JSON.stringify(toolArguments)
            : String(message?.content || ""),
      );
    }
    if (decision) return Response.json(decision);

    // Some OpenRouter providers do not expose tool calls for every model.
    // Ask the same model for structured routing rather than silently treating
    // a failed tool call as an ordinary conversational answer.
    const fallback = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
          "X-Title": "Estetika Dental AI Router Fallback",
        },
        body: JSON.stringify({
          model: process.env.OPENROUTER_MODEL,
          temperature: 0,
          max_tokens: 300,
          response_format: { type: "json_object" },
          messages: [
            {
              role: "system",
              content:
                `Сегодня в Москве ${todayInMoscow()}. Выберите действие интерфейса по истории и текущему сообщению. Если человек сообщает о боли или отёке и не знает, какой врач нужен, выберите pain_triage, даже когда он одновременно спрашивает о врачах или записи. Прямая просьба записать к понятному врачу означает show_slots; категорию возьмите из ближайшего контекста или справочника. Вопрос о доступности конкретного врача также означает show_slots. Преобразуйте названный день недели или относительную дату в ближайшую календарную дату YYYY-MM-DD. Верните только JSON с action и при необходимости category/date/time. Допустимые action: answer, show_doctors, show_slots, select_time, pain_triage, implantation, handoff, cancel_flow.`,
            },
            ...history.map((item) => ({
              role: item.role === "assistant" ? "assistant" : "user",
              content: String(item.content),
            })),
            {
              role: "user",
              content: JSON.stringify({
                message: parsed.data.message,
                stage: parsed.data.stage,
                doctorCategory: parsed.data.doctorCategory || null,
                visibleSlots: parsed.data.visibleSlots || [],
                clinicDoctors,
              }),
            },
          ],
        }),
      },
    );
    if (fallback.ok) {
      const data = await fallback.json();
      const fallbackDecision = parseDecision(
        String(data.choices?.[0]?.message?.content || ""),
      );
      if (fallbackDecision) return Response.json(fallbackDecision);
    }
    return Response.json({ action: "answer" });
  } catch {
    return Response.json({ action: "answer" });
  }
}
