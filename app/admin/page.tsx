'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

type Data = any;
type Tab = 'Обзор' | 'Живые диалоги' | 'Сделки' | 'Расписание' | 'База знаний' | 'Настройки';

const statusLabel: Record<string, string> = { ai: 'Отвечает AI', waiting: 'Ждёт оператора', human: 'Оператор в чате', closed: 'Закрыт', new: 'Новая', in_progress: 'В работе' };
const formatDate = (value?: string) => value ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(new Date(`${value}T12:00:00`)) : '—';

function ClinicBrand({ admin = false }: { admin?: boolean }) {
  return <a className="brand" href={admin ? '/' : '#'}><i>Э</i><span>ЭСТЕТИКА<small>{admin ? 'центр управления' : 'цифровая стоматология'}</small></span></a>;
}

function Login({ done }: { done: () => void }) {
  const [error, setError] = useState('');
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const response = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: fields.get('login'), password: fields.get('password') }) });
    if (response.ok) done(); else setError((await response.json()).error || 'Не удалось войти');
  }
  return <main className="login"><section className="login-copy"><ClinicBrand /><span className="eyebrow">Демо CRM</span><h1>Пациенты,<br />диалоги и записи<br /><em>в одном окне.</em></h1><p>AI отвечает на частые вопросы, собирает контакт и передаёт разговор администратору, когда нужен человек.</p></section><form className="login-card" onSubmit={submit}><span className="login-mark">Э</span><h2>Вход в кабинет</h2><p>Доступ для администратора клиники</p><label>Логин<input name="login" autoComplete="username" required autoFocus /></label><label>Пароль<input name="password" type="password" autoComplete="current-password" required /></label>{error && <p className="error">{error}</p>}<button className="btn">Войти в CRM <span>→</span></button><small>Демо-доступ указан в файле .env</small></form></main>;
}

