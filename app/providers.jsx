'use client';

import { IdiomaProvider } from '../src/idioma.jsx';

export default function Providers({ children }) {
  return <IdiomaProvider>{children}</IdiomaProvider>;
}
