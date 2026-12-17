import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { removeAccountData } from './lib/account-data-cleanup.ts'

describe('account data cleanup', () => {
  it('removes private creative files before deleting owned records', async () => {
    const events: string[] = []

    await removeAccountData('user-1', 'owner@example.com', {
      creativePaths: ['private/creative-a', 'private/creative-b'],
      deleteCreative: async (pathname) => { events.push(`blob:${pathname}`) },
      deleteDatabaseRecords: async (userId, email) => {
        events.push(`database:${userId}:${email}`)
      },
    })

    assert.deepEqual(events, [
      'blob:private/creative-a',
      'blob:private/creative-b',
      'database:user-1:owner@example.com',
    ])
  })

  it('does not delete database records if private file cleanup fails', async () => {
    let databaseRecordsDeleted = false

    await assert.rejects(removeAccountData('user-1', 'owner@example.com', {
      creativePaths: ['private/creative-a'],
      deleteCreative: async () => { throw new Error('Blob deletion failed') },
      deleteDatabaseRecords: async () => { databaseRecordsDeleted = true },
    }), /Blob deletion failed/)

    assert.equal(databaseRecordsDeleted, false)
  })

  it('deletes database records when no private creative files exist', async () => {
    let deletedUser: string | undefined

    await removeAccountData('user-1', 'owner@example.com', {
      creativePaths: [],
      deleteCreative: async () => { throw new Error('Should not be called') },
      deleteDatabaseRecords: async (userId) => { deletedUser = userId },
    })

    assert.equal(deletedUser, 'user-1')
  })
})
