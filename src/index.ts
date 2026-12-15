import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import * as cheerio from "cheerio";
import {
  JSON_OUTPUT_CONTRACT,
  type NikkoRawResponse,
  validateAndRenderDispatch,
} from "./validator.js";

const ATLAS_DB_PATH = process.env.ATLAS_DB_PATH || "./data/atlas.db";
const SCANS_OUTPUT_DIR = process.env.SCANS_OUTPUT_DIR || "./output";
const LLM_BASE_URL = process.env.LLM_BASE_URL || "http://localhost:11434/v1";
const LLM_API_KEY = process.env.LLM_API_KEY || "ollama";
const LLM_MODEL = process.env.LLM_MODEL || "qwen2.5:14b";

interface TargetInstitution {
  id: string;
  name: string;
  type: string | null;
  country: string | null;
  city: string | null;
  website: string;
}

const HIGH_VALUE_PATH_REGEX =
  /program|grant|fellow|open-call|call|apply|event|summit|partner|collab|research|news|about|contact|convocatoria|beca|oportun|iniciativa|lab/i;

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  return idx !== -1 && process.argv[idx + 1] ? process.argv[idx + 1] : undefined;
}

function loadSystemPrompt(): string {
  const localPrompt = path.resolve(process.cwd(), "prompts", "nikko.local.md");
  const examplePrompt = path.resolve(process.cwd(), "prompts", "nikko.example.md");
  const targetPath = fs.existsSync(localPrompt) ? localPrompt : examplePrompt;
  return fs.readFileSync(targetPath, "utf-8");
}

async function fetchHtml(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(12000),
      redirect: "follow",
    });
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) return null;
    return await res.text();
  } catch {
    return null;
  }
}

function extractSocialLinks(html: string): { linkedin: string | null; x: string | null } {
  const $ = cheerio.load(html);
  let linkedin: string | null = null;
  let x: string | null = null;

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    if (!href) return;
    if (!linkedin && /linkedin\.com\/(company|school|in)\//i.test(href)) {
      linkedin = href;
    }
    if (!x && /(twitter\.com|x\.com)\//i.test(href)) {
      x = href;
    }
  });

  return { linkedin, x };
}

function extractCleanText(html: string, maxChars: number): string {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe").remove();
  const title = $("title").text().trim();
  const body = $("body").text().replace(/\s+/g, " ").trim();
  return `TITLE: ${title}\n${body}`.slice(0, maxChars);
}

function extractCandidateLinks(baseUrl: string, html: string): string[] {
  const $ = cheerio.load(html);
  const origin = new URL(baseUrl).origin;
  const seen = new Set<string>([baseUrl.replace(/\/$/, "")]);
  const candidates: string[] = [];

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href")?.trim();
    const label = $(el).text().trim();
    if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) {
      return;
    }
    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.origin !== origin) return;
      const cleanUrl = `${resolved.origin}${resolved.pathname}`.replace(/\/$/, "");
      if (seen.has(cleanUrl)) return;
      if (HIGH_VALUE_PATH_REGEX.test(resolved.pathname) || HIGH_VALUE_PATH_REGEX.test(label)) {
        seen.add(cleanUrl);
        candidates.push(cleanUrl);
      }
    } catch {
      // ignore malformed URLs
    }
  });

  return candidates.slice(0, 6);
}

interface DossierResult {
  text: string;
  linkedin: string | null;
  x: string | null;
}

async function collectInstitutionDossier(target: TargetInstitution): Promise<DossierResult> {
  const normalizedUrl = target.website.startsWith("http")
    ? target.website
    : `https://${target.website}`;

  console.log(`🌐 Scouting homepage: ${normalizedUrl}`);
  const homeHtml = await fetchHtml(normalizedUrl);
  if (!homeHtml) {
    throw new Error(`Could not fetch homepage: ${normalizedUrl}`);
  }

  const social = extractSocialLinks(homeHtml);
  const sections: string[] = [
    `### HOMEPAGE (${normalizedUrl})\n${extractCleanText(homeHtml, 4000)}`,
  ];

  const subLinks = extractCandidateLinks(normalizedUrl, homeHtml);
  if (subLinks.length > 0) {
    console.log(`🔎 Key subpages found (${subLinks.length}):`);
    for (const link of subLinks) console.log(`   - ${link}`);

    const subResults = await Promise.all(
      subLinks.map(async (link) => {
        const html = await fetchHtml(link);
        if (!html) return null;
        return `### SUBPAGE (${link})\n${extractCleanText(html, 2000)}`;
      })
    );

    for (const block of subResults) {
      if (block) sections.push(block);
    }
  }

  return {
    text: sections.join("\n\n").slice(0, 12000),
    linkedin: social.linkedin,
    x: social.x,
  };
}

