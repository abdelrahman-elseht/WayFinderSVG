// Owns: the one full-page navigation the Content studio makes itself, apart so a test can watch it. Does not own: when it is allowed (leave-guard.tsx).
export const navigate = (url: string): void => { window.location.assign(url); };
