// The English web app manifest, written at build time (lib/web-manifest.js, #1061).
import { manifestResponse } from '$lib/web-manifest.js';

export const prerender = true;

export const GET = () => manifestResponse('en');
