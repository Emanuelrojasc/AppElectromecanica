import { Document, Image, Page, Text, View } from "@react-pdf/renderer";
import { registerPdfFonts } from "./fonts";
import type { ReportData } from "./report-data";
import { type Copy, copy, formatDate, s } from "./report-theme";

registerPdfFonts();

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.section} wrap>
      <Text style={s.sectionTitle} minPresenceAhead={40}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function List({ items, c }: { items: string[]; c: Copy }) {
  if (items.length === 0) return <Text style={s.muted}>{c.none}</Text>;
  return items.map((item, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: lista estática del PDF; puede repetir textos
    <Text key={i} style={s.bullet}>
      • {item}
    </Text>
  ));
}

/** Informe A4 de una orden: encabezado, mediciones, seguridad, actividades, repuestos, fotos y recepción. */
export function MaintenanceReport({ data }: { data: ReportData }) {
  const c = copy[data.locale];
  const { order, organization, reception } = data;
  return (
    <Document
      title={`${c.title} ${order.number}`}
      author={organization.name}
      language={data.locale}
    >
      <Page size="A4" style={s.page}>
        {data.kind === "draft" ? (
          <Text style={s.watermark} fixed>
            {c.draft}
          </Text>
        ) : null}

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
            <Text style={s.number}>{order.number}</Text>
            <Text style={[s.muted, { textAlign: "right" }]}>{c.kind[order.kind]}</Text>
          </View>
        </View>

        <View style={s.meta}>
          {[
            [c.client, data.client.name],
            [c.site, [data.client.site, data.client.address].filter(Boolean).join(" · ")],
            [c.scheduled, formatDate(order.scheduledAt, data.locale)],
            [c.started, formatDate(order.startedAt, data.locale)],
            [c.finished, formatDate(order.finishedAt, data.locale)],
            ...(order.reason ? [[c.reason, order.reason]] : []),
          ].map(([label, value]) => (
            <View key={label} style={s.metaItem}>
              <Text style={s.label}>{label}</Text>
              <Text>{value || "—"}</Text>
            </View>
          ))}
        </View>

        <Section title={c.equipment}>
          {data.equipment.length === 0 ? <Text style={s.muted}>{c.none}</Text> : null}
          {data.equipment.map((item) => (
            <View key={item.label} wrap={false}>
              <Text style={s.subTitle}>
                {item.type ? `${item.label} — ${item.type}` : item.label}
              </Text>
              {item.measurements.map((m) => (
                <View key={m.name} style={s.row}>
                  <Text style={s.cellName}>{m.unit ? `${m.name} (${m.unit})` : m.name}</Text>
                  <Text style={[s.cellValue, ...(m.isOutOfRange ? [s.outOfRange] : [])]}>
                    {m.value === null
                      ? c.noValue
                      : m.isOutOfRange
                        ? `${m.value} · ${c.outOfRange}`
                        : m.value}
                  </Text>
                </View>
              ))}
            </View>
          ))}
        </Section>

        <Section title={c.safety}>
          <List
            c={c}
            items={data.safety.map(
              (step) =>
                `${step.isCritical ? `[${c.critical}] ` : ""}${step.instruction}: ${step.response ?? c.noValue}`,
            )}
          />
        </Section>

        <Section title={c.activities}>
          <List c={c} items={data.activities} />
        </Section>

        <Section title={c.parts}>
          <List
            c={c}
            items={data.parts.map((p) => `${p.quantity}${p.unit ? ` ${p.unit}` : ""} × ${p.name}`)}
          />
        </Section>

        <Section title={c.notes}>
          <Text>{order.generalNotes || c.none}</Text>
        </Section>

        {data.photos.length > 0 ? (
          <Section title={c.photos}>
            <View style={s.photos}>
              {data.photos.map((photo) => (
                <View key={photo.url} style={s.photo} wrap={false}>
                  <Image src={photo.url} style={s.photoImage} />
                  {photo.caption ? <Text style={s.muted}>{photo.caption}</Text> : null}
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        {reception ? (
          <Section title={c.reception}>
            <View wrap={false}>
              <Text style={{ fontWeight: 700 }}>{c.decision[reception.decision]}</Text>
              {reception.comment ? <Text>{reception.comment}</Text> : null}
              <Text style={s.muted}>
                {`${c.signedBy}: ${reception.signer ?? "—"} · ${formatDate(reception.signedAt, data.locale)}`}
              </Text>
              {reception.signatureUrl ? (
                <Image src={reception.signatureUrl} style={s.signature} />
              ) : null}
              <Text style={[s.muted, { fontSize: 8 }]}>{c.signatureNote}</Text>
            </View>
          </Section>
        ) : null}

        <View style={s.footer} fixed>
          <Text>{`${organization.name} · ${order.number}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
