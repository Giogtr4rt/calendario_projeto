'use client';

import { useCallback, useEffect, useState } from 'react';
import Calendario from './Calendario';
import Formulario from './Formulario';
import { useIdioma, BotaoIdioma } from './idioma';
import Entrar, { EcraDeEspera } from './Entrar';
import { Icone, SeloRede, EstadoChip, Logo, FUSO } from './Pecas';

const REDES = ['Instagram', 'YouTube'];
const FILTROS = ['Todas', ...REDES];
const SEM_SERVIDOR = 'Não consegui falar com o servidor. Está a correr?';
const MAX_IMAGEM = 8 * 1024 * 1024;
const MAX_VIDEO = 100 * 1024 * 1024;
const ECRA_GRANDE = 1024;

let quandoSemSessao = null;

function inicioDeHoje() {
    const agora = new Date();
    return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
}

function eDesteMes(data) {
    const agora = new Date();
    return data.getFullYear() === agora.getFullYear() && data.getMonth() === agora.getMonth();
}

async function paraJpeg(ficheiro, rede, t) {
    let imagem;
    try {
        imagem = await createImageBitmap(ficheiro);
    } catch {
        throw new Error(t('imagemNaoLi'));
    }
    const escala = Math.min(1, 1440 / imagem.width);
    const largura = Math.round(imagem.width * escala);
    const altura = Math.round(imagem.height * escala);

    if (rede === 'Instagram') {
        if (largura < 320) throw new Error(t('imagemPequena', { largura }));
        const proporcao = largura / altura;
        if (proporcao < 0.795 || proporcao > 1.915) {
            throw new Error(t('imagemProporcao', { largura, altura }));
        }
    }

    const tela = document.createElement('canvas');
    tela.width = largura;
    tela.height = altura;
    const desenho = tela.getContext('2d');
    desenho.fillStyle = '#fff';
    desenho.fillRect(0, 0, largura, altura);
    desenho.drawImage(imagem, 0, 0, largura, altura);
    return new Promise((resolver, rejeitar) => {
        tela.toBlob((jpeg) => (jpeg ? resolver(jpeg) : rejeitar(new Error(t('imagemJpeg')))), 'image/jpeg', 0.9);
    });
}

async function pedir(url, opcoes) {
    let resposta;
    try {
        resposta = await fetch(url, opcoes);
    } catch {
        throw new Error(SEM_SERVIDOR);
    }
    if (resposta.status === 204) return null;

    const dados = await resposta.json().catch(() => ({}));
    if (resposta.status === 401) quandoSemSessao?.();
    if (!resposta.ok) throw new Error(dados.erro || SEM_SERVIDOR);
    return dados;
}

function pedidoJson(metodo, dados) {
    return { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) };
}

function useEcraGrande() {
    const consulta = `(min-width: ${ECRA_GRANDE}px)`;
    const [grande, setGrande] = useState(() => window.matchMedia(consulta).matches);
    useEffect(() => {
        const lista = window.matchMedia(consulta);
        const atualizar = () => setGrande(lista.matches);
        lista.addEventListener('change', atualizar);
        return () => lista.removeEventListener('change', atualizar);
    }, [consulta]);
    return grande;
}

function Utilizador({ utilizador, aoSair, compacto }) {
    const { t } = useIdioma();
    const [aSair, setASair] = useState(false);
    return (
        <div className={compacto ? 'utilizador utilizador-compacto' : 'utilizador'}>
            <span className="utilizador-inicial" aria-hidden="true">
                {utilizador.nome.trim().charAt(0).toUpperCase()}
            </span>
            <div className="utilizador-info">
                <div className="utilizador-nome">{utilizador.nome}</div>
                {!compacto && <div className="utilizador-email">{utilizador.email}</div>}
            </div>
            <button
                type="button"
                className="btn btn-outline-secondary btn-sair"
                disabled={aSair}
                onClick={() => {
                    setASair(true);
                    aoSair();
                }}
            >
                {t('sair')}
            </button>
        </div>
    );
}

