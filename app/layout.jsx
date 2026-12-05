import 'bootstrap/dist/css/bootstrap.min.css';
import '../src/App.css';
import Providers from './providers.jsx';

export const metadata = {
  title: 'Calendário de conteúdos | Social Planner',
  description: 'Organiza as tuas publicações e mantém as redes sociais em dia.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="pt-PT">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
