import { z } from 'zod';
import { addMessage, all, ensureConversation, one, setting } from '@/lib/db';
import { searchKnowledge } from '@/lib/rag';

const Input = z.object({ conversationId: z.string().optional(), message: z.string().min(1).max(1800) });
const encoder = new TextEncoder();

function localAnswer(text: string) {
  const query = text.toLowerCase();
  const shortcuts: Array<[RegExp, string]> = [
    [/адрес|где.*наход|как.*добрат/, 'Клиника находится в Москве, на ул. Большая Дмитровка, 18. Работаем ежедневно с 08:00 до 22:00.'],
    [/(?:что|зачем|нуж).*\bкт\b|компьютерн.*томограф/, 'КТ — это компьютерная томография, то есть объёмный трёхмерный снимок зубов и челюстей. Он помогает врачу точнее оценить состояние тканей и спланировать лечение; необходимость такого исследования определяет врач.'],
    [/парков|машин|автомобил/, 'Рядом с клиникой есть одна платная парковка и бесплатные парковочные места на соседних улицах. Свободные места заранее не гарантируются, поэтому лучше заложить немного времени на парковку.'],
    [/истори.*клиник|как.*появил|как.*начинал|основан/, '«Эстетика» начиналась как небольшая стоматология с идеей сделать лечение понятным и спокойным. Со временем клиника собрала команду врачей разных направлений, добавила цифровую диагностику и комплексное планирование, сохранив внимательный подход к каждому пациенту.'],
    [/гарант/, 'Условия гарантии фиксируются в договоре и плане лечения. Для имплантации срок на работу врача зависит от плана и соблюдения рекомендаций.'],
    [/рассроч|оплат/, 'Можно оплатить картой или наличными. Для комплексного лечения доступна рассрочка — условия уточнит администратор после утверждения плана.'],
    [/имплант.*(цен|стои)|сколько.*имплант/, 'Имплантация под ключ — от 89 000 ₽. Точная смета зависит от КТ и состояния костной ткани. Консультация имплантолога с планом лечения — 1 500 ₽.'],
    [/врач|доктор|специалист/, 'В демо принимают имплантолог Алексей Воронцов, терапевт Мария Белова, ортодонт Ирина Соколова и гигиенист Анна Лебедева.'],
  ];
  const shortcut = shortcuts.find(([pattern]) => pattern.test(query));
  if (shortcut) return shortcut[1];
  const words = query.split(/\s+/).filter(word => word.length > 3);
  const matches = all('SELECT title,content FROM knowledge WHERE enabled=1')
    .map(row => ({ row, score: words.filter(word => String(`${row.title} ${row.content}`).toLowerCase().includes(word)).length }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
  return matches.length ? matches.map(item => item.row.content).join('\n\n') : 'Точной информации по этому вопросу в базе пока нет. Уточните, пожалуйста, что именно вас интересует — постараюсь помочь точнее.';
}

export async function POST(request: Request) {
  const parsed = Input.safeParse(await request.json());
  if (!parsed.success) return Response.json({ error: 'Сообщение слишком длинное или пустое' }, { status: 400 });
  const conversationId = ensureConversation(parsed.data.conversationId);
  const conversation = one('SELECT mode FROM conversations WHERE id=?', conversationId);
  if (conversation && ['waiting', 'human'].includes(String(conversation.mode))) {
    addMessage(conversationId, 'user', parsed.data.message, 'human-chat');
    return Response.json({ conversationId, humanMode: true });
  }
  const demoMode = process.env.DEMO_MODE === 'true';
  addMessage(conversationId, 'user', parsed.data.message);
  if (!demoMode && (!process.env.OPENROUTER_API_KEY || !process.env.OPENROUTER_MODEL)) return Response.json({ error: 'OpenRouter не настроен. Заполните ключ и модель или установите DEMO_MODE=true.' }, { status: 503 });

  const output = new ReadableStream({
    async start(controller) {
      const emit = (data: object) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      emit({ type: 'meta', conversationId });
      let full = '';
      let typingStarted = false;
      const emitText = async (text: string) => {
        // Some providers return several words in one chunk. Split large chunks so
        // the widget keeps a visible, consistent typing animation.
        const pieces = text.match(/[\s\S]{1,3}/gu) || [];
        for (const piece of pieces) {
          if (request.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          if (!typingStarted) {
            typingStarted = true;
            await new Promise(resolve => setTimeout(resolve, 280));
          }
          full += piece;
          emit({ type: 'token', text: piece });
          await new Promise(resolve => setTimeout(resolve, 12));
        }
      };
      try {
        if (demoMode) {
          for (const token of localAnswer(parsed.data.message).split(/(\s+)/)) {
            await emitText(token);
          }
        } else {
          let context = '';
          try {
            context = (await searchKnowledge(parsed.data.message)).map(item => `[${item.title}] ${item.content}`).join('\n\n');
          } catch {
            // Embeddings may be unavailable for a particular OpenRouter key.
            // Keep the assistant operational with a bounded local knowledge context.
            context = all('SELECT title,content FROM knowledge WHERE enabled=1 ORDER BY kind,title')
              .map(item => `[${item.title}] ${item.content}`)
              .join('\n\n');
          }
          if (!context) context = 'Подходящей информации в базе знаний нет.';
          const history = all('SELECT role,content FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT 12', conversationId).reverse();
          const upstream = await fetch('https://openrouter.ai/api/v1/chat/completions', {
            method: 'POST', signal: request.signal,
            headers: {
              Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
              'Content-Type': 'application/json',
              'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
              // Fetch headers are ByteStrings. Cyrillic APP_NAME values throw
              // before the request is sent, so this integration header is ASCII.
              'X-Title': 'Estetika Dental AI',
            },
            body: JSON.stringify({ model: process.env.OPENROUTER_MODEL, stream: true, messages: [{ role: 'system', content: `${setting('systemPrompt')}\n\nСтиль ответа для небольшого чат-виджета: 1–3 коротких абзаца связного текста. Не используйте заголовки, таблицы, маркеры и нумерацию. Главный факт сообщайте в первом предложении. Суммы и действительно важные слова можно выделять **жирным**, короткое уточнение — *курсивом*. Не предлагайте кнопки текстом — интерфейс покажет действия сам, когда это уместно. Не советуйте звонить администратору и не упоминайте передачу человеку, если пользователь сам этого не просил и в истории нет как минимум двух явных неудачных попыток понять его. Не называйте свободные даты и время и не говорите, что запись подтверждена: эти действия выполняются только отдельным сценарием интерфейса на основе БД.\n\nКонтекст базы знаний:\n${context}` }, ...history.map(item => ({ role: item.role === 'assistant' ? 'assistant' : 'user', content: item.content }))] }),
          });
          if (!upstream.ok || !upstream.body) throw new Error(`OpenRouter ${upstream.status}`);
          const reader = upstream.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const part = await reader.read();
            if (part.done) break;
            buffer += decoder.decode(part.value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              if (!line.startsWith('data: ') || line === 'data: [DONE]') continue;
              try {
                const token = JSON.parse(line.slice(6)).choices?.[0]?.delta?.content;
                if (token) await emitText(token);
              } catch {}
            }
          }
        }
        addMessage(conversationId, 'assistant', full);
      } catch (error) {
        addMessage(conversationId, 'assistant', full, 'message', request.signal.aborted ? 'interrupted' : 'error');
        emit({ type: 'error', error: request.signal.aborted ? 'Генерация остановлена.' : error instanceof Error ? error.message : 'Ошибка OpenRouter' });
      } finally {
        controller.close();
      }
    },
  });
  return new Response(output, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' } });
}
