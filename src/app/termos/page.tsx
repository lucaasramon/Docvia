import type { Metadata } from "next";
import { LegalPage } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Termos de Uso" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Termos de Uso"
      intro={`Estes termos regem o uso da Docvia, sistema de documentação oferecido por ${LEGAL.company}, CNPJ ${LEGAL.cnpj}, com sede em ${LEGAL.address}. Ao contratar ou usar o serviço, a empresa cliente e seus usuários concordam com eles e com a Política de Privacidade.`}
      sections={[
        {
          title: "O serviço",
          paragraphs: [
            "A Docvia permite criar, versionar, revisar, aprovar, compartilhar e enviar documentos para assinatura. Os recursos e limites disponíveis dependem do plano contratado, conforme a página de planos no momento da contratação.",
          ],
        },
        {
          title: "Contas e acesso",
          items: [
            "Quem contrata declara ter poderes para representar a empresa cliente.",
            "O administrador da empresa cria e desativa usuários e define o que cada um pode fazer.",
            "A senha é pessoal. O cliente responde pelo que for feito com as contas dos seus usuários e deve nos avisar de qualquer acesso indevido.",
          ],
        },
        {
          title: "Planos, pagamento e cancelamento",
          items: [
            "A cobrança é recorrente, mensal ou anual, e processada pelo Mercado Pago. A Docvia não recebe nem guarda os dados do cartão.",
            "A assinatura se renova automaticamente até ser cancelada. O cancelamento é feito pelo administrador na tela do plano.",
            "Com o cancelamento ou a falta de pagamento, o acesso fica bloqueado.",
            "Reembolsos e direito de arrependimento seguem a lei aplicável. Pedidos devem ser enviados pelo formulário em /contato.",
            "Mudanças de preço serão avisadas com pelo menos 30 dias de antecedência e valem a partir do ciclo seguinte.",
          ],
        },
        {
          title: "Conteúdo do cliente",
          paragraphs: [
            "Os documentos e arquivos enviados continuam sendo do cliente. Ele nos autoriza apenas a armazená-los e processá-los para prestar o serviço.",
            "O cliente responde pelo conteúdo que envia e por ter base legal para tratar os dados pessoais contidos nele.",
          ],
        },
        {
          title: "Uso proibido",
          items: [
            "Enviar conteúdo ilegal, que viole direitos de terceiros ou contenha programas maliciosos.",
            "Tentar acessar dados de outras empresas, burlar limites do plano ou testar a segurança do sistema sem autorização por escrito.",
            "Usar os envios por e-mail para mensagens não solicitadas.",
          ],
        },
        {
          title: "Links públicos e assinaturas",
          paragraphs: [
            "Quem tiver um link público ou um link pessoal de assinatura consegue abri-lo. Cabe ao cliente escolher com quem compartilhar e desativar o que não deve mais estar acessível.",
            "A assinatura feita pela Docvia é uma assinatura eletrônica com registro de nome, data, hora, endereço IP e navegador. Não é assinatura com certificado digital ICP-Brasil. O cliente deve avaliar se esse formato atende ao tipo de documento que pretende assinar.",
          ],
        },
        {
          title: "Inteligência artificial",
          paragraphs: [
            "Os recursos de IA são opcionais e usam um serviço de terceiros. As respostas podem conter erros ou omissões: revise tudo antes de usar. A decisão sobre aplicar uma sugestão é sempre de uma pessoa.",
          ],
        },
        {
          title: "Disponibilidade e responsabilidade",
          paragraphs: [
            "Trabalhamos para manter o serviço disponível e os dados protegidos, mas pode haver interrupções para manutenção ou por falhas de fornecedores. Recomendamos que o cliente guarde cópias dos documentos essenciais.",
            "No limite permitido pela lei, nossa responsabilidade total fica limitada ao valor pago pelo cliente nos 12 meses anteriores ao fato, e não abrange lucros cessantes nem danos indiretos.",
          ],
        },
        {
          title: "Encerramento",
          paragraphs: [
            `Podemos suspender contas que descumpram estes termos. Depois do cancelamento, os dados ficam guardados por ${LEGAL.retentionDays} dias, período em que o cliente pode pedir uma cópia. Depois disso são excluídos, salvo o que a lei obrigar a manter.`,
          ],
        },
        {
          title: "Mudanças, contato e foro",
          paragraphs: [
            "Podemos atualizar estes termos e avisaremos os administradores sobre mudanças relevantes.",
            `Dúvidas: use o formulário em /contato. Aplica-se a lei brasileira, e fica eleito o foro de ${LEGAL.forum}, ressalvados os casos em que a lei garanta outro.`,
          ],
        },
      ]}
    />
  );
}
