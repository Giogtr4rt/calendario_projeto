// O ficheiro principal do site. É ele que:
//   - guarda a lista de publicações e o mês que se está a ver (com useState)
//   - fala com o servidor para ver, criar, editar e eliminar publicações (com fetch)
//   - desenha a barra lateral, o cabeçalho, o calendário e o formulário
//
// O desenho (cores, tamanhos, posições) está todo no App.css.

import { useEffect, useState } from 'react';
import './App.css';
import AuthPage from './AuthPage';
import Calendario from './Calendario';
import Formulario from './Formulario';
import { Icone, SeloRede, EstadoChip, Logo, FUSO } from './Pecas';

const REDES = ['Instagram', 'TikTok'];
const FILTROS = ['Todas', ...REDES];
const SEM_SERVIDOR = 'Não consegui falar com o servidor. Está a correr?';
const MAX_IMAGEM = 8 * 1024 * 1024; // 8 MB (o mesmo limite do servidor)
const MAX_VIDEO = 100 * 1024 * 1024;
const ECRA_GRANDE = 1024; // a partir desta largura (em píxeis) aparece a barra lateral e o calendário completo

// O dia de hoje, à meia-noite
function inicioDeHoje() {
    const agora = new Date();
    return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
}

// Diz se uma data está no mês de hoje
function eDesteMes(data) {
    const agora = new Date();
    return data.getFullYear() === agora.getFullYear() && data.getMonth() === agora.getMonth();
}

// No modo direto, o Instagram só aceita imagens JPEG (e o TikTok também as aceita). Esta função converte a imagem
// escolhida para JPEG, com 1440 píxeis de largura no máximo (o que o Instagram usa), e confere as regras do Instagram.
async function paraJpeg(ficheiro, rede) {
    let imagem;
    try {
        imagem = await createImageBitmap(ficheiro);
    } catch {
        throw new Error('Não consegui ler esta imagem. Escolhe um ficheiro JPG, PNG ou WebP.');
    }
    const escala = Math.min(1, 1440 / imagem.width);
    const largura = Math.round(imagem.width * escala);
    const altura = Math.round(imagem.height * escala);

    if (rede === 'Instagram') {
        if (largura < 320) throw new Error(`A imagem é demasiado pequena (${largura} px de largura; o Instagram pede pelo menos 320 px).`);
        const proporcao = largura / altura;
        if (proporcao < 0.795 || proporcao > 1.915) {
            throw new Error(`A imagem tem ${largura}×${altura} px; o Instagram só aceita proporções entre 4:5 e 1,91:1. Corta a imagem e tenta outra vez.`);
        }
    }

    // Desenha a imagem numa "tela" e pede-lhe um JPEG. O JPEG não tem transparência: o que era transparente fica branco.
    const tela = document.createElement('canvas');
    tela.width = largura;
    tela.height = altura;
    const desenho = tela.getContext('2d');
    desenho.fillStyle = '#fff';
    desenho.fillRect(0, 0, largura, altura);
    desenho.drawImage(imagem, 0, 0, largura, altura);
    return new Promise((resolver, rejeitar) => {
        tela.toBlob((jpeg) => (jpeg ? resolver(jpeg) : rejeitar(new Error('Não consegui converter a imagem para JPEG.'))), 'image/jpeg', 0.9);
    });
}

// Faz um pedido ao servidor e devolve a resposta já em JSON.
// Se algo correr mal, "lança" um erro com uma mensagem que se pode mostrar a quem usa o site.
async function pedir(url, opcoes) {
    let resposta;
    try {
        resposta = await fetch(url, opcoes);
    } catch {
        throw new Error(SEM_SERVIDOR); // o servidor não respondeu (provavelmente está desligado)
    }
    if (resposta.status === 204) return null; // 204 = feito, sem nada para devolver (acontece ao eliminar)

    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
        const erro = new Error(dados.erro || SEM_SERVIDOR);
        erro.status = resposta.status;
        if (resposta.status === 401 && !url.startsWith('/api/auth/')) window.dispatchEvent(new Event('sessao-expirada'));
        throw erro;
    }
    return dados;
}

// Os dados que se enviam ao servidor ao criar ou editar uma publicação
function pedidoJson(metodo, dados) {
    return { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) };
}

