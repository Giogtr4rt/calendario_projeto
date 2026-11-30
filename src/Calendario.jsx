// O calendário do mês.
//   No ecrã grande: uma grelha de 7 colunas (segunda a domingo) e 6 linhas. Cada publicação aparece
//   no dia certo, numa etiqueta com a rede, a hora, o texto e o estado.
//   No telemóvel: cada dia mostra só bolinhas (uma por publicação) e, por baixo da grelha, aparece
//   a lista do dia escolhido. Quem decide o que se vê em cada caso é só o CSS (App.css).

import { Icone, SeloRede, EstadoChip, ESTADOS } from './Pecas';

const DIAS_DA_SEMANA = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

// Devolve os 42 dias que a grelha mostra (6 semanas), a começar na segunda-feira.
function diasDaGrelha(mes) {
    const diaDaSemana = (mes.getDay() + 6) % 7; // 0 = segunda, 1 = terça ... 6 = domingo
    const dias = [];
    for (let i = 0; i < 42; i++) {
        // O JavaScript percebe dias "fora do mês" (0, -1, 32...) e acerta sozinho o mês.
        dias.push(new Date(mes.getFullYear(), mes.getMonth(), 1 - diaDaSemana + i));
    }
    return dias;
}

function mesmoDia(a, b) {
    return a.toDateString() === b.toDateString();
}

// A hora de uma publicação no relógio do computador, por exemplo "09:30"
function horaDe(publicacao) {
    return new Date(publicacao.dataHora).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
}

// "1 publicação" ou "3 publicações"
function textoPublicacoes(quantidade) {
    return quantidade === 1 ? '1 publicação' : `${quantidade} publicações`;
}

// O que o leitor de ecrã lê num dia, por exemplo "25 de novembro, 2 publicações"
function descricaoDoDia(dia, quantidade) {
    const data = dia.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' });
    return quantidade === 0 ? data : `${data}, ${textoPublicacoes(quantidade)}`;
}

function Calendario({ mes, publicacoes, diaSelecionado, aoClicarNoDia, aoClicarNaPublicacao }) {
    const hoje = new Date();
    const inicioDeHoje = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

    // As publicações de um dia, por ordem de hora
    function doDia(dia) {
        return publicacoes
            .filter((p) => mesmoDia(new Date(p.dataHora), dia))
            .sort((a, b) => new Date(a.dataHora) - new Date(b.dataHora));
    }

    // A lista que aparece por baixo da grelha, no telemóvel
    const doDiaSelecionado = doDia(diaSelecionado);

    return (
        <>
            <div className="calendario">
                <div className="calendario-semanas">
                    {DIAS_DA_SEMANA.map((nome) => (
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
                                {/* O número é um botão para também se poder escolher o dia com o teclado.
                                    O clique "sobe" até à caixa do dia, que é quem trata dele. */}
                                <button
                                    type="button"
                                    className="dia-numero"
                                    aria-label={descricaoDoDia(dia, publicacoesDoDia.length)}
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
                                            title={p.legenda}
                                            aria-label={`${p.rede}, ${horaDe(p)}, ${p.legenda}, ${ESTADOS[p.estado].texto}`}
                                            onClick={(e) => {
                                                e.stopPropagation(); // para este clique não contar como clique no dia
                                                aoClicarNaPublicacao(p);
                                            }}
                                        >
                                            <SeloRede rede={p.rede} tamanho="pequeno" />
                                            <span className="chip-hora">{horaDe(p)}</span>
                                            <span className="chip-texto">{p.legenda}</span>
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
                        {diaSelecionado.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' })}
                    </h2>
                    <span className="lista-do-dia-contagem">{textoPublicacoes(doDiaSelecionado.length)}</span>
                </div>

                {doDiaSelecionado.length === 0 && <p className="lista-vazia">Sem publicações neste dia.</p>}

                {doDiaSelecionado.map((p) => (
                    <button key={p.id} type="button" className="linha" onClick={() => aoClicarNaPublicacao(p)}>
                        <SeloRede rede={p.rede} tamanho="grande" />
                        <span className="linha-corpo">
                            <span className="linha-titulo">{p.legenda}</span>
                            <span className="linha-meta">
                                {p.rede} · {horaDe(p)} <EstadoChip estado={p.estado} />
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
