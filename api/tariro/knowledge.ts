import {
  getSeedKnowledgeDocumentById,
  listSeedKnowledgeDocuments
} from '../../src/services/tariroEngineShared';

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const id = typeof req.query?.id === 'string' ? req.query.id : '';
  if (id) {
    const doc = getSeedKnowledgeDocumentById(id);
    if (!doc) return res.status(404).json({ error: 'Knowledge entry not found.' });
    return res.status(200).json(doc);
  }
  return res.status(200).json(listSeedKnowledgeDocuments());
}
