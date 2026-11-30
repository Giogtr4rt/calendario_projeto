// O formulário (numa janela do Bootstrap) para criar, editar ou ver uma publicação.
//   publicacao = null  -> criar uma publicação nova (dataInicial = o dia escolhido no calendário)
//   publicacao = {...} -> editar (ou só ver, se já estiver publicada ou a ser publicada)
//   modo               -> 'demonstracao', 'swonkie' ou 'direto' (nos dois últimos, as publicações têm de ter imagem)

import { useEffect, useState } from 'react';
import { Icone, SeloRede, FUSO } from './Pecas';

const MAX_LEGENDA = 2200; // limite do Instagram e do TikTok
const REDES = ['Instagram', 'TikTok'];
const TIPOS_DE_FICHEIRO = 'image/jpeg,image/png,image/webp,video/mp4';

const dois = (numero) => String(numero).padStart(2, '0'); // 5 -> "05"

// A caixa colorida no topo do formulário que explica o estado da publicação (publicada, a publicar ou com erro).
// As cores vêm da classe "estado-..." (App.css).
function AvisoEstado({ estado, icone, titulo, children }) {
    return (
        <div className={`aviso-estado estado-${estado}`}>
            <span className="aviso-estado-icone">
                <Icone nome={icone} tamanho={18} espessura={2.25} />
            </span>
            <div>
                <p className="aviso-estado-titulo">{titulo}</p>
                <p className="aviso-estado-texto">{children}</p>
            </div>
        </div>
    );
}

// Transforma uma data nos textos que os campos "date" e "time" precisam: "2026-11-27" e "09:00".
function paraCampos(data) {
    return {
        data: `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`,
        hora: `${dois(data.getHours())}:${dois(data.getMinutes())}`,
    };
}

// A próxima hora certa (15:20 -> 16:00). Uma publicação com erro já passou da hora, por isso sugerimos esta para tentar outra vez.
function proximaHora() {
    const data = new Date(Date.now() + 60 * 60 * 1000);
    data.setMinutes(0, 0, 0);
    return data;
}

