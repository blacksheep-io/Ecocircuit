export type Article = {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  readMinutes: number;
  body: string[];
  sources: { label: string; url: string }[];
  updatedAt: string;
  icon?: string;
};

/** Editorial resources; these are not seeded users, partners, or operational records. */
export const articles: Article[] = [
  {
    id: "guide-second-life",
    slug: "give-your-devices-a-second-life",
    title: "Before you recycle, consider a second life.",
    category: "Reuse & repair",
    excerpt: "A working device still has work to do. Make reuse your first question.",
    readMinutes: 3,
    icon: "refresh-cw",
    updatedAt: "2026-11-05",
    body: [
      "A device you no longer need may still be useful. Consider a suitable upgrade, repair, or donation before deciding to recycle it. Ask the recipient what they can accept, describe its condition honestly, and include the accessories it needs to work.",
      "Reuse keeps a whole product in service. Refurbishment restores a product so it can be used again. Recycling recovers materials from a product that has reached the end of its useful life. These are different outcomes; keeping them separate helps explain what happened to each device.",
      "In EcoCircuit, choose the condition that matches the device today. A submission is a request for assessment, not a guarantee that repair or recycling will be possible. The receiving organization records the final outcome after inspection.",
    ],
    sources: [
      { label: "US EPA — Electronics donation and recycling", url: "https://www.epa.gov/recycle/electronics-donation-and-recycling" },
      { label: "Ellen MacArthur Foundation — The circular economy in detail", url: "https://www.ellenmacarthurfoundation.org/the-circular-economy-in-detail-deep-dive" },
    ],
  },
  {
    id: "guide-batteries",
    slug: "batteries-need-a-separate-route",
    title: "Small battery. Extra care.",
    category: "Battery safety",
    excerpt: "Keep used lithium-ion batteries out of household bins and confirm acceptance first.",
    readMinutes: 3,
    icon: "battery-charging",
    updatedAt: "2026-11-05",
    body: [
      "Lithium-ion batteries and devices containing them should not go into household rubbish or ordinary recycling bins. Crushing or damage during collection can create a fire hazard, even when a battery seems discharged.",
      "For an intact, user-removable battery, follow the manufacturer's handling instructions. Protect exposed terminals with nonconductive tape and keep batteries separated, such as in individual plastic bags. Confirm that the receiving service accepts that battery type before you travel.",
      "Do not force open a sealed device or puncture, bend, or crush a battery. If a battery is swollen, leaking, damaged, or recalled, stop using it and ask the manufacturer or a qualified specialist for handling instructions. Do not place it in an ordinary pickup request without first discussing the damage with the receiving organization.",
      "EcoCircuit is a coordination tool; it does not provide emergency response or certify hazardous-material transport. A facility listing is not a guarantee that it can accept a damaged battery.",
    ],
    sources: [{ label: "US EPA — Used lithium-ion batteries", url: "https://www.epa.gov/recycle/used-lithium-ion-batteries" }],
  },
  {
    id: "guide-data",
    slug: "protect-your-data-before-handover",
    title: "Let the device go. Keep your data private.",
    category: "Data & privacy",
    excerpt: "Back up, sign out, and follow your device maker's erasure guidance before handover.",
    readMinutes: 4,
    icon: "shield-check",
    updatedAt: "2026-11-05",
    body: [
      "Back up the files you need and verify that the backup works before erasing a device. Follow the current manufacturer instructions for your exact model to remove accounts and personal information. Remove SIM cards and removable storage where the device design allows it.",
      "A factory reset removes local data on supported Android devices, but the steps and account-protection requirements vary. Use the manufacturer's instructions rather than assuming that deleting a few files or signing out of an app is sufficient.",
      "Think beyond phones and laptops: routers, printers, cameras, smart TVs, consoles, and external storage may also retain sensitive information. For a broken device or highly sensitive organizational data, discuss a documented sanitization or destruction service with an appropriate specialist. Do not attempt unsafe physical destruction at home.",
      "A photograph or collection confirmation in EcoCircuit is not a data-erasure certificate. Do not include passwords, account recovery codes, identity documents, or personal photos in your listing. Institutions should apply their own retention and information-security policies before releasing equipment.",
    ],
    sources: [
      { label: "Google — Reset your Android device to factory settings", url: "https://support.google.com/android/answer/6088915?hl=en" },
      { label: "Canadian Centre for Cyber Security — Sanitization and disposal of electronic devices", url: "https://www.cyber.gc.ca/en/guidance/sanitization-and-disposal-electronic-devices-itsap40006" },
    ],
  },
  {
    id: "guide-handover",
    slug: "prepare-for-a-responsible-handover",
    title: "A better handover starts with a few details.",
    category: "Responsible disposal",
    excerpt: "Check accepted items, condition, location, and arrangements before setting out.",
    readMinutes: 3,
    icon: "package-check",
    updatedAt: "2026-11-05",
    body: [
      "Contact the receiving organization before travelling. Confirm the device category, whether it accepts household or institutional equipment, opening times, charges, transport arrangements, and its data-handling process. A listing cannot replace that conversation.",
      "Describe the item accurately: device type, quantity, visible damage, missing components, and whether it powers on. Keep accessories together when they are useful for reuse. Back up and remove personal information before handover.",
      "Choose pickup or drop-off in EcoCircuit and give only the location information required for that request. A submitted request is not a confirmed collection appointment. Wait for an accepted assignment and agree practical arrangements with the operator.",
      "Record your submission reference and check its history. If arrangements change, cancel an eligible request or contact the operator before handing the item to someone else. Collection confirmation records custody; processing confirmation records the later outcome.",
    ],
    sources: [
      { label: "Wisconsin DNR — Preparing electronics for reuse or recycling", url: "https://dnr.wisconsin.gov/topic/Ecycle/Electronics.html" },
      { label: "US EPA — Electronics donation and recycling", url: "https://www.epa.gov/recycle/electronics-donation-and-recycling" },
    ],
  },
  {
    id: "guide-ewaste",
    slug: "why-the-loop-matters",
    title: "There is more to e-waste than an old device.",
    category: "E-waste essentials",
    excerpt: "Electronics contain useful materials. Safe collection helps keep their next chapter accountable.",
    readMinutes: 3,
    icon: "sprout",
    updatedAt: "2026-11-05",
    body: [
      "The Global E-waste Monitor 2024 estimated that the world generated 62 million tonnes of e-waste in 2022. Only 22.3% of that mass was documented as formally collected and recycled. These are global historical estimates, not EcoCircuit performance figures or estimates for Bangladesh.",
      "Improper e-waste processing can expose people and the environment to hazardous substances. WHO highlights particular risks to children and to communities near informal dismantling and dumping sites. Safe systems need trained people, suitable equipment, and responsible downstream handling.",
      "Digital records cannot solve the entire waste system. They can make a smaller, useful contribution: document the request, identify the responsible organization, record handover, and distinguish reuse, refurbishment, material recovery, and disposal.",
      "EcoCircuit reports what has been recorded in its own database. A platform total should never be presented as a national recycling rate or proof that all materials were recovered responsibly.",
    ],
    sources: [
      { label: "ITU and UNITAR — Global E-waste Monitor 2024 release", url: "https://www.itu.int/en/mediacentre/Pages/PR-2024-03-20-e-waste-recycling.aspx" },
      { label: "WHO — E-waste and child health", url: "https://www.who.int/news-room/facts-in-pictures/detail/e-waste-and-child-health" },
    ],
  },
  {
    id: "guide-measurement",
    slug: "what-your-impact-numbers-mean",
    title: "Good impact starts with honest measurement.",
    category: "Circular economy",
    excerpt: "A declared weight and a measured processing outcome tell different parts of the story.",
    readMinutes: 3,
    icon: "chart-no-axes-combined",
    updatedAt: "2026-11-05",
    body: [
      "A submission describes what someone intends to hand over. Its weight is a declaration or estimate until the operator measures it. A completed processing record documents the measured input and recorded outcome masses. These values should be labelled and reported separately.",
      "Reuse, refurbishment, and material recovery keep different kinds of value in circulation. EcoCircuit keeps those outcomes separate from disposal. Recording a high recovery mass does not by itself establish a verified lifecycle benefit.",
      "No generic kilograms-to-carbon, trees-saved, or energy-saved conversion is applied. Such claims need a specified device mix, counterfactual, treatment process, geography, credible factors, and uncertainty analysis.",
      "Use the dashboard to understand the records in your permitted scope. Zero means no qualifying records have been recorded. A missing denominator means a percentage is not yet meaningful. For research, inspect the methodology, reporting period, and data completeness before comparing organizations.",
    ],
    sources: [{ label: "Ellen MacArthur Foundation — Circular product and material loops", url: "https://www.ellenmacarthurfoundation.org/the-circular-economy-in-detail-deep-dive" }],
  },
  {
    id: "guide-bangladesh",
    slug: "responsible-electronics-in-bangladesh",
    title: "Build local trust, one documented handover at a time.",
    category: "Bangladesh",
    excerpt: "Know who receives your devices and distinguish platform approval from regulatory authorization.",
    readMinutes: 3,
    icon: "map-pin",
    updatedAt: "2026-11-05",
    body: [
      "Bangladesh's Government Press records the Hazardous Waste (E-waste) Management Rules, 2021 in the extraordinary gazette of 10 June 2021, S.R.O. 187-Law/2021. Organizations should consult the Department of Environment and the current applicable rules for their own activities.",
      "EcoCircuit's review of an organization is a platform approval step. It is not a government licence, environmental clearance, independent audit, or guarantee of compliance. Ask the operator for the authorizations and downstream evidence relevant to the work being offered.",
      "District, accepted device categories, contact details, and operating information help people find a practical route. Do not assume that a nearby collection point can process every device or handle damaged batteries. Confirm arrangements before bringing equipment.",
      "There are no fictional verified partners in EcoCircuit. When the directory is empty, that means no approved organization has been recorded yet. Operators can apply and administrators can review the application without implying a regulatory endorsement.",
    ],
    sources: [
      { label: "Bangladesh Government Press — Extraordinary Gazette, 10 June 2021", url: "https://www.dpp.gov.bd/bgpress/index.php/document/get_extraordinary/40075" },
      { label: "Department of Environment — Rules", url: "https://doe.gov.bd/pages/static-pages/6922dd5c933eb65569e14b89" },
    ],
  },
];
