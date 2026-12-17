'use client'

import { useState } from 'react'
import { ArrowDown, Clipboard, LoaderCircle, Plus, ShieldCheck, Users } from 'lucide-react'
import { WorkspaceEngagement } from '@/components/workspace-engagement'

type Role = 'owner' | 'admin' | 'editor' | 'viewer'
type Workspace = { id: string; name: string; role: Role }
type Member = { id: string; name: string; email: string; role: Role; isSelf: boolean; createdAt: string }
type AuditEntry = { id: string; actorName: string | null; action: string; targetType: string; metadata: Record<string, unknown>; createdAt: string }
type WorkspaceData = { workspaces: Workspace[]; workspace: Workspace; members: Member[]; auditLogs: AuditEntry[]; canManage: boolean }
type ApprovalRequest = { id: string; title: string; description: string; status: 'pending' | 'approved' | 'changes_requested'; decisionNote: string | null; createdAt: string; updatedAt: string; createdByName: string | null }
type WorkspaceComment = { id: string; requestId: string; body: string; createdAt: string; authorName: string | null }
type WorkspaceBranding = { brandName: string; logoUrl: string | null; brandColor: string; updatedAt: string | null }
type EngagementData = { role: Role; requests: ApprovalRequest[]; comments: WorkspaceComment[]; branding: WorkspaceBranding }

type Props = { inviteToken?: string }

const ROLES: Role[] = ['admin', 'editor', 'viewer']

function roleLabel(role: Role) {
  return role === 'owner' ? 'Owner' : role[0].toUpperCase() + role.slice(1)
}

function describeAction(entry: AuditEntry) {
  const metadata = entry.metadata ?? {}
  if (entry.action === 'workspace.created') return `Created workspace “${String(metadata.name ?? 'workspace')}”`
  if (entry.action === 'invitation.created') return `Invited ${String(metadata.email ?? 'a member')} as ${String(metadata.role ?? 'member')}`
  if (entry.action === 'invitation.accepted') return `${String(metadata.email ?? 'A member')} joined as ${String(metadata.role ?? 'member')}`
  if (entry.action === 'member.role_changed') return `Changed ${String(metadata.email ?? 'a member')} from ${String(metadata.from ?? 'member')} to ${String(metadata.to ?? 'member')}`
  if (entry.action === 'member.removed') return `Removed ${String(metadata.email ?? 'a member')}`
  if (entry.action === 'approval.created') return `Submitted “${String(metadata.title ?? 'a review request')}” for approval`
  if (entry.action === 'approval.approved') return `Approved “${String(metadata.title ?? 'a review request')}”`
  if (entry.action === 'approval.changes_requested') return `Requested changes to “${String(metadata.title ?? 'a review request')}”`
  if (entry.action === 'approval.comment_added') return 'Commented on a review request'
  if (entry.action === 'workspace.branding_updated') return 'Updated workspace branding'
  return entry.action.replaceAll('.', ' ')
}

async function parseResponse<T>(response: Response): Promise<T & { error?: string }> {
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'Workspace action failed.')
  return payload as T & { error?: string }
}

