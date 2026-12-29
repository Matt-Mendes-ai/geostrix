// TASKS.csv #4195 (Kendal review, from #4182) — the lab certificate says '<1' for a rock sample, the sample table holds a bare number: the samples matched to a certificate
// are offered the certificate's below-detection flags (a '<x' result is stored at x / 2 with the element in sample.bdl, as the import does). Only a result the table
// holds at or under the limit (a number that can be the limit, or half of it) is offered; one above the limit contradicts the certificate and is left alone.
import { qualifierOf } from "./assayFlags.js"; // TASKS.csv #6017
const LIMIT_SLACK = 1.000001;
// samples: surface samples; flagged: { sampleId: { symbol: half the certificate's limit } } (qcFromCertificates) -> [{ sample_id, items: [{ symbol, half }] }]
export function flagsToOffer(samples, flagged) {
  const out = [];
  for (const s of samples || []) {
    const f = flagged?.[String(s.sample_id || "").trim()];
    if (!f) continue;
    const items = [];
    for (const [symbol, half] of Object.entries(f)) {
      const v = s.values?.[symbol];
      if (!Number.isFinite(v) || !Number.isFinite(half) || half <= 0 || qualifierOf(s, symbol)) continue; // '>': #6017
      if (v <= 2 * half * LIMIT_SLACK) items.push({ symbol, half });
    }
    if (items.length) out.push({ sample_id: String(s.sample_id).trim(), items });
  }
  return out;
}
export const offerCount = (offer) => (offer || []).reduce((n, o) => n + o.items.length, 0);
// the samples with the offered results set to half the limit and listed in bdl (the same array when nothing applies)
export function applyFlags(samples, offer) {
  const by = new Map((offer || []).map((o) => [o.sample_id, o.items]));
  if (!by.size) return samples;
  return samples.map((s) => {
    const items = by.get(String(s.sample_id || "").trim());
    if (!items) return s;
    const values = { ...(s.values || {}) }, bdl = [...(s.bdl || [])];
    for (const { symbol, half } of items) { values[symbol] = half; if (!bdl.includes(symbol)) bdl.push(symbol); }
    return { ...s, values, bdl };
  });
}
// ids for a sentence: the first few, then an ellipsis
export const idsText = (ids, max = 6) => { const a = [...new Set((ids || []).map((x) => String(x).trim()).filter(Boolean))]; return a.slice(0, max).join(", ") + (a.length > max ? ", …" : ""); };
