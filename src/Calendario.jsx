import { useIdioma } from './idioma';
import { Icone, SeloRede, EstadoChip, ESTADOS } from './Pecas';

function diasDaSemana(locale) {
    return [0, 1, 2, 3, 4, 5, 6].map((i) => new Date(2021, 0, 4 + i).toLocaleDateString(locale, { weekday: 'short' }));
}

function diasDaGrelha(mes) {
    const diaDaSemana = (mes.getDay() + 6) % 7;
    const dias = [];
    for (let i = 0; i < 42; i++) {
        dias.push(new Date(mes.getFullYear(), mes.getMonth(), 1 - diaDaSemana + i));
    }
    return dias;
}

function mesmoDia(a, b) {
    return a.toDateString() === b.toDateString();
}

function horaDe(publicacao, locale) {
    return new Date(publicacao.dataHora).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
}

function descricaoDoDia(dia, quantidade, locale, textoPublicacoes) {
    const data = dia.toLocaleDateString(locale, { day: 'numeric', month: 'long' });
    return quantidade === 0 ? data : `${data}, ${textoPublicacoes(quantidade)}`;
}

function Calendario({ mes, publicacoes, diaSelecionado, aoClicarNoDia, aoClicarNaPublicacao }) {
    const { t, locale } = useIdioma();
    const textoPublicacoes = (n) => (n === 1 ? t('umaPublicacao') : t('variasPublicacoes', { n }));
    const hoje = new Date();
    const inicioDeHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

    function doDia(dia) {
        return publicacoes
            .filter((p) => mesmoDia(new Date(p.dataHora), dia))
            .sort((a, b) => new Date(a.dataHora) - new Date(b.dataHora));
    }

    const doDiaSelecionado = doDia(diaSelecionado);

    return (
        <>
            <div className="calendario">
                <div className="calendario-semanas">
                    {diasDaSemana(locale).map((nome) => (
                        <span key={nome}>{nome}</span>
                    ))}
                </div>

                <div className="calendario-dias">
                    {diasDaGrelha(mes).map((dia) => {
                        const publicacoesDoDia = doDia(dia);

                        let classe = 'dia';
                        if (dia.getMonth() !== mes.getMonth()) classe += ' fora';
                        if (mesmoDia(dia, hoje)) classe += ' hoje';
                        if (mesmoDia(dia, diaSelecionado)) classe += ' selecionado';
                        if (dia < inicioDeHoje) classe += ' passado';

                        return (
                            <div key={dia.toISOString()} className={classe} onClick={() => aoClicarNoDia(dia)}>

                                <button
                                    type="button"
                                    className="dia-numero"
                                    aria-label={descricaoDoDia(dia, publicacoesDoDia.length, locale, textoPublicacoes)}
                                    aria-current={mesmoDia(dia, hoje) ? 'date' : undefined}
                                >
                                    {dia.getDate()}
                                </button>

                                <div className="dia-etiquetas">
                                    {publicacoesDoDia.map((p) => (
                                        <button
                                            key={p.id}
                                            type="button"
                                            className={`chip estado-${p.estado}`}
                                            title={(p.titulo || p.legenda)}
                                            aria-label={`${p.rede}, ${horaDe(p, locale)}, ${(p.titulo || p.legenda)}, ${t(p.estado)}`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                aoClicarNaPublicacao(p);
                                            }}
                                        >
                                            <SeloRede rede={p.rede} tamanho="pequeno" />
                                            <span className="chip-hora">{horaDe(p, locale)}</span>
                                            <span className="chip-texto">{(p.titulo || p.legenda)}</span>
                                            <span className="chip-estado">
                                                <Icone nome={ESTADOS[p.estado].icone} tamanho={12} espessura={2.5} />
                                            </span>
                                        </button>
                                    ))}
                                </div>

                                <div className="dia-bolinhas" aria-hidden="true">
                                    {publicacoesDoDia.map((p) => (
                                        <span key={p.id} className={`bolinha estado-${p.estado}`}></span>
                                    ))}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <section className="lista-do-dia">
                <div className="lista-do-dia-cabecalho">
                    <h2 className="lista-do-dia-titulo">
                        {diaSelecionado.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })}
                    </h2>
                    <span className="lista-do-dia-contagem">{textoPublicacoes(doDiaSelecionado.length)}</span>
                </div>

                {doDiaSelecionado.length === 0 && <p className="lista-vazia">{t('semPublicacoes')}</p>}

                {doDiaSelecionado.map((p) => (
                    <button key={p.id} type="button" className="linha" onClick={() => aoClicarNaPublicacao(p)}>
                        <SeloRede rede={p.rede} tamanho="grande" />
                        <span className="linha-corpo">
                            <span className="linha-titulo">{(p.titulo || p.legenda)}</span>
                            <span className="linha-meta">
                                {p.rede} · {horaDe(p, locale)} <EstadoChip estado={p.estado} />
                            </span>
                        </span>
                        <Icone nome="seta-direita" tamanho={18} />
                    </button>
                ))}
            </section>
        </>
    );
}

export default Calendario;
