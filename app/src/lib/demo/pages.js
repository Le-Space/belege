// The pages a demo keeps shut: what is set up there – bank, bridge, devices,
// backup, keys – belongs to real books and needs the network or a passkey.
const SHUT = ['/integrationen', '/einstellungen'];

/** @param {string} pathname */
export const shutInDemo = (pathname) =>
	SHUT.some((p) => pathname === p || pathname.startsWith(`${p}/`));
