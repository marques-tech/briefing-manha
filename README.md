# Briefing da Manhã Automático (6h no Gmail)

Automação 100% gratuita em **Google Apps Script** (sem bots externos nem configuração de OAuth) que todo dia às **06:00** envia uma newsletter limpa no seu **Gmail** com:

1. **Prioridades do dia** (com **Gemini 2.5 Flash** opcional ou geradas automaticamente pela sua agenda e e-mails)
2. **Agenda de hoje** (Google Calendar)
3. **E-mails importantes não lidos das últimas 24h** (com link direto para abrir no Gmail)
4. **Notícias mais importantes de ontem** nos temas **Tecnologia & IA**, **Brasil & Economia** e **Carreira Tech** (com link clicável)

---

## Como ativar em 1 minuto

1. Acesse [script.google.com](https://script.google.com) e clique em **Novo projeto**.
2. Apague o código inicial, cole todo o conteúdo de [`Code.gs`](./Code.gs) e salve (`Ctrl + S`).
3. No seletor de funções no topo, escolha **`testarAgora`** e clique em **Executar**.
   - Na primeira vez, clique em **Revisar permissões** → escolha sua conta Google → **Avançado** → **Acessar projeto (não seguro)** → **Permitir**. *(Esse aviso aparece só porque o script é seu mesmo, não publicado na loja do Google).*
   - Em poucos segundos, o briefing já chega na sua caixa de entrada do Gmail!
4. Agora selecione **`instalarGatilho6h`** e clique em **Executar** uma única vez.
   - Pronto! Todo dia às **06:00** o briefing chega automaticamente no seu Gmail.

### Opcional: ativar prioridades com Gemini IA
Se quiser que a IA do Google analise sua agenda e e-mails para sugerir as prioridades:
1. Gere uma chave gratuita em [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Cole na função `configurarGeminiKey()` em `Code.gs` e execute-a uma vez.
