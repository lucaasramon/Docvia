# Docvia

Docvia é uma central de documentação de projetos para empresas: cada projeto reúne seus documentos, e cada alteração gera uma **nova versão**. As versões anteriores continuam disponíveis para consulta, comparação e restauração.

## Como rodar

```bash
npm install          # também gera o Prisma Client
npm run db:migrate   # cria o banco SQLite local (prisma/dev.db)
npm run db:seed      # usuários e projeto de exemplo
npm run dev          # http://localhost:3000
```

Usuários de exemplo (senha `docvia@2026`):

| E-mail | Perfil |
| --- | --- |
| admin@docvia.com | Administrador (acesso total + gestão de usuários) |
| ana.souza@docvia.com | Responsável pelo projeto de exemplo |
| bruno.lima@docvia.com | Editor |
| carla.mendes@docvia.com | Leitor |

`npm run db:reset` apaga o banco local e roda o seed de novo. O seed cria a organização "Empresa Demonstração" no plano Profissional.

## Organizações e planos

Cada cliente é uma **organização**: usuários, projetos, modelos e e-mails pertencem a uma, e uma organização nunca enxerga os dados de outra. Cada organização tem um plano (limites e recursos em `src/lib/plans.ts`):

| | Essencial | Profissional | Empresarial |
| --- | --- | --- | --- |
| Usuários ativos | 5 | 20 | sem limite |
| Projetos ativos | 10 | sem limite | sem limite |
| Armazenamento | 5 GB | 50 GB | sem limite |
| Pedidos de assinatura/mês | não inclui | 50 | sem limite |
| Aprovação, links públicos, assinatura e IA | não inclui | inclui | inclui |

Os limites são aplicados no servidor (criar usuário, projeto, enviar arquivo, pedir assinatura) e os recursos bloqueados também ficam indisponíveis nas telas. O administrador vê o consumo em **Meu plano** (`/admin/plan`). Dados que já existiam antes dessa mudança foram para a "Organização padrão", no plano Empresarial.

### Assinatura paga pelo sistema (Mercado Pago)

O cliente escolhe o plano na landing page, vai para `/contratar`, cria a conta da empresa e paga no Mercado Pago (cobrança recorrente mensal ou anual). Enquanto não houver assinatura ativa, a organização fica bloqueada (tela `/assinatura-pendente`). A organização paga pelo sistema tem `billingMode = ASSINATURA`; as demais (`MANUAL`) nunca são bloqueadas.

- `.env`: `MERCADOPAGO_ACCESS_TOKEN` (use o da conta de **teste** enquanto testa), `MERCADOPAGO_WEBHOOK_SECRET` (opcional em desenvolvimento) e `APP_URL` com um endereço **https** público (o Mercado Pago recusa `localhost` na volta do pagamento; para testar localmente use um túnel como o ngrok).
- Webhook: em "Suas integrações > Webhooks", cadastre `https://SEU-DOMINIO/api/webhooks/mercadopago` com os eventos `subscription_preapproval` e `subscription_authorized_payment`. Mesmo sem webhook, a página de retorno confere o pagamento direto na API.
- Testes: o comprador precisa ser um **usuário de teste** do Mercado Pago (use o e-mail dele no cadastro) e pagar com um cartão de teste.
- O administrador cancela ou troca de plano em **Meu plano**.

Criar clientes manualmente e trocar o plano é feito por linha de comando:

```bash
npm run org -- create "Empresa X" PROFISSIONAL admin@empresax.com "Nome do Admin" senhaInicial123
npm run org -- plan <organizationId> EMPRESARIAL
npm run org -- list
```

## Funcionalidades

- **Projetos**: código automático (PRJ-0001), descrição, membros, favoritos, arquivamento (o projeto fica somente leitura).
- **Tabela de documentos**: código, nome, categoria, tags, versão, status, data e autor da última alteração. Tem filtros e ordenação, e as ações visualizar / editar / enviar nova versão / baixar.
- **Dois tipos de documento**
  - *Editável no sistema*: editor estilo Word (Tiptap) com títulos, listas, tabelas, cores, alinhamento, links e imagens. Também tem modelos prontos por categoria (requisitos, arquitetura, ata, POP, testes, manual).
  - *Arquivo*: upload de PDF, DOCX, XLSX, imagens etc. (até 50 MB). PDFs e imagens aparecem direto na página, e um arquivo idêntico ao da versão atual (mesmo SHA-256) é recusado.
