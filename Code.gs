/**
 * Briefing da Manhã Automático às 6h no Gmail
 * (Google Calendar + Gmail + Notícias de ontem + Prioridades do dia + Gemini IA opcional)
 *
 * Como ativar (2 passos — zero configuração externa!):
 * 1. Selecione `testarAgora` no menu superior e clique em Executar (aceite as permissões do Google).
 *    O briefing já vai chegar na sua caixa de entrada em segundos!
 * 2. Selecione `instalarGatilho6h` e clique em Executar uma única vez.
 *    Pronto: todo dia às 06:00 chega automaticamente no seu Gmail!
 */

const CONFIG = {
  TIMEZONE: 'America/Sao_Paulo',
  MAX_EMAILS: 6,
  MAX_NOTICIAS_POR_TEMA: 3,
  // Deixe vazio '' para enviar para a própria conta do Google que está rodando o script
  EMAIL_DESTINO: '',
  TEMAS_NOTICIAS: [
    {
      nome: 'Tecnologia & IA',
      query: 'inteligencia artificial OR tecnologia',
    },
    {
      nome: 'Brasil & Economia',
      query: 'economia brasil OR mercado financeiro',
    },
    {
      nome: 'Carreira Tech',
      query: 'mercado de trabalho tecnologia OR vagas desenvolvedor',
    },
  ],
};

/**
 * PASSO 1: Execute para testar imediatamente e receber o briefing no seu Gmail.
 */
function testarAgora() {
  enviarBriefingDaManha();
}

/**
 * PASSO 2: Execute UMA vez para agendar o envio automático todo dia às 6h.
 */
function instalarGatilho6h() {
  ScriptApp.getProjectTriggers().forEach((trigger) => {
    if (trigger.getHandlerFunction() === 'enviarBriefingDaManha') {
      ScriptApp.deleteTrigger(trigger);
    }
  });

  ScriptApp.newTrigger('enviarBriefingDaManha')
    .timeBased()
    .everyDays(1)
    .atHour(6)
    .nearMinute(0)
    .inTimezone(CONFIG.TIMEZONE)
    .create();

  Logger.log('Gatilho instalado! O briefing será enviado todo dia às 06:00 no seu Gmail.');
}

/**
 * OPCIONAL: Salve uma chave gratuita do Google Gemini (https://aistudio.google.com/apikey)
 * para gerar prioridades ainda mais inteligentes com IA.
 */
function configurarGeminiKey() {
  const apiKey = 'COLE_SUA_GEMINI_API_KEY_AQUI';
  if (!apiKey || apiKey === 'COLE_SUA_GEMINI_API_KEY_AQUI') {
    throw new Error('Substitua COLE_SUA_GEMINI_API_KEY_AQUI pela sua chave do Google AI Studio.');
  }
  PropertiesService.getScriptProperties().setProperty('GEMINI_API_KEY', apiKey.trim());
  Logger.log('GEMINI_API_KEY salva com sucesso!');
}

/**
 * Função principal executada automaticamente todo dia às 6h.
 */
function enviarBriefingDaManha() {
  const agora = new Date();
  const dataFormatada = Utilities.formatDate(agora, CONFIG.TIMEZONE, 'dd/MM/yyyy');
  const diaSemana = formatarDiaSemana_(agora);

  const eventos = buscarAgendaDeHoje_(agora);
  const emails = buscarEmailsImportantes_();
  const noticias = buscarNoticiasDiaAnterior_();

  const geminiKey = (PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || '').trim();
  const prioridades = geminiKey
    ? gerarPrioridadesComGemini_(geminiKey, eventos, emails, noticias)
    : gerarPrioridadesLocais_(eventos, emails);

  const destino = (CONFIG.EMAIL_DESTINO || Session.getActiveUser().getEmail()).trim();
  if (!destino) {
    throw new Error('Não foi possível identificar seu e-mail. Preencha CONFIG.EMAIL_DESTINO.');
  }

  const assunto = `☀️ Briefing da Manhã — ${diaSemana}, ${dataFormatada}`;
  const htmlBody = montarHtmlEmail_({
    diaSemana,
    dataFormatada,
    eventos,
    emails,
    noticias,
    prioridades,
    usouIA: Boolean(geminiKey),
  });
  const plainBody = montarTextoSimples_({
    diaSemana,
    dataFormatada,
    eventos,
    emails,
    noticias,
    prioridades,
  });

  GmailApp.sendEmail(destino, assunto, plainBody, {
    htmlBody,
    name: 'Briefing da Manhã',
  });

  Logger.log(`Briefing enviado com sucesso para ${destino}!`);
}

function buscarAgendaDeHoje_(hoje) {
  const cal = CalendarApp.getDefaultCalendar();
  return cal.getEventsForDay(hoje).map((ev) => {
    const horario = ev.isAllDayEvent()
      ? 'Dia inteiro'
      : `${Utilities.formatDate(ev.getStartTime(), CONFIG.TIMEZONE, 'HH:mm')} – ${Utilities.formatDate(ev.getEndTime(), CONFIG.TIMEZONE, 'HH:mm')}`;
    return {
      horario,
      titulo: ev.getTitle() || '(Sem título)',
      local: ev.getLocation() || '',
    };
  });
}

