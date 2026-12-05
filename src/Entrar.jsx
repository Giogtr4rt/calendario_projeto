import { useState } from 'react';
import { Logo } from './Pecas';
import { useIdioma, BotaoIdioma } from './idioma';

export function EcraDeEspera({ erro }) {
    const { t } = useIdioma();
    return (
        <main className="estado-autenticacao">
            {erro ? (
                <div className="erro-autenticacao" role="alert">
                    {erro}{' '}
                    <button type="button" className="ligacao-autenticacao" onClick={() => window.location.reload()}>
                        {t('tentarOutraVez')}
                    </button>
                </div>
            ) : (
                <>
                    <span className="carregamento-autenticacao" />
                    {t('carregar')}
                </>
            )}
        </main>
    );
}

function Entrar({ aviso, aoEntrar }) {
    const { t, doServidor, locale } = useIdioma();
    const [etapa, setEtapa] = useState('entrar');
    const [nome, setNome] = useState('');
    const [email, setEmail] = useState('');
    const [palavraPasse, setPalavraPasse] = useState('');
    const [repetir, setRepetir] = useState('');
    const [erro, setErro] = useState('');
    const [aEnviar, setAEnviar] = useState(false);

    function mudarEtapa(nova) {
        setEtapa(nova);
        setErro('');
        setPalavraPasse('');
        setRepetir('');
    }

    function conferir() {
        const emailCerto = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
        if (etapa === 'entrar') {
            if (!emailCerto) return t('errEmail');
            if (palavraPasse === '') return t('errPalavra');
            return '';
        }
        if (nome.trim().length < 2 || nome.trim().length > 60) return t('errNome');
        if (!emailCerto) return t('errEmailValido');
        if (palavraPasse.length < 8 || palavraPasse.length > 200) return t('errTamanhoPalavra');
        if (repetir !== palavraPasse) return t('errIguais');
        return '';
    }

    async function submeter(evento) {
        evento.preventDefault();
        if (aEnviar) return;

        const problema = conferir();
        if (problema) {
            setErro(problema);
            return;
        }

        setErro('');
        setAEnviar(true);
        let url = '/api/conta/entrar';
        let corpo = { email: email.trim(), palavraPasse };
        if (etapa === 'registar') {
            url = '/api/conta/registar';
            corpo = { nome: nome.trim(), email: email.trim(), palavraPasse, repetirPalavraPasse: repetir };
        }

        try {
            const resposta = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
            const dados = await resposta.json().catch(() => ({}));
            if (!resposta.ok || !dados.utilizador) throw new Error(dados.erro || 'semServidor');
            aoEntrar(dados.utilizador);
        } catch (falha) {
            setErro(falha instanceof TypeError || falha.message === 'semServidor' ? t('semServidor') : doServidor(falha.message));
            setAEnviar(false);
        }
    }

    const registar = etapa === 'registar';

    return (
        <main className="pagina-autenticacao">
            <section className="painel-autenticacao">
                <div className="topo-autenticacao">
                    <a className="marca-autenticacao" href="/" aria-label="Social Planner">
                        <Logo />
                    </a>
                    <BotaoIdioma />
                </div>

                <div className="formulario-autenticacao">
                    <span className="sobrelinha-autenticacao">{t('areaTrabalho')}</span>
                    <h1>{registar ? t('criaConta') : t('bomVerTe')}</h1>
                    <p className="subtitulo-autenticacao">
                        {registar ? t('subRegistar') : t('subEntrar')}
                    </p>

                    {aviso && !erro && (
                        <div className="mensagem-autenticacao" role="status">
                            {t(aviso)}
                        </div>
                    )}
                    {erro && (
                        <div className="erro-autenticacao" role="alert">
                            {erro}
                        </div>
                    )}

                    <form onSubmit={submeter} noValidate>
                        {registar && (
                            <>
                                <label htmlFor="nome-acesso">{t('nome')}</label>
                                <input id="nome-acesso" type="text" autoComplete="name" maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} placeholder={t('oTeuNome')} autoFocus />
                            </>
                        )}

                        <div className={registar ? 'rotulo-palavra-passe' : undefined}>
                            <label htmlFor="email-acesso">{t('email')}</label>
                        </div>
                        <input
                            id="email-acesso"
                            type="email"
                            autoComplete="email"
                            maxLength={254}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder={t('emailExemplo')}
                            autoFocus={!registar}
                        />

                        <div className="rotulo-palavra-passe">
                            <label htmlFor="palavra-passe-acesso">{t('palavraPasse')}</label>
                        </div>
                        <input
                            id="palavra-passe-acesso"
                            type="password"
                            autoComplete={registar ? 'new-password' : 'current-password'}
                            maxLength={200}
                            value={palavraPasse}
                            onChange={(e) => setPalavraPasse(e.target.value)}
                            placeholder={registar ? t('minimo8') : t('aTuaPalavra')}
                        />

                        {registar && (
                            <>
                                <div className="rotulo-palavra-passe">
                                    <label htmlFor="confirmar-palavra-passe">{t('confirmaPalavra')}</label>
                                </div>
                                <input
                                    id="confirmar-palavra-passe"
                                    type="password"
                                    autoComplete="new-password"
                                    maxLength={200}
                                    value={repetir}
                                    onChange={(e) => setRepetir(e.target.value)}
                                    placeholder={t('repetePalavra')}
                                />
                            </>
                        )}

                        <button className="botao-entrar" type="submit" disabled={aEnviar}>
                            {aEnviar ? t('aProcessar') : registar ? t('criarConta') : t('entrar')}
                        </button>
                    </form>

                    {registar ? (
                        <p className="nota-autenticacao">
                            {t('jaTensConta')}{' '}
                            <button type="button" className="ligacao-autenticacao" onClick={() => mudarEtapa('entrar')}>
                                {t('iniciarSessao')}
                            </button>
                        </p>
                    ) : (
                        <p className="nota-autenticacao">
                            {t('aindaNaoTens')}{' '}
                            <button type="button" className="ligacao-autenticacao" onClick={() => mudarEtapa('registar')}>
                                {t('criarConta')}
                            </button>
                        </p>
                    )}

                    <p className="nota-autenticacao">{t('acessoPrivado')}</p>
                </div>

                <footer className="rodape-autenticacao">{t('rodape')}</footer>
            </section>

            <aside className="apresentacao-autenticacao">
                <div className="apresentacao-orbita orbita-uma" />
                <div className="apresentacao-orbita orbita-duas" />
                <div className="apresentacao-conteudo">
                    <div className="etiqueta-apresentacao">
                        <span /> {t('etiqueta')}
                    </div>
                    <h2>{t('titulo2')}</h2>
                    <p>{t('texto2')}</p>

                    <div className="cartao-apresentacao">
                        <div className="cartao-apresentacao-topo">
                            <div>
                                <span className="cartao-apresentacao-label">{t('visaoGeral')}</span>
                                <strong>{t('estaSemana')}</strong>
                            </div>
                            <span className="cartao-apresentacao-ponto">{t('emDia')}</span>
                        </div>
                        <div className="cartao-apresentacao-dias" aria-hidden="true">
                            {[
                                [0, '14', ''],
                                [1, '15', 'rosa'],
                                [2, '16', 'azul'],
                                [3, '17', ''],
                                [4, '18', 'rosa'],
                            ].map(([dia, numero, classe]) => (
                                <div className="mini-dia" key={dia}>
                                    <span>{new Date(2021, 0, 4 + dia).toLocaleDateString(locale, { weekday: 'short' }).replace('.', '').toUpperCase()}</span>
                                    <b>{numero}</b>
                                    <i className={classe} />
                                </div>
                            ))}
                        </div>
                        <div className="cartao-apresentacao-publicacao">
                            <div className="miniatura-publicacao">
                                <span>✦</span>
                            </div>
                            <div>
                                <b>{t('umaIdeia')}</b>
                                <span>{t('publicacaoAgendada')}</span>
                            </div>
                            <span className="check-apresentacao">✓</span>
                        </div>
                    </div>

                    <div className="pontos-apresentacao">
                        <span>{t('planeia')}</span>
                        <i />
                        <span>{t('prepara')}</span>
                        <i />
                        <span>{t('publica')}</span>
                    </div>
                </div>
            </aside>
        </main>
    );
}

export default Entrar;
