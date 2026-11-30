// Pequenas peças que aparecem em vários sítios do site:
//   Icone       um ícone
//   SeloRede    o quadradinho com o logótipo do Instagram ou do TikTok
//   EstadoChip  a etiqueta "Agendada", "A publicar", "Publicada", "Simulada" ou "Erro"
//   Logo        o logótipo do Social Planner
// Aqui também ficam o texto de cada estado e o fuso horário do computador.

// O fuso horário do computador de quem está a usar o site (por exemplo "Europe/Lisbon").
export const FUSO = Intl.DateTimeFormat().resolvedOptions().timeZone;

// Cada estado tem um texto e um ícone. As cores estão no App.css (estado-agendada, estado-publicada...).
// "A publicar" e "Erro" só aparecem no modo direto (quando o servidor publica a sério).
export const ESTADOS = {
    agendada: { texto: 'Agendada', icone: 'relogio' },
    'a-publicar': { texto: 'A publicar', icone: 'relogio' },
    publicada: { texto: 'Publicada', icone: 'visto' },
    simulada: { texto: 'Simulada', icone: 'relogio' },
    erro: { texto: 'Erro', icone: 'alerta' },
};

// ---------- Ícones ----------
// Cada ícone é um desenho SVG de 24x24 feito só com linhas (estilo "Feather").
const DESENHOS = {
    'seta-esquerda': <polyline points="15 18 9 12 15 6" />,
    'seta-direita': <polyline points="9 18 15 12 9 6" />,
    mais: (
        <>
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
        </>
    ),
    visto: <polyline points="20 6 9 17 4 12" />,
    fechar: (
        <>
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
        </>
    ),
    lixo: (
        <>
            <polyline points="3 6 5 6 21 6" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            <path d="M10 11v6M14 11v6" />
            <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        </>
    ),
    carregar: (
        <>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="17 8 12 3 7 8" />
            <line x1="12" y1="3" x2="12" y2="15" />
        </>
    ),
    calendario: (
        <>
            <rect x="3" y="4" width="18" height="18" rx="2" />
            <path d="M16 2v4M8 2v4M3 10h18" />
        </>
    ),
    relogio: (
        <>
            <circle cx="12" cy="12" r="10" />
            <path d="M12 6v6l4 2" />
        </>
    ),
    alerta: (
        <>
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
        </>
    ),
    // O "brilho" (a estrela do logótipo) é preenchido; todos os outros são só linhas.
    brilho: <path d="M12 2C12.8 8 16 11.2 22 12C16 12.8 12.8 16 12 22C11.2 16 8 12.8 2 12C8 11.2 11.2 8 12 2Z" />,
};

export function Icone({ nome, tamanho = 20, espessura = 2 }) {
    const preenchido = nome === 'brilho';
    return (
        <svg
            width={tamanho}
            height={tamanho}
            viewBox="0 0 24 24"
            fill={preenchido ? 'currentColor' : 'none'}
            stroke={preenchido ? 'none' : 'currentColor'}
            strokeWidth={espessura}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            {DESENHOS[nome]}
        </svg>
    );
}

// ---------- Selo da rede ----------
// Os logótipos do Instagram e do TikTok são da Font Awesome Free (licença CC BY 4.0).
const LOGOTIPOS = {
    Instagram:
        'M224.1 141c-63.6 0-114.9 51.3-114.9 114.9s51.3 114.9 114.9 114.9S339 319.5 339 255.9 287.7 141 224.1 141zm0 189.6c-41.1 0-74.7-33.5-74.7-74.7s33.5-74.7 74.7-74.7 74.7 33.5 74.7 74.7-33.6 74.7-74.7 74.7zm146.4-194.3c0 14.9-12 26.8-26.8 26.8-14.9 0-26.8-12-26.8-26.8s12-26.8 26.8-26.8 26.8 12 26.8 26.8zm76.1 27.2c-1.7-35.9-9.9-67.7-36.2-93.9-26.2-26.2-58-34.4-93.9-36.2-37-2.1-147.9-2.1-184.9 0-35.8 1.7-67.6 9.9-93.9 36.1s-34.4 58-36.2 93.9c-2.1 37-2.1 147.9 0 184.9 1.7 35.9 9.9 67.7 36.2 93.9s58 34.4 93.9 36.2c37 2.1 147.9 2.1 184.9 0 35.9-1.7 67.7-9.9 93.9-36.2 26.2-26.2 34.4-58 36.2-93.9 2.1-37 2.1-147.8 0-184.8zM398.8 388c-7.8 19.6-22.9 34.7-42.6 42.6-29.5 11.7-99.5 9-132.1 9s-102.7 2.6-132.1-9c-19.6-7.8-34.7-22.9-42.6-42.6-11.7-29.5-9-99.5-9-132.1s-2.6-102.7 9-132.1c7.8-19.6 22.9-34.7 42.6-42.6 29.5-11.7 99.5-9 132.1-9s102.7-2.6 132.1 9c19.6 7.8 34.7 22.9 42.6 42.6 11.7 29.5 9 99.5 9 132.1s2.7 102.7-9 132.1z',
    TikTok:
        'M448,209.91a210.06,210.06,0,0,1-122.77-39.25V349.38A162.55,162.55,0,1,1,185,188.31V278.2a74.62,74.62,0,1,0,52.23,71.18V0l88,0a121.18,121.18,0,0,0,1.86,22.17h0A122.18,122.18,0,0,0,381,102.39a121.43,121.43,0,0,0,67,20.14Z',
};

// Tamanho do logótipo dentro do selo (o tamanho do selo está no App.css)
const TAMANHO_DO_LOGOTIPO = { pequeno: 10, medio: 14, grande: 22 };

export function SeloRede({ rede, tamanho = 'medio' }) {
    return (
        <span className={`selo selo-${rede.toLowerCase()} selo-${tamanho}`} aria-hidden="true">
            <svg width={TAMANHO_DO_LOGOTIPO[tamanho]} height={TAMANHO_DO_LOGOTIPO[tamanho]} viewBox="0 0 448 512" fill="currentColor">
                <path d={LOGOTIPOS[rede]} />
            </svg>
        </span>
    );
}

// ---------- Etiqueta de estado ----------
// O estado aparece sempre com cor, ícone e texto (nunca só com a cor).
export function EstadoChip({ estado }) {
    return (
        <span className={`estado estado-${estado}`}>
            <Icone nome={ESTADOS[estado].icone} tamanho={12} espessura={2.5} />
            {ESTADOS[estado].texto}
        </span>
    );
}

// ---------- Logótipo ----------
export function Logo({ compacto = false }) {
    return (
        <span className={compacto ? 'logo logo-compacto' : 'logo'}>
            <span className="logo-simbolo">
                <Icone nome="brilho" tamanho={compacto ? 14 : 18} />
            </span>
            <span className="logo-nome">
                Social <span className="logo-destaque">Planner</span>
            </span>
        </span>
    );
}
