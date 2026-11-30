import { Logo } from './Pecas';
import './LegalPage.css';

function Termos() {
    return (
        <>
            <p>
                O Social Planner é um calendário que te permite organizar e agendar publicações para as contas de
                Instagram e YouTube que ligares à aplicação.
            </p>

            <section>
                <h2>Conteúdo e responsabilidade</h2>
                <p>
                    És responsável pelos textos, imagens e vídeos que carregas ou agendas, incluindo por teres os
                    direitos e autorizações necessários e por respeitares as regras das plataformas.
                </p>
            </section>

            <section>
                <h2>Contas ligadas</h2>
                <p>
                    Podes desligar uma conta do Instagram ou do YouTube a qualquer momento na aplicação. Depois de a
                    desligares, o Social Planner deixa de poder publicar através dessa conta.
                </p>
            </section>
        </>
    );
}

function Privacidade() {
    return (
        <>
            <p>
                O Social Planner guarda apenas os dados necessários para manter a tua conta e permitir agendar e
                publicar conteúdos.
            </p>

            <section>
                <h2>Dados guardados</h2>
                <ul>
                    <li>O teu email e dados de autenticação necessários para proteger a conta.</li>
                    <li>O identificador da conta social ligada e os respetivos tokens de acesso, guardados de forma cifrada.</li>
                    <li>As publicações agendadas, incluindo texto, rede, data, estado e ficheiros associados.</li>
                </ul>
            </section>

            <section>
                <h2>Utilização dos dados</h2>
                <p>
                    Não vendemos os teus dados nem os partilhamos para fins comerciais. Para publicar algo que
                    agendaste, enviamos à plataforma social que ligaste (Instagram ou YouTube) apenas os dados
                    necessários para essa publicação.
                </p>
            </section>

            <section>
                <h2>Eliminação dos dados</h2>
                <p>
                    Para pedir a eliminação dos teus dados, envia um email para{' '}
                    <a href="mailto:[O_MEU_EMAIL]">[O_MEU_EMAIL]</a>.
                </p>
            </section>
        </>
    );
}

export default function LegalPage({ caminho }) {
    const termos = caminho === '/termos';
    const titulo = termos ? 'Termos de Serviço' : 'Política de Privacidade';

    return (
        <main className="pagina-legal">
            <header className="cabecalho-legal">
                <a className="marca-legal" href="/" aria-label="Social Planner — página inicial">
                    <Logo />
                </a>
            </header>

            <article className="cartao-legal">
                <span className="sobrelinha-legal">Social Planner</span>
                <h1>{titulo}</h1>
                {termos ? <Termos /> : <Privacidade />}

                <nav className="navegacao-legal" aria-label="Navegação legal">
                    <a href="/">Voltar à página inicial</a>
                    <a href={termos ? '/privacidade' : '/termos'}>
                        {termos ? 'Política de Privacidade' : 'Termos de Serviço'}
                    </a>
                </nav>
            </article>
        </main>
    );
}
