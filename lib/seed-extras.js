// Source-backed fields layered on data/targets.csv when the database is first created.
// Audited 2026-12-11: every URL below was fetched and its content checked. Anything not confirmed is left blank.
// Websites were included only where the fetched page clearly belongs to the company.

export const EXTRAS = {
  'boba bhai': {
    website: 'https://www.bobabhai.com/',
    confirmationSourceUrl: 'https://yourstory.com/2026/11/boba-bhai-raises-18-million-in-series-b-round',
    expansionSourceUrl: 'https://indianstartupnews.com/funding/bubble-tea-chain-boba-bhai-raises-18-million-eyes-250-300-outlets-within-12-months-12823439',
    expansionHighlight: '250-300 outlets planned over the next 12 months',
    expansionTags: ['outlets'], marketFit: 'in', channel: 'Email (CFO), then LinkedIn',
  },
  'shree anandhaas': {
    website: 'https://anandhaassweets.com/', hq: 'Coimbatore, Tamil Nadu',
    confirmationSourceUrl: 'https://dealroom.co/news/173459-sweets-chain-shree-anandhaas-raises-11-7m-series-b-at-228m-valuation/',
    expansionTags: [], marketFit: 'weak', channel: 'Email',
    notes: 'Round sources describe the existing outlet chain but state no expansion plan. Confirm expansion before outreach.',
  },
  giva: {
    hq: 'Bengaluru',
    confirmationSourceUrl: 'https://yourstory.com/2026/11/jewellery-brand-giva-raises-100-million-from-multiples-pe',
    expansionSourceUrl: 'https://inc42.com/buzz/giva-raises-₹975-cr-led-by-multiples-pe-eyes-160-new-stores-in-fy27/',
    expansionHighlight: '160 new stores planned for FY27',
    expansionTags: ['stores', 'manufacturing'], marketFit: 'in', channel: 'LinkedIn',
    notes: 'Website not recorded: giva.co loads but its page text could not be matched to the company.',
  },
  'fatehpuria hygiene': {
    confirmationSourceUrl: 'https://www.dealstreetasia.com/stories/fatehpuria-hygiene-recove-ventures-501458/',
    expansionSourceUrl: 'https://yourstory.com/2026/11/fatehpuria-hygiene-secures-rs-100-cr-first-equity-fundraise',
    expansionTags: ['warehousing'], marketFit: 'off', channel: 'LinkedIn',
    notes: 'Entrackr describes it as a trade, supply chain and fulfilment company, not a consumer brand. Kept for reference; recommend replacing.',
  },
  boldfit: {
    website: 'https://www.boldfit.com/',
    confirmationSourceUrl: 'https://dealroom.co/news/161713-india-s-boldfit-raises-41-8m-series-b-led-by-bharat-value-fund/',
    expansionSourceUrl: 'https://inc42.com/buzz/d2c-brand-boldfit-raises-₹400-cr-from-bharat-value-fund-for-retail-expansion/',
    expansionHighlight: 'its retail expansion', expansionTags: ['stores'], marketFit: 'in', channel: 'LinkedIn',
  },
  troovy: {
    hq: 'Gurugram',
    confirmationSourceUrl: 'https://india.entrepreneur.com/business-news/troovy-raises-rs-100-crore-in-series-b-round-led-by-fireside-ventures',
    expansionSourceUrl: 'https://inc42.com/buzz/healthy-snacking-brand-troovy-bags-₹100-cr-to-expand-offline-presence-enter-new-categories/',
    expansionHighlight: 'manufacturing, quick commerce and offline distribution all scaling',
    expansionTags: ['offline', 'quick-commerce', 'manufacturing'], marketFit: 'in', channel: 'LinkedIn',
  },
  'ace blend': {
    website: 'https://aceblend.com/',
    confirmationSourceUrl: 'https://inc42.com/buzz/ace-blend-raises-9-9-mn-to-fund-clinical-trials-expand-nutrition-portfolio/',
    expansionTags: [], marketFit: 'weak', channel: 'Email',
    notes: 'Funds are for clinical trials and portfolio expansion; no store or quick-commerce expansion in sources.',
  },
  theater: {
    hq: 'Mumbai',
    confirmationSourceUrl: 'https://entrackr.com/snippets/niveshaay-leads-rs-75-cr-series-a-round-in-fashion-brand-theater-12515108',
    expansionSourceUrl: 'https://inc42.com/buzz/d2c-fashion-startup-bags-%E2%82%B975-cr-to-expand-offline/',
    expansionHighlight: 'offline expansion across Tier 1 and Tier 2 cities',
    expansionTags: ['offline', 'stores'], marketFit: 'in', channel: 'LinkedIn',
  },
  'the croffle guys': {
    hq: 'Mumbai',
    confirmationSourceUrl: 'https://www.indianstartuptimes.com/news/the-croffle-guys-raises-rs-14-crore-led-by-v3-ventures-at-rs-100-crore-valuation/',
    expansionSourceUrl: 'https://www.localsamosa.com/news/the-croffle-guys-raises-funding-12779102',
    expansionHighlight: 'plans to add more than 40 outlets, mainly in Mumbai and Delhi',
    expansionTags: ['outlets'], marketFit: 'in', channel: 'LinkedIn',
  },
  basil: {
    confirmationSourceUrl: 'https://www.bwdisrupt.com/article/basil-bags-rs-60-cr-in-series-a-round-from-vertex-ventures-existing-investor-637361',
    expansionSourceUrl: 'https://inc42.com/buzz/d2c-lunchbox-brand-basil-raises-%E2%82%B960-cr-to-expand-into-new-categories/',
    expansionHighlight: 'its push across quick commerce and offline channels',
    expansionTags: ['quick-commerce', 'offline'], marketFit: 'in', channel: 'LinkedIn',
    notes: 'Online-first brand; quick commerce and offline are named as channels to strengthen, not a store roll-out.',
  },
  henfruit: {
    confirmationSourceUrl: 'https://india.entrepreneur.com/?p=101729',
    expansionSourceUrl: 'https://inc42.com/?p=581131',
    expansionHighlight: 'widening online and offline distribution across India',
    expansionTags: ['offline'], marketFit: 'weak', channel: 'LinkedIn',
    notes: 'Distribution-led FMCG brand (no own stores in sources).',
  },
  comet: {
    confirmationSourceUrl: 'https://india.entrepreneur.com/business-news/comet-raises-inr-100-cr-in-series-b-round-led-by-verlinvest',
    expansionSourceUrl: 'https://inc42.com/buzz/d2c-sneaker-brand-comet-raises-%e2%82%b9100-cr-to-expand-offline-presence/',
    expansionHighlight: 'its retail expansion', expansionTags: ['stores', 'offline'], marketFit: 'in', channel: 'LinkedIn',
  },
};
