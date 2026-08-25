import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addMessage, all, ensureConversation } from '@/lib/db';

const Schema = z.object({ conversationId: z.string().optional(), action: z.enum(['implantation', 'pain', 'pain-urgent', 'pain-bite', 'pain-sensitive', 'services', 'advantages', 'warranty', 'availability', 'booking', 'human']), message: z.string().trim().min(1).max(600).optional(), category: z.enum(['Имплантолог', 'Терапевт', 'Ортодонт', 'Гигиенист']).optional(), requestedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), requestedTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional() });

type Slot = { id: string; service: string; date: string; time: string; specialist: string };

const formatSlot = (slot: Slot) =>
  new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' })
    .format(new Date(`${slot.date}T12:00:00`))
    .replace('.', '') + `, ${slot.time}`;

function nearestSlots(slots: Slot[], requestedDate?: string, requestedTime?: string) {
  if (!requestedDate && !requestedTime) return slots.slice(0, 4);
  const target = requestedDate
    ? new Date(`${requestedDate}T${requestedTime || '12:00'}:00`).getTime()
    : Date.now();
  return [...slots]
    .sort((left, right) => {
      if (!requestedDate && requestedTime) {
        const leftTime = Math.abs(Number(left.time.slice(0, 2)) * 60 + Number(left.time.slice(3)) - (Number(requestedTime.slice(0, 2)) * 60 + Number(requestedTime.slice(3))));
        const rightTime = Math.abs(Number(right.time.slice(0, 2)) * 60 + Number(right.time.slice(3)) - (Number(requestedTime.slice(0, 2)) * 60 + Number(requestedTime.slice(3))));
        if (leftTime !== rightTime) return leftTime - rightTime;
      }
      return Math.abs(new Date(`${left.date}T${left.time}:00`).getTime() - target) - Math.abs(new Date(`${right.date}T${right.time}:00`).getTime() - target);
    })
    .slice(0, 3);
}
const scenarios = {
  implantation: { user: 'Сколько стоит имплантация?', assistant: 'Имплантация под ключ — от 89 000 ₽: имплант, формирователь десны и постоянная коронка. Точная стоимость зависит от КТ и объёма костной ткани. Консультация имплантолога с планом лечения — 1 500 ₽. Подобрать ближайшее время?', next: 'implant' },
  pain: { user: 'У меня болит зуб', assistant: 'Понимаю, это неприятно. Я не ставлю диагноз, но помогу подобрать ближайший приём. Подскажите, что ближе всего описывает ситуацию?', next: 'pain' },
  'pain-urgent': { user: 'Сильная боль или отёк', assistant: 'Постараемся принять вас как можно быстрее. Если есть высокая температура, быстро растущий отёк, трудно дышать или глотать — необходима срочная медицинская помощь. Для записи покажу ближайшие окна терапевта.', next: 'urgent-slots' },
  'pain-bite': { user: 'Болит при накусывании', assistant: 'Причину сможет определить врач после осмотра и, при необходимости, снимка. Подберу ближайшее время терапевта.', next: 'urgent-slots' },
  'pain-sensitive': { user: 'Реакция на холодное или горячее', assistant: 'Такая чувствительность требует осмотра, особенно если боль сохраняется после раздражителя. Подберу удобное время терапевта.', next: 'therapy-slots' },
  services: { user: 'Какие услуги есть в клинике?', assistant: 'В клинике доступны лечение зубов, имплантация и хирургия, ортодонтия, профессиональная гигиена и эстетическая стоматология. Выберите направление — покажу подходящего врача и свободное время.', next: 'doctors' },
  advantages: { user: 'Почему стоит выбрать вашу клинику?', assistant: 'Мы составляем письменный план и смету до лечения, подключаем врачей узкой специализации, используем цифровую КТ и сопровождаем пациента через координатора. Все условия и гарантии фиксируются в документах.', next: 'quick' },
  warranty: { user: 'Какие гарантии на лечение?', assistant: 'Условия гарантии фиксируются в договоре и зависят от лечения. На работу врача по имплантации в демо предусмотрено 2 года при соблюдении рекомендаций и профилактических осмотров. Точные условия врач объяснит по вашему плану.', next: 'quick' },
  availability: { user: 'Какое есть свободное время?', assistant: 'Подберу время по актуальному демонстрационному расписанию. К какому специалисту хотите записаться?', next: 'doctors' },
  human: { user: 'Хочу поговорить с человеком', assistant: 'Конечно. Оставьте имя и телефон — передам диалог администратору вместе с историей. Пока он подключается, вы сможете продолжать писать в этом окне.', next: 'handoff' },
} as const;

export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Неизвестный сценарий' }, { status: 400 });
  const conversationId = ensureConversation(parsed.data.conversationId);
  if (parsed.data.action === 'booking') {
    if (!parsed.data.category) return NextResponse.json({ error: 'Не выбран специалист' }, { status: 400 });
    const user = parsed.data.message || `Хочу записаться: ${parsed.data.category.toLowerCase()}`;
    const available = all('SELECT id,service,date,time,specialist FROM slots WHERE booked=0 AND service=? ORDER BY date,time', parsed.data.category) as Slot[];
    const slotsOnRequestedDate = parsed.data.requestedDate
      ? available.filter((slot) => slot.date === parsed.data.requestedDate)
      : [];
    const exact = parsed.data.requestedDate && parsed.data.requestedTime
      ? available.find((slot) => slot.date === parsed.data.requestedDate && slot.time === parsed.data.requestedTime)
      : undefined;
    const hasPreference = Boolean(parsed.data.requestedDate || parsed.data.requestedTime);
    const shownSlots = exact
      ? [exact]
      : parsed.data.requestedDate && !parsed.data.requestedTime && slotsOnRequestedDate.length
        ? slotsOnRequestedDate.slice(0, 3)
        : nearestSlots(available, parsed.data.requestedDate, parsed.data.requestedTime);
    const requestedLabel = [
      parsed.data.requestedDate
        ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(`${parsed.data.requestedDate}T12:00:00`)).replace('.', '')
        : '',
      parsed.data.requestedTime,
    ].filter(Boolean).join(', ');
    const assistant = exact && hasPreference
      ? `${formatSlot(exact)} свободно. Приём проведёт ${exact.specialist}. Записываю на это время — заполните короткую форму ниже.`
      : parsed.data.requestedDate && !parsed.data.requestedTime && slotsOnRequestedDate.length
        ? `На ${requestedLabel} есть свободное время. Выберите подходящий вариант ниже или напишите, во сколько вам удобнее.`
      : hasPreference
        ? `На ${requestedLabel} свободного окна нет. Вот ближайшее время, которое удалось найти. Выберите подходящий вариант или напишите другой день и время.`
        : `Выберите ближайшее свободное время ниже или напишите удобный день и время — например, «в среду в 10:00».`;
    addMessage(conversationId, 'user', user, 'scenario');
    addMessage(conversationId, 'assistant', assistant, 'scenario');
    return NextResponse.json({ conversationId, user, assistant, next: exact && hasPreference ? 'contact' : 'slots', category: parsed.data.category, slots: shownSlots, selectedSlot: exact && hasPreference ? exact : undefined });
  }
  const scenario = scenarios[parsed.data.action];
  const user = parsed.data.message || scenario.user;
  addMessage(conversationId, 'user', user, 'scenario');
  addMessage(conversationId, 'assistant', scenario.assistant, 'scenario');
  return NextResponse.json({ conversationId, ...scenario, user });
}
