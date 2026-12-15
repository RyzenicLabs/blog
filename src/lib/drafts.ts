/** True when SHOW_DRAFTS=1: a local preview that builds drafts too. Never set in CI or a deploy. */
export const showDrafts = (): boolean => process.env.SHOW_DRAFTS === '1';
