import type { Metadata } from "next";

import { DevCredit } from "@/components/dev-credit";
import { PreferenciaCookies } from "@/components/preferencia-cookies";
import { SmoothScrollOnHash } from "@/components/smooth-scroll-on-hash";

export const metadata: Metadata = {
  title: "Privacidade e cookies — Matheus Fernandes",
  description: "Quais dados o site usa, para quê, por quanto tempo e como pedir para ver, corrigir ou apagar.",
  alternates: { canonical: "/privacidade" },
};

const FRAUNCES = "var(--font-fraunces), Georgia, serif";
const ATUALIZADO = "23 de dezembro de 2026";
const WHATSAPP_PRIVACIDADE =
  "https://wa.me/5516991167474?text=Ol%C3%A1!%20Quero%20falar%20sobre%20os%20meus%20dados%20pessoais.";
const ANPD = "https://www.gov.br/anpd/pt-br/canais_atendimento/cidadao-titular-de-dados";

export default function PrivacidadePage() {
  return (
    <main className="min-h-screen bg-[#FAF7F1] px-6 py-16 text-[#1A1F1B] md:px-12 md:py-24">
      <SmoothScrollOnHash />
      <div className="mx-auto max-w-[680px]">
        {/* <a> e não <Link>: quem chega de uma página com URL sensível sai com carga completa. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/"
          className="mb-10 inline-flex min-h-11 items-center text-[13px] text-[#4A524C] transition-colors hover:text-[#1F4A33]"
        >
          ← Início
        </a>
        <h1
          className="text-[clamp(32px,5vw,48px)] leading-[1.05] tracking-[-0.02em] text-[#1F4A33]"
          style={{ fontFamily: FRAUNCES }}
        >
          Privacidade e cookies
        </h1>
        <p className="mt-3 text-[13px] text-[#4A524C]">Atualizado em {ATUALIZADO}</p>

        <ul className="mt-8 list-disc space-y-2 border-y border-[#1F4A33]/15 py-6 pl-5 text-[16px] leading-[1.6]">
          <li>Usamos seus dados para cuidar da sua inscrição e do seu curso. Não vendemos seus dados.</li>
          <li>Cookies de anúncio ficam desligados até você aceitar, e o site funciona igual sem eles.</li>
          <li>
            Para ver, corrigir ou apagar seus dados, é só{" "}
            <A href={WHATSAPP_PRIVACIDADE}>chamar no WhatsApp</A>.
          </li>
        </ul>

        <Secao id="cookies" titulo="Cookies">
          <p>
            <strong>De anúncio (só se você permitir).</strong> O pixel da Meta,
            dona do Facebook e do Instagram, guarda os cookies{" "}
            <code>_fbp</code> e <code>_fbc</code> por até 90 dias. Com eles, a
            Meta recebe dados do seu navegador, como endereço IP e modelo do
            aparelho, e fica sabendo que você visitou a página inicial ou a de um curso,
            entrou na lista de espera, começou uma inscrição ou comprou, com o
            nome do curso e o valor. Isso serve para medir os anúncios e
            mostrá-los a quem pode se interessar. Para anúncios, não enviamos à Meta seu nome,
            e-mail, telefone, matrícula ou CREFITO.
          </p>
          <PreferenciaCookies />
          <p>
            <strong>Necessários.</strong> <code>ftmf_anuncios</code> lembra a
            sua escolha acima por 180 dias. As áreas com senha usam um cookie de
            acesso. Eles não servem para anúncio e não dependem de permissão.
          </p>
          <p>
            Você também pode bloquear cookies nas configurações do navegador e
            ajustar os anúncios que vê nas{" "}
            <A href="https://accountscenter.facebook.com/ad_preferences">preferências da Meta</A>. Se você ainda não escolheu e o seu navegador envia o sinal de privacidade GPC, tratamos como recusa e nem perguntamos.
          </p>
        </Secao>

        <Secao titulo="Quais dados usamos e para quê">
          <dl className="space-y-5">
            <Item t="Inscrição">
              Nome, e-mail, WhatsApp e categoria, com instituição, ano e
              matrícula (estudante) ou CREFITO (fisioterapeuta), além do cupom e
              da situação do pagamento. Servem para fazer a inscrição, conferir
              a categoria, enviar os avisos e colocar você no grupo da turma no
              WhatsApp, onde os participantes veem o seu número. Base legal:
              contrato.
            </Item>
            <Item t="Pagamento">
              É feito na InfinitePay, que recebe seu nome, e-mail e WhatsApp. O
              site não recebe os dados do seu cartão, só a confirmação, o valor, a forma de pagamento e o comprovante. Base legal: contrato e obrigações legais.
            </Item>
            <Item t="Lista de espera">
              Nome, e-mail, WhatsApp, se você é estudante ou fisioterapeuta e
              por qual link chegou. Servem para avisar sobre o curso. Base legal: seu
              consentimento, que você pode retirar quando quiser.
            </Item>
            <Item t="Certificado">
              Nome, CREFITO quando houver, curso e data ficam em uma página com
              código, para que você e quem receber o link confirmem que o
              certificado é verdadeiro. A página pede aos buscadores que não a mostrem nos resultados, mas esses dados também constam no código público do site, no GitHub. Base legal: contrato e legítimo interesse
              em evitar fraude.
            </Item>
            <Item t="Imagem e voz">
              Os cursos podem ser gravados. O uso depende da autorização que
              você dá na inscrição. Base legal: consentimento.
            </Item>
            <Item t="Funcionamento do site">
              Registros técnicos, como endereço IP e data do acesso, mantêm o
              site no ar e seguro. Base legal: legítimo interesse.
            </Item>
          </dl>
        </Secao>

        <Secao titulo="Por quanto tempo guardamos">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Inscrição e pagamento: durante o curso e, depois, pelo prazo em
              que a lei permite cobrar comprovantes ou discutir o contrato.
            </li>
            <li>Lista de espera: até as inscrições daquele curso terminarem, ou até você pedir para sair.</li>
            <li>Certificado: enquanto ele precisar ser confirmado.</li>
            <li>
              Dados de anúncio ligados à inscrição: apagados do nosso banco
              depois que o pagamento é confirmado. Se você não pagar, são
              apagados na primeira limpeza depois de 30 dias.
            </li>
          </ul>
        </Secao>

        <Secao titulo="Quem mais participa">
          <p>
            O Matheus e a equipe que organiza os cursos têm acesso aos dados.
            Estas empresas também recebem a parte necessária para o próprio
            serviço:
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>InfinitePay: pagamento.</li>
            <li>Vercel: hospedagem do site.</li>
            <li>Neon: banco de dados.</li>
            <li>Resend: envio de e-mails.</li>
            <li>WhatsApp: atendimento e grupo da turma.</li>
            <li>Google: letras usadas nas páginas de material do curso (recebe seu IP).</li>
            <li>QR Server: imagem do QR Code na página de pagamento avulso (recebe o link e seu IP).</li>
            <li>GitHub: código do site, com os dados dos certificados.</li>
            <li>Meta: anúncios, só com a sua permissão.</li>
          </ul>
        </Secao>

        <Secao titulo="Dados fora do Brasil">
          <p>
            O banco de dados, o envio de e-mails e o processamento das
            inscrições ficam em São Paulo. Mesmo assim, Vercel, Neon, Resend,
            GitHub, Google e Meta são empresas dos Estados Unidos e podem tratar dados
            lá, de forma contínua enquanto usamos o serviço, só para as
            finalidades desta página. No caso da Meta, valem as
            cláusulas-padrão brasileiras previstas no{" "}
            <A href="https://www.facebook.com/legal/terms/Privacy/GDTA">adendo de transferência de dados</A>{" "}
            dela, e ela também responde pelo uso que faz dos dados, conforme a{" "}
            <A href="https://www.facebook.com/privacy/policy">política de privacidade da Meta</A>.
          </p>
          <p>
            Para proteger os dados, o site usa conexão criptografada, restringe
            o acesso à lista de inscritos e envia a cada empresa só o que o
            serviço dela precisa.
          </p>
        </Secao>

        <Secao titulo="Seus direitos">
          <p>
            Você pode confirmar se temos dados seus, receber uma cópia,
            corrigir, pedir para apagar ou levar para outro serviço, saber com
            quem compartilhamos, se opor a um uso e retirar um consentimento.
            Se a lei nos obrigar a manter algum dado, explicamos qual e por quê.
          </p>
          <p>
            Peça pelo <A href={WHATSAPP_PRIVACIDADE}>WhatsApp (16) 99116-7474</A>.
            Respondemos em até 15 dias, sem custo, e podemos confirmar que é
            você antes. Se a resposta não resolver, você pode reclamar à{" "}
            <A href={ANPD}>ANPD</A>, a autoridade de proteção de dados.
          </p>
        </Secao>

        <Secao titulo="Quem é o responsável">
          <p>
            Matheus Fernandes, fisioterapeuta, CREFITO 3/321383-F, São
            Carlos/SP. O WhatsApp acima é o canal para assuntos de privacidade.
            Se esta página mudar, a data no topo muda junto. Se mudar o uso dos
            cookies de anúncio, perguntamos de novo.
          </p>
        </Secao>
        <DevCredit />
      </div>
    </main>
  );
}

function Secao({ id, titulo, children }: { id?: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-12 scroll-mt-8 [&_code]:text-[14px]">
      <h2 className="mb-4 text-[26px] leading-[1.2] text-[#1F4A33]" style={{ fontFamily: FRAUNCES }}>
        {titulo}
      </h2>
      <div className="space-y-4 text-[16px] leading-[1.7] text-[#1A1F1B]">{children}</div>
    </section>
  );
}

function Item({ t, children }: { t: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-semibold text-[#1F4A33]">{t}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function A({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="text-[#1F4A33] underline underline-offset-2">
      {children}
    </a>
  );
}
