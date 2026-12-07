import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { render } from "@react-email/render";
import { tokens } from "@/lib/design/tokens";
import { siteEnv } from "@/lib/env";

// Correo genérico de aviso (trabajo listo, cotización pendiente…) con botón de acción. Colores de los tokens.
const t = tokens.light;

export type NoticeInput = {
  title: string;
  body: string;
  ctaLabel: string;
  ctaUrl: string;
  organizationName: string;
};

export type RenderedEmail = { subject: string; html: string; text: string };

function Notice({
  title,
  body,
  ctaLabel,
  ctaUrl,
  organizationName,
  logoUrl,
}: NoticeInput & { logoUrl: string }) {
  return (
    <Html>
      <Head />
      <Preview>{title}</Preview>
      <Body
        style={{
          backgroundColor: t.background,
          color: t.fg,
          fontFamily: "Manrope, Helvetica, Arial, sans-serif",
        }}
      >
        <Container style={{ maxWidth: "560px", margin: "0 auto", padding: "32px 24px" }}>
          <Img src={logoUrl} alt="My Maintenance Intelligence" width="48" height="48" />
          <Section
            style={{
              backgroundColor: t.surface,
              border: `1px solid ${t.border}`,
              borderRadius: "8px",
              padding: "24px",
              marginTop: "16px",
            }}
          >
            <Heading as="h1" style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 12px" }}>
              {title}
            </Heading>
            <Text style={{ fontSize: "16px", lineHeight: "1.6", margin: "0 0 24px" }}>{body}</Text>
            <Button
              href={ctaUrl}
              style={{
                backgroundColor: t.cta,
                color: t.primaryFg,
                borderRadius: "8px",
                padding: "12px 24px",
                fontWeight: 600,
              }}
            >
              {ctaLabel}
            </Button>
          </Section>
          <Text style={{ color: t.fgMuted, fontSize: "12px", marginTop: "16px" }}>
            {organizationName}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

/** Asunto, HTML y texto plano del aviso. El logo va por URL absoluta de NEXT_PUBLIC_SITE_URL. */
export async function renderNotice(input: NoticeInput): Promise<RenderedEmail> {
  const site = siteEnv().NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const element = <Notice {...input} logoUrl={`${site}/brand/simbolo.png`} />;
  const [html, text] = await Promise.all([render(element), render(element, { plainText: true })]);
  return { subject: input.title, html, text };
}
