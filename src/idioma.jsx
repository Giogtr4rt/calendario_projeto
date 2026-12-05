import { createContext, useContext, useEffect, useState } from 'react';

const TEXTOS = {
    pt: {
        semServidor: 'Não consegui falar com o servidor. Está a correr?',
        sessaoTerminada: 'A tua sessão terminou. Entra outra vez.',
        carregar: 'A carregar…',
        tentarOutraVez: 'Tentar outra vez',
        idioma: 'Idioma',
        agendada: 'Agendada',
        'a-publicar': 'A publicar',
        publicada: 'Publicada',
        erro: 'Erro',
        areaTrabalho: 'A tua área de trabalho',
        bomVerTe: 'Bom ver-te por aqui.',
        criaConta: 'Cria a tua conta.',
        subEntrar: 'Entra para planeares e acompanhares as tuas publicações.',
        subRegistar: 'Usa o teu email e cria uma palavra-passe para esta conta. Não uses a palavra-passe do Gmail.',
        nome: 'Nome',
        oTeuNome: 'O teu nome',
        email: 'Email',
        emailExemplo: 'nome@exemplo.com',
        palavraPasse: 'Palavra-passe',
        aTuaPalavra: 'A tua palavra-passe',
        minimo8: 'Mínimo 8 caracteres',
        confirmaPalavra: 'Confirma a palavra-passe',
        repetePalavra: 'Repete a palavra-passe',
        entrar: 'Entrar',
        criarConta: 'Criar conta',
        aProcessar: 'A processar…',
        jaTensConta: 'Já tens conta?',
        iniciarSessao: 'Iniciar sessão',
        aindaNaoTens: 'Ainda não tens conta?',
        acessoPrivado: 'Acesso privado ao teu planeador. Não partilhes os teus dados de acesso.',
        rodape: 'Social Planner · Planeia com intenção.',
        etiqueta: 'O teu espaço, ao teu ritmo',
        titulo2: 'As boas ideias merecem um plano.',
        texto2: 'Organiza o conteúdo, prepara as publicações e deixa o calendário tratar do resto.',
        visaoGeral: 'VISÃO GERAL',
        estaSemana: 'Esta semana',
        emDia: '● Em dia',
        umaIdeia: 'Uma ideia de cada vez',
        publicacaoAgendada: 'Instagram · Publicação agendada',
        planeia: 'Planeia',
        prepara: 'Prepara',
        publica: 'Publica',
        errEmail: 'Escreve o teu email.',
        errPalavra: 'Escreve a tua palavra-passe.',
        errNome: 'O nome tem de ter entre 2 e 60 caracteres.',
        errEmailValido: 'Escreve um email válido (por exemplo, nome@exemplo.pt).',
        errTamanhoPalavra: 'A palavra-passe tem de ter entre 8 e 200 caracteres.',
        errIguais: 'As palavras-passe não são iguais.',
        calendario: 'Calendário',
        redes: 'Redes',
        estados: 'Estados',
        horaComputador: 'Hora do teu computador ({fuso})',
        hoje: 'Hoje',
        mesAnterior: 'Mês anterior',
        mesSeguinte: 'Mês seguinte',
        filtrarRede: 'Filtrar por rede',
        todas: 'Todas',
        novaPublicacao: 'Nova publicação',
        sair: 'Sair',
        modoDemo: 'Modo de demonstração (Instagram e YouTube): as publicações são simuladas e nada sai para as redes.',
        modoSwonkie: 'Ligado à Swonkie: as publicações são agendadas na Swonkie, que as publica no Instagram. O estado "Publicada" ainda é calculado pela hora.',
        modoDireto: 'Modo direto: à hora marcada, o servidor publica a sério no Instagram e no YouTube. O servidor tem de estar ligado nessa hora.',
        atencao: 'Atenção: {texto}',
        faltamChaves: 'Faltam as chaves no ficheiro .env',
        aindaNaoLigada: 'Ainda não está ligada',
        ligada: 'Ligada: {nome}',
        precisaReligar: 'Precisa de ser religada ({nome})',
        religar: 'Religar {rede}',
        ligar: 'Ligar {rede}',
        desligar: 'Desligar',
        fechar: 'Fechar',
        redeLigada: '{rede} ligado.',
        ligacaoCancelada: 'Ligação cancelada. O {rede} não foi ligado.',
        naoLigar: 'Não consegui ligar o {rede}.',
        alteracoesGuardadas: 'Alterações guardadas.',
        publicacaoAgendadaOk: 'Publicação agendada.',
        publicacaoEliminada: 'Publicação eliminada.',
        agendadasUma: '1 publicação agendada',
        agendadasVarias: '{n} publicações agendadas',
        avisoDesligar: ' Tens {texto} para o {rede}: vai falhar enquanto a conta não for ligada outra vez.',
        desligarPergunta: 'Desligar o {rede}?{aviso}',
        redeDesligada: '{rede} desligado.',
        videoGrande: 'O vídeo é demasiado grande (máximo 100 MB).',
        imagemGrande: 'A imagem é demasiado grande (máximo 8 MB).',
        imagemNaoLi: 'Não consegui ler esta imagem. Escolhe um ficheiro JPG, PNG ou WebP.',
        imagemPequena: 'A imagem é demasiado pequena ({largura} px de largura; o Instagram pede pelo menos 320 px).',
        imagemProporcao: 'A imagem tem {largura}×{altura} px; o Instagram só aceita proporções entre 4:5 e 1,91:1. Corta a imagem e tenta outra vez.',
        imagemJpeg: 'Não consegui converter a imagem para JPEG.',
        semPublicacoes: 'Sem publicações neste dia.',
        umaPublicacao: '1 publicação',
        variasPublicacoes: '{n} publicações',
        editarPublicacao: 'Editar publicação',
        publicacao: 'Publicação',
        jaPublicada: 'Esta publicação já foi publicada e já não pode ser alterada.',
        verNaRede: 'Ver na rede social',
        aPublicarTexto: 'Esta publicação está a ser enviada neste momento. Fecha esta janela e espera uns segundos.',
        naoFoiPublicada: 'Não foi publicada',
        paraTentar: 'Para tentar outra vez, confirma a data e a hora (já sugeri a próxima hora certa) e carrega em "Agendar outra vez".',
        redeSocial: 'Rede social',
        tituloCampo: 'Título',
        descricao: 'Descrição',
        legenda: 'Legenda',
        video: 'Vídeo',
        imagem: 'Imagem',
        obrigatoria: '(obrigatória)',
        opcional: '(opcional)',
        preVisualizacao: 'Pré-visualização',
        anexado: '{ficheiro} anexado',
        aEnviar: 'A enviar...',
        podesSubstituir: 'Podes substituir ou remover.',
        substituir: 'Substituir',
        remover: 'Remover {ficheiro}',
        escolheVideo: 'Escolhe um vídeo',
        escolheImagem: 'Escolhe uma imagem',
        dicaVideo: 'MP4, MOV ou WebM, até 100 MB',
        dicaImagemDireto: 'JPG, PNG ou WebP. Proporção entre 4:5 e 1,91:1',
        dicaImagem: 'JPG, PNG ou WebP, até 8 MB',
        escolherFicheiro: 'Escolher ficheiro',
        data: 'Data',
        hora: 'Hora',
        eliminar: 'Eliminar',
        eliminarPergunta: 'Eliminar esta publicação?',
        cancelar: 'Cancelar',
        agendarOutraVez: 'Agendar outra vez',
        guardarAlteracoes: 'Guardar alterações',
        agendarPublicacao: 'Agendar publicação',
    },
    en: {
        semServidor: "Couldn't reach the server. Is it running?",
        sessaoTerminada: 'Your session ended. Please sign in again.',
        carregar: 'Loading…',
        tentarOutraVez: 'Try again',
        idioma: 'Language',
        agendada: 'Scheduled',
        'a-publicar': 'Publishing',
        publicada: 'Published',
        erro: 'Error',
        areaTrabalho: 'Your workspace',
        bomVerTe: 'Good to see you.',
        criaConta: 'Create your account.',
        subEntrar: 'Sign in to plan and follow your posts.',
        subRegistar: "Use your email and create a password for this account. Don't use your Gmail password.",
        nome: 'Name',
        oTeuNome: 'Your name',
        email: 'Email',
        emailExemplo: 'name@example.com',
        palavraPasse: 'Password',
        aTuaPalavra: 'Your password',
        minimo8: 'At least 8 characters',
        confirmaPalavra: 'Confirm password',
        repetePalavra: 'Repeat the password',
        entrar: 'Sign in',
        criarConta: 'Create account',
        aProcessar: 'Working…',
        jaTensConta: 'Already have an account?',
        iniciarSessao: 'Sign in',
        aindaNaoTens: "Don't have an account yet?",
        acessoPrivado: "Private access to your planner. Don't share your login details.",
        rodape: 'Social Planner · Plan with intention.',
        etiqueta: 'Your space, at your pace',
        titulo2: 'Good ideas deserve a plan.',
        texto2: 'Organise your content, prepare your posts and let the calendar handle the rest.',
        visaoGeral: 'OVERVIEW',
        estaSemana: 'This week',
        emDia: '● On track',
        umaIdeia: 'One idea at a time',
        publicacaoAgendada: 'Instagram · Scheduled post',
        planeia: 'Plan',
        prepara: 'Prepare',
        publica: 'Publish',
        errEmail: 'Enter your email.',
        errPalavra: 'Enter your password.',
        errNome: 'The name must be between 2 and 60 characters.',
        errEmailValido: 'Enter a valid email (for example, name@example.com).',
        errTamanhoPalavra: 'The password must be between 8 and 200 characters.',
        errIguais: "The passwords don't match.",
        calendario: 'Calendar',
        redes: 'Networks',
        estados: 'Status',
        horaComputador: "Your computer's time ({fuso})",
        hoje: 'Today',
        mesAnterior: 'Previous month',
        mesSeguinte: 'Next month',
        filtrarRede: 'Filter by network',
        todas: 'All',
        novaPublicacao: 'New post',
        sair: 'Sign out',
        modoDemo: 'Demo mode (Instagram and YouTube): posts are simulated and nothing is sent to the networks.',
        modoSwonkie: 'Connected to Swonkie: posts are scheduled in Swonkie, which publishes them on Instagram. The "Published" status is still worked out from the time.',
        modoDireto: 'Direct mode: at the scheduled time, the server really publishes to Instagram and YouTube. The server has to be running at that time.',
        atencao: 'Warning: {texto}',
        faltamChaves: 'The keys are missing from the .env file',
        aindaNaoLigada: 'Not connected yet',
        ligada: 'Connected: {nome}',
        precisaReligar: 'Needs to be reconnected ({nome})',
        religar: 'Reconnect {rede}',
        ligar: 'Connect {rede}',
        desligar: 'Disconnect',
        fechar: 'Close',
        redeLigada: '{rede} connected.',
        ligacaoCancelada: 'Connection cancelled. {rede} was not connected.',
        naoLigar: "Couldn't connect {rede}.",
        alteracoesGuardadas: 'Changes saved.',
        publicacaoAgendadaOk: 'Post scheduled.',
        publicacaoEliminada: 'Post deleted.',
        agendadasUma: '1 scheduled post',
        agendadasVarias: '{n} scheduled posts',
        avisoDesligar: ' You have {texto} for {rede}: it will fail until the account is connected again.',
        desligarPergunta: 'Disconnect {rede}?{aviso}',
        redeDesligada: '{rede} disconnected.',
        videoGrande: 'The video is too big (maximum 100 MB).',
        imagemGrande: 'The image is too big (maximum 8 MB).',
        imagemNaoLi: "Couldn't read this image. Choose a JPG, PNG or WebP file.",
        imagemPequena: 'The image is too small ({largura} px wide; Instagram needs at least 320 px).',
        imagemProporcao: 'The image is {largura}×{altura} px; Instagram only accepts ratios between 4:5 and 1.91:1. Crop the image and try again.',
        imagemJpeg: "Couldn't convert the image to JPEG.",
        semPublicacoes: 'No posts on this day.',
        umaPublicacao: '1 post',
        variasPublicacoes: '{n} posts',
        editarPublicacao: 'Edit post',
        publicacao: 'Post',
        jaPublicada: 'This post has already been published and can no longer be changed.',
        verNaRede: 'View on the network',
        aPublicarTexto: 'This post is being sent right now. Close this window and wait a few seconds.',
        naoFoiPublicada: 'Not published',
        paraTentar: 'To try again, check the date and time (I already suggested the next full hour) and click "Schedule again".',
        redeSocial: 'Social network',
        tituloCampo: 'Title',
        descricao: 'Description',
        legenda: 'Caption',
        video: 'Video',
        imagem: 'Image',
        obrigatoria: '(required)',
        opcional: '(optional)',
        preVisualizacao: 'Preview',
        anexado: '{ficheiro} attached',
        aEnviar: 'Uploading...',
        podesSubstituir: 'You can replace or remove it.',
        substituir: 'Replace',
        remover: 'Remove {ficheiro}',
        escolheVideo: 'Choose a video',
        escolheImagem: 'Choose an image',
        dicaVideo: 'MP4, MOV or WebM, up to 100 MB',
        dicaImagemDireto: 'JPG, PNG or WebP. Ratio between 4:5 and 1.91:1',
        dicaImagem: 'JPG, PNG or WebP, up to 8 MB',
        escolherFicheiro: 'Choose file',
        data: 'Date',
        hora: 'Time',
        eliminar: 'Delete',
        eliminarPergunta: 'Delete this post?',
        cancelar: 'Cancel',
        agendarOutraVez: 'Schedule again',
        guardarAlteracoes: 'Save changes',
        agendarPublicacao: 'Schedule post',
    },
};

