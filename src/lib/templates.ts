// Modelos iniciais por categoria: ajudam a padronizar a documentação da FIEP.
export const DOCUMENT_TEMPLATES: Record<string, { label: string; html: string }> = {
  BLANK: { label: "Documento em branco", html: "<p></p>" },
  REQUISITOS: {
    label: "Especificação de requisitos",
    html: `<h1>Especificação de Requisitos</h1>
<h2>1. Objetivo</h2><p>Descreva o objetivo do sistema/funcionalidade.</p>
<h2>2. Escopo</h2><p>O que está dentro e fora do escopo.</p>
<h2>3. Partes interessadas</h2>
<table><tbody><tr><th><p>Nome</p></th><th><p>Área</p></th><th><p>Papel</p></th></tr><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></tbody></table>
<h2>4. Requisitos funcionais</h2>
<table><tbody><tr><th><p>ID</p></th><th><p>Descrição</p></th><th><p>Prioridade</p></th></tr><tr><td><p>RF01</p></td><td><p></p></td><td><p>Alta</p></td></tr></tbody></table>
<h2>5. Requisitos não funcionais</h2><ul><li><p>Desempenho:</p></li><li><p>Segurança:</p></li><li><p>Disponibilidade:</p></li></ul>
<h2>6. Critérios de aceite</h2><ul><li><p></p></li></ul>`,
  },
  ARQUITETURA: {
    label: "Documento de arquitetura",
    html: `<h1>Documento de Arquitetura</h1>
<h2>1. Contexto</h2><p></p>
<h2>2. Visão geral da solução</h2><p></p>
<h2>3. Componentes</h2><ul><li><p>Front-end:</p></li><li><p>Back-end / APIs:</p></li><li><p>Banco de dados:</p></li><li><p>Integrações:</p></li></ul>
<h2>4. Decisões arquiteturais</h2>
<table><tbody><tr><th><p>Decisão</p></th><th><p>Motivo</p></th><th><p>Alternativas consideradas</p></th></tr><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></tbody></table>
<h2>5. Infraestrutura e implantação</h2><p></p>
<h2>6. Segurança e LGPD</h2><p></p>`,
  },
  ATA: {
    label: "Ata de reunião",
    html: `<h1>Ata de Reunião</h1>
<p><strong>Data:</strong> &nbsp;&nbsp; <strong>Horário:</strong> &nbsp;&nbsp; <strong>Local/Link:</strong> </p>
<h2>Participantes</h2><ul><li><p></p></li></ul>
<h2>Pauta</h2><ol><li><p></p></li></ol>
<h2>Discussões</h2><p></p>
<h2>Encaminhamentos</h2>
<table><tbody><tr><th><p>Ação</p></th><th><p>Responsável</p></th><th><p>Prazo</p></th></tr><tr><td><p></p></td><td><p></p></td><td><p></p></td></tr></tbody></table>`,
  },
  PROCESSO: {
    label: "Procedimento operacional (POP)",
    html: `<h1>Procedimento Operacional Padrão</h1>
<h2>1. Objetivo</h2><p></p>
<h2>2. Aplicação</h2><p></p>
<h2>3. Responsabilidades</h2><p></p>
<h2>4. Procedimento</h2><ol><li><p></p></li></ol>
<h2>5. Registros</h2><p></p>`,
  },
  TESTES: {
    label: "Plano de testes",
    html: `<h1>Plano de Testes</h1>
<h2>1. Escopo dos testes</h2><p></p>
<h2>2. Ambiente</h2><p></p>
<h2>3. Casos de teste</h2>
<table><tbody><tr><th><p>ID</p></th><th><p>Cenário</p></th><th><p>Resultado esperado</p></th><th><p>Status</p></th></tr><tr><td><p>CT01</p></td><td><p></p></td><td><p></p></td><td><p>Pendente</p></td></tr></tbody></table>`,
  },
  MANUAL: {
    label: "Manual do usuário",
    html: `<h1>Manual do Usuário</h1>
<h2>1. Introdução</h2><p></p>
<h2>2. Acesso ao sistema</h2><p></p>
<h2>3. Funcionalidades</h2><h3>3.1 </h3><p></p>
<h2>4. Dúvidas frequentes</h2><p></p>
<h2>5. Suporte</h2><p></p>`,
  },
};