function buscarEmailsImportantes_() {
  const query = 'is:unread (is:important OR is:starred) newer_than:1d -category:promotions -category:social';
  const threads = GmailApp.search(query, 0, CONFIG.MAX_EMAILS);

  return threads.map((thread) => {
    const msg = thread.getMessages()[thread.getMessageCount() - 1];
    const remetente = msg.getFrom().replace(/<.*?>/g, '').replace(/"/g, '').trim();
    return {
      remetente: remetente.slice(0, 40),
      assunto: (msg.getSubject() || '(Sem assunto)').slice(0, 95),
      trecho: (msg.getPlainBody() || '').replace(/\s+/g, ' ').trim().slice(0, 110),
      link: thread.getPermalink(),
    };
  });
}

function buscarNoticiasDiaAnterior_() {
  return CONFIG.TEMAS_NOTICIAS.map((tema) => {
    const q = encodeURIComponent(`${tema.query} when:1d`);
    const url = `https://news.google.com/rss/search?q=${q}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;

    try {
      const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (resp.getResponseCode() !== 200) return { tema: tema.nome, itens: [] };

      const xml = XmlService.parse(resp.getContentText());
      const channel = xml.getRootElement().getChild('channel');
      const items = channel ? channel.getChildren('item') : [];

      const itens = items.slice(0, CONFIG.MAX_NOTICIAS_POR_TEMA).map((item) => ({
        titulo: (item.getChildText('title') || '').trim(),
        link: (item.getChildText('link') || '').trim(),
      }));

      return { tema: tema.nome, itens };
    } catch (e) {
      Logger.log(`Erro ao buscar notícias de ${tema.nome}: ${e}`);
      return { tema: tema.nome, itens: [] };
    }
  });
}

function gerarPrioridadesComGemini_(apiKey, eventos, emails, noticias) {
  const prompt = [
    'Você é um assistente pessoal direto e objetivo.',
    'Com base na agenda de hoje, nos e-mails importantes recebidos e nas notícias abaixo, devolva exatamente 3 prioridades curtas e acionáveis para o meu dia, separadas por quebra de linha (sem numeração nem introdução).',
    '',
    `Agenda hoje: ${JSON.stringify(eventos)}`,
    `E-mails importantes: ${JSON.stringify(emails.map((e) => ({ remetente: e.remetente, assunto: e.assunto })))}`,
    `Notícias: ${JSON.stringify(noticias.map((n) => ({ tema: n.tema, titulos: n.itens.map((i) => i.titulo) })))}`,
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const resp = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 240 },
      }),
    });

    if (resp.getResponseCode() !== 200) throw new Error(`HTTP ${resp.getResponseCode()}`);
    const data = JSON.parse(resp.getContentText());
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const linhas = text
      .split('\n')
      .map((l) => l.replace(/^[\d\-•*.\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 3);

    if (linhas.length > 0) return linhas;
  } catch (e) {
    Logger.log(`Fallback para prioridades locais (Gemini erro: ${e})`);
  }

  return gerarPrioridadesLocais_(eventos, emails);
}

function gerarPrioridadesLocais_(eventos, emails) {
  const lista = [];
  if (eventos.length > 0) {
    lista.push(`Preparar-se para: ${eventos[0].titulo} (${eventos[0].horario})`);
  }
  if (emails.length > 0) {
    lista.push(`Responder e-mail de ${emails[0].remetente}: "${emails[0].assunto}"`);
  }
  if (eventos.length > 1) {
    lista.push(`Organizar o dia em torno dos ${eventos.length} compromissos agendados`);
  }
  const padrao = [
    'Avançar na tarefa principal do Meu Kanban (coluna Doing)',
    'Completar o check diário no Meus Hábitos',
    'Reservar 1h de foco profundo sem notificações',
  ];
  while (lista.length < 3) {
    lista.push(padrao[lista.length]);
  }
  return lista.slice(0, 3);
}

function montarHtmlEmail_({ diaSemana, dataFormatada, eventos, emails, noticias, prioridades, usouIA }) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const prioridadesHtml = prioridades
    .map(
      (p, i) => `
      <tr>
        <td style="padding:8px 0;vertical-align:top;width:26px;font-weight:700;color:#0F766E;">${i + 1}.</td>
        <td style="padding:8px 0;color:#1C1917;font-size:14px;line-height:1.45;">${esc(p)}</td>
      </tr>`,
    )
    .join('');

  const agendaHtml =
    eventos.length === 0
      ? '<p style="margin:0;color:#78716C;font-size:14px;">Nenhum compromisso agendado para hoje.</p>'
      : `<table width="100%" cellpadding="0" cellspacing="0">${eventos
          .map(
            (ev) => `
          <tr>
            <td style="padding:7px 10px 7px 0;white-space:nowrap;font-family:monospace;font-size:13px;color:#0F766E;font-weight:600;vertical-align:top;">${esc(ev.horario)}</td>
            <td style="padding:7px 0;font-size:14px;color:#1C1917;">
              <strong>${esc(ev.titulo)}</strong>
              ${ev.local ? `<div style="font-size:12px;color:#78716C;margin-top:2px;">${esc(ev.local)}</div>` : ''}
            </td>
          </tr>`,
          )
          .join('')}</table>`;

  const emailsHtml =
    emails.length === 0
      ? '<p style="margin:0;color:#78716C;font-size:14px;">Caixa limpa! Nenhum e-mail importante não lido nas últimas 24h.</p>'
      : emails
          .map(
            (m) => `
          <div style="padding:10px 0;border-bottom:1px solid #EFECE6;">
            <a href="${esc(m.link)}" style="color:#1C1917;text-decoration:none;font-weight:700;font-size:14px;">${esc(m.assunto)}</a>
            <div style="font-size:12px;color:#0F766E;margin-top:2px;">${esc(m.remetente)}</div>
            ${m.trecho ? `<div style="font-size:12.5px;color:#78716C;margin-top:3px;">${esc(m.trecho)}...</div>` : ''}
          </div>`,
          )
          .join('');

  const noticiasHtml = noticias
    .filter((n) => n.itens.length > 0)
    .map(
      (n) => `
      <div style="margin-bottom:14px;">
        <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#0F766E;margin-bottom:6px;">${esc(n.tema)}</div>
        ${n.itens
          .map(
            (item) => `
          <div style="margin-bottom:6px;font-size:13.5px;line-height:1.4;">
            • <a href="${esc(item.link)}" style="color:#1C1917;text-decoration:none;">${esc(item.titulo)}</a>
          </div>`,
          )
          .join('')}
      </div>`,
    )
    .join('');

  return `
  <div style="background:#FAF9F6;padding:24px 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
    <div style="max-width:600px;margin:0 auto;background:#FFFFFF;border:1px solid #E7E5E4;border-radius:16px;overflow:hidden;">
      <div style="background:#1C1917;color:#FAF9F6;padding:22px 24px;">
        <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#A8A29E;">Briefing da Manhã</div>
        <h1 style="margin:4px 0 0;font-size:21px;font-weight:700;">Bom dia! ${esc(diaSemana)}, ${esc(dataFormatada)}</h1>
      </div>

      <div style="padding:22px 24px;">
        <div style="background:#F0FDFA;border:1px solid #CCFBF1;border-radius:12px;padding:16px 18px;margin-bottom:20px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#0F766E;margin-bottom:6px;">
            🎯 Prioridades do Dia ${usouIA ? '· Gemini IA' : ''}
          </div>
          <table width="100%" cellpadding="0" cellspacing="0">${prioridadesHtml}</table>
        </div>

        <div style="margin-bottom:22px;">
          <h2 style="margin:0 0 10px;font-size:15px;color:#1C1917;border-bottom:1px solid #EFECE6;padding-bottom:6px;">📅 Agenda de Hoje</h2>
          ${agendaHtml}
        </div>

        <div style="margin-bottom:22px;">
          <h2 style="margin:0 0 8px;font-size:15px;color:#1C1917;border-bottom:1px solid #EFECE6;padding-bottom:6px;">📧 E-mails Importantes (24h)</h2>
          ${emailsHtml}
        </div>

        <div>
          <h2 style="margin:0 0 12px;font-size:15px;color:#1C1917;border-bottom:1px solid #EFECE6;padding-bottom:6px;">📰 Notícias de Ontem</h2>
          ${noticiasHtml || '<p style="margin:0;color:#78716C;font-size:14px;">Sem manchetes carregadas hoje.</p>'}
        </div>
      </div>
    </div>
  </div>`;
}

function montarTextoSimples_({ diaSemana, dataFormatada, eventos, emails, noticias, prioridades }) {
  const linhas = [
    `Bom dia! Briefing — ${diaSemana}, ${dataFormatada}`,
    '',
    'PRIORIDADES DO DIA:',
    ...prioridades.map((p, i) => `${i + 1}. ${p}`),
    '',
    'AGENDA DE HOJE:',
    ...(eventos.length ? eventos.map((e) => `- ${e.horario} | ${e.titulo}`) : ['- Sem compromissos']),
    '',
    'E-MAILS IMPORTANTES (24h):',
    ...(emails.length ? emails.map((m) => `- ${m.remetente}: ${m.assunto}`) : ['- Nenhum e-mail importante não lido']),
    '',
    'NOTÍCIAS DE ONTEM:',
    ...noticias.flatMap((n) => [`[${n.tema}]`, ...n.itens.map((i) => `- ${i.titulo} (${i.link})`)]),
  ];
  return linhas.join('\n');
}

function formatarDiaSemana_(data) {
  const dias = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
  return dias[data.getDay()];
}
