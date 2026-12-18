export async function acceptInviteCall(_code: string): Promise<{ groupId: string }> {
  throw Object.assign(new Error('joining by code is not built on this platform yet'), { code: 'functions/unavailable' });
}