function Planeador({ utilizador, aoSair, aoPerderSessao }) {
    const { t, doServidor, locale } = useIdioma();
    const hoje = new Date();
    const ecraGrande = useEcraGrande();

    useEffect(() => {
        quandoSemSessao = aoPerderSessao;
        return () => {
            quandoSemSessao = null;
        };
    }, [aoPerderSessao]);

    const [mes, setMes] = useState(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
    const [diaSelecionado, setDiaSelecionado] = useState(hoje);
    const [filtro, setFiltro] = useState('Todas');
    const [publicacoes, setPublicacoes] = useState([]);
    const [modo, setModo] = useState(null);
    const [contas, setContas] = useState(null);
    const [avisosDoModo, setAvisosDoModo] = useState([]);
    const [formulario, setFormulario] = useState(null);
    const [erro, setErro] = useState('');
    const [erroLigacao, setErroLigacao] = useState('');
    const [aviso, setAviso] = useState('');

    useEffect(() => {
        Promise.all([pedir('/api/publicacoes'), pedir('/api/modo')])
            .then(([listaDoServidor, resposta]) => {
                setPublicacoes(listaDoServidor);
                setModo(resposta.modo);
                setContas(resposta.contas ?? null);
                setAvisosDoModo(resposta.avisos ?? []);
            })
            .catch((error) => setErro(error.message));
    }, []);

    useEffect(() => {
        const parametros = new URLSearchParams(window.location.search);
        const resultado = parametros.get('ligacao');
        const rede = parametros.get('rede');
        if (!resultado || !REDES.includes(rede)) return;

        window.history.replaceState(null, '', window.location.pathname);
        if (resultado === 'ok') setAviso(t('redeLigada', { rede }));
        else if (resultado === 'cancelada') setAviso(t('ligacaoCancelada', { rede }));
        else setErroLigacao((parametros.get('detalhe') || t('naoLigar', { rede })).slice(0, 400));
    }, []);

    useEffect(() => {
        if (!aviso) return;
        const temporizador = setTimeout(() => setAviso(''), 3500);
        return () => clearTimeout(temporizador);
    }, [aviso]);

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

    function clicarNoDia(dia) {
        setDiaSelecionado(dia);
        if (window.innerWidth >= ECRA_GRANDE && dia >= inicioDeHoje()) novaPublicacao(dia);
    }

    function novaPublicacao(dia) {
        const amanha = inicioDeHoje();
        amanha.setDate(amanha.getDate() + 1);
        const diaCerto = dia >= inicioDeHoje() ? dia : amanha;

        const dataInicial = new Date(diaCerto.getFullYear(), diaCerto.getMonth(), diaCerto.getDate(), 9, 0);
        if (dataInicial <= new Date()) {
            dataInicial.setTime(Date.now() + 60 * 60 * 1000);
            dataInicial.setMinutes(0, 0, 0);
        }
        setFormulario({ publicacao: null, dataInicial });
    }

    async function guardarPublicacao(dados) {
        let guardada;
        if (formulario.publicacao) {
            const id = formulario.publicacao.id;
            guardada = await pedir(`/api/publicacoes/${id}`, pedidoJson('PUT', dados));
            setPublicacoes((antigas) => antigas.map((p) => (p.id === id ? guardada : p)));
            setAviso(t('alteracoesGuardadas'));
        } else {
            guardada = await pedir('/api/publicacoes', pedidoJson('POST', dados));
            setPublicacoes((antigas) => [...antigas, guardada]);
            setAviso(t('publicacaoAgendadaOk'));
        }

        const quando = new Date(guardada.dataHora);
        setMes(new Date(quando.getFullYear(), quando.getMonth(), 1));
        setDiaSelecionado(quando);
        setFormulario(null);
    }

    async function eliminarPublicacao() {
        const id = formulario.publicacao.id;
        await pedir(`/api/publicacoes/${id}`, { method: 'DELETE' });
        setPublicacoes((antigas) => antigas.filter((p) => p.id !== id));
        setAviso(t('publicacaoEliminada'));
        setFormulario(null);
    }

    async function desligarConta(rede) {
        const agendadas = publicacoes.filter((p) => p.rede === rede && p.estado === 'agendada').length;
        let aviso = '';
        if (agendadas > 0) {
            const texto = agendadas === 1 ? t('agendadasUma') : t('agendadasVarias', { n: agendadas });
            aviso = t('avisoDesligar', { texto, rede });
        }
        if (!window.confirm(t('desligarPergunta', { rede, aviso }))) return;

        try {
            await pedir(`/api/connections/${rede.toLowerCase()}`, { method: 'DELETE' });
            setContas((await pedir('/api/modo')).contas);
            setAviso(t('redeDesligada', { rede }));
        } catch (error) {
            setErro(error.message);
        }
    }

    async function enviarImagem(ficheiro, rede) {
        const eVideo = ficheiro.type.startsWith('video/');
        if (modo === 'direto' && !eVideo) ficheiro = await paraJpeg(ficheiro, rede, t);
        if (eVideo && ficheiro.size > MAX_VIDEO) throw new Error(t('videoGrande'));
        if (!eVideo && ficheiro.size > MAX_IMAGEM) throw new Error(t('imagemGrande'));
        const resposta = await pedir('/api/imagens', {
            method: 'POST',
            headers: { 'Content-Type': ficheiro.type },
            body: ficheiro,
        });
        return resposta.url;
    }

    const visiveis = filtro === 'Todas' ? publicacoes : publicacoes.filter((p) => p.rede === filtro);
    const jaEstouEmHoje = eDesteMes(mes) && diaSelecionado.toDateString() === hoje.toDateString();
    const nomeDoMes = mes.toLocaleDateString(locale, { month: 'long' });

    return (
        <>

            <div className="app" inert={formulario !== null}>
                <aside className="barra-lateral">
                    <a className="barra-lateral-logo" href="/" aria-label="Social Planner">
                        <Logo />
                    </a>

                    <nav aria-label={t('calendario')}>
                        <a className="menu-item ativo" href="/" aria-current="page">
                            <Icone nome="calendario" />
                            {t('calendario')}
                        </a>
                    </nav>

                    <div className="legendas">
                        <section>
                            <h2 className="titulo-pequeno">{t('redes')}</h2>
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
                            <h2 className="titulo-pequeno">{t('estados')}</h2>
                            <ul>
                                <li>
                                    <EstadoChip estado="agendada" />
                                </li>
                                <li>
                                    <EstadoChip estado="publicada" />
                                </li>
                                {modo === 'direto' && (
                                    <li>
                                        <EstadoChip estado="erro" />
                                    </li>
                                )}
                            </ul>
                        </section>
                    </div>

                    {ecraGrande && <Utilizador utilizador={utilizador} aoSair={aoSair} />}

                    <BotaoIdioma />

                    <p className="fuso">
                        <Icone nome="relogio" tamanho={16} />
                        {t('horaComputador', { fuso: FUSO })}
                    </p>
                </aside>

                <main className="principal">
                    <div className="barra-topo">
                        <Logo compacto />
                        {!ecraGrande && <BotaoIdioma className="idioma-topo" />}
                        {!ecraGrande && <Utilizador utilizador={utilizador} aoSair={aoSair} compacto />}
                    </div>

                    <div className="pagina">
                        <header className="cabecalho">
                            <div className="cabecalho-navegacao">
                                <button type="button" className="btn btn-outline-secondary" onClick={irParaHoje} disabled={jaEstouEmHoje}>
                                    {t('hoje')}
                                </button>
                                <div className="setas">
                                    <button type="button" className="btn btn-outline-secondary botao-icone" aria-label={t('mesAnterior')} onClick={() => mudarMes(-1)}>
                                        <Icone nome="seta-esquerda" />
                                    </button>
                                    <button type="button" className="btn btn-outline-secondary botao-icone" aria-label={t('mesSeguinte')} onClick={() => mudarMes(1)}>
                                        <Icone nome="seta-direita" />
                                    </button>
                                </div>
                                <h1 className="titulo-mes">
                                    {nomeDoMes} {mes.getFullYear()}
                                </h1>
                            </div>

                            <div className="cabecalho-ferramentas">

                                <div className="filtro" role="group" aria-label={t('filtrarRede')}>
                                    {FILTROS.map((nome) => (
                                        <button
                                            key={nome}
                                            type="button"
                                            className={filtro === nome ? 'filtro-item selecionado' : 'filtro-item'}
                                            aria-pressed={filtro === nome}
                                            onClick={() => setFiltro(nome)}
                                        >
                                            {nome !== 'Todas' && <SeloRede rede={nome} tamanho="pequeno" />}
                                            {nome === 'Todas' ? t('todas') : nome}
                                        </button>
                                    ))}
                                </div>
                                <button type="button" className="btn btn-primary btn-nova" onClick={() => novaPublicacao(diaSelecionado)}>
                                    <Icone nome="mais" />
                                    {t('novaPublicacao')}
                                </button>
                            </div>
                        </header>

                        {modo && (
                            <div className="aviso-demo">
                                <Icone nome="brilho" tamanho={16} />
                                <div>
                                    {modo === 'demonstracao' && <p>{t('modoDemo')}</p>}
                                    {modo === 'swonkie' && (
                                        <p>{t('modoSwonkie')}</p>
                                    )}
                                    {modo === 'direto' && (
                                        <p>{t('modoDireto')}</p>
                                    )}
                                    {avisosDoModo.map((texto) => (
                                        <p key={texto}>{t('atencao', { texto: doServidor(texto) })}</p>
                                    ))}
                                </div>
                            </div>
                        )}


                        {modo === 'direto' && contas && (
                            <div className="contas">
                                {REDES.map((rede) => {
                                    const conta = contas[rede];
                                    let texto = t('faltamChaves');
                                    let classe = 'conta-estado';
                                    if (conta.configurada) texto = t('aindaNaoLigada');
                                    if (conta.ligada) {
                                        texto = t('ligada', { nome: conta.nome });
                                        classe += ' ligada';
                                    }
                                    if (conta.ligada && conta.precisaReligar) {
                                        texto = t('precisaReligar', { nome: conta.nome });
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
                                                    {conta.ligada ? t('religar', { rede }) : t('ligar', { rede })}
                                                </a>
                                            )}
                                            {conta.ligada && !conta.precisaReligar && (
                                                <button type="button" className="btn btn-outline-secondary" onClick={() => desligarConta(rede)}>
                                                    {t('desligar')}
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
                                    {t('fechar')}
                                </button>
                            </div>
                        )}

                        {erro && (
                            <div className="aviso-erro" role="alert">
                                <Icone nome="alerta" tamanho={18} />
                                <p>{doServidor(erro)}</p>
                                <button type="button" className="btn btn-outline-danger" onClick={() => window.location.reload()}>
                                    {t('tentarOutraVez')}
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

function App() {
    const { doServidor } = useIdioma();
    const [sessao, setSessao] = useState({ estado: 'a-verificar', utilizador: null, aviso: '', erro: '' });

    useEffect(() => {
        fetch('/api/conta')
            .then((resposta) => resposta.json())
            .then((dados) => setSessao({ estado: dados.utilizador ? 'dentro' : 'fora', utilizador: dados.utilizador ?? null, aviso: '', erro: '' }))
            .catch(() => setSessao({ estado: 'erro', utilizador: null, aviso: '', erro: SEM_SERVIDOR }));
    }, []);

    const entrou = (utilizador) => setSessao({ estado: 'dentro', utilizador, aviso: '', erro: '' });
    const saiu = async () => {
        await fetch('/api/conta/sair', { method: 'POST' }).catch(() => {});
        setSessao({ estado: 'fora', utilizador: null, aviso: '', erro: '' });
    };
    const perdeuASessao = useCallback(() => setSessao({ estado: 'fora', utilizador: null, aviso: 'sessaoTerminada', erro: '' }), []);

    if (sessao.estado === 'a-verificar') return <EcraDeEspera />;
    if (sessao.estado === 'erro') return <EcraDeEspera erro={doServidor(sessao.erro)} />;
    if (sessao.estado === 'fora') return <Entrar aviso={sessao.aviso} aoEntrar={entrou} />;
    return <Planeador key={sessao.utilizador.id} utilizador={sessao.utilizador} aoSair={saiu} aoPerderSessao={perdeuASessao} />;
}

export default App;