async function askNikko(
  target: TargetInstitution,
  dossier: DossierResult,
  model: string
): Promise<string> {
  const systemPrompt = `${loadSystemPrompt()}\n${JSON_OUTPUT_CONTRACT}`;
  const todayUtcIso = new Date().toISOString().slice(0, 10);

  const userMessage = `Fecha de hoy (UTC): ${todayUtcIso}
Institución: ${target.name}
Tipo en Atlas: ${target.type ?? "Por confirmar"}
Ubicación en Atlas: ${[target.city, target.country].filter(Boolean).join(", ") || "Por confirmar"}
URL base: ${target.website}
LinkedIn detectado en web: ${dossier.linkedin ?? "No detectado en la web"}
X/Twitter detectado en web: ${dossier.x ?? "No detectado"}

Contenido real extraído de la web:

${dossier.text}`;

  console.log(`🧠 Consulting Nikko (${model} via ${LLM_BASE_URL}, JSON mode)...`);

  const isLocalOllama = LLM_BASE_URL.includes("localhost:11434") || LLM_BASE_URL.includes("127.0.0.1:11434");

  const res = isLocalOllama
    ? await fetch(LLM_BASE_URL.replace(/\/v1\/?$/, "") + "/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          format: "json",
          stream: false,
          options: { temperature: 0.1, num_ctx: 16384 },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage },
          ],
        }),
        signal: AbortSignal.timeout(180000),
      })
    : await fetch(`${LLM_BASE_URL}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${LLM_API_KEY}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage },
          ],
        }),
        signal: AbortSignal.timeout(180000),
      });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Model error (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as {
    message?: { content?: string };
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = (data.message?.content ?? data.choices?.[0]?.message?.content)?.trim();
  if (!content) {
    throw new Error("Model returned an empty response.");
  }

  const parsed = JSON.parse(content) as NikkoRawResponse;
  const result = validateAndRenderDispatch(parsed, {
    url: target.website,
    linkedin: dossier.linkedin,
    x: dossier.x,
    todayUtcIso,
  });

  console.log(
    `🛡️ Deterministic UTC validator: ${result.keptCount} actionable kept, ${result.movedToDiscardedCount} expired/conflicting filtered.`
  );
  return result.markdown;
}

function pickFromAtlas(limit: number, offset: number, evalMode: boolean): TargetInstitution[] {
  const db = new DatabaseSync(ATLAS_DB_PATH, { readOnly: true });
  const view = evalMode ? "v_nikko_eval_set" : "v_nikko_queue";
  const rows = db
    .prepare(
      `SELECT id, name, type, country, city, website
       FROM ${view}
       ORDER BY id
       LIMIT ? OFFSET ?`
    )
    .all(limit, offset) as unknown as TargetInstitution[];
  db.close();
  return rows;
}

function resolveUniqueOutPath(dir: string, baseName: string): string {
  let candidate = path.join(dir, `${baseName}.md`);
  let counter = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${baseName}_v${counter}.md`);
    counter++;
  }
  return candidate;
}

async function main() {
  const manualUrl = getArg("--url");
  const manualName = getArg("--name");
  const evalMode = process.argv.includes("--eval");
  const limit = Number(getArg("--limit") || "1");
  const offset = Number(getArg("--offset") || "0");
  const model = getArg("--model") || LLM_MODEL;

  const targets: TargetInstitution[] = manualUrl
    ? [
        {
          id: "manual",
          name: manualName || new URL(manualUrl).hostname,
          type: null,
          country: null,
          city: null,
          website: manualUrl,
        },
      ]
    : pickFromAtlas(limit, offset, evalMode);

  fs.mkdirSync(SCANS_OUTPUT_DIR, { recursive: true });
  const today = new Date().toISOString().slice(0, 10);

  for (const target of targets) {
    const startedAt = Date.now();
    console.log(`\n🦊 Nikko starting mission: ${target.name}`);
    try {
      const dossier = await collectInstitutionDossier(target);
      const dispatch = await askNikko(target, dossier, model);

      const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
      const modelTag = model !== LLM_MODEL ? `_${slugify(model)}` : "";
      const baseName = `${today}_${slugify(target.name)}${modelTag}_nikko`;
      const outPath = resolveUniqueOutPath(SCANS_OUTPUT_DIR, baseName);
      fs.writeFileSync(outPath, dispatch + "\n", "utf-8");

      console.log(`✅ Dispatch saved in ${elapsedSec}s to: ${outPath}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`⚠️ Skipping ${target.name}: ${msg}`);
    }
  }
}

main().catch((err) => {
  console.error("❌ Nikko error:", err instanceof Error ? err.message : err);
  process.exit(1);
});