export default function Admin() {
  const [data, setData] = useState<Data>();
  const [tab, setTab] = useState<Tab>('Обзор');
  const [selectedLead, setSelectedLead] = useState<any>();
  const [selectedKnowledge, setSelectedKnowledge] = useState<any>();
  const [selectedConversation, setSelectedConversation] = useState<string>();
  const [conversation, setConversation] = useState<any>();

  async function load(silent = false) {
    const response = await fetch('/api/admin/data', { cache: 'no-store' });
    if (response.ok) {
      const next = await response.json();
      if (next.authenticated === false) {
        setData(undefined);
        setSelectedConversation(undefined);
        setConversation(undefined);
        return;
      }
      setData(next);
    } else if (response.status === 401) {
      setData(undefined);
      setSelectedConversation(undefined);
      setConversation(undefined);
    } else if (!silent) {
      setData(undefined);
    }
  }

  async function loadConversation(id: string) {
    const response = await fetch(`/api/conversations/${id}`, { cache: 'no-store' });
    if (response.ok) {
      const next = await response.json();
      if (!next.missing) {
        setConversation(next);
        return;
      }
      setSelectedConversation((current) => current === id ? undefined : current);
      setConversation(undefined);
    }
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!data) return;
    const timer = window.setInterval(() => {
      void load(true);
      if (selectedConversation) void loadConversation(selectedConversation);
    }, 2500);
    return () => window.clearInterval(timer);
  }, [!!data, selectedConversation]);

  async function save(payload: any) {
    await fetch('/api/admin/data', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    setSelectedLead(undefined);
    setSelectedKnowledge(undefined);
    await load(true);
  }

  async function conversationAction(action: string, content?: string) {
    if (!selectedConversation) return;
    await fetch(`/api/admin/conversations/${selectedConversation}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, content, operator: 'Анна Смирнова' }) });
    await Promise.all([load(true), loadConversation(selectedConversation)]);
  }

  if (!data) return <Login done={() => void load()} />;
  const tabs: Tab[] = ['Обзор', 'Живые диалоги', 'Сделки', 'Расписание', 'База знаний', 'Настройки'];
  return <main className="admin-shell">
    <header className="admin-top"><ClinicBrand admin /><div className="admin-top-actions"><span><i /> Система работает</span><a href="/" target="_blank">Открыть сайт ↗</a><button onClick={async () => { await fetch('/api/admin/logout', { method: 'POST' }); setData(undefined); }}>Выйти</button></div></header>
    <div className="admin-layout">
      <aside className="admin-sidebar"><div className="admin-nav">{tabs.map((name, index) => <button key={name} className={tab === name ? 'active' : ''} onClick={() => setTab(name)}><span>0{index + 1}</span>{name}{name === 'Живые диалоги' && data.stats.waiting > 0 && <b>{data.stats.waiting}</b>}</button>)}</div><div className="admin-user"><span>АС</span><div><b>Анна Смирнова</b><small>Старший администратор</small></div></div></aside>
      <section className="admin-content">
        {tab === 'Обзор' && <Overview data={data} openDialogs={() => setTab('Живые диалоги')} />}
        {tab === 'Живые диалоги' && <Conversations data={data} selectedId={selectedConversation} conversation={conversation} select={(id: string) => { setSelectedConversation(id); void loadConversation(id); }} act={conversationAction} />}
        {tab === 'Сделки' && <Deals data={data} edit={setSelectedLead} />}
        {tab === 'Расписание' && <Schedule data={data} />}
        {tab === 'База знаний' && <Knowledge data={data} edit={setSelectedKnowledge} />}
        {tab === 'Настройки' && <Settings data={data} save={save} />}
      </section>
    </div>
    {selectedLead && <LeadEditor row={selectedLead} close={() => setSelectedLead(undefined)} save={save} />}
    {selectedKnowledge && <KnowledgeEditor row={selectedKnowledge} close={() => setSelectedKnowledge(undefined)} save={save} />}
  </main>;
}

function PageTitle({ eyebrow, title, aside }: { eyebrow: string; title: string; aside?: React.ReactNode }) {
  return <div className="admin-title"><div><span>{eyebrow}</span><h1>{title}</h1></div>{aside}</div>;
}

function Overview({ data, openDialogs }: { data: Data; openDialogs: () => void }) {
  const recent = data.leads.slice(0, 5);
  const waiting = data.conversations.filter((item: any) => item.mode === 'waiting').slice(0, 3);
  return <><PageTitle eyebrow="Сегодня · клиника Эстетика" title="Доброе утро, Анна" aside={<button className="btn secondary" onClick={openDialogs}>Открыть очередь →</button>} />
    <div className="dashboard-stats">{[
      ['Диалоги', data.stats.conversations, 'за всё время'], ['Новые сделки', data.stats.leads, 'в CRM'], ['Ждут ответа', data.stats.waiting, data.stats.waiting ? 'нужно подключиться' : 'очередь свободна'], ['Записи', data.stats.bookings, 'на консультацию'], ['Срочные', data.stats.urgent, 'с острой болью'],
    ].map(([label, value, note], index) => <article key={String(label)} className={index === 2 && Number(value) > 0 ? 'attention' : ''}><span>{label}</span><b>{value}</b><small>{note}</small></article>)}</div>
    <div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><span>Последние сделки</span><h2>Пациенты из виджета</h2></div><span className="live-dot">● live</span></div><div className="compact-deals">{recent.map((lead: any) => <div key={lead.id}><span className={`lead-avatar ${lead.urgency === 'urgent' ? 'urgent' : ''}`}>{lead.name.split(' ').map((part: string) => part[0]).slice(0, 2).join('')}</span><div><b>{lead.name}</b><small>{lead.interest}</small></div><span>{formatDate(lead.appointment_date)}<small>{lead.appointment_time}</small></span><em className={`status ${lead.status}`}>{statusLabel[lead.status] || lead.status}</em></div>)}</div></section>
      <section className="panel queue-panel"><div className="panel-head"><div><span>Передача человеку</span><h2>Очередь оператора</h2></div></div>{waiting.length ? waiting.map((item: any) => <button key={item.id} onClick={openDialogs}><span className="pulse" /><div><b>{item.patient_name || 'Новый посетитель'}</b><small>{item.last_message || 'Ожидает ответа'}</small></div><strong>Ответить →</strong></button>) : <div className="empty-state"><span>✓</span><b>Все диалоги разобраны</b><p>Новые обращения появятся здесь автоматически.</p></div>}</section></div>
    <section className="ai-status"><div><span className="ai-orb">AI</span><div><b>Ева отвечает посетителям</b><small>База знаний: {data.knowledge.length} материалов · модель: {data.openrouter.configured ? data.openrouter.model : 'демо-сценарии'}</small></div></div><span className="status online">Активна</span></section>
  </>;
}

function Conversations({ data, selectedId, conversation, select, act }: any) {
  const [reply, setReply] = useState('');
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const selected = data.conversations.find((item: any) => item.id === selectedId);
  useEffect(() => {
    const container = messagesRef.current;
    if (!container) return;
    requestAnimationFrame(() => container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' }));
  }, [selectedId, conversation?.messages?.length]);
  async function send(event: React.FormEvent) { event.preventDefault(); if (!reply.trim()) return; await act('reply', reply.trim()); setReply(''); }
  return <><PageTitle eyebrow="Поддержка в реальном времени" title="Живые диалоги" aside={<span className="queue-count"><i /> {data.stats.waiting} ждут ответа</span>} /><div className="inbox">
    <aside className="inbox-list"><div className="inbox-search">⌕ <input placeholder="Поиск по имени или вопросу" /></div>{data.conversations.length ? data.conversations.map((item: any) => <button key={item.id} className={selectedId === item.id ? 'active' : ''} onClick={() => select(item.id)}><span className={`lead-avatar ${item.mode}`}>{item.patient_name ? item.patient_name[0] : '•'}</span><div><span><b>{item.patient_name || 'Посетитель сайта'}</b><time>{new Date(item.last_active).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time></span><p>{item.last_message || 'Диалог начат'}</p><small className={`mode-badge ${item.mode}`}>{statusLabel[item.mode] || item.mode}</small></div></button>) : <div className="empty-state"><b>Пока нет диалогов</b></div>}</aside>
    <section className="operator-chat">{selected && conversation ? <><header><div><span className="lead-avatar">{selected.patient_name?.[0] || '•'}</span><div><b>{selected.patient_name || 'Посетитель сайта'}</b><small>{selected.patient_phone || 'Контакт ещё не оставлен'} · {statusLabel[selected.mode]}</small></div></div><div>{selected.mode === 'waiting' && <button className="btn" onClick={() => act('take')}>Подключиться</button>}{selected.mode === 'human' && <button className="btn secondary" onClick={() => act('return-ai')}>Вернуть AI</button>}<button className="icon" title="Закрыть диалог" onClick={() => act('close')}>×</button></div></header><div ref={messagesRef} className="operator-messages">{conversation.messages.map((message: any, index: number) => <div key={`${message.id}-${index}`} className={`operator-message ${message.role}`}><span>{message.role === 'operator' ? 'Анна · администратор' : message.role === 'assistant' ? 'Ева · AI' : message.role === 'user' ? selected.patient_name || 'Пациент' : 'Система'}</span><p>{message.content || (message.role === 'assistant' ? 'Ответ не был получен.' : '')}</p><time>{new Date(message.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</time></div>)}</div>{selected.mode === 'human' ? <form className="operator-composer" onSubmit={send}><textarea value={reply} onChange={event => setReply(event.target.value)} placeholder="Ответить пациенту в тот же чат…" /><button className="send">↑</button></form> : <div className="operator-locked">{selected.mode === 'waiting' ? 'Подключитесь, чтобы ответить пациенту' : selected.mode === 'ai' ? 'Сейчас диалог ведёт AI-ассистент' : 'Диалог закрыт'}</div>}</> : <div className="conversation-placeholder"><span>↗</span><h2>Выберите диалог</h2><p>Здесь появится вся история общения. Оператор сможет подключиться и отвечать в том же виджете на сайте.</p></div>}</section>
  </div></>;
}

function Deals({ data, edit }: { data: Data; edit: (row: any) => void }) {
  return <><PageTitle eyebrow="Воронка · первичный приём" title="Сделки и записи" aside={<button className="btn">+ Добавить пациента</button>} /><div className="deal-filters"><button className="active">Все · {data.leads.length}</button><button>Новые</button><button>В работе</button><button>Закрытые</button></div><div className="data-table"><table><thead><tr><th>Сделка</th><th>Пациент</th><th>Интерес</th><th>Визит</th><th>Ответственный</th><th>Статус</th><th /></tr></thead><tbody>{data.leads.map((lead: any) => <tr key={lead.id}><td><b>{lead.number}</b>{lead.urgency === 'urgent' && <small className="urgent-label">Срочно</small>}</td><td><b>{lead.name}</b><small>{lead.phone}</small></td><td>{lead.interest}<small>{lead.doctor_category}</small></td><td>{formatDate(lead.appointment_date)}<small>{lead.appointment_time || 'время уточняется'}</small></td><td>{lead.manager}</td><td><span className={`status ${lead.status}`}>{statusLabel[lead.status] || lead.status}</span></td><td><button className="row-action" onClick={() => edit(lead)}>•••</button></td></tr>)}</tbody></table></div></>;
}

function Schedule({ data }: { data: Data }) {
  const groups = useMemo(() => Array.from(new Set(data.slots.map((slot: any) => slot.date))) as string[], [data.slots]);
  return <><PageTitle eyebrow="Онлайн-запись" title="Расписание врачей" aside={<span className="legend"><i /> Свободно <i /> Занято</span>} /><div className="schedule">{groups.map(date => <section key={date}><header><b>{formatDate(date)}</b><span>{new Intl.DateTimeFormat('ru-RU', { weekday: 'long' }).format(new Date(`${date}T12:00:00`))}</span></header><div>{data.slots.filter((slot: any) => slot.date === date).map((slot: any) => <article key={slot.id} className={slot.booked ? 'booked' : ''}><time>{slot.time}</time><div><b>{slot.specialist}</b><small>{slot.service}</small></div><span>{slot.booked ? 'Занято' : 'Свободно'}</span></article>)}</div></section>)}</div></>;
}

function Knowledge({ data, edit }: { data: Data; edit: (row: any) => void }) {
  return <><PageTitle eyebrow="Контекст AI-ассистента" title="База знаний" aside={<span className="queue-count">{data.knowledge.length} материалов</span>} /><p className="page-description">Ева использует эти данные для ответов о ценах, услугах, гарантиях и правилах клиники. Изменения попадут в RAG при следующем AI-запросе.</p><div className="knowledge-grid">{data.knowledge.map((item: any) => <button key={item.id} onClick={() => edit(item)}><span>{item.kind === 'service' ? 'Услуга' : 'FAQ'}</span><h3>{item.title}</h3><p>{item.content}</p><footer><small>{item.enabled ? '● Активно' : '○ Выключено'}</small><b>Изменить →</b></footer></button>)}</div></>;
}

function Settings({ data, save }: { data: Data; save: (payload: any) => void }) {
  const [values, setValues] = useState(Object.fromEntries(data.settings.map((item: any) => [item.key, item.value])));
  return <><PageTitle eyebrow="Конфигурация" title="Настройки ассистента" /><div className="settings-layout"><section className="settings panel"><h2>Клиника и ассистент</h2>{[['company', 'Название клиники'], ['assistant', 'Имя и роль ассистента'], ['clinicPhone', 'Телефон клиники'], ['greeting', 'Первое сообщение']].map(([key, label]) => <label key={key}>{label}{key === 'greeting' ? <textarea value={values[key] || ''} onChange={event => setValues({ ...values, [key]: event.target.value })} /> : <input value={values[key] || ''} onChange={event => setValues({ ...values, [key]: event.target.value })} />}</label>)}<label>Правила ответа AI<textarea className="large" value={values.systemPrompt || ''} onChange={event => setValues({ ...values, systemPrompt: event.target.value })} /></label><button className="btn" onClick={() => save({ kind: 'settings', values })}>Сохранить настройки</button></section><aside className="integration-card"><span className="ai-orb">AI</span><h3>{data.openrouter.configured ? 'Реальный AI подключён' : 'Работает демо-режим'}</h3><p>{data.openrouter.configured ? `Модель: ${data.openrouter.model}` : 'Сценарии работают локально и не расходуют токены. Добавьте ключ OpenRouter для свободных вопросов.'}</p><dl><div><dt>RAG</dt><dd>{data.knowledge.length} материалов</dd></div><div><dt>Embeddings</dt><dd>{data.openrouter.embedding}</dd></div><div><dt>CRM</dt><dd>Демо-воронка</dd></div></dl></aside></div></>;
}

function Modal({ children, close }: { children: React.ReactNode; close: () => void }) { return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && close()}><div className="modal">{children}</div></div>; }
function LeadEditor({ row, close, save }: any) { const [value, setValue] = useState(row); return <Modal close={close}><div className="modal-head"><div><span>Сделка {row.number}</span><h2>{row.name}</h2></div><button className="icon" onClick={close}>×</button></div><div className="modal-summary"><span>{row.interest}</span><b>{row.phone}</b><p>{row.comment || 'Без комментария'}</p></div><label>Статус<select value={value.status} onChange={event => setValue({ ...value, status: event.target.value })}><option value="new">Новая</option><option value="in_progress">В работе</option><option value="closed">Закрыта</option></select></label><label>Ответственный<select value={value.manager} onChange={event => setValue({ ...value, manager: event.target.value })}><option>Анна Смирнова</option><option>Ольга Романова</option></select></label><div className="form-row"><label>Дата<input type="date" value={value.appointment_date || ''} onChange={event => setValue({ ...value, appointment_date: event.target.value })} /></label><label>Время<input type="time" value={value.appointment_time || ''} onChange={event => setValue({ ...value, appointment_time: event.target.value })} /></label></div><button className="btn" onClick={() => save({ kind: 'lead', ...value })}>Сохранить изменения</button></Modal>; }
function KnowledgeEditor({ row, close, save }: any) { const [value, setValue] = useState(row); return <Modal close={close}><div className="modal-head"><div><span>Материал базы знаний</span><h2>{row.title}</h2></div><button className="icon" onClick={close}>×</button></div><label>Заголовок<input value={value.title} onChange={event => setValue({ ...value, title: event.target.value })} /></label><label>Ответ ассистента<textarea className="large" value={value.content} onChange={event => setValue({ ...value, content: event.target.value })} /></label><label className="check"><input type="checkbox" checked={!!value.enabled} onChange={event => setValue({ ...value, enabled: event.target.checked })} /> Использовать в ответах</label><button className="btn" onClick={() => save({ kind: 'knowledge', ...value })}>Сохранить и переиндексировать</button></Modal>; }