const SERVIDOR_EN = {
    'Não consegui falar com o servidor. Está a correr?': "Couldn't reach the server. Is it running?",
    'Foram criadas demasiadas contas há pouco tempo. Tenta outra vez daqui a uma hora.': 'Too many accounts were created recently. Try again in an hour.',
    'Já existe uma conta com este email.': 'There is already an account with this email.',
    'Escreve o email e a palavra-passe.': 'Enter your email and password.',
    'Demasiadas tentativas falhadas. Espera uns 15 minutos e tenta outra vez.': 'Too many failed attempts. Wait about 15 minutes and try again.',
    'Email ou palavra-passe errados.': 'Wrong email or password.',
    'Escolhe a rede: Instagram ou YouTube.': 'Choose the network: Instagram or YouTube.',
    'Escreve uma legenda.': 'Write a caption.',
    'Escreve um título para o vídeo.': 'Write a title for the video.',
    'No modo Swonkie só dá para agendar no Instagram.': 'In Swonkie mode you can only schedule on Instagram.',
    'Escolhe uma data e uma hora válidas.': 'Choose a valid date and time.',
    'A data e a hora têm de estar no futuro.': 'The date and time must be in the future.',
    'Imagem inválida.': 'Invalid image.',
    'Publicação não encontrada.': 'Post not found.',
    'Esta publicação está a ser publicada neste momento. Espera uns segundos.': 'This post is being published right now. Wait a few seconds.',
    'Escolhe uma imagem JPG, PNG ou WebP (ou um vídeo MP4, MOV ou WebM).': 'Choose a JPG, PNG or WebP image (or an MP4, MOV or WebM video).',
    'A imagem é demasiado grande (máximo 8 MB).': 'The image is too big (maximum 8 MB).',
    'No modo direto, as imagens têm de ser JPEG. Atualiza a página e tenta outra vez.': 'In direct mode, images must be JPEG. Refresh the page and try again.',
    'Rede desconhecida.': 'Unknown network.',
    'O servidor esteve desligado à hora marcada e já passou mais de 1 hora, por isso não foi publicada. Escolhe uma hora nova.':
        'The server was off at the scheduled time and more than 1 hour has passed, so it was not published. Choose a new time.',
    'O servidor foi desligado enquanto publicava. A publicação pode ter saído: confirma na app antes de agendares outra vez.':
        'The server was shut down while publishing. The post may have gone out: check in the app before scheduling again.',
    'Ocorreu um erro inesperado ao publicar. Vê o terminal do servidor.': 'An unexpected error happened while publishing. Check the server terminal.',
};

