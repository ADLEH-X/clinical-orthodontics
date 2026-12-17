/**
 * OrthoClinical — Gemini Clinical Search Interpreter (Vercel Serverless Function)
 *
 * Uses the Google Gemini Interactions API (v1beta, Api-Revision 2026-05-20) with structured
 * JSON schema output to translate everyday chairside orthodontic questions and clinical scenarios
 * into high-recall PubMed Boolean queries, expanded orthodontic synonyms, and suggested facets.
 *
 * Models: gemini-3.5-flash-lite (fast minimal thinking) -> fallback gemini-4-hydrogen (low thinking).
 */

const INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const API_REVISION = "2026-05-20";

const MODEL_CHAIN = [
  { model: "gemini-3.5-flash-lite", thinkingLevel: "minimal" },
  { model: "gemini-4-hydrogen", thinkingLevel: "low" }
];

const VALID_CATEGORIES = new Set([
  "all",
  "class-ii",
  "class-iii",
  "vertical",
  "transverse",
  "impactions",
  "aligners",
  "tads",
  "fixed-mechanics",
  "interdisciplinary",
  "retention-safety"
]);

const VALID_STAGES = new Set([
  "all",
  "Growing / Mixed Dentition",
  "Adolescent",
  "Adult / Non-Growing"
]);

const VALID_MECHANICS = new Set([
  "all",
  "Fixed Appliances",
  "Clear Aligners",
  "TADs / Skeletal Anchorage",
  "Orthopedic / Functional",
  "Surgical / Interdisciplinary",
  "Retention / Preventive"
]);

const VALID_EVIDENCE = new Set([
  "all",
  "Guideline / Meta-Analysis",
  "Systematic Review",
  "Randomized Trial (RCT)",
  "Clinical Cohort / Comparative",
  "Case Protocol"
]);

const INTERPRETATION_SCHEMA = {
  type: "object",
  properties: {
    clinicalIntent: {
      type: "string",
      description: "Concise 1-sentence clinical interpretation of what the orthodontist wants to know."
    },
    pubmedBoolean: {
      type: "string",
      description:
        "Valid high-recall PubMed Boolean expression combining OR-grouped academic synonyms with [tiab] or [Mesh] tags and at most 2-3 AND groups. Omit outer orthodontics filter."
    },
    expandedKeywords: {
      type: "array",
      items: { type: "string" },
      description: "4 to 8 concise academic orthodontic keywords, synonyms, or appliance terms."
    },
    suggestedCategory: {
      type: "string",
      enum: [...VALID_CATEGORIES]
    },
    suggestedStage: {
      type: "string",
      enum: [...VALID_STAGES]
    },
    suggestedMechanics: {
      type: "string",
      enum: [...VALID_MECHANICS]
    },
    suggestedEvidence: {
      type: "string",
      enum: [...VALID_EVIDENCE]
    },
    chairsideFocus: {
      type: "string",
      description:
        "Concise 1-sentence summary of the key clinical variables, appliances, or outcome metrics relevant to this search."
    },
    relatedQueries: {
      type: "array",
      items: { type: "string" },
      description: "3 concise follow-up clinical orthodontic queries a practitioner might also search."
    }
  },
  required: [
    "clinicalIntent",
    "pubmedBoolean",
    "expandedKeywords",
    "suggestedCategory",
    "suggestedStage",
    "suggestedMechanics",
    "suggestedEvidence",
    "chairsideFocus",
    "relatedQueries"
  ]
};

const SYSTEM_INSTRUCTION = `You are a board-certified clinical orthodontist and medical literature librarian.
An orthodontist typed a search query (which may use casual chairside phrasing, lay terms, clinical shorthand, patient complaints, typos, or brand names) into an evidence-based orthodontics literature workbench.

Translate their query into:
1. A clear 1-sentence clinical interpretation (clinicalIntent).
2. A high-recall, valid NCBI PubMed Boolean expression (pubmedBoolean):
   - Use ONLY standard PubMed syntax: parentheses (), AND, OR, double quotes for phrases, and [tiab] or [Mesh] tags (for example: ("gingival display"[tiab] OR "gummy smile"[tiab] OR "vertical maxillary excess"[tiab]) AND (intrusion[tiab] OR miniscrew*[tiab])).
   - Group synonyms cleanly with OR; keep AND groups to 1-3 broad clinical concepts so recall stays strong (do NOT over-constrain or include an outer "orthodont*[tiab]" clause—the caller already wraps the global orthodontics filter).
   - If the user asks for "non-surgical" / "without surgery" / "camouflage", include ("non-surgical"[tiab] OR nonsurgical[tiab] OR camouflage[tiab] OR miniscrew*[tiab]) rather than heavy NOT exclusions unless clearly warranted.
3. 4 to 8 academic search terms/synonyms (expandedKeywords) for ranking local offline articles.
4. Matching category, patient growth stage, mechanics, and evidence level filters (use "all" unless clearly implied).
5. A brief 1-sentence chairside clinical orientation (chairsideFocus) without inventing fake study results.
6. Three helpful related clinical search queries (relatedQueries).`;

function readBodySafe(req) {
  if (req.body && typeof req.body === "object") return Promise.resolve(req.body);
  if (typeof req.body === "string") {
    try {
      return Promise.resolve(JSON.parse(req.body));
    } catch (_) {
      return Promise.resolve({});
    }
  }
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 32768) raw = raw.slice(0, 32768);
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

