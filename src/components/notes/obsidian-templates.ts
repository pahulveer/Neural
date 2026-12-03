export interface SlashCommandItem {
  id: string;
  category: "Callout" | "Block" | "Template";
  label: string;
  hint: string;
  snippet: string;
  /** Optional cursor offset from start of inserted snippet */
  cursorOffset?: number;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  // Callouts
  {
    id: "callout-note",
    category: "Callout",
    label: "Note Callout",
    hint: "> [!NOTE]",
    snippet: "> [!NOTE] Note\n> ",
  },
  {
    id: "callout-tip",
    category: "Callout",
    label: "Tip Callout",
    hint: "> [!TIP]",
    snippet: "> [!TIP] Tip\n> ",
  },
  {
    id: "callout-warning",
    category: "Callout",
    label: "Warning Callout",
    hint: "> [!WARNING]",
    snippet: "> [!WARNING] Warning\n> ",
  },
  {
    id: "callout-bug",
    category: "Callout",
    label: "Bug Callout",
    hint: "> [!BUG]",
    snippet: "> [!BUG] Bug\n> ",
  },
  // Blocks
  {
    id: "block-code",
    category: "Block",
    label: "Code Block",
    hint: "```lang",
    snippet: "```ts\n\n```",
    cursorOffset: 6,
  },
  {
    id: "block-math",
    category: "Block",
    label: "KaTeX Math Block",
    hint: "$$ ... $$",
    snippet: "$$\n\n$$",
    cursorOffset: 3,
  },
  {
    id: "block-table",
    category: "Block",
    label: "Markdown Table",
    hint: "| Col | Col |",
    snippet:
      "| Metric | Baseline | Variant |\n| :--- | :--- | :--- |\n| Latency | 12ms | 9ms |",
  },
  {
    id: "block-checklist",
    category: "Block",
    label: "Checklist",
    hint: "- [ ] Task",
    snippet: "- [ ] ",
  },
  // Templates
  {
    id: "tpl-spec",
    category: "Template",
    label: "System Spec",
    hint: "Architecture & constraints",
    snippet: `# System Specification

> [!ABSTRACT] Summary
> Concise overview of the component, its responsibilities, and non-goals.

## 1. Architecture & Interfaces
- **Inputs:** 
- **Outputs:** 
- **Related:** [[]]

## 2. Constraints & Trade-offs
- [ ] Verify latency budget
- [ ] Confirm failure recovery path

## 3. Open Questions
- 
`,
  },
  {
    id: "tpl-experiment",
    category: "Template",
    label: "Experiment Log",
    hint: "Hypothesis, setup, metrics",
    snippet: `# Experiment Log

> [!NOTE] Hypothesis
> State the falsifiable hypothesis and expected effect size.

## Setup & Parameters
- **Dataset / Env:** 
- **Metric:** 
- **Formula:**
$$
\\mathcal{L} = \\frac{1}{N} \\sum_{i=1}^{N} \\ell(y_i, \\hat{y}_i)
$$

## Observations
- [ ] Run baseline
- [ ] Run ablation

## Conclusion
- 
`,
  },
  {
    id: "tpl-postmortem",
    category: "Template",
    label: "Bug Post-Mortem",
    hint: "Root cause & remediation",
    snippet: `# Bug Post-Mortem

> [!BUG] Incident Summary
> What broke, user impact, and detection time.

## Timeline
- **Detected:** 
- **Mitigated:** 
- **Resolved:** 

## Root Cause
Describe the underlying technical cause.

## Action Items
- [ ] Add regression test
- [ ] Update monitoring / alerts
`,
  },
  {
    id: "tpl-paper",
    category: "Template",
    label: "Paper Breakdown",
    hint: "Claims, method, critique",
    snippet: `# Paper Breakdown

> [!IMPORTANT] Core Contribution
> One-paragraph synthesis of the paper's key claim.

## Methodology
1. 
2. 

## Key Equations
$$
\\text{Attention}(Q, K, V) = \\text{softmax}\\left(\\frac{QK^T}{\\sqrt{d_k}}\\right)V
$$

## Strengths & Limitations
- **Strengths:** 
- **Limitations:** 
- **Follow-up:** [[]]
`,
  },
];
