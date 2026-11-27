// Cloudflare Pages Function: leitet alle Anfragen an /api/* an die Hono-App weiter.
import { handle } from 'hono/cloudflare-pages';
import { app } from '../../server/app';

export const onRequest = handle(app);
