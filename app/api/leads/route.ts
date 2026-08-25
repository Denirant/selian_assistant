import { NextResponse } from 'next/server';
import { z } from 'zod';
import { addMessage, ensureConversation, run, time } from '@/lib/db';
import { formatRussianPhone, isCompleteRussianPhone } from '@/lib/phone';

const Schema = z.object({
  name: z.string().min(2).max(80),
  phone: z.string().max(30).transform(formatRussianPhone).refine(isCompleteRussianPhone, 'Введите телефон полностью'),
  email: z.string().email().optional().or(z.literal('')),
  interest: z.string().min(2).max(120),
  comment: z.string().max(600).optional(),
  conversationId: z.string().optional(),
  type: z.enum(['lead', 'manager', 'booking']).optional(),
  slotId: z.string().max(60).optional(),
  appointmentDate: z.string().max(20).optional(),
  appointmentTime: z.string().max(20).optional(),
  doctorCategory: z.string().max(80).optional(),
  urgency: z.enum(['standard', 'urgent']).optional(),
});

export async function POST(request: Request) {
  const parsed = Schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Проверьте имя и телефон', fields: parsed.error.flatten() }, { status: 400 });
  const data = parsed.data;
  const conversationId = ensureConversation(data.conversationId);
  const number = `D-${Math.floor(1000 + Math.random() * 8999)}`;
  const manager = data.urgency === 'urgent' ? 'Анна Смирнова' : Number(number.slice(-1)) % 2 ? 'Анна Смирнова' : 'Ольга Романова';
  const appointmentDate = data.appointmentDate || '';
  const appointmentTime = data.appointmentTime || '';
  run('INSERT INTO leads(number,name,phone,email,city,interest,comment,status,manager,conversation_id,type,created_at,appointment_date,appointment_time,doctor_category,urgency,source) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', number, data.name, data.phone, data.email || '', 'Москва', data.interest, data.comment || '', 'new', manager, conversationId, data.type || 'booking', time(), appointmentDate, appointmentTime, data.doctorCategory || '', data.urgency || 'standard', 'website-widget');
  if (data.slotId) run('UPDATE slots SET booked=1 WHERE id=?', data.slotId);
  run('UPDATE conversations SET patient_name=?,patient_phone=?,summary=?,unread_admin=unread_admin+1 WHERE id=?', data.name, data.phone, `${data.interest}. ${data.comment || 'Комментарий не указан'}`, conversationId);
  addMessage(conversationId, 'system', `Запись ${number} создана: ${data.doctorCategory || 'врач'}, ${appointmentDate} в ${appointmentTime}. Администратор ${manager} подтвердит визит по телефону ${data.phone}.`, 'booking');
  return NextResponse.json({ number, status: 'new', manager, conversationId }, { status: 201 });
}