- **Versionamento semântico**: alteração menor (1.0 → 1.1) ou maior (1.1 → 2.0). Toda versão pede um resumo do que mudou.
- **Histórico, comparação e restauração**: dá para ver qualquer versão antiga, comparar duas versões (texto adicionado/removido) e restaurar. Restaurar cria uma nova versão, então nada é sobrescrito.
- **Bloqueio de edição**: só uma pessoa edita o documento por vez. O bloqueio é renovado automaticamente, expira em 30 min e o responsável pode liberá-lo. Se alguém publicar uma versão enquanto outra pessoa edita, o sistema avisa e não sobrescreve.
- **Rascunho local**: o editor guarda o texto não publicado no navegador e oferece recuperar ao reabrir.
- **Fluxo de status**: Rascunho → Em revisão → Aprovado / Obsoleto. Só o responsável aprova. Se um documento aprovado for alterado, ele volta para "Em revisão".
- **Comentários** de revisão por documento, que podem ser marcados como resolvidos. No editor, dá para **comentar um trecho específico**: selecione o texto e clique em "Comentar" (ou Ctrl+Alt+M). O trecho fica marcado em amarelo, e o comentário mostra a qual trecho se refere.
- **Trilha de auditoria**: quem fez o quê e quando, por projeto e no sistema todo.
- **Busca global** por título, código, tags, nome de arquivo e conteúdo de todas as versões.
- **Exportação** de qualquer versão em **PDF** ou **Word (.docx)**: o botão "Exportar" pergunta o formato. Imagens externas (PNG/JPEG via https) são embutidas no arquivo.
- **Painel inicial** com indicadores, documentos aguardando a sua aprovação e as últimas versões publicadas.
- **Conversas nos comentários**: respostas em cada comentário, e menção com **@Nome Completo** para chamar alguém.
- **Notificações** (sino no topo): avisa quando comentam nos seus documentos, respondem você, mencionam seu @nome, pedem sua revisão (status "Em revisão" avisa os responsáveis) ou mudam o status de um documento seu.
- **Sumário automático** na página do documento (seções com link) e tempo estimado de leitura.
- **Comentar na leitura**: qualquer pessoa seleciona um trecho na página do documento e comenta ou tira uma dúvida (sem abrir o editor).
- **O que mudou desde a sua última leitura**: ao abrir um documento que mudou desde a última visita, um aviso lista as versões novas, destaca em verde os trechos novos ou alterados e (com IA) resume as mudanças.
- **Por que está escrito assim?**: o ícone de relógio ao lado de cada parágrafo (ou "Por que está assim?" ao selecionar um texto) mostra quem escreveu, em qual versão, o motivo informado ao publicar, como o texto mudou ao longo do tempo e as conversas sobre ele.
- **Compartilhar por link**: link interno (com login) ou link público somente leitura, com prazo de validade, versão fixa ou sempre a mais recente, download opcional, contagem de visualizações e desativação a qualquer momento.
- **Link que responde perguntas** (com IA): quem recebe o link público pode usar "Pergunte a este documento"; a IA responde só com o conteúdo do documento, e as perguntas ficam visíveis (com aviso) para quem compartilhou.
- **Analisar arquivo** (com IA, no editor): envie um PDF, Word, Excel, TXT, Markdown, CSV ou HTML (até 20 MB) e a IA aponta o que ele muda no documento em edição (atualizações, informações novas, correções e contradições). Cada mudança pode ser vista no texto, aplicada direto ou salva como sugestão marcada no texto.
- **Da reunião para os documentos** (com IA): no projeto, cole a transcrição ou as anotações de uma reunião; a IA lista decisões e pendências e propõe as mudanças em cada documento. As escolhidas viram sugestões marcadas no texto, que o autor aplica ou recusa com um clique no editor; opcionalmente é criado o documento da ata.

## Inteligência artificial (opcional)

Com `GEMINI_API_KEY` definida no servidor, aparecem os recursos de IA (Gemini, do Google, modelo `gemini-4-hydrogen` por padrão; troque em `AI_MODEL`). Se o modelo estiver sobrecarregado ou sem cota, o sistema tenta sozinho os modelos de `AI_FALLBACK_MODELS` (padrão: `gemini-3.5-flash-lite`, depois `gemini-3.8-flash`). Crie a chave em https://aistudio.google.com/apikey. Sem a chave, os botões ficam ocultos e o resto funciona normalmente.

| Onde | O que faz |
| --- | --- |
| Editor: selecione um trecho → **IA** | Melhorar a escrita, corrigir português, simplificar, deixar formal, resumir, desenvolver, transformar em lista ou tabela, traduzir, ou um pedido livre. |
| Editor: botão **IA** sem seleção | Escreve conteúdo novo no ponto do cursor, coerente com o resto do documento. |
| Editor vazio: **Começar com um rascunho da IA** | Monta o documento inteiro a partir de uma descrição. |
| Painel de comentários: **Revisar documento com IA** | Aponta trechos confusos, erros, lacunas e contradições. Cada sugestão vira um comentário marcado no texto, com o selo "IA". |
| Publicar versão: **Sugerir com IA** | Compara com a versão anterior e sugere o resumo da alteração e o tipo de versão (menor ou maior). |
| Projeto e documento: **Perguntar à IA** | Perguntas em linguagem natural sobre os documentos. As respostas citam o código do documento (ex.: [DOC-003]) com link. Disponível também para leitores. |

