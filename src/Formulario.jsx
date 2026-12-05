import { useEffect, useState } from 'react';
import { useIdioma } from './idioma';
import { Icone, SeloRede, FUSO } from './Pecas';

const MAX_LEGENDA = { Instagram: 2200, YouTube: 5000 };
const MAX_TITULO = 100;
const REDES = ['Instagram', 'YouTube'];
const TIPOS_DE_IMAGEM = 'image/jpeg,image/png,image/webp';
const TIPOS_DE_VIDEO = 'video/mp4,video/quicktime,video/webm';
const eVideo = (url) => /\.(mp4|mov|webm)$/.test(url || '');

const dois = (numero) => String(numero).padStart(2, '0');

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

function paraCampos(data) {
    return {
        data: `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`,
        hora: `${dois(data.getHours())}:${dois(data.getMinutes())}`,
    };
}

function proximaHora() {
    const data = new Date(Date.now() + 60 * 60 * 1000);
    data.setMinutes(0, 0, 0);
    return data;
}

function Formulario({ publicacao, dataInicial, modo, aoGuardar, aoEliminar, aoEnviarImagem, aoFechar }) {
    const { t, doServidor } = useIdioma();
    const imagemObrigatoria = modo === 'swonkie' || modo === 'direto';
    const somenteLeitura = publicacao?.estado === 'publicada' || publicacao?.estado === 'a-publicar';
    const comErro = publicacao?.estado === 'erro';
    let dataDoFormulario = dataInicial;
    if (publicacao) dataDoFormulario = comErro ? proximaHora() : new Date(publicacao.dataHora);
    const campos = paraCampos(dataDoFormulario);
    const hojeTexto = paraCampos(new Date()).data;

    const [formData, setFormData] = useState({
        rede: publicacao ? publicacao.rede : 'Instagram',
        titulo: publicacao?.titulo || '',
        legenda: publicacao ? publicacao.legenda : '',
        imagem: publicacao ? publicacao.imagem : null,
        data: campos.data,
        hora: campos.hora,
    });
    const [erro, setErro] = useState('');
    const eYoutube = formData.rede === 'YouTube';
    const maxLegenda = MAX_LEGENDA[formData.rede];
    const ficheiroNome = eYoutube ? t('video') : t('imagem');
    const [aGuardar, setAGuardar] = useState(false);
    const [aEnviarImagem, setAEnviarImagem] = useState(false);

    useEffect(() => {
        function teclaCarregada(e) {
            if (e.key === 'Escape') aoFechar();
        }
        document.addEventListener('keydown', teclaCarregada);
        return () => document.removeEventListener('keydown', teclaCarregada);
    }, [aoFechar]);

    async function handleSubmit(e) {
        e.preventDefault();
        setErro('');
        setAGuardar(true);
        try {
            const dataHora = new Date(`${formData.data}T${formData.hora}`).toISOString();
            await aoGuardar({ rede: formData.rede, titulo: eYoutube ? formData.titulo : undefined, legenda: formData.legenda, imagem: formData.imagem, dataHora });
        } catch (error) {
            setErro(doServidor(error.message));
            setAGuardar(false);
        }
    }

    async function escolherImagem(e) {
        const ficheiro = e.target.files[0];
        e.target.value = '';
        if (!ficheiro) return;
        setErro('');
        setAEnviarImagem(true);
        try {
            const url = await aoEnviarImagem(ficheiro, formData.rede);
            setFormData((antigo) => ({ ...antigo, imagem: url }));
        } catch (error) {
            setErro(doServidor(error.message));
        }
        setAEnviarImagem(false);
    }

    async function eliminar() {
        if (!window.confirm(t('eliminarPergunta'))) return;
        try {
            await aoEliminar();
        } catch (error) {
            setErro(doServidor(error.message));
        }
    }

    let titulo = t('novaPublicacao');
    if (publicacao) titulo = somenteLeitura ? t('publicacao') : t('editarPublicacao');

    return (
        <div className="modal d-block fundo-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-formulario">
            <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable">
                <form className="modal-content" onSubmit={handleSubmit}>
                    <div className="modal-header">
                        <h2 className="modal-title" id="titulo-formulario">
                            {titulo}
                        </h2>
                        <button type="button" className="btn btn-outline-secondary botao-icone ms-auto" aria-label={t('fechar')} onClick={aoFechar}>
                            <Icone nome="fechar" />
                        </button>
                    </div>

                    <div className="modal-body">
                        {publicacao?.estado === 'publicada' && (
                            <AvisoEstado estado="publicada" icone="visto" titulo={t('publicada')}>
                                {t('jaPublicada')}
                                {publicacao.link?.startsWith('https://') && (
                                    <>
                                        {' '}
                                        <a href={publicacao.link} target="_blank" rel="noreferrer">
                                            {t('verNaRede')}
                                        </a>
                                    </>
                                )}
                            </AvisoEstado>
                        )}
                        {publicacao?.estado === 'a-publicar' && (
                            <AvisoEstado estado="a-publicar" icone="relogio" titulo={t('a-publicar')}>
                                {t('aPublicarTexto')}
                            </AvisoEstado>
                        )}
                        {publicacao?.estado === 'erro' && (
                            <AvisoEstado estado="erro" icone="alerta" titulo={t('naoFoiPublicada')}>
                                {doServidor(publicacao.erroMensagem)} {t('paraTentar')}
                            </AvisoEstado>
                        )}

                        {erro && (
                            <div className="aviso-erro" role="alert">
                                <Icone nome="alerta" tamanho={18} />
                                <p>{erro}</p>
                            </div>
                        )}

                        <fieldset className="campos" disabled={somenteLeitura}>

                            <div>
                                <div className="form-label" id="rotulo-rede">
                                    {t('redeSocial')}
                                </div>
                                <div className="redes-opcoes" role="radiogroup" aria-labelledby="rotulo-rede">
                                    {REDES.map((rede) => (
                                        <label key={rede} className={formData.rede === rede ? 'rede-opcao selecionada' : 'rede-opcao'}>
                                            <input
                                                type="radio"
                                                name="rede"
                                                value={rede}
                                                checked={formData.rede === rede}
                                                onChange={(e) => {
                                                    const rede = e.target.value;
                                                    const serve = !formData.imagem || eVideo(formData.imagem) === (rede === 'YouTube');
                                                    setFormData({ ...formData, rede, imagem: serve ? formData.imagem : null });
                                                }}
                                            />
                                            <SeloRede rede={rede} tamanho="grande" />
                                            <span className="rede-opcao-nome">{rede}</span>
                                            <span className="rede-opcao-radio"></span>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {eYoutube && (
                                <div>
                                    <label className="form-label" htmlFor="titulo">
                                        {t('tituloCampo')}
                                    </label>
                                    <input
                                        id="titulo"
                                        className="form-control"
                                        maxLength={MAX_TITULO}
                                        value={formData.titulo}
                                        onChange={(e) => setFormData({ ...formData, titulo: e.target.value })}
                                        required
                                        autoFocus={!somenteLeitura}
                                    />
                                </div>
                            )}

                            <div>
                                <label className="form-label" htmlFor="legenda">
                                    {eYoutube ? t('descricao') : t('legenda')}
                                </label>
                                <div className="campo-texto">
                                    <textarea
                                        id="legenda"
                                        className="form-control"
                                        maxLength={maxLegenda}
                                        value={formData.legenda}
                                        onChange={(e) => setFormData({ ...formData, legenda: e.target.value })}
                                        required
                                        autoFocus={!somenteLeitura && !eYoutube}
                                    ></textarea>
                                    <span className={formData.legenda.length === maxLegenda ? 'contador cheio' : 'contador'}>
                                        {formData.legenda.length} / {maxLegenda}
                                    </span>
                                </div>
                            </div>

                            {(!somenteLeitura || formData.imagem) && (
                                <div>
                                    <div className="form-label">
                                        {ficheiroNome} {!somenteLeitura && <span className="rotulo-opcional">{imagemObrigatoria ? t('obrigatoria') : t('opcional')}</span>}
                                    </div>

                                    {formData.imagem ? (
                                        <div className="cartao-imagem">
                                            {eVideo(formData.imagem) ? (
                                                <video className="cartao-imagem-miniatura" src={formData.imagem} muted preload="metadata" />
                                            ) : (
                                                <img className="cartao-imagem-miniatura" src={formData.imagem} alt={t('preVisualizacao')} />
                                            )}
                                            <div className="cartao-imagem-info">
                                                <div className="cartao-imagem-nome">{t('anexado', { ficheiro: ficheiroNome })}</div>
                                                {!somenteLeitura && (
                                                    <div className="cartao-imagem-meta">
                                                        {aEnviarImagem ? t('aEnviar') : t('podesSubstituir')}
                                                    </div>
                                                )}
                                            </div>
                                            {!somenteLeitura && (
                                                <div className="cartao-imagem-acoes">

                                                    <label className="btn btn-outline-secondary">
                                                        {t('substituir')}
                                                        <input type="file" className="visually-hidden" accept={eYoutube ? TIPOS_DE_VIDEO : TIPOS_DE_IMAGEM} onChange={escolherImagem} />
                                                    </label>
                                                    <button
                                                        type="button"
                                                        className="btn btn-outline-secondary botao-icone"
                                                        aria-label={t('remover', { ficheiro: ficheiroNome.toLowerCase() })}
                                                        onClick={() => setFormData({ ...formData, imagem: null })}
                                                    >
                                                        <Icone nome="lixo" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <label className="zona-imagem">
                                            <input type="file" className="visually-hidden" accept={eYoutube ? TIPOS_DE_VIDEO : TIPOS_DE_IMAGEM} onChange={escolherImagem} />
                                            <span className="zona-imagem-icone">
                                                <Icone nome="carregar" tamanho={22} />
                                            </span>
                                            <span className="zona-imagem-titulo">{aEnviarImagem ? t('aEnviar') : eYoutube ? t('escolheVideo') : t('escolheImagem')}</span>
                                            <span className="zona-imagem-dica">
                                                {eYoutube ? t('dicaVideo') : modo === 'direto' ? t('dicaImagemDireto') : t('dicaImagem')}
                                            </span>
                                            <span className="btn btn-outline-secondary">{t('escolherFicheiro')}</span>
                                        </label>
                                    )}
                                </div>
                            )}

                            <div>
                                <div className="row g-3">
                                    <div className="col-6">
                                        <label className="form-label" htmlFor="data">
                                            {t('data')}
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
                                            {t('hora')}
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
                                    {t('horaComputador', { fuso: FUSO })}
                                </p>
                            </div>
                        </fieldset>
                    </div>

                    <div className="modal-footer">
                        {publicacao && !somenteLeitura && (
                            <button type="button" className="btn btn-outline-danger me-auto" onClick={eliminar}>
                                <Icone nome="lixo" tamanho={16} />
                                {t('eliminar')}
                            </button>
                        )}
                        <button type="button" className="btn btn-outline-secondary" onClick={aoFechar} autoFocus={somenteLeitura}>
                            {somenteLeitura ? t('fechar') : t('cancelar')}
                        </button>
                        {!somenteLeitura && (
                            <button className="btn btn-primary" disabled={aGuardar || aEnviarImagem}>
                                {comErro ? t('agendarOutraVez') : publicacao ? t('guardarAlteracoes') : t('agendarPublicacao')}
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
}

export default Formulario;
