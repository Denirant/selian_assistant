import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata={title:'Эстетика — цифровая стоматология',description:'Демонстрация AI-администратора стоматологической клиники: консультация, запись и передача оператору'};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="ru"><body>{children}</body></html>}
