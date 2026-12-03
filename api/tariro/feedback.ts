export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json');
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const { interactionId, userId, userRole, question, answerSnippet, rating, comment, language } = body;
  if (!interactionId || (rating !== 'helpful' && rating !== 'not_helpful')) {
    return res.status(400).json({ error: 'interactionId and valid rating are required.' });
  }
  return res.status(201).json({
    id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    interactionId: String(interactionId),
    userId,
    userRole,
    question: String(question || ''),
    answerSnippet: String(answerSnippet || ''),
    rating,
    comment,
    language,
    createdAt: new Date().toISOString()
  });
}
