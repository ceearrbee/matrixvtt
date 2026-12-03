/**
 * `helpTermCoverage.test.js` guards one direction: a registered term
 * must have a HelpIcon somewhere, so no copy goes dead. Nothing guarded
 * the other direction, and the gap showed: "ruleset" appeared in twenty
 * user-facing strings with one ⓘ on the setup wizard.
 *
 * A term's icon has to sit on every heading-level surface that uses the
 * word, and must not be gated on the state it explains.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

describe('help reaches the surfaces that use the word', () => {
  it('the ruleset picker in Settings explains itself, as the wizard does', () => {
    expect(read('src/ui/settings/RulesetSettings.jsx')).toMatch(/term: 'ruleset'/);
  });

  it('the composer OOC pill explains OOC, not just the side panel', () => {
    expect(read('src/ui/composer/dice-controls.jsx')).toMatch(/term: 'ooc'/);
  });
});