function App() {
    const hoje = new Date();

    const [mes, setMes] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1)); // o dia 1 do mês que se vê
    const [diaSelecionado, setDiaSelecionado] = useState(hoje);
    const [filtro, setFiltro] = useState('Todas'); // 'Todas', 'Instagram' ou 'TikTok'
    const [publicacoes, setPublicacoes] = useState([]);
    const [modo, setModo] = useState(null); // 'demonstracao' ou 'direto'
    const [contas, setContas] = useState(null); // só no modo direto: o estado da ligação ao Instagram e ao TikTok
    const [avisosDoModo, setAvisosDoModo] = useState([]); // só no modo direto: o que falta no ficheiro .env
    const [utilizador, setUtilizador] = useState(null);
    const [aVerificarSessao, setAVerificarSessao] = useState(true);
    const [registoAtivo, setRegistoAtivo] = useState(false);
    const [verificacaoEmailObrigatoria, setVerificacaoEmailObrigatoria] = useState(true);
    const [configuracaoCarregada, setConfiguracaoCarregada] = useState(false);
    const [googleAtivo, setGoogleAtivo] = useState(false);
    const [erroAutenticacao, setErroAutenticacao] = useState('');
    const [tokenRegisto] = useState(() => {
        const parametros = new URLSearchParams(window.location.search);
        return parametros.get('completeRegistration') || '';
    });
    const [formulario, setFormulario] = useState(null); // null = janela fechada; senão { publicacao, dataInicial }
    const [erro, setErro] = useState('');
    const [erroLigacao, setErroLigacao] = useState(''); // o erro de uma tentativa de ligar uma conta
    const [aviso, setAviso] = useState(''); // a caixa escura que aparece em baixo ("Publicação agendada.")

    async function carregarDados() {
        const [listaDoServidor, resposta] = await Promise.all([pedir('/api/publicacoes'), pedir('/api/modo')]);
        setPublicacoes(listaDoServidor);
        setModo(resposta.modo);
        setContas(resposta.contas ?? null);
        setAvisosDoModo(resposta.avisos ?? []);
    }

    useEffect(() => {
        if (tokenRegisto) window.history.replaceState(null, '', window.location.pathname);
    }, [tokenRegisto]);

    // Primeiro confirma a sessão; só depois pede dados protegidos do planeador.
    useEffect(() => {
        let montado = true;
        async function verificarSessao() {
            try {
                const config = await pedir('/api/auth/config');
                if (!montado) return;
                setRegistoAtivo(config.registoAtivo);
                setVerificacaoEmailObrigatoria(config.verificacaoEmailObrigatoria);
                setConfiguracaoCarregada(true);
                setGoogleAtivo(config.googleAtivo);
                try {
                    const sessao = await pedir('/api/auth/me');
                    await carregarDados();
                    setUtilizador(sessao);
                } catch (falha) {
                    if (falha.status !== 401) throw falha;
                }
            } catch (falha) {
                if (montado) setErroAutenticacao(falha.message);
            } finally {
                if (montado) setAVerificarSessao(false);
            }
        }
        verificarSessao();
        return () => {
            montado = false;
        };
    }, []);

    useEffect(() => {
        function sessaoExpirada() {
            setUtilizador(null);
            setPublicacoes([]);
            setErroAutenticacao('A tua sessão terminou. Inicia sessão novamente.');
        }
        window.addEventListener('sessao-expirada', sessaoExpirada);
        return () => window.removeEventListener('sessao-expirada', sessaoExpirada);
    }, []);

    useEffect(() => {
        if (!utilizador || modo !== 'direto') return undefined;
        let montado = true;
        const atualizarPublicacoes = async () => {
            try {
                const lista = await pedir('/api/publicacoes');
                if (montado) setPublicacoes(lista);
            } catch (falha) {
                if (montado && falha.status !== 401) setErro(falha.message);
            }
        };
        const intervalo = window.setInterval(atualizarPublicacoes, 15_000);
        return () => {
            montado = false;
            window.clearInterval(intervalo);
        };
    }, [utilizador, modo]);

    async function entrar({ email, palavraPasse }) {
        await pedir('/api/auth/login', pedidoJson('POST', { email, palavraPasse }));
        const sessao = await pedir('/api/auth/me');
        await carregarDados();
        setUtilizador(sessao);
        setErroAutenticacao('');
    }

    async function registar({ email, palavraPasse }) {
        const resposta = await pedir('/api/auth/register', pedidoJson('POST', { email, palavraPasse }));
        if (resposta.autenticado) {
            const sessao = await pedir('/api/auth/me');
            await carregarDados();
            setUtilizador(sessao);
            setErroAutenticacao('');
        }
        return resposta;
    }

    async function concluirRegisto({ token, palavraPasse }) {
        await pedir('/api/auth/register/complete', pedidoJson('POST', { token, palavraPasse }));
        const sessao = await pedir('/api/auth/me');
        await carregarDados();
        setUtilizador(sessao);
        setErroAutenticacao('');
    }

    async function sair() {
        try {
            await pedir('/api/auth/logout', { method: 'POST' });
        } catch (falha) {
            setErroAutenticacao(falha.message);
        } finally {
            setUtilizador(null);
            setPublicacoes([]);
            setContas(null);
        }
    }

    // Depois de ligar (ou tentar ligar) uma conta, o Instagram/TikTok traz-nos de volta ao site com o resultado no
    // endereço, por exemplo /?ligacao=ok&rede=Instagram. Mostramos um aviso e limpamos o endereço.
    useEffect(() => {
        const parametros = new URLSearchParams(window.location.search);
        const erroDeLogin = parametros.get('authError');
        if (erroDeLogin) {
            setErroAutenticacao(erroDeLogin.slice(0, 300));
            window.history.replaceState(null, '', window.location.pathname);
        }
        const resultado = parametros.get('ligacao');
        const rede = parametros.get('rede');
        if (!resultado || !REDES.includes(rede)) return;

        window.history.replaceState(null, '', window.location.pathname); // para o aviso não voltar a aparecer ao recarregar
        if (resultado === 'ok') setAviso(`${rede} ligado.`);
        else if (resultado === 'cancelada') setAviso(`Ligação cancelada. O ${rede} não foi ligado.`);
        else setErroLigacao((parametros.get('detalhe') || `Não consegui ligar o ${rede}.`).slice(0, 400));
    }, []);

    // Esconde o aviso passados 3,5 segundos. Se chegar outro aviso antes, a contagem recomeça.
    useEffect(() => {
        if (!aviso) return;
        const temporizador = setTimeout(() => setAviso(''), 3500);
        return () => clearTimeout(temporizador);
    }, [aviso]);

    // ---------- Calendário ----------

    // Muda de mês. O dia escolhido passa a ser hoje (se for o mês de hoje) ou o dia 1.
    function irParaMes(novoMes) {
        setMes(novoMes);
        setDiaSelecionado(eDesteMes(novoMes) ? new Date() : novoMes);
    }

    function mudarMes(quantos) {
        irParaMes(new Date(mes.getFullYear(), mes.getMonth() + quantos, 1));
    }

    function irParaHoje() {
        irParaMes(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
    }

    // Clicar num dia: no telemóvel só escolhe o dia (a lista dele aparece por baixo do calendário).
    // No ecrã grande, abre logo o formulário nesse dia (se o dia ainda não passou).
    function clicarNoDia(dia) {
        setDiaSelecionado(dia);
        if (window.innerWidth >= ECRA_GRANDE && dia >= inicioDeHoje()) novaPublicacao(dia);
    }

    // ---------- Formulário ----------

    // Abre o formulário para criar uma publicação nesse dia. Os dias que já passaram não servem: usa amanhã.
    // Começa às 09:00; se essa hora já passou (acontece com o dia de hoje), usa a próxima hora certa.
    function novaPublicacao(dia) {
        const amanha = inicioDeHoje();
        amanha.setDate(amanha.getDate() + 1);
        const diaCerto = dia >= inicioDeHoje() ? dia : amanha;

        const dataInicial = new Date(diaCerto.getFullYear(), diaCerto.getMonth(), diaCerto.getDate(), 9, 0);
        if (dataInicial <= new Date()) {
            dataInicial.setTime(Date.now() + 60 * 60 * 1000); // daqui a uma hora...
            dataInicial.setMinutes(0, 0, 0); // ...arredondada para a hora certa (15:20 -> 15:00)
        }
        setFormulario({ publicacao: null, dataInicial });
    }

    // ---------- Falar com o servidor ----------
    // Estas três funções são chamadas pelo Formulario. Se der erro, não o apanhamos aqui:
    // é o Formulario que o apanha e mostra a mensagem dentro da janela.

    async function guardarPublicacao(dados) {
        let guardada;
        if (formulario.publicacao) {
            const id = formulario.publicacao.id;
            guardada = await pedir(`/api/publicacoes/${id}`, pedidoJson('PUT', dados));
            setPublicacoes((antigas) => antigas.map((p) => (p.id === id ? guardada : p)));
            setAviso('Alterações guardadas.');
        } else {
            guardada = await pedir('/api/publicacoes', pedidoJson('POST', dados));
            setPublicacoes((antigas) => [...antigas, guardada]); // (antigas) é sempre a lista mais recente
            setAviso('Publicação agendada.');
        }

        // Vai para o mês e o dia da publicação, para a veres logo no calendário
        const quando = new Date(guardada.dataHora);
        setMes(new Date(quando.getFullYear(), quando.getMonth(), 1));
        setDiaSelecionado(quando);
        setFormulario(null);
    }

    async function eliminarPublicacao() {
        const id = formulario.publicacao.id;
        await pedir(`/api/publicacoes/${id}`, { method: 'DELETE' });
        setPublicacoes((antigas) => antigas.filter((p) => p.id !== id));
        setAviso('Publicação eliminada.');
        setFormulario(null);
    }

    // Liga uma conta: o botão «Ligar» é um link para o servidor, que leva o browser ao Instagram/TikTok (ver server/index.js).
    // Desligar: pede confirmação (avisando das publicações agendadas que vão falhar) e depois pede ao servidor.
    async function desligarConta(rede) {
        const agendadas = publicacoes.filter((p) => p.rede === rede && p.estado === 'agendada').length;
        let aviso = '';
        if (agendadas > 0) {
            aviso = ` Tens ${agendadas === 1 ? '1 publicação agendada' : `${agendadas} publicações agendadas`} para o ${rede}: vai falhar enquanto a conta não for ligada outra vez.`;
        }
        if (!window.confirm(`Desligar o ${rede}?${aviso}`)) return;

        try {
            await pedir(`/api/connections/${rede.toLowerCase()}`, { method: 'DELETE' });
            setContas((await pedir('/api/modo')).contas);
            setAviso(`${rede} desligado.`);
        } catch (error) {
            setErro(error.message);
        }
    }

    // Envia a imagem para o servidor e devolve o endereço dela (por exemplo "/uploads/abc.png").
    // No modo direto, converte-a primeiro para JPEG (ver paraJpeg em cima).
    async function enviarImagem(ficheiro, rede) {
        if (!['image/jpeg', 'image/png', 'image/webp', 'video/mp4'].includes(ficheiro.type)) {
            throw new Error('Escolhe uma imagem JPG, PNG ou WebP, ou um vídeo MP4.');
        }
        const tipoMidia = ficheiro.type === 'video/mp4' ? 'video' : 'imagem';
        if (tipoMidia === 'video' && ficheiro.size > MAX_VIDEO) throw new Error('O vídeo é demasiado grande (máximo 100 MB).');
        if (tipoMidia === 'imagem' && ficheiro.size > MAX_IMAGEM) throw new Error('A imagem é demasiado grande (máximo 8 MB).');
        if (modo === 'direto' && tipoMidia === 'imagem') ficheiro = await paraJpeg(ficheiro, rede);
        const resposta = await pedir('/api/imagens', {
            method: 'POST',
            headers: { 'Content-Type': ficheiro.type },
            body: ficheiro,
        });
        return { url: resposta.url, tipoMidia: resposta.tipoMidia };
    }

    // ---------- O que se vê ----------

    const visiveis = filtro === 'Todas' ? publicacoes : publicacoes.filter((p) => p.rede === filtro);
    const jaEstouEmHoje = eDesteMes(mes) && diaSelecionado.toDateString() === hoje.toDateString(); // desativa o botão "Hoje"
    const nomeDoMes = mes.toLocaleDateString('pt-PT', { month: 'long' }); // "novembro" (a primeira letra maiúscula vem do CSS)

    if (aVerificarSessao) {
        return <main className="estado-autenticacao"><span className="carregamento-autenticacao" />A verificar sessão…</main>;
    }
    if (!utilizador) {
        return (
            <AuthPage
                googleAtivo={googleAtivo}
                registoAtivo={registoAtivo}
                verificacaoEmailObrigatoria={verificacaoEmailObrigatoria}
                configuracaoCarregada={configuracaoCarregada}
                erroInicial={erroAutenticacao}
                tokenRegisto={tokenRegisto}
                aoEntrar={entrar}
                aoRegistar={registar}
                aoConcluirRegisto={concluirRegisto}
            />
        );
    }

    return (
        <>
            {/* "inert" = enquanto o formulário está aberto, o resto da página fica desligado:
                não se consegue clicar nele nem chegar lá com a tecla Tab. */}
            <div className="app" inert={formulario !== null}>
                {/* Barra lateral (só aparece no ecrã grande) */}
                <aside className="barra-lateral">
                    <a className="barra-lateral-logo" href="/" aria-label="Social Planner">
                        <Logo />
                    </a>

                    <nav aria-label="Principal">
                        <a className="menu-item ativo" href="/" aria-current="page">
                            <Icone nome="calendario" />
                            Calendário
                        </a>
                    </nav>

                    <div className="legendas">
                        <section>
                            <h2 className="titulo-pequeno">Redes</h2>
                            <ul>
                                {REDES.map((rede) => (
                                    <li key={rede}>
                                        <SeloRede rede={rede} tamanho="medio" />
                                        {rede}
                                    </li>
                                ))}
                            </ul>
                        </section>
                        <section>
                            <h2 className="titulo-pequeno">Estados</h2>
                            <ul>
                                <li>
                                    <EstadoChip estado="agendada" />
                                </li>
                                {modo === 'direto' ? (
                                    <li><EstadoChip estado="publicada" /></li>
                                ) : (
                                    <li><EstadoChip estado="simulada" /></li>
                                )}
                                {modo === 'direto' && (
                                    <li>
                                        <EstadoChip estado="erro" />
                                    </li>
                                )}
                            </ul>
                        </section>
                    </div>

                    <p className="fuso">
                        <Icone nome="relogio" tamanho={16} />
                        Hora do teu computador ({FUSO})
                    </p>
                    <div className="sessao-utilizador">
                        <span title={utilizador.email}>{utilizador.email}</span>
                        <button type="button" onClick={sair}>Terminar sessão</button>
                    </div>
                </aside>

                <main className="principal">
                    {/* Barra de topo (só aparece no telemóvel) */}
                    <div className="barra-topo">
                        <Logo compacto />
                        <button type="button" className="botao-sair-mobile" onClick={sair}>Sair</button>
                    </div>

                    <div className="pagina">
                        <header className="cabecalho">
                            <div className="cabecalho-navegacao">
                                <button type="button" className="btn btn-outline-secondary" onClick={irParaHoje} disabled={jaEstouEmHoje}>
                                    Hoje
                                </button>
                                <div className="setas">
                                    <button type="button" className="btn btn-outline-secondary botao-icone" aria-label="Mês anterior" onClick={() => mudarMes(-1)}>
                                        <Icone nome="seta-esquerda" />
                                    </button>
                                    <button type="button" className="btn btn-outline-secondary botao-icone" aria-label="Mês seguinte" onClick={() => mudarMes(1)}>
                                        <Icone nome="seta-direita" />
                                    </button>
                                </div>
                                <h1 className="titulo-mes">
                                    {nomeDoMes} {mes.getFullYear()}
                                </h1>
                            </div>

                            <div className="cabecalho-ferramentas">
                                {/* Filtro: mostra todas as publicações ou só as de uma rede */}
                                <div className="filtro" role="group" aria-label="Filtrar por rede">
                                    {FILTROS.map((nome) => (
                                        <button
                                            key={nome}
                                            type="button"
                                            className={filtro === nome ? 'filtro-item selecionado' : 'filtro-item'}
                                            aria-pressed={filtro === nome}
                                            onClick={() => setFiltro(nome)}
                                        >
                                            {nome !== 'Todas' && <SeloRede rede={nome} tamanho="pequeno" />}
                                            {nome}
                                        </button>
                                    ))}
                                </div>
                                <button type="button" className="btn btn-primary btn-nova" onClick={() => novaPublicacao(diaSelecionado)}>
                                    <Icone nome="mais" />
                                    Nova publicação
                                </button>
                            </div>
                        </header>

                        {modo && (
                            <div className="aviso-demo">
                                <Icone nome="brilho" tamanho={16} />
                                <div>
                                    {modo === 'demonstracao' && <p>Modo de demonstração (Instagram e TikTok): as publicações são simuladas e nada sai para as redes.</p>}
                                    {modo === 'direto' && (
                                        <p>Modo direto: à hora marcada, o servidor publica a sério no Instagram e no TikTok. O servidor tem de estar ligado nessa hora.</p>
                                    )}
                                    {avisosDoModo.map((texto) => (
                                        <p key={texto}>Atenção: {texto}</p>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* As contas do Instagram e do TikTok (só no modo direto) */}
                        {modo === 'direto' && contas && (
                            <div className="contas">
                                {REDES.map((rede) => {
                                    const conta = contas[rede];
                                    let texto = 'Faltam as chaves no ficheiro .env';
                                    let classe = 'conta-estado';
                                    if (conta.configurada) texto = 'Ainda não está ligada';
                                    if (conta.ligada) {
                                        texto = `Ligada: ${conta.nome}`;
                                        classe += ' ligada';
                                    }
                                    if (conta.ligada && conta.precisaReligar) {
                                        texto = `Precisa de ser religada (${conta.nome})`;
                                        classe = 'conta-estado expirada';
                                    }

                                    return (
                                        <div key={rede} className="conta">
                                            <SeloRede rede={rede} tamanho="grande" />
                                            <div className="conta-info">
                                                <div className="conta-nome">{rede}</div>
                                                <div className={classe}>{texto}</div>
                                            </div>
                                            {conta.configurada && (!conta.ligada || conta.precisaReligar) && (
                                                <a className="btn btn-primary" href={`/api/connections/${rede.toLowerCase()}/start`}>
                                                    {conta.ligada ? 'Religar' : 'Ligar'} {rede}
                                                </a>
                                            )}
                                            {conta.ligada && !conta.precisaReligar && (
                                                <button type="button" className="btn btn-outline-secondary" onClick={() => desligarConta(rede)}>
                                                    Desligar
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {erroLigacao && (
                            <div className="aviso-erro" role="alert">
                                <Icone nome="alerta" tamanho={18} />
                                <p>{erroLigacao}</p>
                                <button type="button" className="btn btn-outline-danger" onClick={() => setErroLigacao('')}>
                                    Fechar
                                </button>
                            </div>
                        )}

                        {erro && (
                            <div className="aviso-erro" role="alert">
                                <Icone nome="alerta" tamanho={18} />
                                <p>{erro}</p>
                                <button type="button" className="btn btn-outline-danger" onClick={() => window.location.reload()}>
                                    Tentar outra vez
                                </button>
                            </div>
                        )}

                        <Calendario
                            mes={mes}
                            publicacoes={visiveis}
                            diaSelecionado={diaSelecionado}
                            aoClicarNoDia={clicarNoDia}
                            aoClicarNaPublicacao={(publicacao) => setFormulario({ publicacao })}
                        />
                    </div>
                </main>
            </div>

            {formulario && (
                <Formulario
                    publicacao={formulario.publicacao}
                    dataInicial={formulario.dataInicial}
                    modo={modo}
                    aoGuardar={guardarPublicacao}
                    aoEliminar={eliminarPublicacao}
                    aoEnviarImagem={enviarImagem}
                    aoFechar={() => setFormulario(null)}
                />
            )}

            {/* O aviso aparece aqui. A caixa "role=status" está sempre na página para os leitores de ecrã o lerem. */}
            <div className="avisos" role="status">
                {aviso && (
                    <div className="aviso-toast">
                        <Icone nome="visto" tamanho={18} />
                        {aviso}
                    </div>
                )}
            </div>
        </>
    );
}

export default App;
