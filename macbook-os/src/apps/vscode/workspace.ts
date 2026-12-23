import { stack } from '../../data/portfolio';

export type FileId = 'stack' | 'paymate' | 'cairo' | 'chainsec';
export type Language = 'solidity' | 'cairo' | 'json' | 'markdown';

export interface WorkspaceFile {
  id: FileId;
  name: string;
  /** Folders from the workspace root down to the file. */
  path: string[];
  language: Language;
  /** The label in the status bar's language picker. */
  languageLabel: string;
  /** The enclosing symbol shown as the last breadcrumb, if the file has one. */
  symbol?: string;
  content: string;
}

export const WORKSPACE_NAME = 'usman-workspace';

const readme = [
  '# Full-Stack Web3 & Security Stack',
  '',
  'Tools, languages, and chains I ship production systems with daily.',
  '',
  '- **Core**: daily production',
  '- **Working**: ship regularly',
  '',
  ...stack.flatMap((group) => [
    `## ${group.label}`,
    '',
    `> ${group.note}`,
    '',
    '| Skill | Tier |',
    '| :---- | :--- |',
    ...group.items.map((item) => `| ${item.name} | ${item.tier} |`),
    '',
  ]),
].join('\n');

export const FILES: Record<FileId, WorkspaceFile> = {
  stack: {
    id: 'stack',
    name: 'README.md',
    path: [],
    language: 'markdown',
    languageLabel: 'Markdown',
    content: readme,
  },
  paymate: {
    id: 'paymate',
    name: 'PayMatePool.sol',
    path: ['contracts', 'evm'],
    language: 'solidity',
    languageLabel: 'Solidity',
    symbol: 'PayMatePool',
    content: [
      '// SPDX-License-Identifier: MIT',
      'pragma solidity ^0.8.28;',
      '',
      '/// @title PayMate Liquidity Prefunding Pool (Conceptual Architecture)',
      '/// @author Usman Anwar — DeFa by InvoiceMate',
      '/// @notice Connects decentralized LP capital with PayFi settlement flows.',
      'contract PayMatePool {',
      '    uint256 public constant WAD = 1e18;',
      '    uint256 public totalPrincipalDeployed;',
      '    uint256 public treasuryReserve;',
      '',
      '    error ExceedsPoolLiquidity(uint256 requested, uint256 available);',
      '    error InvariantViolation(string reason);',
      '',
      '    /// @dev Invariant: liquidBalance + activePrincipal >= totalLPSharesValue',
      '    function _assertSolvencyInvariant(',
      '        uint256 liquidAssets,',
      '        uint256 outstandingPrincipal,',
      '        uint256 liabilities',
      '    ) internal pure {',
      '        if (liquidAssets + outstandingPrincipal < liabilities) {',
      '            revert InvariantViolation("SOLVENCY_BREACH");',
      '        }',
      '    }',
      '',
      '    /// @notice Pre-production audit: 16 unique findings (2 High, 10 Med, 4 Low)',
      '    ///         discovered via manual review + ChainSec multi-agent pipeline.',
      '}',
    ].join('\n'),
  },
  cairo: {
    id: 'cairo',
    name: 'cred_mate.cairo',
    path: ['contracts', 'starknet'],
    language: 'cairo',
    languageLabel: 'Cairo',
    symbol: 'ICredMateRegistry',
    content: [
      '/// CredMate — On-chain Credit & Verification on Starknet',
      '/// Built with Scarb + Starknet Foundry (Starknet Cohort)',
      '#[starknet::interface]',
      'pub trait ICredMateRegistry<TContractState> {',
      '    fn anchor_credit_commitment(',
      '        ref self: TContractState,',
      '        borrower: starknet::ContractAddress,',
      '        commitment_hash: felt252,',
      '        tier_score: u16,',
      '    );',
      '    fn verify_standing(',
      '        self: @TContractState,',
      '        borrower: starknet::ContractAddress,',
      '    ) -> bool;',
      '}',
      '',
      '#[starknet::contract]',
      'mod CredMateRegistry {',
      '    use starknet::ContractAddress;',
      '    use starknet::storage::{Map, StoragePointerReadAccess};',
      '',
      '    #[storage]',
      '    struct Storage {',
      '        commitments: Map<ContractAddress, felt252>,',
      '        standing_score: Map<ContractAddress, u16>,',
      '        verifier_authority: ContractAddress,',
      '    }',
      '}',
    ].join('\n'),
  },
  chainsec: {
    id: 'chainsec',
    name: 'chainsec.config.json',
    path: ['security'],
    language: 'json',
    languageLabel: 'JSON',
    content: [
      '{',
      '  "name": "ChainSec",',
      '  "author": "Usman Anwar (@usmananwar11)",',
      '  "repo": "https://github.com/usmananwar11/ChainSec",',
      '  "runtime": "Claude Code Plugin · Multi-Agent Audit Pipeline",',
      '  "chains": {',
      '    "solidity_evm": "production",',
      '    "starknet_cairo": "preview",',
      '    "stellar_soroban": "planned"',
      '  },',
      '  "pipelineStages": [',
      '    "1. Compiler-based AST & storage fact extraction",',
      '    "2. Automated contract surface risk scoring",',
      '    "3. Parallel vulnerability detection lenses",',
      '    "4. Gated adversarial verification & PoC check",',
      '    "5. Benchmark against official Code4rena reports"',
      '  ]',
      '}',
    ].join('\n'),
  },
};

export const FILE_IDS = Object.keys(FILES) as FileId[];

export const isFileId = (value: unknown): value is FileId => typeof value === 'string' && value in FILES;

export interface TreeFolder {
  kind: 'folder';
  /** Slash-joined path, used as the expansion key. */
  key: string;
  name: string;
  children: TreeNode[];
}
export interface TreeFile {
  kind: 'file';
  id: FileId;
}
export type TreeNode = TreeFolder | TreeFile;

/** The Explorer tree, built from each file's path: folders first, then files, both A to Z. */
export function buildTree(): TreeNode[] {
  const root: TreeFolder = { kind: 'folder', key: '', name: WORKSPACE_NAME, children: [] };
  FILE_IDS.forEach((id) => {
    let folder = root;
    FILES[id].path.forEach((segment) => {
      const key = folder.key ? `${folder.key}/${segment}` : segment;
      let next = folder.children.find((c): c is TreeFolder => c.kind === 'folder' && c.key === key);
      if (!next) {
        next = { kind: 'folder', key, name: segment, children: [] };
        folder.children.push(next);
      }
      folder = next;
    });
    folder.children.push({ kind: 'file', id });
  });
  const label = (n: TreeNode) => (n.kind === 'folder' ? n.name : FILES[n.id].name);
  const sort = (folder: TreeFolder) => {
    folder.children.sort((a, b) =>
      a.kind === b.kind ? label(a).localeCompare(label(b)) : a.kind === 'folder' ? -1 : 1,
    );
    folder.children.forEach((c) => c.kind === 'folder' && sort(c));
  };
  sort(root);
  return root.children;
}

export const ALL_FOLDER_KEYS = ['contracts', 'contracts/evm', 'contracts/starknet', 'security'];

export const filePath = (id: FileId) => [...FILES[id].path, FILES[id].name].join('/');
