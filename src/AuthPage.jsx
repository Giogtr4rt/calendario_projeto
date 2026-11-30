import { useEffect, useState } from 'react';
import { Logo } from './Pecas';

function AuthPage({ googleAtivo, registoAtivo, verificacaoEmailObrigatoria, configuracaoCarregada, erroInicial = '', tokenRegisto, aoEntrar, aoRegistar, aoConcluirRegisto }) {
    const [email, setEmail] = useState('');
    const [palavraPasse, setPalavraPasse] = useState('');
    const [confirmarPasse, setConfirmarPasse] = useState('');
    const [erro, setErro] = useState(erroInicial);
    const [sucesso, setSucesso] = useState('');
    const [aSubmeter, setASubmeter] = useState(false);
    const [etapa, setEtapa] = useState(() => (tokenRegisto ? 'concluir' : 'entrar'));

    useEffect(() => setErro(erroInicial), [erroInicial]);

    async function submeter(evento) {
        evento.preventDefault();
        setErro('');
        setSucesso('');
        setASubmeter(true);
        try {
            if (etapa === 'registar') {
                if (!verificacaoEmailObrigatoria && palavraPasse !== confirmarPasse) {
                    throw new Error('As palavras-passe não coincidem.');
                }
                const resposta = await aoRegistar(verificacaoEmailObrigatoria ? { email } : { email, palavraPasse });
                if (!resposta.autenticado) {
                    setEtapa('aguardar');
                    setSucesso(resposta.mensagem);
                }
            } else if (etapa === 'aguardar') {
                const resposta = await aoRegistar({ email });
                setSucesso(resposta.mensagem);
            } else if (etapa === 'concluir') {
                if (palavraPasse !== confirmarPasse) throw new Error('As palavras-passe não coincidem.');
                await aoConcluirRegisto({ token: tokenRegisto, palavraPasse });
            } else {
                await aoEntrar({ email, palavraPasse });
            }
        } catch (falha) {
            setErro(falha.message);
        } finally {
            setASubmeter(false);
        }
    }

    function mudarEtapa(novaEtapa) {
        setEtapa(novaEtapa);
        setErro('');
        setSucesso('');
        setPalavraPasse('');
        setConfirmarPasse('');
    }

    return (
        <main className="pagina-autenticacao">
            <section className="painel-autenticacao">
                <a className="marca-autenticacao" href="/" aria-label="Social Planner">
                    <Logo />
                </a>

                <div className="formulario-autenticacao">
                    <span className="sobrelinha-autenticacao">A tua área de trabalho</span>
                    <h1>{etapa === 'entrar' ? 'Bom ver-te por aqui.' : etapa === 'registar' ? 'Cria a tua conta.' : etapa === 'aguardar' ? 'Confirma o teu email.' : 'Define uma palavra-passe.'}</h1>
                    <p className="subtitulo-autenticacao">
                        {etapa === 'entrar' && 'Entra para planeares e acompanhares as tuas publicações.'}
                        {etapa === 'registar' && verificacaoEmailObrigatoria && 'Começa com o teu email. Enviaremos um link para confirmares que é teu.'}
                        {etapa === 'registar' && !verificacaoEmailObrigatoria && 'Usa o teu email e cria uma palavra-passe para esta conta. Não uses a palavra-passe do Gmail.'}
                        {etapa === 'aguardar' && `Segue as instruções enviadas para ${email}. O link expira dentro de uma hora.`}
                        {etapa === 'concluir' && 'Escolhe uma palavra-passe com pelo menos 16 caracteres para proteger a tua conta.'}
                    </p>

                    {erro && <div className="erro-autenticacao" role="alert">{erro}</div>}
                    {sucesso && <div className="mensagem-autenticacao" role="status">{sucesso}</div>}
                    {configuracaoCarregada && !registoAtivo && etapa !== 'entrar' && etapa !== 'concluir' && (
                        <div className="erro-autenticacao" role="status">
                            {verificacaoEmailObrigatoria
                                ? 'O registo está temporariamente indisponível. O servidor precisa de SMTP configurado e, em produção, de APP_URL com HTTPS.'
                                : 'O registo está temporariamente indisponível. Em produção, o servidor precisa de APP_URL com HTTPS.'}
                        </div>
                    )}

                    {etapa !== 'aguardar' && (
                        <form onSubmit={submeter}>
                            {etapa !== 'concluir' && (
                                <>
                                    <label htmlFor="email-acesso">Email</label>
                                    <input
                                        id="email-acesso"
                                        type="email"
                                        autoComplete="email"
                                        value={email}
                                        onChange={(evento) => setEmail(evento.target.value)}
                                        placeholder="nome@exemplo.com"
                                        required
                                        autoFocus
                                    />
                                </>
                            )}

                            {(etapa === 'entrar' || etapa === 'concluir' || (etapa === 'registar' && !verificacaoEmailObrigatoria)) && (
                                <>
                                    <div className="rotulo-palavra-passe">
                                        <label htmlFor="palavra-passe-acesso">Palavra-passe</label>
                                    </div>
                                    <input
                                        id="palavra-passe-acesso"
                                        type="password"
                                        autoComplete={etapa === 'entrar' ? 'current-password' : 'new-password'}
                                        value={palavraPasse}
                                        onChange={(evento) => setPalavraPasse(evento.target.value)}
                                        placeholder={etapa === 'entrar' ? 'A tua palavra-passe' : 'Mínimo 16 caracteres'}
                                        minLength={etapa === 'concluir' || (etapa === 'registar' && !verificacaoEmailObrigatoria) ? 16 : undefined}
                                        required
                                    />
                                </>
                            )}

                            {(etapa === 'concluir' || (etapa === 'registar' && !verificacaoEmailObrigatoria)) && (
                                <>
                                    <div className="rotulo-palavra-passe">
                                        <label htmlFor="confirmar-palavra-passe">Confirma a palavra-passe</label>
                                    </div>
                                    <input
                                        id="confirmar-palavra-passe"
                                        type="password"
                                        autoComplete="new-password"
                                        value={confirmarPasse}
                                        onChange={(evento) => setConfirmarPasse(evento.target.value)}
                                        placeholder="Repete a palavra-passe"
                                        minLength={16}
                                        required
                                    />
                                </>
                            )}

                            <button
                                className="botao-entrar"
                                type="submit"
                                disabled={aSubmeter || ((etapa === 'registar' || etapa === 'aguardar') && !registoAtivo)}
                            >
                                {aSubmeter ? 'A processar…' : etapa === 'entrar' ? 'Entrar' : etapa === 'registar' ? verificacaoEmailObrigatoria ? 'Enviar confirmação' : 'Criar conta' : 'Ativar conta'}
                            </button>
                        </form>
                    )}

                    {etapa === 'aguardar' && (
                        <button className="botao-entrar" type="button" onClick={submeter} disabled={aSubmeter || !registoAtivo}>
                            {aSubmeter ? 'A enviar…' : 'Reenviar email'}
                        </button>
                    )}

                    {googleAtivo && (etapa === 'entrar' || etapa === 'registar') && (
                        <>
                            <div className="separador-autenticacao"><span>ou</span></div>
                            <a className="botao-google" href="/api/auth/google/start">
                                <span className="google-letra" aria-hidden="true">G</span>
                                Continuar com Google
                            </a>
                        </>
                    )}

                    {etapa === 'entrar' && (
                        <p className="nota-autenticacao">
                            Ainda não tens conta?{' '}
                            <button type="button" className="ligacao-autenticacao" onClick={() => mudarEtapa('registar')}>Criar conta</button>
                        </p>
                    )}
                    {etapa !== 'entrar' && etapa !== 'concluir' && (
                        <p className="nota-autenticacao">
                            Já tens conta?{' '}
                            <button type="button" className="ligacao-autenticacao" onClick={() => mudarEtapa('entrar')}>Iniciar sessão</button>
                        </p>
                    )}
                    {etapa === 'aguardar' && (
                        <p className="nota-autenticacao">
                            Email incorreto?{' '}
                            <button type="button" className="ligacao-autenticacao" onClick={() => mudarEtapa('registar')}>Alterar endereço</button>
                        </p>
                    )}
                    {etapa === 'concluir' && (
                        <p className="nota-autenticacao">
                            <button type="button" className="ligacao-autenticacao" onClick={() => mudarEtapa('entrar')}>Voltar ao início de sessão</button>
                        </p>
                    )}

                    <p className="nota-autenticacao">Acesso privado ao teu planeador. Não partilhes os teus dados de acesso.</p>
                </div>

                    <footer className="rodape-autenticacao">Social Planner · Planeia com intenção.</footer>
            </section>

            <aside className="apresentacao-autenticacao">
                <div className="apresentacao-orbita orbita-uma" />
                <div className="apresentacao-orbita orbita-duas" />
                <div className="apresentacao-conteudo">
                    <div className="etiqueta-apresentacao"><span /> O teu espaço, ao teu ritmo</div>
                    <h2>As boas ideias merecem um plano.</h2>
                    <p>Organiza o conteúdo, prepara as publicações e deixa o calendário tratar do resto.</p>

                    <div className="cartao-apresentacao">
                        <div className="cartao-apresentacao-topo">
                            <div>
                                <span className="cartao-apresentacao-label">VISÃO GERAL</span>
                                <strong>Esta semana</strong>
                            </div>
                            <span className="cartao-apresentacao-ponto">● Em dia</span>
                        </div>
                        <div className="cartao-apresentacao-dias" aria-hidden="true">
                            {[
                                ['SEG', '14', ''],
                                ['TER', '15', 'rosa'],
                                ['QUA', '16', 'azul'],
                                ['QUI', '17', ''],
                                ['SEX', '18', 'rosa'],
                            ].map(([dia, numero, classe]) => (
                                <div className="mini-dia" key={dia}>
                                    <span>{dia}</span>
                                    <b>{numero}</b>
                                    <i className={classe} />
                                </div>
                            ))}
                        </div>
                        <div className="cartao-apresentacao-publicacao">
                            <div className="miniatura-publicacao"><span>✦</span></div>
                            <div>
                                <b>Uma ideia de cada vez</b>
                                <span>Instagram · Publicação agendada</span>
                            </div>
                            <span className="check-apresentacao">✓</span>
                        </div>
                    </div>

                    <div className="pontos-apresentacao">
                        <span>Planeia</span><i />
                        <span>Prepara</span><i />
                        <span>Publica</span>
                    </div>
                </div>
            </aside>
        </main>
    );
}

export default AuthPage;