export function WorkspaceSettings({ inviteToken }: Props) {
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [engagement, setEngagement] = useState<EngagementData | null>(null)
  const [loading, setLoading] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('editor')
  const [inviteLink, setInviteLink] = useState('')

  async function loadWorkspace(workspaceId?: string): Promise<boolean> {
    setLoading(true)
    setError('')
    try {
      const query = workspaceId ? `?workspaceId=${encodeURIComponent(workspaceId)}` : ''
      const result = await parseResponse<WorkspaceData>(await fetch(`/api/workspaces${query}`, { cache: 'no-store' }))
      const reviewData = await parseResponse<EngagementData>(await fetch(`/api/workspaces/engagement?workspaceId=${encodeURIComponent(result.workspace.id)}`, { cache: 'no-store' }))
      setData(result)
      setEngagement(reviewData)
      return true
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Workspace data could not be loaded.')
      return false
    } finally {
      setLoading(false)
    }
  }

  async function submitAction(action: string, values: Record<string, unknown>): Promise<boolean> {
    setPending(true)
    setError('')
    setNotice('')
    try {
      const result = await parseResponse<{ workspaceId?: string; invitationLink?: string; expiresAt?: string }>(await fetch('/api/workspaces', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...values }),
      }))
      if (result.invitationLink) {
        setInviteLink(result.invitationLink)
        setNotice('Invitation created. Copy the link and send it to the invited address; it expires in seven days.')
      } else if (action === 'accept-invitation') {
        setNotice('Invitation accepted. You are now a workspace member.')
        if (result.workspaceId) await loadWorkspace(result.workspaceId)
      } else if (result.workspaceId) {
        setWorkspaceName('')
        setNotice('Workspace created.')
        await loadWorkspace(result.workspaceId)
      } else if (data?.workspace.id) {
        setNotice(action === 'remove-member' ? 'Member removed.' : 'Member access updated.')
        await loadWorkspace(data.workspace.id)
      }
      return true
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Workspace action failed.')
      return false
    } finally {
      setPending(false)
    }
  }

  async function submitEngagementAction(action: string, values: Record<string, unknown>): Promise<boolean> {
    setPending(true)
    setError('')
    setNotice('')
    try {
      await parseResponse(await fetch('/api/workspaces/engagement', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...values }),
      }))
      const messages: Record<string, string> = {
        'create-request': 'Review request submitted.',
        'add-comment': 'Comment added.',
        'decide-request': 'Review decision saved.',
        'save-branding': 'Workspace branding saved.',
      }
      setNotice(messages[action] ?? 'Workspace updated.')
      if (data?.workspace.id) await loadWorkspace(data.workspace.id)
      return true
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Workspace update failed.')
      return false
    } finally {
      setPending(false)
    }
  }

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(inviteLink)
      setNotice('Invitation link copied.')
    } catch {
      setError('Could not copy automatically. Select and copy the invitation link below.')
    }
  }

  const manager = Boolean(data?.canManage)

  return (
    <section className="workspace-section team-settings" id="team" aria-labelledby="team-settings-title">
      <div className="workspace-section-heading"><div><span className="panel-kicker">TEAM ACCESS</span><h2 id="team-settings-title">Workspace members</h2></div><span className="workspace-count"><Users size={14} /> {data?.members.length ?? '—'} members</span></div>
      <p className="team-settings-intro">Manage roles, invitations, and an append-only activity trail. SEO scans and reports remain private to their creator until shared through a report link.</p>
      <nav className="workspace-settings-nav" aria-label="Workspace settings sections"><a href="#team-reviews">Client reviews</a><a href="#agency-branding">Agency branding</a></nav>

      {inviteToken && <div className="team-invite-banner"><div><strong>You have a workspace invitation</strong><p>Accept it using the account email the invitation was sent to.</p></div><button className="button button-dark" type="button" disabled={pending} onClick={() => void submitAction('accept-invitation', { token: inviteToken })}>{pending ? <LoaderCircle className="spin" size={15} /> : <ShieldCheck size={15} />} Accept invitation</button></div>}

      {!data && <div className="team-load-row"><button className="button button-dark" type="button" disabled={loading} onClick={() => void loadWorkspace()}>{loading ? <LoaderCircle className="spin" size={15} /> : <Users size={15} />} Load workspace access</button><span>Workspace controls are only loaded when you open them.</span></div>}

      {error && <p className="team-message team-error" role="alert">{error}</p>}
      {notice && <p className="team-message team-notice" role="status">{notice}</p>}

      {data && <>
        <div className="team-toolbar">
          <label className="team-field"><span>Workspace</span><select value={data.workspace.id} onChange={(event) => void loadWorkspace(event.target.value)} aria-label="Select workspace">{data.workspaces.map((workspace) => <option value={workspace.id} key={workspace.id}>{workspace.name} · {roleLabel(workspace.role)}</option>)}</select></label>
          <div className="team-create"><label className="sr-only" htmlFor="new-workspace-name">New workspace name</label><input id="new-workspace-name" value={workspaceName} onChange={(event) => setWorkspaceName(event.target.value)} placeholder="New workspace name" maxLength={80} /><button type="button" className="button button-lime" disabled={pending || workspaceName.trim().length < 2} onClick={() => void submitAction('create-workspace', { name: workspaceName.trim() })}><Plus size={15} /> Create</button></div>
        </div>

        {manager && <form className="team-invite-form" onSubmit={(event) => { event.preventDefault(); void submitAction('invite', { workspaceId: data.workspace.id, email, role }) }}>
          <label className="team-field" htmlFor="invite-email"><span>Invite by email</span><input id="invite-email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="teammate@company.com" required maxLength={254} /></label>
          <label className="team-field" htmlFor="invite-role"><span>Role</span><select id="invite-role" value={role} onChange={(event) => setRole(event.target.value as Role)}>{ROLES.filter((option) => data.workspace.role === 'owner' || option !== 'admin').map((option) => <option value={option} key={option}>{roleLabel(option)}</option>)}</select></label>
          <button className="button button-dark" disabled={pending}><Plus size={15} /> Create invite link</button>
        </form>}

        {inviteLink && <div className="team-link-box"><label htmlFor="invite-link">Invitation link (one-time, expires in 7 days)</label><div><input id="invite-link" value={inviteLink} readOnly onFocus={(event) => event.currentTarget.select()} /><button type="button" className="button button-lime" onClick={() => void copyInviteLink()}><Clipboard size={15} /> Copy</button></div></div>}

        <div className="team-members" aria-label="Workspace members list">
          {data.members.map((member) => <article className="team-member" key={member.id}><div className="team-avatar" aria-hidden="true">{member.name.slice(0, 1).toUpperCase()}</div><div className="team-member-info"><strong>{member.name}{member.isSelf ? ' (you)' : ''}</strong><span>{member.email}</span></div><span className={`team-role team-role-${member.role}`}>{roleLabel(member.role)}</span>{manager && !member.isSelf && member.role !== 'owner' && <div className="team-member-actions"><label className="sr-only" htmlFor={`member-role-${member.id}`}>Role for {member.name}</label><select id={`member-role-${member.id}`} value={member.role} onChange={(event) => void submitAction('change-role', { workspaceId: data.workspace.id, memberId: member.id, role: event.target.value })}>{ROLES.filter((option) => data.workspace.role === 'owner' || option !== 'admin').map((option) => <option key={option} value={option}>{roleLabel(option)}</option>)}</select><button type="button" className="team-remove" disabled={pending} onClick={() => { if (window.confirm(`Remove ${member.name} from this workspace?`)) void submitAction('remove-member', { workspaceId: data.workspace.id, memberId: member.id }) }}>Remove</button></div>}</article>)}
        </div>

        <div className="team-audit"><div className="team-audit-heading"><div><span className="panel-kicker">APPEND-ONLY</span><h3>Recent activity</h3></div><button type="button" className="team-refresh" disabled={loading} onClick={() => void loadWorkspace(data.workspace.id)}>{loading ? <LoaderCircle className="spin" size={14} /> : <ArrowDown size={14} />} Refresh</button></div>
          {data.auditLogs.length ? <ol>{data.auditLogs.map((entry) => <li key={entry.id}><span className="audit-mark" aria-hidden="true" /><div><strong>{describeAction(entry)}</strong><small>{entry.actorName ?? 'A former member'} · {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.createdAt))}</small></div></li>)}</ol> : <p className="team-empty">Workspace changes will appear here.</p>}
        </div>

        {engagement && <WorkspaceEngagement key={data.workspace.id} workspaceId={data.workspace.id} role={engagement.role} requests={engagement.requests} comments={engagement.comments} branding={engagement.branding} pending={pending} onAction={submitEngagementAction} />}
      </>}
    </section>
  )
}
