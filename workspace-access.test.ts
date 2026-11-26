import assert from 'node:assert/strict'
import test from 'node:test'
import { canAssignWorkspaceRole, canInviteWorkspaceRole, canManageMember, canManageWorkspace } from './lib/workspace-access.ts'

test('workspace owners and admins can manage workspace settings', () => {
  assert.equal(canManageWorkspace('owner'), true)
  assert.equal(canManageWorkspace('admin'), true)
  assert.equal(canManageWorkspace('editor'), false)
  assert.equal(canManageWorkspace('viewer'), false)
})

test('only owners can invite or grant admin access', () => {
  assert.equal(canInviteWorkspaceRole('owner', 'admin'), true)
  assert.equal(canInviteWorkspaceRole('admin', 'admin'), false)
  assert.equal(canAssignWorkspaceRole('admin', 'admin'), false)
  assert.equal(canAssignWorkspaceRole('admin', 'viewer'), true)
})

test('admins cannot change or remove owners and other admins', () => {
  assert.equal(canManageMember('admin', 'owner'), false)
  assert.equal(canManageMember('admin', 'admin'), false)
  assert.equal(canManageMember('admin', 'editor'), true)
  assert.equal(canManageMember('owner', 'admin'), true)
})
