import nodemailer from 'nodemailer';

export function emailConfigurado() {
    return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

export async function enviarVerificacao(email, token) {
    if (!emailConfigurado()) throw new Error('O registo ainda não está ativo: configura SMTP_HOST e MAIL_FROM no servidor.');

    const appUrl = new URL(process.env.APP_URL || 'http://localhost:5173');
    if (!['http:', 'https:'].includes(appUrl.protocol) || appUrl.username || appUrl.password) {
        throw new Error('APP_URL tem de ser um endereço HTTP ou HTTPS válido, sem credenciais.');
    }
    const appUrlLocal = ['localhost', '127.0.0.1', '[::1]'].includes(appUrl.hostname);
    if (appUrl.protocol !== 'https:' && !appUrlLocal) {
        throw new Error('APP_URL tem de usar HTTPS para enviar links de confirmação seguros.');
    }

    appUrl.search = '';
    appUrl.hash = '';
    const url = new URL('/', appUrl);
    url.searchParams.set('completeRegistration', token);
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: process.env.SMTP_SECURE === 'true' || port === 465,
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 20_000,
        ...(process.env.SMTP_USER && process.env.SMTP_PASSWORD
            ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } }
            : {}),
    });

    await transporter.sendMail({
        from: process.env.MAIL_FROM,
        to: email,
        subject: 'Confirma o teu email — Social Planner',
        text: `Confirma o teu endereço de email para ativar a conta: ${url}\n\nO link expira dentro de uma hora. Se não pediste esta conta, ignora esta mensagem.`,
        html: `<p>Confirma o teu endereço de email para ativar a conta:</p><p><a href="${url.toString().replaceAll('&', '&amp;').replaceAll('"', '&quot;')}">Confirmar email</a></p><p>O link expira dentro de uma hora. Se não pediste esta conta, ignora esta mensagem.</p>`,
    });
}
