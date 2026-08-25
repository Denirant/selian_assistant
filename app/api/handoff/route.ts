import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addMessage, ensureConversation, run, time } from '@/lib/db';
import { formatRussianPhone, isCompleteRussianPhone } from '@/lib/phone';

const Schema = z.object({ conversationId: z.string().optional(), name: z.string().min(2).max(80), phone: z.string().max(30).transform(formatRussianPhone).refine(isCompleteRussianPhone, 'Введите телефон полностью'), reason: z.string().max(600).optional() });

export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Укажите имя и телефон' }, { status: 400 });
  const data = parsed.data;
  const conversationId = ensureConversation(data.conversationId);
  const number = `D-${Math.floor(1000 + Math.random() * 8999)}`;
  const manager = 'Анна Смирнова';
  run('INSERT INTO leads(number,name,phone,email,city,interest,comment,status,manager,conversation_id,type,created_at,urgency,source) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', number, data.name, data.phone, '', 'Москва', 'Связь с администратором', data.reason || 'Клиент попросил подключить человека', 'new', manager, conversationId, 'manager', time(), 'urgent', 'website-widget');
  run("UPDATE conversations SET mode='waiting',assigned_to='',patient_name=?,patient_phone=?,summary=?,unread_admin=unread_admin+1 WHERE id=?", data.name, data.phone, data.reason || 'Клиент просит администратора', conversationId);
  addMessage(conversationId, 'system', 'Передаю диалог администратору. Обычно это занимает до 5 минут.', 'handoff');
  return NextResponse.json({ conversationId, number, manager, mode: 'waiting' }, { status: 201 });
}
