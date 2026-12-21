// The page's screens that src/accessibility.test.tsx checks.
export type Screen = 'sample' | 'loaded' | 'function history' | 'error' | 'rate limit' | 'empty';

export interface KnownProblem {
  // The axe-core rule id, as the report names it.
  rule: string;
  screens: Screen[];
  // The open issue that fixes it.
  issue: string;
  why: string;
}

// Problems axe finds today. Each entry stays until its issue is fixed; the test fails when one no
// longer occurs, so remove it in the PR that fixes it. Do not add a new problem here without an issue.
export const KNOWN_PROBLEMS: KnownProblem[] = [];

// Rules axe leaves undecided on these screens ("incomplete" in its report). They are not switched
// off: axe still runs them, but it cannot give a verdict here, so each says what covers it instead.
// The test fails when axe leaves a rule undecided that is not listed.
export const UNDECIDED_RULES: { rule: string; why: string; coveredBy: string }[] = [
  {
    rule: 'color-contrast',
    why: 'jsdom does not render. Even in Chrome, axe leaves most text here undecided (125 elements on the sample screen, Chrome 150, 2026-12-19), because the scan-line overlay and translucent panels sit behind it.',
    coveredBy: 'A person, with a colour picker or a browser contrast checker, on the built page. Low-contrast text is issue #57.',
  },
  {
    rule: 'label-content-name-mismatch',
    why: 'Whether an accessible name contains the visible label is a judgement axe leaves to a person when the label is an icon or partly hidden.',
    coveredBy: 'Review: a control whose aria-label replaces its text must start with or contain the visible words.',
  },
];
