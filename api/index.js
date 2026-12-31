// Vercel runs this for /api and /img. The pages in public/ are served by Vercel itself.
import { answer, json } from '../site.js';

export const config = { api: { bodyParser: false } };
export default async function (req, res) { if (!await answer(req, res)) json(res, 404, { error: 'not found' }); }
