# Briefing da Manhã Automático (6h no WhatsApp)

Automação gratuita em **Google Apps Script** que todo dia às **06:00** envia no seu **WhatsApp**:

1. **Prioridades do dia** (geradas com **Gemini 2.5 Flash** opcional ou automaticamente pela agenda + e-mails)
2. **Agenda de hoje** (Google Calendar)
3. **E-mails importantes não lidos das últimas 24h** (Gmail)
4. **Notícias mais importantes do dia anterior** nos temas **Tecnologia & IA**, **Brasil & Economia** e **Carreira Tech** (Google News RSS)

---

## Como ativar em 3 minutos (100% grátis)

### 1. Ativar o bot gratuito no WhatsApp (CallMeBot)
1. Salve o número **`+34 644 71 81 99`** (ou o número oficial atualizado em [callmebot.com/blog/free-api-whatsapp-messages](https://www.callmebot.com/blog/free-api-whatsapp-messages/)) nos contatos do seu celular.
2. Envie esta mensagem para ele no WhatsApp:
   ```text
   I allow callmebot to send me messages
   ```
3. Em poucos segundos ele vai responder com a sua **`apikey`**.

### 2. Colar o código no Google Apps Script
1. Acesse [script.google.com](https://script.google.com) e clique em **Novo projeto**.
2. Apague o código inicial e cole todo o conteúdo do arquivo [`Code.gs`](./Code.gs).
3. Salve (`Ctrl + S`).

### 3. Configurar, testar e agendar às 6h
1. Na função `configurarCredenciais()`, preencha:
   - `WHATSAPP_PHONE`: seu número com DDI + DDD (ex.: `5511999998888`)
   - `CALLMEBOT_APIKEY`: a chave que o CallMeBot respondeu
   - `GEMINI_API_KEY` *(opcional)*: chave gratuita do [Google AI Studio](https://aistudio.google.com/apikey) para a IA montar prioridades mais inteligentes
2. No seletor de funções do topo, escolha **`configurarCredenciais`** e clique em **Executar** (aceite as permissões do Google Calendar e Gmail).
3. Escolha **`testarAgora`** e clique em **Executar** — o briefing deve chegar no seu WhatsApp em segundos!
4. Escolha **`instalarGatilho6h`** e clique em **Executar** uma única vez. Pronto: a partir de amanhã às **06:00** chega automaticamente todo dia!
