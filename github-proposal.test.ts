import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isMatchingProposalContent, isMatchingProposalPullRequest } from './lib/seo/github-proposal.ts'

const expected = {
  repositoryOwner: 'acme',
  repositoryName: 'website',
  baseBranch: 'main',
  headBranch: 'rank-riot/seo-draft-1',
  filePath: '.rank-riot/proposals/draft-1.json',
  scanId: 'scan-1',
  findingId: 'finding-1',
  title: 'Review SEO content proposal for example.com',
}

function candidate(overrides: Record<string, unknown> = {}) {
  return {
    number: 42,
    html_url: 'https://github.com/acme/website/pull/42',
    title: expected.title,
    body: [
      '- Scan: `scan-1`',
      '- Finding: finding-1',
      '- Proposal file: `.rank-riot/proposals/draft-1.json`',
    ].join('\n'),
    head: { ref: expected.headBranch, repo: { full_name: 'acme/website' } },
    base: { ref: expected.baseBranch },
    ...overrides,
  }
}

describe('reviewed GitHub proposal recovery matching', () => {
  it('recovers only when the existing GitHub file exactly matches approved content', () => {
    const expectedContent = '{"approved":true}\n'
    assert.equal(isMatchingProposalContent(Buffer.from(expectedContent).toString('base64'), expectedContent), true)
    assert.equal(isMatchingProposalContent(Buffer.from('{"approved":false}\n').toString('base64'), expectedContent), false)
    assert.equal(isMatchingProposalContent('not base64!', expectedContent), false)
  })

  it('accepts only the expected proposal pull request in the expected repository', () => {
    assert.equal(isMatchingProposalPullRequest(candidate(), expected), true)
  })

  it('rejects a different repository, branch, base, or proposal artifact', () => {
    assert.equal(isMatchingProposalPullRequest(candidate({ head: { ref: expected.headBranch, repo: { full_name: 'other/website' } } }), expected), false)
    assert.equal(isMatchingProposalPullRequest(candidate({ head: { ref: 'attacker-branch', repo: { full_name: 'acme/website' } } }), expected), false)
    assert.equal(isMatchingProposalPullRequest(candidate({ base: { ref: 'production' } }), expected), false)
    assert.equal(isMatchingProposalPullRequest(candidate({ body: '- Scan: `scan-1`\n- Finding: finding-1' }), expected), false)
  })

  it('rejects malformed API payloads and non-GitHub PR links', () => {
    assert.equal(isMatchingProposalPullRequest(null, expected), false)
    assert.equal(isMatchingProposalPullRequest(candidate({ html_url: 'https://evil.example/acme/website/pull/42' }), expected), false)
    assert.equal(isMatchingProposalPullRequest(candidate({ number: 0 }), expected), false)
  })
})
