type ProposalPullRequestExpectation = {
  repositoryOwner: string
  repositoryName: string
  baseBranch: string
  headBranch: string
  filePath: string
  scanId: string
  findingId: string
  title: string
}

export function isMatchingProposalContent(encodedContent: string, expectedContent: string): boolean {
  const normalizedContent = encodedContent.replace(/\s/g, '')
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(normalizedContent)) return false
  return Buffer.from(normalizedContent, 'base64').toString('utf8') === expectedContent
}

export function isMatchingProposalPullRequest(value: unknown, expected: ProposalPullRequestExpectation): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const pullRequest = value as Record<string, unknown>
  const head = pullRequest.head
  const base = pullRequest.base
  if (!head || typeof head !== 'object' || Array.isArray(head) || !base || typeof base !== 'object' || Array.isArray(base)) return false
  const headRecord = head as Record<string, unknown>
  const baseRecord = base as Record<string, unknown>
  const headRepository = headRecord.repo
  if (!headRepository || typeof headRepository !== 'object' || Array.isArray(headRepository)) return false
  const repositoryFullName = (headRepository as Record<string, unknown>).full_name
  const expectedRepository = `${expected.repositoryOwner}/${expected.repositoryName}`.toLowerCase()
  const body = pullRequest.body
  const htmlUrl = pullRequest.html_url
  const number = pullRequest.number

  if (
    headRecord.ref !== expected.headBranch ||
    baseRecord.ref !== expected.baseBranch ||
    typeof repositoryFullName !== 'string' || repositoryFullName.toLowerCase() !== expectedRepository ||
    pullRequest.title !== expected.title ||
    typeof body !== 'string' ||
    !body.includes(`- Scan: \`${expected.scanId}\``) ||
    !body.includes(`- Finding: ${expected.findingId}`) ||
    !body.includes(`- Proposal file: \`${expected.filePath}\``) ||
    typeof htmlUrl !== 'string' ||
    !Number.isSafeInteger(number) || (number as number) <= 0
  ) return false

  try {
    const url = new URL(htmlUrl)
    return url.protocol === 'https:' && url.hostname === 'github.com' && !url.username && !url.password && url.pathname.toLowerCase() === `/${expected.repositoryOwner}/${expected.repositoryName}/pull/${number}`.toLowerCase()
  } catch {
    return false
  }
}
