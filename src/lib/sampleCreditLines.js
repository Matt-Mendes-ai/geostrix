// TASKS.csv #5706 / #5712 — every sample's data credit, one source each: the loaders keep these strings with the project (project.dataCredit,
// printed by Layout's {credits}) and the sample list shows the same ones. Project text, English: a credit is a statement, not translated.
// Lazy: the loaders are, and the list imports this when it shows.
import { waCredit, MACPASS_CREDIT } from "./sampleCredits.js"; // TASKS.csv #3496
import { ROUYN_CREDIT, WA_UG_CREDIT } from "./sampleCreditsQc.js"; // TASKS.csv #5215 B5, #5457

const GA_TMI = "magnetics © Commonwealth of Australia (Geoscience Australia), TMI Grid of Australia 2019, CC BY 4.0";
const gsq = (reports) => `© State of Queensland, Geological Survey of Queensland open-file report ${reports}, CC BY 4.0`;
// BC's report data is downloaded, not bundled: these three keep no credit with the project, the list names the report
const bc = (report) => `BC assessment report #${report}`;

export const SAMPLE_CREDITS = {
  wa_gold: waCredit("A122506"), wa_wallaby: WA_UG_CREDIT, wa_zinc_copper: waCredit("A77713"), wa_lead_zinc: waCredit("A91581"), wa_uranium: waCredit("A87304"),
  wa_iron: `${waCredit("A119232")}; ${GA_TMI}`,
  qld_century: `© State of Queensland (Geological Survey of Queensland), CC BY 4.0; ${GA_TMI}`,
  gsq_cloncurry: gsq("cr103990"), gsq_carbo_creek: gsq("cr107430 and cr078224"), gsq_altia_south: gsq("cr105798"), gsq_black_mountain: gsq("cr046541"), gsq_edinburgh_park: gsq("cr058516"),
  geomet: "GeoMet dataset, Hoffimann and others (IMPA, UFMG and Vale S.A.), doi.org/10.5281/zenodo.7051975, CC BY 4.0",
  yk_macpass: MACPASS_CREDIT,
  fi_lapland: "Contains material from Rock geochemical data of Finland and Bedrock of Finland 1:1 000 000 © Geological Survey of Finland, CC BY 4.0",
  qc_rouyn_noranda: ROUYN_CREDIT,
  mount_raymond: "Contains information licensed under the Open Government Licence – Canada: Geological Survey of Canada, Canadian Geoscience Map 71; Canadian Digital Elevation Model, Natural Resources Canada",
  perk: "Mapping: BC Geological Survey, ARIS assessment report 42317. Terrain produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.",
  blake: "Contains information licensed under the Open Government Licence – Canada (Geological Survey of Canada, Natural Resources Canada)",
  osborne: "Contains data © Commonwealth of Australia (Geoscience Australia), survey P1029; processed by Leonardo Uieda and Mariana Gomez (Fatiando a Terra), CC BY 4.0",
  silvertip: bc(42807), harry: bc(37584), woodjam: bc(41597),
};
