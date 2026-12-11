import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './store.js';
import { CANONICAL_HEADERS } from './import.js';

export function buildPrompt(config) {
  const tpl = fs.readFileSync(path.join(ROOT, 'prompts', 'research.template.md'), 'utf8');
  const list = (a) => (Array.isArray(a) ? a.join(', ') : String(a || ''));
  const vars = {
    marketName: config.marketName, description: config.description, geography: config.geography,
    industries: list(config.industries), stages: list(config.stages),
    dateStart: config.dateStart, dateEnd: config.dateEnd,
    expansionSignals: list(config.expansionSignals), financeRoles: list(config.financeRoles),
    minCompanies: config.minCompanies, maxCompanies: config.maxCompanies,
    verificationRules: (config.verificationRules || []).map((r) => `- ${r}`).join('\n'),
    twoSourceRule: config.requireTwoSources === false ? '' : '- Funding claims without a second independent source must be flagged "Single source".',
    columns: CANONICAL_HEADERS.join(','),
    extraInstructions: config.extraInstructions ? `\n## Extra instructions\n${config.extraInstructions}\n` : '',
  };
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in vars ? String(vars[k] ?? '') : ''));
}
