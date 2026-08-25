"use client";

import ChatWidget from "@/components/ChatWidget";

const primaryButton =
    "inline-flex items-center justify-center rounded-full bg-[#3487f6] px-6 py-3 text-sm !font-semibold text-white transition hover:bg-[#2175e8] focus-visible:outline-blue-200";

function Arrow() {
    return (
        <svg
            className="size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
        >
            <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
    );
}

function PhotoSlot({
    src,
    className,
    children,
}: {
    src: string;
    className?: string;
    children?: React.ReactNode;
}) {
    return (
        <div
            className={`relative overflow-hidden bg-[#d9dcd8] bg-cover bg-center ${className || ""}`}
            style={{
                backgroundImage: `linear-gradient(180deg, rgba(19,24,31,0.02), rgba(19,24,31,0.16)), url(${src})`,
            }}
        >
            {children}
        </div>
    );
}

export default function Home() {
    const openChat = () => window.dispatchEvent(new Event("open-support-chat"));
    const openSales = () => window.dispatchEvent(new Event("open-sales-chat"));

    return (
        <>
            <main className="min-h-dvh overflow-hidden border border-b-0 border-slate-950 bg-[#fbfbff] text-[#222326] antialiased">
                <header className="mx-auto grid h-[70px] max-w-[1540px] grid-cols-[1fr_auto_1fr] items-center px-5 sm:px-10 py-1">

                    <a
                        className="text-2xl font-bold tracking-[-0.06em] text-black sm:text-[27px]"
                        href="#top"
                        aria-label="Dentix"
                    >
                        Dentest
                    </a>
                    <nav className="hidden items-center gap-7 text-base font-semibold text-black sm:flex">
                        <button
                            className="transition hover:text-[#3487f6]"
                            onClick={openChat}
                        >
                            Услуги
                        </button>
                        <button
                            className="transition hover:text-[#3487f6]"
                            onClick={openChat}
                        >
                            Врачи
                        </button>
                        <button
                            className="transition hover:text-[#3487f6]"
                            onClick={openChat}
                        >
                            Отзывы
                        </button>
                    </nav>
                    <div className="flex justify-end">
                        <button
                            className={`${primaryButton} px-4 py-2.5 text-xs sm:px-6 sm:text-sm`}
                            onClick={openSales}
                        >
                            <span className="sm:hidden">Связаться</span>
                            <span className="hidden sm:inline">
                                Связаться с нами
                            </span>
                        </button>
                    </div>
                </header>

                <section
                    id="top"
                    className="mx-auto grid min-h-[calc(100dvh-71px)] max-w-[1540px] items-center gap-20 px-5 pb-10 pt-8 sm:px-10 lg:grid-cols-[1fr_1fr] lg:gap-20 lg:py-0"
                >
                    <div className="order-1 flex flex-col items-start lg:-mt-8 lg:max-w-[750px]">
                        <h1 className="text-[clamp(2.15rem,3.85vw,4.5rem)] font-medium font-sans uppercase leading-[1.15] tracking-[0.05em] text-[#1c1c1c]">
                            <span className="block whitespace-nowrap">Стоматология,</span>
                            <span className="block whitespace-nowrap">в которую хочется</span>
                            <span className="block whitespace-nowrap">вернуться</span>
                        </h1>
                        {/* <p className="mt-8 max-w-[350px] text-sm leading-[1.1] text-[#66676a] sm:text-xl font-normal">
                            Современная стоматология
                            <br />
                            для тех, кто ценит себя
                        </p> */}
                        <button
                            className={`${primaryButton} mt-8 sm:mt-32 !text-lg !font-normal`}
                            onClick={openChat}
                        >
                            Записаться на прием
                        </button>
                    </div>

                    <div className="order-2 mx-auto grid w-full max-w-[660px] gap-2 lg:ml-auto lg:max-w-none">
                        <PhotoSlot
                            src="https://img.magnific.com/free-photo/young-female-patient-visiting-dentist-office_496169-930.jpg?semt=ais_hybrid&w=740&q=100"
                            className="aspect-[1.88/1] rounded-4xl"
                        >
                            <div className="absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 sm:inset-x-auto sm:left-4 sm:right-4">
                                <button
                                    className="min-w-0 flex-1 rounded-full bg-white/95 px-4 py-3 text-xs font-semibold text-[#1c1c1c] shadow-sm backdrop-blur-md sm:px-6 sm:text-sm"
                                    onClick={openChat}
                                >
                                    Бесплатная консультация
                                </button>
                                <button
                                    className="flex min-w-0 flex-1 items-center justify-center gap-3 rounded-full border border-white/25 bg-white/15 px-4 py-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25 sm:px-6 sm:text-sm"
                                    onClick={openChat}
                                >
                                    Записаться <Arrow />
                                </button>
                            </div>
                        </PhotoSlot>

                        <div className="grid grid-cols-2 gap-2">
                            <PhotoSlot
                                src="https://media.istockphoto.com/id/1939509316/ru/%D1%84%D0%BE%D1%82%D0%BE/%D1%80%D0%B5%D0%BD%D1%82%D0%B3%D0%B5%D0%BD-%D1%80%D1%83%D0%BA-%D1%82%D0%B0%D0%B1%D0%BB%D0%B5%D1%82%D0%BE%D0%BA-%D0%B8-%D0%B7%D1%83%D0%B1%D0%BE%D0%B2-%D1%81%D1%82%D0%BE%D0%BC%D0%B0%D1%82%D0%BE%D0%BB%D0%BE%D0%B3-%D0%B8-%D0%BF%D0%B0%D1%86%D0%B8%D0%B5%D0%BD%D1%82-%D1%81%D0%BE-%D1%81%D1%82%D0%BE%D0%BC%D0%B0%D1%82%D0%BE%D0%BB%D0%BE%D0%B3%D0%B8%D1%87%D0%B5%D1%81%D0%BA%D0%BE%D0%B9-%D1%85%D0%B8%D1%80%D1%83%D1%80%D0%B3%D0%B8%D0%B5%D0%B9-%D0%B8-%D0%B7%D0%B4%D0%BE%D1%80%D0%BE%D0%B2%D1%8C%D0%B5%D0%BC.jpg?s=612x612&w=0&k=20&c=mHKdddETRpxWoF3ejD65mOLXMN-VitMquvJLBCn6SA0="
                                className="aspect-[1.14/1] rounded-4xl"
                            >
                                <p className="absolute bottom-4 left-4 max-w-[150px] text-sm font-semibold leading-[1.05] text-white sm:text-base">
                                    Современные
                                    <br />
                                    технологии
                                </p>
                            </PhotoSlot>

                            <article className="relative aspect-[1.14/1] overflow-hidden rounded-4xl bg-[#3487f6] p-4 text-white sm:p-5">
                                <svg
                                    className="pointer-events-none absolute inset-0 size-full"
                                    viewBox="0 0 360 316"
                                    fill="none"
                                    aria-hidden="true"
                                    preserveAspectRatio="none"
                                >
                                    <path
                                        d="M217 -28C274 22 265 102 279 164C291 220 315 247 382 264"
                                        stroke="white"
                                        strokeWidth="38"
                                        strokeLinecap="round"
                                    />
                                </svg>
                                <div className="relative flex -space-x-3">
                                    {[
                                        ["https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ8K4T5IkaKcAdbauM5vtyaksqGP0higJfLNjcbM_ZKFw&s=10", "М"],
                                        ["https://st5.depositphotos.com/4894595/65761/i/450/depositphotos_657610296-stock-photo-young-pretty-female-dentist-standing.jpg", "А"],
                                        ["https://st.depositphotos.com/1003098/1304/i/450/depositphotos_13042582-stock-photo-happy-male-dentist-in-clinic.jpg", "И"],
                                    ].map(([src, initials], index) => (
                                        <span
                                            className={`flex size-16 items-center justify-center rounded-full border border-white/80 bg-cover bg-center text-xs font-semibold text-slate-700 ${index === 0 ? "bg-[#e2c1ab]" : index === 1 ? "bg-[#d7d8dc]" : "bg-[#d9bf9b]"}`}
                                            style={{
                                                backgroundImage: `url(${src})`,
                                            }}
                                            key={src}
                                        >
                                        </span>
                                    ))}
                                </div>
                                <p className="absolute bottom-4 left-4 max-w-[250px] text-sm font-semibold leading-[1.05] sm:bottom-5 sm:left-5 sm:text-base">
                                    Бережный подход и врачи,
                                    <br />
                                    которым доверяют
                                </p>
                            </article>
                        </div>
                    </div>
                </section>
            </main>
            <ChatWidget />
        </>
    );
}