Cuidados já tomados:

- A IA **nunca altera o documento sozinha**: a resposta aparece numa prévia, e a pessoa decide se substitui, insere ou descarta.
- O HTML gerado passa pela mesma sanitização do editor.
- O conteúdo dos documentos é tratado como material, não como instrução (proteção contra *prompt injection*).
- Há limite de usos por pessoa (`AI_CALLS_PER_HOUR`, padrão 60).
- O contexto enviado tem limite de tamanho, e os documentos vão sempre no mesmo lugar do pedido, para o cache automático do Gemini reduzir o custo de perguntas seguidas.
- Os pedidos são feitos com `store: false`: o Google não guarda as conversas para consulta posterior.

## Segurança e regras aplicadas no servidor

- Projeto **arquivado é somente leitura** (inclusive para admin), verificado nas actions e APIs, não só na tela.
- **Login com limite de tentativas**: 5 erros por e-mail a cada 15 minutos (em memória; com mais de uma instância, use Redis).
- Códigos de documento (DOC-00X) não se repetem, mesmo com cadastros simultâneos.

## Permissões

| Ação | Leitor | Editor | Responsável | Admin |
| --- | :-: | :-: | :-: | :-: |
| Ver projetos e documentos, comentar | ✓ | ✓ | ✓ | ✓ |
| Criar documentos, publicar versões, restaurar | | ✓ | ✓ | ✓ |
| Aprovar / tornar obsoleto, excluir documento | | | ✓ | ✓ |
| Editar projeto, gerenciar membros, arquivar | | | ✓ | ✓ |
| Gerenciar usuários | | | | ✓ |

Nos projetos abertos, qualquer colaborador da organização pode **visualizar**. Um projeto marcado como **restrito** (ao criar ou em Configurações) só aparece para os membros e para os administradores. Links públicos e pedidos de assinatura são compartilhamentos explícitos e continuam valendo.

## Stack

Next.js 16 (App Router, Server Actions, `proxy.ts`), React 19, Tailwind CSS 4, Prisma 7 (SQLite no desenvolvimento), Tiptap 3, Zod, jose (sessão JWT em cookie httpOnly) e bcrypt.

```
src/
  app/(app)/        páginas autenticadas (projetos, documentos, busca, admin)
  app/actions/      server actions (auth, projetos, documentos/versões, usuários)
  app/api/          upload, download de arquivos, exportação PDF/DOCX, unlock
  components/       UI, tabela de documentos, editor (Tiptap), histórico de versões
  lib/              db, auth/sessão, permissões, auditoria, sanitização HTML, storage
prisma/             schema, migrations e seed
```

## Para produção

1. **Banco**: troque o `provider` em `prisma/schema.prisma` para `sqlserver` ou `postgresql` e use o adapter correspondente em `src/lib/db.ts`. Os campos de status são `String` justamente para facilitar essa troca.
2. **Login corporativo**: substitua o login por senha por SSO com Microsoft Entra ID (Azure AD). Basta trocar `login` / `createSession` e manter o restante.
3. **Arquivos**: `src/lib/storage.ts` grava em disco. Troque por Azure Blob ou um file server mantendo as funções `saveFile` / `readStoredFile`.
4. **AUTH_SECRET**: gere um valor aleatório longo (mínimo de 32 caracteres).

## Próximos passos sugeridos

- Enviar as notificações também por e-mail ou Teams (hoje elas aparecem no sino do sistema).
- Aprovação com múltiplos revisores e registro formal de "aprovado por / em".
- Pastas ou seções dentro do projeto e vínculo entre documentos relacionados.
- Edição colaborativa em tempo real (Tiptap Collaboration / Yjs) no lugar do bloqueio.
- Importar .docx para o editor (ex.: `mammoth`).
- Comparação visual lado a lado com formatação, além do diff de texto.
- Indexação full-text (SQL Server Full-Text / Postgres `tsvector`) e busca dentro de PDFs.
- Política de retenção e marca d'água "OBSOLETO" nos documentos obsoletos.
- Integração com Azure DevOps (vincular documentos a work items).
- IA: busca semântica (embeddings) para projetos muito grandes, leitura do conteúdo de PDFs e DOCX enviados, e geração de documento a partir de um work item.
- Aprovação com mais de um revisor, prazo de revisão e lembretes automáticos.
- Autocompletar o @nome ao digitar.
