// TASKS.csv #5215 — what a learning path needs but must not pay for at startup (paths are listed by Find and the Tasks chip, so they load early): each sample's credit line, and the Model
// guide's own reading of a project. Imported only by LearnHost (a lazy chunk), which installs the reader paths.js hands to model.js.
import { MACPASS_CREDIT } from "../sampleCredits.js";
import { WA_CREDIT, BLAKE_CREDIT } from "./credits.js";
import { ROUYN_CREDIT } from "../sampleCreditsQc.js";
import { projectCredits } from "../credits.js";
import { guideFacts } from "../guide/guideFacts.js";
import { guideStatus } from "../guide/guideSteps.js";
import { READ } from "./read.js";

const CREDITS = { yk_macpass: MACPASS_CREDIT, wa_gold: WA_CREDIT, qc_rouyn_noranda: ROUYN_CREDIT, blake: BLAKE_CREDIT }; // a SAMPLE_RANK id -> its credit word for word
READ.credits = (store) => projectCredits(store.terrain, store.rasters, store.project?.dataCredit); // #5215 B5: path 5's "Data credit" step
export const creditOf = (sampleId) => CREDITS[sampleId] || "";
READ.guide = (store, id) => guideStatus(guideFacts(store), store.modelGuide || {}).steps.find((x) => x.id === id)?.state;
