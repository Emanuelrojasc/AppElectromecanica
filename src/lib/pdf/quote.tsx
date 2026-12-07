import {
  Document,
  type DocumentProps,
  Image,
  Page,
  renderToBuffer,
  Text,
  View,
} from "@react-pdf/renderer";
import { createElement, type ReactElement } from "react";
import { defineCopy } from "@/i18n/locale";
import { formatMoney } from "@/lib/money/tax";
import { registerPdfFonts } from "./fonts";
import { s } from "./report-theme";

registerPdfFonts();

// Cotización A4 (paso 55): encabezado, cliente, descripción, ítems, totales, vigencia y aviso de documento no fiscal.

const copy = defineCopy({
  es: {
    title: "Cotización",
    client: "Cliente",
    description: "Descripción",
    validUntil: "Vigente hasta",
    items: "Detalle",
    item: "Ítem",
    quantity: "Cant.",
    unitPrice: "Precio unit.",
    amount: "Importe",
    exempt: "Exento",
    subtotal: "Subtotal",
    tax: (rate: string) => `IVA (${rate} %)`,
    total: "Total",
    taxId: "Cédula jurídica",
    notice:
      "Documento no fiscal. La factura electrónica se emite por el sistema de facturación de la empresa.",
  },
  en: {
    title: "Quote",
    client: "Client",
    description: "Description",
    validUntil: "Valid until",
    items: "Details",
    item: "Item",
    quantity: "Qty.",
    unitPrice: "Unit price",
    amount: "Amount",
    exempt: "Exempt",
    subtotal: "Subtotal",
    tax: (rate: string) => `VAT (${rate}%)`,
    total: "Total",
    taxId: "Tax ID",
    notice:
      "Non-fiscal document. The electronic invoice is issued by the company's invoicing system.",
  },
});

export type QuotePdfData = {
  locale: "es" | "en";
  organization: {
    name: string;
    legalName: string | null;
    taxId: string | null;
    logoUrl: string | null;
  };
  quote: {
    number: string;
    description: string;
    validUntil: string;
    currency: string;
    subtotal: number;
    tax: number;
    total: number;
    taxRate: number;
  };
  clientName: string;
  items: { description: string; quantity: number; unitPrice: number; isTaxExempt: boolean }[];
};

const col = {
  item: { width: "46%" },
  qty: { width: "12%", textAlign: "right" as const },
  price: { width: "21%", textAlign: "right" as const },
  amount: { width: "21%", textAlign: "right" as const },
};

/** Documento A4 de la cotización. */
export function QuotePdf({ data }: { data: QuotePdfData }) {
  const c = copy[data.locale];
  const { organization, quote } = data;
  const money = (value: number) => formatMoney(value, quote.currency, data.locale);
  const intl = data.locale === "es" ? "es-CR" : "en-US";
  const quantity = new Intl.NumberFormat(intl, { maximumFractionDigits: 2 });
  const validUntil = new Intl.DateTimeFormat(intl, { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${quote.validUntil}T00:00:00Z`),
  );
  const totals = [
    { label: c.subtotal, value: quote.subtotal },
    { label: c.tax(quantity.format(quote.taxRate)), value: quote.tax },
    { label: c.total, value: quote.total },
  ];

  return (
    <Document
      title={`${c.title} ${quote.number}`}
      author={organization.name}
      language={data.locale}
    >
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View>
            {organization.logoUrl ? <Image src={organization.logoUrl} style={s.logo} /> : null}
            <Text style={s.orgName}>{organization.legalName ?? organization.name}</Text>
            {organization.taxId ? (
              <Text style={s.muted}>{`${c.taxId}: ${organization.taxId}`}</Text>
            ) : null}
          </View>
          <View>
            <Text style={s.title}>{c.title}</Text>
            <Text style={s.number}>{quote.number}</Text>
          </View>
        </View>

        <View style={s.meta}>
          <View style={s.metaItem}>
            <Text style={s.label}>{c.client}</Text>
            <Text>{data.clientName}</Text>
          </View>
          <View style={s.metaItem}>
            <Text style={s.label}>{c.validUntil}</Text>
            <Text>{validUntil}</Text>
          </View>
        </View>
        <View style={s.section}>
          <Text style={s.label}>{c.description}</Text>
          <Text>{quote.description}</Text>
        </View>

        <View style={s.section}>
          <Text style={s.sectionTitle}>{c.items}</Text>
          <View style={[s.row, { borderBottomWidth: 1 }]}>
            <Text style={[s.label, col.item]}>{c.item}</Text>
            <Text style={[s.label, col.qty]}>{c.quantity}</Text>
            <Text style={[s.label, col.price]}>{c.unitPrice}</Text>
            <Text style={[s.label, col.amount]}>{c.amount}</Text>
          </View>
          {data.items.map((item, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lista estática del PDF; puede repetir textos
            <View key={i} style={s.row} wrap={false}>
              <Text style={col.item}>
                {item.isTaxExempt ? `${item.description} (${c.exempt})` : item.description}
              </Text>
              <Text style={col.qty}>{quantity.format(item.quantity)}</Text>
              <Text style={col.price}>{money(item.unitPrice)}</Text>
              <Text style={col.amount}>{money(item.quantity * item.unitPrice)}</Text>
            </View>
          ))}
          <View style={{ marginTop: 8, marginLeft: "50%" }}>
            {totals.map((row, i) => (
              <View key={row.label} style={[s.row, { justifyContent: "space-between" }]}>
                <Text style={i === totals.length - 1 ? { fontWeight: 700 } : s.muted}>
                  {row.label}
                </Text>
                <Text style={i === totals.length - 1 ? { fontWeight: 700 } : {}}>
                  {money(row.value)}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>{c.notice}</Text>
        </View>
      </Page>
    </Document>
  );
}

/** Genera el PDF de la cotización en memoria. */
export async function renderQuotePdf(data: QuotePdfData): Promise<Buffer> {
  const document = createElement(QuotePdf, { data }) as ReactElement<DocumentProps>;
  return renderToBuffer(document);
}