const PADROES_EN = [
    [/^A legenda pode ter no máximo (\d+) caracteres\.$/, 'The caption can have at most $1 characters.'],
    [/^O título pode ter no máximo (\d+) caracteres\.$/, 'The title can have at most $1 characters.'],
    [/^Uma publicação já publicada não pode ser (\w+)\.$/, 'A post that was already published cannot be changed.'],
];

const Contexto = createContext(null);

function idiomaInicial() {
    try {
        const guardado = localStorage.getItem('idioma');
        if (guardado === 'pt' || guardado === 'en') return guardado;
    } catch {
    }
    return navigator.language?.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export function IdiomaProvider({ children }) {
    const [idioma, setIdioma] = useState(idiomaInicial);

    useEffect(() => {
        document.documentElement.lang = idioma === 'pt' ? 'pt-PT' : 'en';
        try {
            localStorage.setItem('idioma', idioma);
        } catch {
        }
    }, [idioma]);

    function t(chave, variaveis = {}) {
        let texto = TEXTOS[idioma][chave] ?? TEXTOS.pt[chave] ?? chave;
        for (const nome in variaveis) texto = texto.replaceAll(`{${nome}}`, variaveis[nome]);
        return texto;
    }

    function doServidor(mensagem) {
        if (idioma === 'pt' || !mensagem) return mensagem;
        if (SERVIDOR_EN[mensagem]) return SERVIDOR_EN[mensagem];
        for (const [padrao, resultado] of PADROES_EN) {
            if (padrao.test(mensagem)) return mensagem.replace(padrao, resultado);
        }
        return mensagem;
    }

    const locale = idioma === 'pt' ? 'pt-PT' : 'en-GB';
    return <Contexto.Provider value={{ idioma, setIdioma, t, doServidor, locale }}>{children}</Contexto.Provider>;
}

export function useIdioma() {
    return useContext(Contexto);
}

export function BotaoIdioma({ className = '' }) {
    const { idioma, setIdioma, t } = useIdioma();
    return (
        <div className={`botao-idioma ${className}`} role="group" aria-label={t('idioma')}>
            {[
                ['pt', 'PT', 'Português'],
                ['en', 'EN', 'English'],
            ].map(([codigo, sigla, nome]) => (
                <button
                    key={codigo}
                    type="button"
                    lang={codigo}
                    title={nome}
                    aria-pressed={idioma === codigo}
                    className={idioma === codigo ? 'idioma-opcao ativo' : 'idioma-opcao'}
                    onClick={() => setIdioma(codigo)}
                >
                    {sigla}
                </button>
            ))}
        </div>
    );
}
