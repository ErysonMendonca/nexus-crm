import { handleVercelRequest } from '../apps/api/dist/vercel-handler.js';

export default async function handler(req, res) {
  return handleVercelRequest(req, res);
}
