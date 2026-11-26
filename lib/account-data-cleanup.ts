export type AccountDataCleanup = {
  creativePaths: string[]
  deleteCreative: (pathname: string) => Promise<unknown>
  deleteDatabaseRecords: (userId: string, email: string) => Promise<void>
}

export async function removeAccountData(
  userId: string,
  email: string,
  cleanup: AccountDataCleanup,
) {
  await Promise.all(cleanup.creativePaths.map(cleanup.deleteCreative))
  await cleanup.deleteDatabaseRecords(userId, email)
}
