import { audits } from '../../data/portfolio';

export type Severity = 'high' | 'medium' | 'low';

export const SEVERITIES: { id: Severity; label: string; prefix: string; rank: number; scale: string }[] = [
  {
    id: 'high',
    label: 'High',
    prefix: 'H',
    rank: 3,
    scale: 'Funds or protocol solvency are directly at risk, without unusual preconditions.',
  },
  {
    id: 'medium',
    label: 'Medium',
    prefix: 'M',
    rank: 2,
    scale: 'Loss or broken core behavior that depends on specific conditions or sequencing.',
  },
  {
    id: 'low',
    label: 'Low',
    prefix: 'L',
    rank: 1,
    scale: 'Limited impact: edge cases, hardening and defence in depth.',
  },
];

export const severityMeta = (id: Severity) => SEVERITIES.find((s) => s.id === id)!;

export interface Finding {
  /** H-01, M-07, L-03: severity prefix plus its number within that severity. */
  id: string;
  severity: Severity;
  /** 1-based position within its severity. */
  number: number;
  status: 'Remediated';
}

export const paymate = audits[0];

/**
 * One row per finding in the PayMate report. The engagement was private, so the
 * portfolio only publishes the counts: each row carries its identifier, severity
 * and status, and nothing about the issue itself.
 */
export const FINDINGS: Finding[] = SEVERITIES.flatMap((s) =>
  Array.from({ length: paymate.severity[s.id] }, (_, i) => ({
    id: `${s.prefix}-${String(i + 1).padStart(2, '0')}`,
    severity: s.id,
    number: i + 1,
    status: 'Remediated' as const,
  })),
);

export const TOTAL_FINDINGS = FINDINGS.length;

export const pipelineSteps = [
  { step: '01', title: 'Compiler Fact Extraction', desc: 'Parses Solidity/Cairo AST, storage slots, modifiers & external call graphs.' },
  { step: '02', title: 'Surface Risk Scoring', desc: 'Prioritizes capital-holding contracts, fixed-point math & privileged roles.' },
  { step: '03', title: 'Parallel Detection Lenses', desc: 'Runs specialized vulnerability agents concurrently across invariants & economics.' },
  { step: '04', title: 'Gated Verification', desc: 'Filters false positives with adversarial proof-of-concept validation.' },
  { step: '05', title: 'Code4rena Benchmarking', desc: 'Benchmarks recall & precision directly against official public audit reports.' },
];

export const chainSupport = [
  { chain: 'Solidity', status: 'Production' },
  { chain: 'Cairo', status: 'Preview' },
  { chain: 'Soroban', status: 'Planned' },
];

export type SectionId = 'overview' | 'findings' | 'pipeline' | 'focus' | 'platforms';

export const SECTION_LABEL: Record<SectionId, string> = {
  overview: 'Overview',
  findings: 'Findings',
  pipeline: 'Pipeline',
  focus: 'Focus Areas',
  platforms: 'Platforms',
};
