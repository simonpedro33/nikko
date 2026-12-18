export interface NikkoOpportunity {
  title: string;
  family: string;
  barrier: string;
  capital: string;
  deadline_iso: string | null;
  deadline_raw: string;
  gates: string;
  value: string;
  status: string;
  url: string;
}

export interface NikkoDiscarded {
  title: string;
  reason: string;
}

export interface NikkoRawResponse {
  institution_name: string;
  institution_type: string;
  country_region: string;
  strategic_read: string;
  opportunities: NikkoOpportunity[];
  insumos: string[];
  follow_channels: string[];
  discarded: NikkoDiscarded[];
  next_actions: string[];
}

export interface ValidationMeta {
  url: string;
  linkedin: string | null;
  x: string | null;
  todayUtcIso: string;
}

export const JSON_OUTPUT_CONTRACT = `
---
## CONTRATO DE SALIDA JSON OBLIGATORIO (MOTOR NIKKO v0.2)
Ignora las instrucciones de formato Markdown del prompt anterior y responde ÚNICAMENTE con un objeto JSON válido (sin texto adicional ni bloques \`\`\`json) con exactamente esta estructura:
{
  "institution_name": "Nombre oficial de la institución",
  "institution_type": "Etiqueta exacta de tipo de institución",
  "country_region": "País o región",
  "strategic_read": "Lectura estratégica en 1 línea para el perfil",
  "opportunities": [
    {
      "title": "Nombre de la oportunidad",
      "family": "Financiación | Inversión | Residencias | Publicación | Promoción | Colaboración",
      "barrier": "Baja | Media | Alta",
      "capital": "Financiero | Institucional | Autoridad | Social | Intelectual | Tecnológico",
      "deadline_iso": "YYYY-MM-DD (o null si no hay fecha concreta visible)",
      "deadline_raw": "Fecha textual vista en la web o 'Por confirmar'",
      "gates": "Ej. P1, P2, P3, P4",
      "value": "Qué aporta en 1 línea",
      "status": "Abierto | Por confirmar | Cerrado",
      "url": "URL exacta extraída de la web"
    }
  ],
  "insumos": ["Lista breve de datasets/resources/newsletters/comunidades relevantes (o [])"],
  "follow_channels": ["Canales reales para seguimiento: LinkedIn, X, Newsletter, etc."],
  "discarded": [
    {
      "title": "Nombre del ítem descartado",
      "reason": "Puerta fallida o fecha vencida"
    }
  ],
  "next_actions": ["Máx. 3 pasos concretos"]
}
Reglas estrictas para el JSON:
- Extrae OBLIGATORIAMENTE el campo "deadline_iso" en formato YYYY-MM-DD (o ISO-8601 con zona horaria si aparece) siempre que exista cualquier fecha de cierre, inicio o celebración de evento/convocatoria en el texto (incluso si ya pasó); usa null únicamente si no hay ninguna fecha visible.
- No inventes URLs ni fechas.
`;

const MONTH_MAP: Record<string, number> = {
  jan: 0, ene: 0,
  feb: 1,
  mar: 2,
  apr: 3, abr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7, ago: 7,
  sep: 8, set: 8,
  oct: 9,
  nov: 10,
  dec: 11, dic: 11,
};

/**
 * Normalizes ISO-8601 or common ES/EN dates (e.g., "2025-02-04", "04/FEB/2025", "04/02/2025")
 * into a UTC epoch timestamp (end-of-day UTC for date-only strings so deadlines closing today stay open).
 */
export function parseDeadlineToUtcMs(input: string | null | undefined): number | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (!trimmed || /confirmar|tbd|n\/a|null|continuo|permanente|abierto/i.test(trimmed)) {
    return null;
  }

  // 1. ISO date with explicit time/timezone (e.g. 2025-02-04T23:59:00-05:00 or Z)
  if (/^\d{4}-\d{2}-\d{2}T/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? null : parsed;
  }

  // 2. Date-only ISO: YYYY-MM-DD -> end of that day in UTC (23:59:59.999Z)
  const isoDate = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoDate) {
    const [, y, m, d] = isoDate;
    return Date.UTC(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999);
  }

  // 3. DD/MMM/YYYY or DD-MMM-YYYY (e.g. 04/FEB/2025, 15-ENE-2026)
  const dmyWord = trimmed.match(/^(\d{1,2})[\/\-\s]([a-zA-Z]{3,})[\/\-\s](\d{4})$/);
  if (dmyWord) {
    const [, d, monRaw, y] = dmyWord;
    const mon = MONTH_MAP[monRaw.slice(0, 3).toLowerCase()];
    if (mon !== undefined) {
      return Date.UTC(Number(y), mon, Number(d), 23, 59, 59, 999);
    }
  }

  // 4. DD/MM/YYYY
  const dmyNum = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmyNum) {
    const [, d, m, y] = dmyNum;
    return Date.UTC(Number(y), Number(m) - 1, Number(d), 23, 59, 59, 999);
  }

  return null;
}

function normalizeKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Extracts the latest 20xx year explicitly referenced in a title or raw deadline
 * (supports ranges like "2024-25", "2024/2025" and standalone years like "2025").
 */
export function extractMaxMentionedYear(text: string): number | null {
  let maxYear: number | null = null;
  const record = (y: number) => {
    if (y >= 2000 && y <= 2099 && (maxYear === null || y > maxYear)) {
      maxYear = y;
    }
  };

  for (const match of text.matchAll(/\b(20\d{2})\s*[-/]\s*(\d{2,4})\b/g)) {
    const startYear = Number(match[1]);
    const endRaw = match[2];
    const endYear =
      endRaw.length === 2 ? Number(`${match[1].slice(0, 2)}${endRaw}`) : Number(endRaw);
    record(startYear);
    record(endYear);
  }

  for (const match of text.matchAll(/\b(20\d{2})\b/g)) {
    record(Number(match[1]));
  }

  return maxYear;
}

export interface FilterSummary {
  markdown: string;
  keptCount: number;
  movedToDiscardedCount: number;
}

export function validateAndRenderDispatch(
  raw: NikkoRawResponse,
  meta: ValidationMeta,
  nowUtcMs: number = Date.now()
): FilterSummary {
  const discardedList: NikkoDiscarded[] = Array.isArray(raw.discarded) ? [...raw.discarded] : [];
  const discardedKeys = new Set(discardedList.map((d) => normalizeKey(d.title)));

  const kept: NikkoOpportunity[] = [];
  let movedCount = 0;

  for (const opp of Array.isArray(raw.opportunities) ? raw.opportunities : []) {
    const key = normalizeKey(opp.title || "");
    const statusLower = (opp.status || "").toLowerCase();

    // Rule 1: Already marked as discarded by the LLM -> mutual exclusion (never keep in table)
    if (key && discardedKeys.has(key)) {
      movedCount++;
      continue;
    }

    // Rule 2: Explicitly closed/deprecated status
    if (/cerrad|closed|vencid|expired|deprecated/.test(statusLower)) {
      discardedList.push({
        title: opp.title,
        reason: `[Filtro TS] Estado cerrado/vencido (${opp.status}).`,
      });
      if (key) discardedKeys.add(key);
      movedCount++;
      continue;
    }

    // Rule 3: Deterministic UTC deadline comparison against system UTC clock
    const deadlineMs =
      parseDeadlineToUtcMs(opp.deadline_iso) ?? parseDeadlineToUtcMs(opp.deadline_raw);

    if (deadlineMs !== null && deadlineMs < nowUtcMs) {
      const expiredIso = new Date(deadlineMs).toISOString().slice(0, 10);
      discardedList.push({
        title: opp.title,
        reason: `[Filtro UTC] Plazo vencido (${expiredIso} < ${meta.todayUtcIso} UTC).`,
      });
      if (key) discardedKeys.add(key);
      movedCount++;
      continue;
    }

    // Rule 4: Past-year edition referenced in title/deadline_raw with no future deadline
    if (deadlineMs === null) {
      const currentUtcYear = new Date(nowUtcMs).getUTCFullYear();
      const maxMentionedYear = extractMaxMentionedYear(
        `${opp.title || ""} ${opp.deadline_raw || ""}`
      );
      if (maxMentionedYear !== null && maxMentionedYear < currentUtcYear) {
        discardedList.push({
          title: opp.title,
          reason: `[Filtro UTC] Edición de año vencido (${maxMentionedYear} < ${currentUtcYear} UTC).`,
        });
        if (key) discardedKeys.add(key);
        movedCount++;
        continue;
      }
    }

    // Clean status if no future date was confirmed
    const safeStatus =
      deadlineMs === null && /abierto/i.test(opp.status || "")
        ? "Por confirmar"
        : opp.status || "Por confirmar";

    kept.push({ ...opp, status: safeStatus });
  }

  const linkedinVal = meta.linkedin || "No detectado en la web";
  const instName = raw.institution_name || "Institución";
  const instType = raw.institution_type || "Otro";
  const region = raw.country_region || "Por confirmar";
  const strategicRead = raw.strategic_read || "Por confirmar";

  // Short-exit rule when 0 actionable opportunities survive deterministic filtering
  if (kept.length === 0) {
    const discardedLines =
      discardedList.length > 0
        ? discardedList.map((d) => `- **${d.title}:** ${d.reason}`).join("\n")
        : "- No se detectaron oportunidades elegibles abiertas en las páginas escaneadas.";

    const shortMd = `---
institucion: ${instName}
tipo_institucion: ${instType}
url: ${meta.url}
linkedin: ${linkedinVal}
pais_region: ${region}
fecha_escaneo: ${meta.todayUtcIso}
fuente_escaneo: Nikko v0.2
resultado: Nada interesante
---

Nada interesante.

## 1. Ficha de Institución
- **Institución:** ${instName} (${meta.url})
- **LinkedIn:** ${linkedinVal}
- **Tipo de institución (Atlas):** ${instType}
- **País / Región:** ${region}
- **Lectura estratégica (1 línea):** ${strategicRead}

## Motivo / Descartado
${discardedLines}`;

    return { markdown: shortMd, keptCount: 0, movedToDiscardedCount: movedCount };
  }

  const rows = kept
    .map(
      (o) =>
        `| ${o.title} | ${o.family || "Por confirmar"} | ${o.barrier || "Media"} | ${o.capital || "Por confirmar"} | ${o.deadline_iso || o.deadline_raw || "Por confirmar"} | ${o.gates || "P1-P4"} | ${o.value || "-"} | ${o.status} | ${o.url || meta.url} |`
    )
    .join("\n");

  const insumosLines =
    Array.isArray(raw.insumos) && raw.insumos.length > 0
      ? raw.insumos.map((i) => `- ${i}`).join("\n")
      : "- No se detectaron insumos relevantes.";

  const followSet = new Set<string>(Array.isArray(raw.follow_channels) ? raw.follow_channels : []);
  if (meta.linkedin && ![...followSet].some((c) => c.includes(meta.linkedin!))) {
    followSet.add(`LinkedIn: ${meta.linkedin}`);
  }
  if (meta.x && ![...followSet].some((c) => c.includes(meta.x!))) {
    followSet.add(`X/Twitter: ${meta.x}`);
  }
  const followLines =
    followSet.size > 0
      ? [...followSet].map((c) => `- ${c}`).join("\n")
      : "- No se detectaron canales de seguimiento.";

  const discardedLines =
    discardedList.length > 0
      ? discardedList.map((d) => `- **${d.title}:** ${d.reason}`).join("\n")
      : "- Ningún ítem descartado.";

  const actionsLines =
    Array.isArray(raw.next_actions) && raw.next_actions.length > 0
      ? raw.next_actions.slice(0, 3).map((a, idx) => `${idx + 1}. ${a}`).join("\n")
      : "1. Revisar manualmente las oportunidades detectadas.";

  const fullMd = `---
institucion: ${instName}
tipo_institucion: ${instType}
url: ${meta.url}
linkedin: ${linkedinVal}
pais_region: ${region}
fecha_escaneo: ${meta.todayUtcIso}
fuente_escaneo: Nikko v0.2
resultado: Interesante
---

## 1. Ficha de Institución
- **Institución:** ${instName} (${meta.url})
- **LinkedIn:** ${linkedinVal}
- **Tipo de institución (Atlas):** ${instType}
- **País / Región:** ${region}
- **Lectura estratégica (1 línea):** ${strategicRead}

## 2. Tabla de Oportunidades Accionables (ordenada A → B)
| Oportunidad | Familia | Barrera | Capital | Plazo (UTC) | Elegibilidad (4 puertas) | Qué aporta | Estado | Enlace |
| :--- | :--- | :---: | :--- | :--- | :--- | :--- | :---: | :--- |
${rows}

## 3. Insumos detectados (Capa C)
${insumosLines}

## 4. Seguimiento
${followLines}

## 5. Descartado
${discardedLines}

## 6. Siguiente acción
${actionsLines}`;

  return { markdown: fullMd, keptCount: kept.length, movedToDiscardedCount: movedCount };
}
