/**
 * Custom spell check words. Matching ignores case, and every list is always
 * active because a package does not say which vertical it belongs to.
 *
 * Add a word when it is approved copy that the dictionaries do not know.
 * Each vertical list holds only words the bundled dictionaries reject; the
 * seed words are common industry terms, not client brands.
 */

/** VDX product words and approved client brand names. */
export const BRAND_TERMS: readonly string[] = [
  "VDX",
  "Instream",
  "Showcase",
];

export const VERTICAL_TERMS: Readonly<Record<string, readonly string[]>> = {
  "Automotive": ["drivetrain", "powertrain", "lidar", "rideshare"],
  "Business Services": ["onboarding", "offboarding", "upskill", "upskilling", "fintech", "coworking"],
  "Consumer Products": ["haircare", "bodycare", "paraben", "parabens"],
  "Education": ["edtech", "homeschool", "microcredential", "microcredentials", "bootcamp", "bootcamps"],
  "Energy & Utilities": ["renewables", "decarbonization", "decarbonisation", "microgrid", "biofuel", "biofuels"],
  "Financial Services": ["crypto", "stablecoin", "robo-advisor", "preapproved"],
  "Food & Beverage": ["kombucha", "matcha", "probiotic", "prebiotic", "superfood", "superfoods", "snackable", "craveable"],
  "Government & Advocacy": ["changemaker", "changemakers"],
  "Industrial & Manufacturing": [],
  "Media & Entertainment": ["livestream", "livestreaming", "bingeable", "docuseries"],
  "Pharma": [
    "biosimilar", "biosimilars", "biologics", "formulary", "prescriber", "prescribers", "adjuvant",
    "monotherapy", "pharmacokinetics", "hepatotoxicity", "immunotherapy", "anaphylaxis", "comorbidities",
  ],
  "Real Estate & Home Services": ["homebuyer", "homebuyers", "walkthrough", "preapproval"],
  "Restaurants": ["customizable"],
  "Retail": ["preorder"],
  "Technology & Software": ["cybersecurity", "microservices", "chatbot", "chatbots"],
  "Telecom & Connectivity": ["Wi-Fi", "hotspot", "hotspots"],
  "Travel": ["staycation", "staycations", "glamping"],
};

export const CUSTOM_TERMS: readonly string[] = [...BRAND_TERMS, ...Object.values(VERTICAL_TERMS).flat()];