function Formulario({ publicacao, dataInicial, modo, aoGuardar, aoEliminar, aoEnviarImagem, aoFechar }) {
    const imagemObrigatoria = modo === 'swonkie' || modo === 'direto';
    // Uma publicação já publicada, ou que está a ser enviada neste momento, só se pode ver.
    const somenteLeitura = publicacao?.estado === 'publicada' || publicacao?.estado === 'a-publicar';
    const comErro = publicacao?.estado === 'erro';
    let dataDoFormulario = dataInicial; // publicação nova: o dia escolhido no calendário
    if (publicacao) dataDoFormulario = comErro ? proximaHora() : new Date(publicacao.dataHora);
    const campos = paraCampos(dataDoFormulario);
    const hojeTexto = paraCampos(new Date()).data; // o campo da data não deixa escolher dias que já passaram

    // Um único estado com todos os campos do formulário (como no Formulario e nas Tarefas do REACTAPP1)
    const [formData, setFormData] = useState({
        rede: publicacao ? publicacao.rede : 'Instagram',
        legenda: publicacao ? publicacao.legenda : '',
        imagem: publicacao ? publicacao.imagem : null,
        tipoMidia: publicacao?.tipoMidia || 'imagem',
        promoveMarca: Boolean(publicacao?.promoveMarca),
        parceriaPaga: Boolean(publicacao?.parceriaPaga),
        data: campos.data,
        hora: campos.hora, // numa publicação nova, o App já escolheu a hora inicial (dataInicial)
    });
    const [erro, setErro] = useState('');
    const [aGuardar, setAGuardar] = useState(false); // evita carregar duas vezes em "Agendar"
    const [aEnviarImagem, setAEnviarImagem] = useState(false); // só se pode guardar quando a imagem já chegou

    // A tecla Esc fecha a janela, esteja o cursor onde estiver.
    // O "return" desliga o ouvinte quando a janela fecha (senão ficava a ouvir para sempre).
    useEffect(() => {
        function teclaCarregada(e) {
            if (e.key === 'Escape') aoFechar();
        }
        document.addEventListener('keydown', teclaCarregada);
        return () => document.removeEventListener('keydown', teclaCarregada);
    }, [aoFechar]);

    // Esta função é chamada quando o formulário é submetido
    async function handleSubmit(e) {
        e.preventDefault(); // impede o recarregamento da página
        setErro('');
        setAGuardar(true);
        try {
            // Junta a data e a hora (hora do teu computador) e converte para o formato ISO que o servidor guarda.
            const dataHora = new Date(`${formData.data}T${formData.hora}`).toISOString();
            await aoGuardar({
                rede: formData.rede,
                legenda: formData.legenda,
                imagem: formData.imagem,
                tipoMidia: formData.tipoMidia,
                promoveMarca: formData.promoveMarca,
                parceriaPaga: formData.parceriaPaga,
                dataHora,
            });
        } catch (error) {
            setErro(error.message);
            setAGuardar(false);
        }
    }

    // Quando se escolhe uma imagem, envia-a logo para o servidor e guarda o endereço que ele devolve.
    async function escolherImagem(e) {
        const ficheiro = e.target.files[0];
        e.target.value = ''; // permite escolher o mesmo ficheiro outra vez
        if (!ficheiro) return;
        setErro('');
        setAEnviarImagem(true);
        try {
            const enviado = await aoEnviarImagem(ficheiro, formData.rede);
            // Versão com função: a pessoa pode ter escrito a legenda enquanto a imagem seguia.
            setFormData((antigo) => ({ ...antigo, imagem: enviado.url, tipoMidia: enviado.tipoMidia }));
        } catch (error) {
            setErro(error.message);
        }
        setAEnviarImagem(false);
    }

    async function eliminar() {
        if (!window.confirm('Eliminar esta publicação?')) return;
        try {
            await aoEliminar();
        } catch (error) {
            setErro(error.message);
        }
    }

    let titulo = 'Nova publicação';
    if (publicacao) titulo = somenteLeitura ? 'Publicação' : 'Editar publicação';

    return (
        // O fundo escuro e a janela são classes do Bootstrap (modal, modal-dialog, modal-content...).
        <div className="modal d-block fundo-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-formulario">
            <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
                <form className="modal-content" onSubmit={handleSubmit}>
                    <div className="modal-header">
                        <h2 className="modal-title" id="titulo-formulario">
                            {titulo}
                        </h2>
                        <button type="button" className="btn btn-outline-secondary botao-icone ms-auto" aria-label="Fechar" onClick={aoFechar}>
                            <Icone nome="fechar" />
                        </button>
                    </div>

                    <div className="modal-body">
                        {publicacao?.estado === 'simulada' && (
                            <AvisoEstado estado="simulada" icone="relogio" titulo="Simulada">
                                Esta publicação não foi enviada para a rede social. Liga a conta e usa o modo direto para publicar de verdade.
                            </AvisoEstado>
                        )}
                        {publicacao?.estado === 'publicada' && (
                            <AvisoEstado estado="publicada" icone="visto" titulo="Publicada">
                                Esta publicação já foi publicada e já não pode ser alterada.
                                {publicacao.link?.startsWith('https://') && (
                                    <>
                                        {' '}
                                        <a href={publicacao.link} target="_blank" rel="noreferrer">
                                            Ver na rede social
                                        </a>
                                    </>
                                )}
                            </AvisoEstado>
                        )}
                        {publicacao?.estado === 'a-publicar' && (
                            <AvisoEstado estado="a-publicar" icone="relogio" titulo="A publicar">
                                Esta publicação está a ser enviada neste momento. Fecha esta janela e espera uns segundos.
                            </AvisoEstado>
                        )}
                        {publicacao?.estado === 'erro' && (
                            <AvisoEstado estado="erro" icone="alerta" titulo="Não foi publicada">
                                {publicacao.erroMensagem} Para tentar outra vez, confirma a data e a hora (já sugeri a próxima hora certa) e carrega em «Agendar outra vez».
                            </AvisoEstado>
                        )}

                        {erro && (
                            <div className="aviso-erro" role="alert">
                                <Icone nome="alerta" tamanho={18} />
                                <p>{erro}</p>
                            </div>
                        )}

                        {/* O fieldset desativa todos os campos de uma vez quando a publicação já não se pode alterar */}
                        <fieldset className="campos" disabled={somenteLeitura}>
                            {/* 1. Rede social: dois cartões com um botão de escolha (radio) em cada um */}
                            <div>
                                <div className="form-label" id="rotulo-rede">
                                    Rede social
                                </div>
                                <div className="redes-opcoes" role="radiogroup" aria-labelledby="rotulo-rede">
                                    {REDES.map((rede) => (
                                        <label key={rede} className={formData.rede === rede ? 'rede-opcao selecionada' : 'rede-opcao'}>
                                            <input
                                                type="radio"
                                                name="rede"
                                                value={rede}
                                                checked={formData.rede === rede}
                                                onChange={(e) => setFormData({ ...formData, rede: e.target.value })}
                                            />
                                            <SeloRede rede={rede} tamanho="grande" />
                                            <span className="rede-opcao-nome">{rede}</span>
                                            <span className="rede-opcao-radio"></span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* 2. Legenda, com o contador de caracteres dentro da caixa */}
                            <div>
                                <label className="form-label" htmlFor="legenda">
                                    Legenda
                                </label>
                                <div className="campo-texto">
                                    <textarea
                                        id="legenda"
                                        className="form-control"
                                        maxLength={MAX_LEGENDA}
                                        value={formData.legenda}
                                        onChange={(e) => setFormData({ ...formData, legenda: e.target.value })}
                                        required
                                        autoFocus={!somenteLeitura}
                                    ></textarea>
                                    <span className={formData.legenda.length === MAX_LEGENDA ? 'contador cheio' : 'contador'}>
                                        {formData.legenda.length} / {MAX_LEGENDA}
                                    </span>
                                </div>
                            </div>

                            {/* 3. Ficheiro. Numa publicação que já não se pode alterar só aparece se existir. */}
                            {(!somenteLeitura || formData.imagem) && (
                                <div>
                                    <div className="form-label">
                                        Imagem ou vídeo {!somenteLeitura && <span className="rotulo-opcional">{imagemObrigatoria ? '(obrigatório)' : '(opcional)'}</span>}
                                    </div>

                                    {formData.imagem ? (
                                        <div className="cartao-imagem">
                                            {formData.tipoMidia === 'video' ? (
                                                <video className="cartao-imagem-miniatura" src={formData.imagem} aria-label="Pré-visualização do vídeo" muted playsInline />
                                            ) : (
                                                <img className="cartao-imagem-miniatura" src={formData.imagem} alt="Pré-visualização" />
                                            )}
                                            <div className="cartao-imagem-info">
                                                <div className="cartao-imagem-nome">{formData.tipoMidia === 'video' ? 'Vídeo MP4 anexado' : 'Imagem anexada'}</div>
                                                {!somenteLeitura && (
                                                    <div className="cartao-imagem-meta">
                                                        {aEnviarImagem ? 'A enviar…' : 'Podes substituir ou remover o ficheiro.'}
                                                    </div>
                                                )}
                                            </div>
                                            {!somenteLeitura && (
                                                <div className="cartao-imagem-acoes">
                                                    {/* Um "label" com aspeto de botão: clicar nele abre a escolha de ficheiro */}
                                                    <label className="btn btn-outline-secondary">
                                                        Substituir
                                                        <input type="file" className="visually-hidden" accept={TIPOS_DE_FICHEIRO} onChange={escolherImagem} />
                                                    </label>
                                                    <button
                                                        type="button"
                                                        className="btn btn-outline-secondary botao-icone"
                                                        aria-label="Remover imagem"
                                                        onClick={() => setFormData({ ...formData, imagem: null, tipoMidia: 'imagem' })}
                                                    >
                                                        <Icone nome="lixo" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <label className="zona-imagem">
                                            <input type="file" className="visually-hidden" accept={TIPOS_DE_FICHEIRO} onChange={escolherImagem} />
                                            <span className="zona-imagem-icone">
                                                <Icone nome="carregar" tamanho={22} />
                                            </span>
                                            <span className="zona-imagem-titulo">{aEnviarImagem ? 'A enviar…' : 'Escolhe uma imagem ou vídeo'}</span>
                                            <span className="zona-imagem-dica">
                                                {modo === 'direto' ? 'JPG, PNG, WebP ou MP4 até 100 MB. As imagens são convertidas para JPEG.' : 'JPG, PNG, WebP ou vídeo MP4 até 100 MB'}
                                            </span>
                                            <span className="btn btn-outline-secondary">Escolher ficheiro</span>
                                        </label>
                                    )}
                                </div>
                            )}

                            {formData.rede === 'TikTok' && formData.tipoMidia === 'video' && (
                                <div className="divulgacao-tiktok">
                                    <div className="form-label">Divulgação no TikTok</div>
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={formData.promoveMarca}
                                            onChange={(e) => setFormData({ ...formData, promoveMarca: e.target.checked })}
                                        />
                                        Este vídeo promove a minha própria marca
                                    </label>
                                    <label>
                                        <input
                                            type="checkbox"
                                            checked={formData.parceriaPaga}
                                            onChange={(e) => setFormData({ ...formData, parceriaPaga: e.target.checked })}
                                        />
                                        Este vídeo é uma parceria paga
                                    </label>
                                </div>
                            )}

                            {/* 4. Data e hora */}
                            <div>
                                <div className="row g-3">
                                    <div className="col-6">
                                        <label className="form-label" htmlFor="data">
                                            Data
                                        </label>
                                        <input
                                            id="data"
                                            type="date"
                                            className="form-control"
                                            min={hojeTexto}
                                            value={formData.data}
                                            onChange={(e) => setFormData({ ...formData, data: e.target.value })}
                                            required
                                        />
                                    </div>
                                    <div className="col-6">
                                        <label className="form-label" htmlFor="hora">
                                            Hora
                                        </label>
                                        <input
                                            id="hora"
                                            type="time"
                                            className="form-control"
                                            value={formData.hora}
                                            onChange={(e) => setFormData({ ...formData, hora: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>
                                <p className="dica-fuso">
                                    <Icone nome="relogio" tamanho={14} />
                                    Hora do teu computador ({FUSO})
                                </p>
                            </div>
                        </fieldset>
                    </div>

                    <div className="modal-footer">
                        {publicacao && !somenteLeitura && (
                            <button type="button" className="btn btn-outline-danger me-auto" onClick={eliminar}>
                                <Icone nome="lixo" tamanho={16} />
                                Eliminar
                            </button>
                        )}
                        <button type="button" className="btn btn-outline-secondary" onClick={aoFechar} autoFocus={somenteLeitura}>
                            {somenteLeitura ? 'Fechar' : 'Cancelar'}
                        </button>
                        {!somenteLeitura && (
                            <button className="btn btn-primary" disabled={aGuardar || aEnviarImagem}>
                                {comErro ? 'Agendar outra vez' : publicacao ? 'Guardar alterações' : 'Agendar publicação'}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}

export default Formulario;
