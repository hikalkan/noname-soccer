/** Only the bundled app has this origin. Invitations should always open in a browser. */
export const desktop = globalThis.location?.protocol === 'nsoccer:' && globalThis.location.hostname === 'game';
export const invitationBase = (href: string) => desktop ? 'https://nonamesoccer.com/play/' : href;
