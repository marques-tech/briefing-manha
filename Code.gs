/**
 * Briefing da Manhã Automático às 6h (WhatsApp + Google Calendar + Gmail + Notícias + Gemini IA)
 *
 * Como configurar (3 passos):
 * 1. Preencha suas credenciais em `configurarCredenciais()` e execute-a uma vez.
 * 2. Execute `testarAgora()` para aprovar as permissões e receber um briefing de teste no WhatsApp.
 * 3. Execute `instalarGatilho6h()` uma vez para agendar o envio automático todo dia às 6h.
 */

const CONFIG = {
  TIMEZONE: 'America/Sao_Paulo',
  MAX_EMAILS: 5,
  MAX_NOTICIAS_POR_TEMA: 2,
  ENVIAR_COPIA_EMAIL: false, // mude para true se quiser também receber uma cópia no Gmail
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
 * PASSO 1: Preencha seus dados abaixo e execute esta função UMA vez.
 * Depois, apague os valores do código se quiser (eles ficam salvos nas Propriedades do Script).
 */
function configurarCredenciais() {
  const props = PropertiesService.getScriptProperties();
  props.setProperties({
    // Seu número com DDI + DDD, só números (ex: 5511999998888)
    WHATSAPP_PHONE: '5511999998888',
    // Chave recebida do CallMeBot no WhatsApp
    CALLMEBOT_APIKEY: 'SUA_CHAVE_CALLMEBOT',
    // Opcional: chave gratuita do Google AI Studio (https://aistudio.google.com/apikey)
    // Se deixar vazio '', o script gera as prioridades automaticamente sem IA.
    GEMINI_API_KEY: '',
  });
  Logger.log('Credenciais salvas com sucesso nas Propriedades do Script!');
}

/**
 * PASSO 2: Execute para testar imediatamente o envio do briefing no seu WhatsApp.
 */
function testarAgora() {
  enviarBriefingDaManha();
}

/**
 * PASSO 3: Execute UMA vez para agendar o disparo diário às 6h da manhã.
 */
function instalarGatilho6h() {
  // Remove gatilhos antigos da mesma função para evitar duplicidade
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

  Logger.log('Gatilho criado! Seu briefing será enviado todo dia às 06:00.');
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

  const props = PropertiesService.getScriptProperties();
  const geminiKey = (props.getProperty('GEMINI_API_KEY') || '').trim();

  const prioridades = geminiKey
    ? gerarPrioridadesComGemini_(geminiKey, eventos, emails, noticias)
    : gerarPrioridadesLocais_(eventos, emails);

  const mensagem = montarMensagemWhatsApp_({
    diaSemana,
    dataFormatada,
    eventos,
    emails,
    noticias,
    prioridades,
    usouIA: Boolean(geminiKey),
  });

  enviarWhatsApp_(mensagem);

  if (CONFIG.ENVIAR_COPIA_EMAIL) {
    const meuEmail = Session.getActiveUser().getEmail();
    if (meuEmail) {
      GmailApp.sendEmail(meuEmail, `Briefing da Manhã — ${dataFormatada}`, mensagem);
    }
  }
}

/**
 * Busca compromissos de hoje no Google Calendar principal.
 */
function buscarAgendaDeHoje_(hoje) {
  const cal = CalendarApp.getDefaultCalendar();
  const eventos = cal.getEventsForDay(hoje);

  return eventos.map((ev) => {
    const inicio = ev.isAllDayEvent()
      ? 'Dia inteiro'
      : Utilities.formatDate(ev.getStartTime(), CONFIG.TIMEZONE, 'HH:mm');
    const fim = ev.isAllDayEvent()
      ? ''
      : Utilities.formatDate(ev.getEndTime(), CONFIG.TIMEZONE, 'HH:mm');

    return {
      horario: fim ? `${inicio}-${fim}` : inicio,
      titulo: ev.getTitle() || '(Sem título)',
      local: ev.getLocation() || '',
    };
  });
}

/**
 * Busca e-mails importantes ou com estrela das últimas 24 horas no Gmail.
 */
function buscarEmailsImportantes_() {
  const query = 'is:unread (is:important OR is:starred) newer_than:1d -category:promotions -category:social';
  const threads = GmailApp.search(query, 0, CONFIG.MAX_EMAILS);

  return threads.map((thread) => {
    const msg = thread.getMessages()[thread.getMessageCount() - 1];
    const remetenteLimpo = msg.getFrom().replace(/<.*?>/g, '').replace(/"/g, '').trim();
    return {
      remetente: remetenteLimpo.slice(0, 32),
      assunto: (msg.getSubject() || '(Sem assunto)').slice(0, 75),
      trecho: (msg.getPlainBody() || '').replace(/\s+/g, ' ').trim().slice(0, 90),
    };
  });
}

/**
 * Busca as principais notícias das últimas 24h via Google News RSS (PT-BR).
 */
function buscarNoticiasDiaAnterior_() {
  return CONFIG.TEMAS_NOTICIAS.map((tema) => {
    const q = encodeURIComponent(`${tema.query} when:1d`);
    const url = `https://news.google.com/rss/search?q=${q}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;

    try {
      const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
      if (resp.getResponseCode() !== 200) {
        return { tema: tema.nome, manchetes: [] };
      }

      const xml = XmlService.parse(resp.getContentText());
      const channel = xml.getRootElement().getChild('channel');
      const items = channel ? channel.getChildren('item') : [];

      const manchetes = items.slice(0, CONFIG.MAX_NOTICIAS_POR_TEMA).map((item) => {
        const rawTitle = item.getChildText('title') || '';
        // Remove o sufixo " - Nome do Portal" se ficar muito grande, mantendo fonte curta
        return rawTitle.trim().slice(0, 110);
      });

      return { tema: tema.nome, manchetes };
    } catch (e) {
      Logger.log(`Erro ao buscar notícias de ${tema.nome}: ${e}`);
      return { tema: tema.nome, manchetes: [] };
    }
  });
}

/**
 * Gera Top 3 prioridades do dia usando Gemini 2.5 Flash (opcional).
 */
function gerarPrioridadesComGemini_(apiKey, eventos, emails, noticias) {
  const prompt = [
    'Você é um assistente pessoal direto e objetivo.',
    'Com base na agenda de hoje, nos e-mails importantes recebidos e no contexto abaixo, liste EXATAMENTE 3 prioridades curtas e acionáveis para o meu dia (1 linha cada, sem introdução, começando com "1.", "2.", "3.").',
    '',
    `Agenda hoje: ${JSON.stringify(eventos)}`,
    `E-mails importantes: ${JSON.stringify(emails)}`,
    `Manchetes relevantes: ${JSON.stringify(noticias)}`,
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const response = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      muteHttpExceptions: true,
      payload: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 220 },
      }),
    });

    if (response.getResponseCode() !== 200) {
      throw new Error(`HTTP ${response.getResponseCode()}`);
    }

    const json = JSON.parse(response.getContentText());
    const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text && text.trim()) {
      return text.trim();
    }
  } catch (e) {
    Logger.log(`Fallback para prioridades locais (Gemini erro: ${e})`);
  }

  return gerarPrioridadesLocais_(eventos, emails);
}

/**
 * Gera prioridades automaticamente sem depender de API externa.
 */
function gerarPrioridadesLocais_(eventos, emails) {
  const lista = [];

  if (eventos.length > 0) {
    lista.push(`1. Preparar-se para: ${eventos[0].titulo} (${eventos[0].horario})`);
  }
  if (emails.length > 0) {
    lista.push(`2. Responder e-mail de ${emails[0].remetente}: "${emails[0].assunto}"`);
  }
  if (eventos.length > 1) {
    lista.push(`${lista.length + 1}. Revisar demais compromissos (${eventos.length} no total hoje)`);
  }
  while (lista.length < 3) {
    const padrao = [
      'Avançar na tarefa principal do Meu Kanban (coluna Doing)',
      'Completar o check diário no Meus Hábitos',
      'Reservar 1h de foco profundo sem interrupções',
    ];
    lista.push(`${lista.length + 1}. ${padrao[lista.length]}`);
  }

  return lista.slice(0, 3).join('\n');
}

/**
 * Formata a mensagem final para leitura rápida no WhatsApp.
 */
function montarMensagemWhatsApp_({ diaSemana, dataFormatada, eventos, emails, noticias, prioridades, usouIA }) {
  const partes = [];

  partes.push(`☀️ *Bom dia! Briefing — ${diaSemana}, ${dataFormatada}*`);

  // 1. Prioridades
  partes.push(`\n🎯 *PRIORIDADES DO DIA*${usouIA ? ' (IA)' : ''}\n${prioridades}`);

  // 2. Agenda
  if (eventos.length === 0) {
    partes.push('\n📅 *AGENDA DE HOJE*\n• Nenhum compromisso agendado.');
  } else {
    const linhasAgenda = eventos.map((e) => `• ${e.horario} — ${e.titulo}`).join('\n');
    partes.push(`\n📅 *AGENDA DE HOJE*\n${linhasAgenda}`);
  }

  // 3. E-mails importantes
  if (emails.length === 0) {
    partes.push('\n📧 *E-MAILS IMPORTANTES (24h)*\n• Caixa limpa! Nenhum e-mail urgente não lido.');
  } else {
    const linhasEmails = emails
      .map((m) => `• *${m.remetente}:* ${m.assunto}`)
      .join('\n');
    partes.push(`\n📧 *E-MAILS IMPORTANTES (24h)*\n${linhasEmails}`);
  }

  // 4. Notícias
  const blocosNoticias = noticias
    .filter((n) => n.manchetes.length > 0)
    .map((n) => `_${n.tema}_\n${n.manchetes.map((h) => `• ${h}`).join('\n')}`)
    .join('\n\n');

  if (blocosNoticias) {
    partes.push(`\n📰 *NOTÍCIAS DE ONTEM*\n${blocosNoticias}`);
  }

  return partes.join('\n');
}

/**
 * Envia a mensagem para o WhatsApp via CallMeBot, dividindo automaticamente se for longa.
 */
function enviarWhatsApp_(textoCompleto) {
  const props = PropertiesService.getScriptProperties();
  const phone = (props.getProperty('WHATSAPP_PHONE') || '').trim();
  const apikey = (props.getProperty('CALLMEBOT_APIKEY') || '').trim();

  if (!phone || !apikey || apikey === 'SUA_CHAVE_CALLMEBOT') {
    throw new Error('Configure WHATSAPP_PHONE e CALLMEBOT_APIKEY na função configurarCredenciais() primeiro.');
  }

  const blocos = dividirMensagem_(textoCompleto, 1300);

  blocos.forEach((bloco, index) => {
    const url =
      `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}` +
      `&text=${encodeURIComponent(bloco)}` +
      `&apikey=${encodeURIComponent(apikey)}`;

    const resp = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    Logger.log(`Parte ${index + 1}/${blocos.length} enviada — HTTP ${resp.getResponseCode()}`);

    if (index < blocos.length - 1) {
      Utilities.sleep(1500); // pequena pausa para manter a ordem das mensagens
    }
  });
}

function dividirMensagem_(texto, limite) {
  if (texto.length <= limite) return [texto];
  const paragrafos = texto.split('\n\n');
  const blocos = [];
  let atual = '';

  for (const p of paragrafos) {
    if ((atual + '\n\n' + p).length > limite && atual.length > 0) {
      blocos.push(atual.trim());
      atual = p;
    } else {
      atual = atual ? `${atual}\n\n${p}` : p;
    }
  }
  if (atual.trim()) blocos.push(atual.trim());
  return blocos;
}

function formatarDiaSemana_(data) {
  const dias = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
  return dias[data.getDay()];
}
