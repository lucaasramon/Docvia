import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Política de Privacidade"
      intro={`Esta política explica como ${LEGAL.company}, CNPJ ${LEGAL.cnpj}, trata dados pessoais na Docvia, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018).`}
      sections={[
        {
          title: "Quem decide sobre os dados",
          items: [
            "Dados de cadastro e de cobrança: somos o controlador.",
            "Conteúdo dos documentos, usuários e signatários de uma empresa cliente: o cliente é o controlador e nós somos o operador, tratando os dados conforme as instruções dele. Pedidos sobre esses dados devem ser feitos primeiro à empresa que enviou o documento.",
          ],
        },
        {
          title: "Dados que tratamos",
          items: [
            "Cadastro: nome da empresa, nome, e-mail, área e senha (guardada apenas como código irreversível).",
            "Uso: documentos, arquivos, versões, comentários, avisos e o registro de quem fez cada ação e quando.",
            "Cobrança: e-mail do pagador, plano, valores e situação da assinatura. Os dados do cartão ficam só no Mercado Pago.",
            "Assinatura de documentos: nome, e-mail, data e hora, endereço IP, navegador, assinatura digitada ou desenhada e, se houver recusa, o motivo.",
            "Links públicos: quantidade e data dos acessos e, quando houver, as perguntas feitas à IA e as respostas.",
            "Formulário de contato do site: nome, e-mail, empresa e mensagem, usados para responder a você.",
            "E-mails enviados pelo sistema e o endereço IP usado para limitar tentativas abusivas.",
          ],
        },
        {
          title: "Para que e com qual base legal",
          items: [
            "Prestar o serviço contratado e cobrar por ele: execução de contrato.",
            "Proteger contas, prevenir abusos e manter a trilha de auditoria: legítimo interesse.",
            "Guardar comprovantes e atender autoridades: cumprimento de obrigação legal e exercício regular de direitos.",
          ],
        },
        {
          title: "Com quem compartilhamos",
          paragraphs: ["Não vendemos dados. Usamos fornecedores apenas para prestar o serviço, e alguns podem tratar dados fora do Brasil:"],
          items: [
            "Mercado Pago: pagamento da assinatura.",
            "Resend: envio de e-mails.",
            "Google (Gemini): recursos de IA, que recebem o texto ou arquivo usado na solicitação.",
            `${LEGAL.hosting}: hospedagem do sistema, do banco de dados e dos arquivos.`,
          ],
        },
        {
          title: "Cookies e dados no navegador",
          paragraphs: [
            "Usamos um único cookie, necessário para manter você conectado, que expira em 8 horas. O navegador também guarda localmente rascunhos ainda não publicados e o acompanhamento de tarefas em andamento. Não usamos cookies de publicidade nem de análise.",
          ],
        },
        {
          title: "Por quanto tempo guardamos",
          paragraphs: [
            `Enquanto a conta existir e por ${LEGAL.retentionDays} dias após o cancelamento, salvo prazo legal maior. Um documento excluído dentro do sistema deixa de aparecer, mas continua guardado no histórico para auditoria até a exclusão definitiva da conta ou um pedido do cliente.`,
          ],
        },
        {
          title: "Segurança",
          paragraphs: [
            "Os dados de cada empresa são separados dos das demais, o acesso é controlado por perfil e as senhas não são guardadas em texto. Nenhum sistema é totalmente imune a falhas. Em caso de incidente com risco relevante, avisaremos os afetados e a autoridade competente, como a lei exige.",
          ],
        },
        {
          title: "Seus direitos",
          paragraphs: [
            "Você pode pedir confirmação do tratamento, acesso, correção, anonimização, bloqueio ou exclusão, portabilidade, informação sobre compartilhamentos e revogação de consentimento, quando ele for a base usada. Também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).",
          ],
        },
        {
          title: "Contato",
          paragraphs: [`Encarregado de dados: ${LEGAL.dpo}. Fale conosco pelo formulário em /contato ou no endereço ${LEGAL.address}.`],
        },
      ]}
    />
  );
}