function extractInteractionText(data) {
  if (!data || typeof data !== "object") return "";
  if (Array.isArray(data.steps)) {
    const parts = [];
    for (const step of data.steps) {
      if (step && step.type === "model_output" && Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item && item.type === "text" && typeof item.text === "string") {
            parts.push(item.text);
          }
        }
      }
    }
    if (parts.length > 0) return parts.join("\n");
  }
  if (typeof data.output_text === "string") return data.output_text;
  if (Array.isArray(data.outputs) && data.outputs.length > 0) {
    const last = data.outputs[data.outputs.length - 1];
    if (last && typeof last.text === "string") return last.text;
  }
  return "";
}

function sanitizePubMedBoolean(raw) {
  let clean = String(raw || "")
    .replace(/```[a-z]*\s*/gi, "")
    .replace(/```/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";

  const quotes = (clean.match(/"/g) || []).length;
  if (quotes % 2 !== 0) {
    clean = clean.replace(/"/g, "");
  }

  let depth = 0;
  let balanced = "";
  for (const ch of clean) {
    if (ch === "(") {
      depth++;
      balanced += ch;
    } else if (ch === ")") {
      if (depth > 0) {
        depth--;
        balanced += ch;
      }
    } else {
      balanced += ch;
    }
  }
  while (depth > 0) {
    balanced += ")";
    depth--;
  }

  return balanced.trim();
}

function normalizeInterpretation(parsed, rawQuery) {
  const kwList = Array.isArray(parsed?.expandedKeywords)
    ? parsed.expandedKeywords.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 8)
    : [];
  const relList = Array.isArray(parsed?.relatedQueries)
    ? parsed.relatedQueries.map((s) => String(s || "").trim()).filter(Boolean).slice(0, 3)
    : [];

  return {
    clinicalIntent: String(parsed?.clinicalIntent || `Clinical literature matching "${rawQuery}".`).trim(),
    pubmedBoolean: sanitizePubMedBoolean(parsed?.pubmedBoolean || ""),
    expandedKeywords: kwList,
    suggestedCategory: VALID_CATEGORIES.has(parsed?.suggestedCategory) ? parsed.suggestedCategory : "all",
    suggestedStage: VALID_STAGES.has(parsed?.suggestedStage) ? parsed.suggestedStage : "all",
    suggestedMechanics: VALID_MECHANICS.has(parsed?.suggestedMechanics) ? parsed.suggestedMechanics : "all",
    suggestedEvidence: VALID_EVIDENCE.has(parsed?.suggestedEvidence) ? parsed.suggestedEvidence : "all",
    chairsideFocus: String(parsed?.chairsideFocus || "").trim(),
    relatedQueries: relList
  };
}

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    return res.status(200).json({
      configured: Boolean((process.env.GEMINI_API_KEY || "").trim()),
      models: MODEL_CHAIN.map((m) => m.model),
      api: "interactions-v1beta"
    });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: { message: "Method not allowed" } });
  }

  const userKeyHeader = req.headers?.["x-gemini-user-key"] || req.headers?.["X-Gemini-User-Key"] || "";
  const apiKey = String(process.env.GEMINI_API_KEY || userKeyHeader || "").trim();

  if (!apiKey) {
    return res.status(503).json({
      error: {
        code: "NO_API_KEY",
        message: "GEMINI_API_KEY is not configured on the server"
      }
    });
  }

  const body = await readBodySafe(req);
  const query = String(body?.query || "").trim();
  if (query.length < 2 || query.length > 320) {
    return res.status(400).json({
      error: { message: "Search query must be between 2 and 320 characters." }
    });
  }

  const activeCategory = String(body?.activeCategory || "all").trim();
  const activeStage = String(body?.activeStage || "all").trim();
  const activeMechanics = String(body?.activeMechanics || "all").trim();

  const promptInput = [
    `Practitioner search query: "${query}"`,
    activeCategory && activeCategory !== "all" ? `Current active category filter: ${activeCategory}` : "",
    activeStage && activeStage !== "all" ? `Current active patient stage filter: ${activeStage}` : "",
    activeMechanics && activeMechanics !== "all" ? `Current active mechanics filter: ${activeMechanics}` : ""
  ]
    .filter(Boolean)
    .join("\n");

  let lastStatus = 502;
  let lastErrorMsg = "Gemini request failed";

  for (const cfg of MODEL_CHAIN) {
    try {
      const upstream = await fetch(INTERACTIONS_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
          "Api-Revision": API_REVISION
        },
        body: JSON.stringify({
          model: cfg.model,
          input: promptInput,
          system_instruction: SYSTEM_INSTRUCTION,
          store: false,
          generation_config: {
            thinking_level: cfg.thinkingLevel,
            temperature: 0.15
          },
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: INTERPRETATION_SCHEMA
          }
        })
      });

      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        lastStatus = upstream.status;
        lastErrorMsg = data?.error?.message || data?.message || `Upstream HTTP ${upstream.status}`;
        if (upstream.status === 401 || upstream.status === 403) {
          return res.status(upstream.status).json({ error: { message: lastErrorMsg } });
        }
        continue;
      }

      const rawText = extractInteractionText(data)
        .replace(/^```json\s*/i, "")
        .replace(/^```\s*/i, "")
        .replace(/\s*```$/i, "")
        .trim();

      if (!rawText) {
        lastStatus = 502;
        lastErrorMsg = "Empty model output";
        continue;
      }

      const parsed = JSON.parse(rawText);
      const interpretation = normalizeInterpretation(parsed, query);
      if (!interpretation.pubmedBoolean) {
        lastStatus = 502;
        lastErrorMsg = "Model did not return a PubMed Boolean clause";
        continue;
      }

      return res.status(200).json({
        source: "gemini",
        model: cfg.model,
        interpretation
      });
    } catch (err) {
      lastStatus = 502;
      lastErrorMsg = err?.message || "Upstream Gemini request failed";
    }
  }

  return res.status(lastStatus).json({
    error: { message: lastErrorMsg }
  });
};
