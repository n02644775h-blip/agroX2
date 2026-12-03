import { TARIRO_SEED_KNOWLEDGE, TARIRO_SEED_VERSION, SeedKnowledgeEntry } from '../../server/tariroKnowledgeSeed';
import {
  GENERIC_NON_TOPIC_TOKENS,
  ConversationContextSlots,
  buildDomainVocabulary,
  classifyTopic,
  correctSpelling,
  detectClarifyingQuestions,
  detectMarketplaceIntent,
  expandQueryTokens,
  extractConversationContext,
  normalizeText,
  tokenize
} from '../../server/tariroNlu';
import type {
  KnowledgeDocument,
  Product,
  TariroCitation,
  TariroLanguage,
  TariroMatchedProduct,
  User
} from '../types';

interface IndexedChunk {
  id: string;
  docId: string;
  text: string;
  tokens: string[];
}

interface IndexedEntry extends SeedKnowledgeEntry {
  summary: string;
  chunks: IndexedChunk[];
}

const SHONA_MARKERS = [
  'ndinga', 'ndapota', 'mhoro', 'mhoroi', 'tatenda', 'mazvita', 'chibage', 'huku', 'mombe',
  'mbudzi', 'hwai', 'madomasi', 'ivhu', 'mvura', 'fetiraiza', 'munda', 'kurima', 'zvipfuyo',
  'zvirimwa', 'ndezvipi', 'izvozvi', 'kutengeswa', 'makonye', 'masora', 'gorosi', 'donje',
  'muriwo', 'nguruve', 'zvakadii', 'ndimi', 'ndeipi', 'mushonga'
];

const NDEBELE_MARKERS = [
  'nginga', 'sawubona', 'salibonani', 'ngiyabonga', 'siyabonga', 'umbila', 'umumbu', 'inkukhu',
  'izinkukhu', 'inkomo', 'izinkomo', 'imbuzi', 'imvu', 'itamatisi', 'umhlabathi', 'amanzi',
  'umanyolo', 'ukulima', 'izilimo', 'kuyini', 'okuthengiswayo', 'khathesi', 'emakethe',
  'ekhulaneni', 'emkhuhlaneni', 'malini', 'njani', 'amabele', 'igwayi', 'ingqoloyi', 'utshinda'
];

function chunkText(rawText: string, docId: string, title: string, category: string): IndexedChunk[] {
  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) return [];

  const maxChars = 1100;
  const overlap = 140;
  const chunks: IndexedChunk[] = [];
  let cursor = 0;
  let index = 0;

  while (cursor < normalized.length) {
    let end = Math.min(normalized.length, cursor + maxChars);
    if (end < normalized.length) {
      const lastParagraph = normalized.lastIndexOf('\n\n', end);
      const lastSentence = normalized.lastIndexOf('. ', end);
      const lastSpace = normalized.lastIndexOf(' ', end);
      if (lastParagraph > cursor + 420) end = lastParagraph;
      else if (lastSentence > cursor + 420) end = lastSentence + 1;
      else if (lastSpace > cursor + 420) end = lastSpace;
    }

    const slice = normalized.slice(cursor, end).trim();
    if (slice.length >= 20) {
      chunks.push({
        id: `${docId}-c${index}`,
        docId,
        text: slice,
        tokens: tokenize(`${title} ${category} ${slice}`)
      });
      index += 1;
    }

    if (end >= normalized.length) break;
    cursor = Math.max(end - overlap, cursor + 240);
  }

  return chunks;
}

const INDEXED_DOCS: IndexedEntry[] = TARIRO_SEED_KNOWLEDGE.map((seed) => {
  const indexableBody = [seed.question, ...seed.alternativeQuestions, seed.content]
    .filter(Boolean)
    .join('\n\n');
  const summary =
    seed.content.replace(/[#*`•]/g, '').replace(/\s+/g, ' ').slice(0, 260) +
    (seed.content.length > 260 ? '...' : '');
  return {
    ...seed,
    summary,
    chunks: chunkText(indexableBody, seed.id, seed.title, seed.category)
  };
});

const DOMAIN_VOCABULARY = (() => {
  const vocabWords: string[] = [];
  for (const d of INDEXED_DOCS) {
    for (const t of tokenize(`${d.title} ${d.question || ''} ${d.category} ${(d.alternativeQuestions || []).join(' ')}`)) {
      vocabWords.push(t);
    }
    for (const tag of d.tags || []) {
      for (const t of tokenize(tag)) vocabWords.push(t);
    }
  }
  return buildDomainVocabulary(vocabWords);
})();

function detectLanguage(text: string, requested?: TariroLanguage): 'en' | 'sn' | 'nd' {
  if (requested === 'en' || requested === 'sn' || requested === 'nd') return requested;
  const padded = ` ${text.toLowerCase()} `;
  let snScore = 0;
  let ndScore = 0;
  for (const marker of SHONA_MARKERS) {
    if (padded.includes(` ${marker}`) || padded.includes(`${marker} `)) snScore += 1;
  }
  for (const marker of NDEBELE_MARKERS) {
    if (padded.includes(` ${marker}`) || padded.includes(`${marker} `)) ndScore += 1;
  }
  if (ndScore > snScore && ndScore >= 1) return 'nd';
  if (snScore > ndScore && snScore >= 1) return 'sn';
  return 'en';
}

function localizedLabels(lang: 'en' | 'sn' | 'nd') {
  if (lang === 'sn') {
    return {
      greeting:
        'Mhoro! Ini ndiri TARIRO, mubatsiri wenyu wekurima nemisika yeFarmBridge (ndinoshanda neKnowledge Base yemahara pasina API inobhadhariswa).\n\nNdingakubatsirai nezvirimwa (chibage, fodya, soya, gorosi, donje, muriwo nemichero), zvipfuyo (huku, mombe, mbudzi, hwai, nguruve), ivhu nefetiraiza, mvura, tupukanana nemasora, kuchengetedza goho (post-harvest), bhizinesi rekurima, uye zviri kutengeswa paFarmBridge. Mungada kubvunza chii nhasi?',
      thanks:
        'Mazvita zvikuru! Kana muine mumwe mubvunzo pamusoro pekurima, zvipfuyo, kana kutenga/kutengesa paFarmBridge, bva mabvunza hako.',
      liveListingsHeader: 'Zvirimwa & Zvipfuyo Zviri Kutengeswa Izvozvi paFarmBridge:',
      noMatchingProduct:
        'Parizvino handina kuona chigadzirwa chinopindirana nemubvunzo wenyu chiri kutengeswa paFarmBridge. Munogona kuisa "Buyer Request" kuti varimi vakupindurei.',
      relatedPrefix: 'Ruzivo Rwakabatana Kubva kuKnowledge Base:',
      clarifyHeader: 'Kuti ndikupindurei zvakanyatsoenderana nemunda wenyu, mungandiwedzera izvi:',
      sourceFooterPrefix: 'Kunobva Ruzivo',
      unavailableReply:
        'Ndine urombo — parizvino handina ruzivo rwakakwana kana gwaro remusoro iwoyo muFarmBridge Agricultural Knowledge Base yedu.\n\nIni ndiri mubatsiri wekurima unobva muruzivo rwakachengetwa muKnowledge Base yemuno (kwete AI inofungidzira), saka handidi kukunyeperai kana kugadzira mhinduro isina chokwadi.',
      availableTopicsHeader: 'Misoro yamungabvunza izvozvi:',
      defaultFollowUps: [
        'Ndingagadzirira sei munda wechibage nePfumvudza?',
        'Ndezvipi zvirimwa zviri kutengeswa paFarmBridge izvozvi?',
        'Ndingachengeta sei huku dzebroiler zvakanaka?'
      ]
    };
  }
  if (lang === 'nd') {
    return {
      greeting:
        'Sawubona! NginguTARIRO, umsizi wakho wokulima lemakethe yeFarmBridge (ngisebenzisa iKnowledge Base yamahhala engela-API ekhokhelwayo).\n\nNgingakusiza ngezilimo (umumbu, igwayi, isoya, ingqoloyi, utshinda, imibhida lezithelo), izifuyo (izinkukhu, izinkomo, imbuzi, izimvu, ingulube), umhlabathi lomanyolo, amanzi okunkcenkceshela, izibungu lokhula, ukulondoloza isivuno, ibhizimusi lezolimo, lokuthengiswayo kuFarmBridge. Ungathanda ukubuza ngani lamhlanje?',
      thanks:
        'Ngiyabonga kakhulu! Nxa ulomunye umbuzo ngekulima, ukufuya, loba ukuthenga lokuthengisa kuFarmBridge, khululeka ukubuza.',
      liveListingsHeader: 'Okuthengiswayo Okukhona Khathesi kuFarmBridge:',
      noMatchingProduct:
        'Khathesi angitholanga okuhambelana lalokho okudingayo osekulistiwe kuFarmBridge. Ungafaka i-"Buyer Request" ukuze abalimi abaseduze bakuphendule.',
      relatedPrefix: 'Okunye okuhambelanayo okuvela kuKnowledge Base:',
      clarifyHeader: 'Ukuze ngikunikeze impendulo eqondileyo ngomhlabathi kumbe indawo yakho:',
      sourceFooterPrefix: 'Umthombo Wolwazi',
      unavailableReply:
        'Uxolo — khathesi angilalo ulwazi oluqinisekisiweyo ngalowo mbuzo kuFarmBridge Agricultural Knowledge Base yethu.\n\nNgingumsizi osebenzisa ulwazi olugcinwe emtapweni wethu wezolimo (hayi i-AI eqambayo), ngakho ngingeke ngiqambe impendulo.',
      availableTopicsHeader: 'Izihloko ongazibuza khathesi:',
      defaultFollowUps: [
        'Ngingawulungiselela njani umhlabathi womumbu ngePfumvudza?',
        'Kuyini okuthengiswayo emakethe yeFarmBridge khathesi?',
        'Ngingavikela njani izinkukhu zami emkhuhlaneni?'
      ]
    };
  }
  return {
    greeting:
      "Hello! I'm TARIRO, your FarmBridge agricultural knowledge assistant (free local knowledge engine, no paid AI APIs).\n\nI cover 28+ agricultural topics for Zimbabwe — crops (maize, tobacco, soya, wheat, cotton), horticulture (vegetables & fruit orchards), livestock (poultry, cattle, goats, sheep, pigs), soil science/pH/lime & fertilisers, irrigation, pests/diseases & weeds, conservation & climate-smart farming, post-harvest storage, agribusiness economics & marketing, plus live FarmBridge listings. What would you like to learn or check today?",
    thanks:
      "You're very welcome! Feel free to ask any follow-up question about Zimbabwean farming practices or what is available on FarmBridge.",
    liveListingsHeader: 'Live FarmBridge Listings Matching Your Query:',
    noMatchingProduct:
      'I checked the live FarmBridge marketplace and did not find an active listing matching that exact item right now. You can post a Buyer Request so nearby farmers can reply directly.',
    relatedPrefix: 'Related Guidance From the Knowledge Base:',
    clarifyHeader: 'To tailor this advice even more closely to your farm, could you share:',
    sourceFooterPrefix: 'Source & Last Reviewed',
    unavailableReply:
      "I don't currently have verified information in my FarmBridge Agricultural Knowledge Base to answer that question reliably.\n\nBecause I am a searchable agricultural knowledge assistant (and not an unrestricted generative model), I will never guess or invent advice.",
    availableTopicsHeader: 'Here are agricultural topics covered in my knowledge base right now:',
    defaultFollowUps: [
      'How do I prepare soil for maize under Pfumvudza?',
      'What fresh produce is available on FarmBridge right now?',
      'How should I test soil pH and apply agricultural lime?'
    ]
  };
}

function mapPublicProduct(p: Product): TariroMatchedProduct {
  return {
    id: p.id,
    name: p.name,
    price: Number(p.price) || 0,
    unit: p.unit || 'unit',
    farmName: p.farmName || p.farmerName || 'Local Farm',
    farmerName: p.farmerName || 'Verified Producer',
    city: p.location?.city || 'Harare',
    province: p.location?.province || 'Zimbabwe',
    availability: p.availability || 'available',
    quantityAvailable: Number(p.quantityAvailable) || 0,
    categoryName: p.categoryName || 'Farm Produce',
    image: p.images?.[0]
  };
}

function matchProducts(queryText: string, products: Product[], slots: ConversationContextSlots) {
  const { isMarketplaceIntent, isCategoryBrowse } = detectMarketplaceIntent(queryText);
  const available = products.filter((p) => p.availability !== 'out_of_stock' && (p.quantityAvailable ?? 0) > 0);
  const categoriesSummary = Array.from(new Set(available.map((p) => p.categoryName).filter(Boolean))).slice(0, 8);

  if (available.length === 0) {
    return { isMarketplaceIntent, isCategoryBrowse, matched: [] as Product[], categoriesSummary };
  }

  const rawTokens = tokenize(queryText);
  const { correctedTokens } = correctSpelling(rawTokens, DOMAIN_VOCABULARY);
  const stopMp = new Set([
    'what', 'which', 'where', 'have', 'there', 'available', 'listed', 'sell', 'selling',
    'buy', 'buying', 'price', 'prices', 'cost', 'much', 'stock', 'store', 'market',
    'marketplace', 'farmbridge', 'agrox', 'farmer', 'farmers', 'currently', 'right',
    'now', 'today', 'produce', 'items', 'products', 'listing', 'listings', 'good',
    'best', 'near', 'around', 'show', 'find', 'looking', 'want', 'need', 'please',
    'kutengeswa', 'izvozvi', 'okuthengiswayo', 'khathesi', 'kuyini', 'emakethe', 'ndezvipi',
    ...Array.from(GENERIC_NON_TOPIC_TOKENS)
  ]);
  const baseTokens = correctedTokens.filter((t) => !stopMp.has(t) && t.length >= 3);
  const expanded = expandQueryTokens(baseTokens, normalizeText(queryText));

  const scored = available.map((p) => {
    const nameNorm = normalizeText(p.name);
    const catNorm = normalizeText(p.categoryName);
    const hay = normalizeText(
      `${p.name} ${p.categoryName} ${p.description} ${p.farmName} ${p.farmerName} ${p.location?.city || ''} ${p.location?.province || ''}`
    );
    const hayTokens = new Set(hay.split(' ').filter(Boolean));
    let score = 0;
    let nameOrCatMatched = false;
    let baseMatchedCount = 0;

    for (const bt of baseTokens) {
      const escaped = bt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const wordRegex = new RegExp(`\\b${escaped}`, 'i');
      if (wordRegex.test(nameNorm)) {
        score += 6;
        nameOrCatMatched = true;
        baseMatchedCount += 1;
      } else if (wordRegex.test(catNorm)) {
        score += 4.5;
        nameOrCatMatched = true;
        baseMatchedCount += 1;
      } else if (hayTokens.has(bt) || wordRegex.test(hay)) {
        score += 3;
        baseMatchedCount += 1;
      }
    }
    for (const et of expanded) {
      if (et.length >= 3 && (hayTokens.has(et) || new RegExp(`\\b${et.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(hay))) {
        score += 1.5;
      }
    }
    if (slots.activeCrop && hay.includes(slots.activeCrop.toLowerCase())) score += 2;
    if (slots.activeLivestock && hay.includes(slots.activeLivestock.toLowerCase())) score += 2;
    if (p.availability === 'available') score += 0.5;
    return { product: p, score, nameOrCatMatched, baseMatchedCount };
  });

  const matches = scored
    .filter((s) => {
      if (s.score < 3) return false;
      if (baseTokens.length >= 2 && !s.nameOrCatMatched && s.baseMatchedCount < 2) return false;
      return true;
    })
    .sort((a, b) => b.score - a.score)
    .map((m) => m.product);

  if (matches.length === 0 && (isCategoryBrowse || (isMarketplaceIntent && baseTokens.length === 0))) {
    return { isMarketplaceIntent, isCategoryBrowse, matched: available.slice(0, 4), categoriesSummary };
  }

  return { isMarketplaceIntent, isCategoryBrowse, matched: matches.slice(0, 4), categoriesSummary };
}

export function listSeedKnowledgeDocuments(): KnowledgeDocument[] {
  const now = new Date().toISOString();
  return INDEXED_DOCS.map((d) => ({
    id: d.id,
    title: d.title,
    question: d.question,
    alternativeQuestions: d.alternativeQuestions,
    category: d.category,
    language: d.language,
    sourceType: 'manual',
    tags: d.tags,
    summary: d.summary,
    followUpQuestions: d.followUpQuestions,
    sourceOrganization: d.sourceOrganization,
    sourceReference: d.sourceReference,
    reviewedAt: d.reviewedAt,
    reviewStatus: d.reviewStatus,
    chunkCount: d.chunks.length,
    charCount: d.content.length,
    active: true,
    uploadedBy: 'FarmBridge Agronomy Administration',
    isBuiltIn: true,
    createdAt: `${d.reviewedAt || '2026-01-15'}T08:00:00.000Z`,
    updatedAt: now
  }));
}

export function getSeedKnowledgeDocumentById(id: string): KnowledgeDocument | null {
  const d = INDEXED_DOCS.find((entry) => entry.id === id);
  if (!d) return null;
  const now = new Date().toISOString();
  return {
    id: d.id,
    title: d.title,
    question: d.question,
    alternativeQuestions: d.alternativeQuestions,
    category: d.category,
    language: d.language,
    sourceType: 'manual',
    tags: d.tags,
    summary: d.summary,
    content: d.content,
    followUpQuestions: d.followUpQuestions,
    sourceOrganization: d.sourceOrganization,
    sourceReference: d.sourceReference,
    reviewedAt: d.reviewedAt,
    reviewStatus: d.reviewStatus,
    chunkCount: d.chunks.length,
    charCount: d.content.length,
    active: true,
    uploadedBy: 'FarmBridge Agronomy Administration',
    isBuiltIn: true,
    createdAt: `${d.reviewedAt || '2026-01-15'}T08:00:00.000Z`,
    updatedAt: now
  };
}

export function runIsomorphicTariroChat(
  params: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    language?: TariroLanguage;
  },
  marketplace?: { products?: Product[]; sellers?: User[] }
) {
  const cleanMessage = (params.message || '').trim();
  if (!cleanMessage) {
    throw new Error('Please enter a question for TARIRO.');
  }

  const interactionId = `tar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const lang = detectLanguage(cleanMessage, params.language);
  const labels = localizedLabels(lang);
  const trimmedLower = cleanMessage.toLowerCase().replace(/[!?.]/g, '').trim();

  if (/^(hi|hello|hey|mhoro|mhoroi|mangwanani|masikati|manheru|sawubona|salibonani|who are you|what can you do)$/.test(trimmedLower)) {
    return {
      interactionId,
      reply: labels.greeting,
      language: lang,
      topic: 'Welcome & Scope',
      citations: [] as TariroCitation[],
      matchedProducts: [] as TariroMatchedProduct[],
      followUpQuestions: labels.defaultFollowUps,
      confidenceScore: 1,
      confidenceBand: 'high' as const,
      needsClarification: false,
      correctedTerms: [] as string[],
      lowConfidence: false,
      unansweredLogged: false,
      knowledgeDocsSearched: INDEXED_DOCS.length
    };
  }

  if (/^(thanks|thank you|tatenda|mazvita|ngiyabonga|siyabonga|ok thanks|thank you very much)$/.test(trimmedLower)) {
    return {
      interactionId,
      reply: labels.thanks,
      language: lang,
      topic: 'Conversation',
      citations: [] as TariroCitation[],
      matchedProducts: [] as TariroMatchedProduct[],
      followUpQuestions: labels.defaultFollowUps,
      confidenceScore: 1,
      confidenceBand: 'high' as const,
      needsClarification: false,
      correctedTerms: [] as string[],
      lowConfidence: false,
      unansweredLogged: false,
      knowledgeDocsSearched: INDEXED_DOCS.length
    };
  }

  const { slots, carryForwardTokens, usedHistoryContext } = extractConversationContext(
    cleanMessage,
    params.history
  );
  const effectiveQuery =
    usedHistoryContext && carryForwardTokens.length > 0
      ? `${cleanMessage} ${carryForwardTokens.join(' ')}`
      : cleanMessage;

  const normalizedQuery = normalizeText(effectiveQuery);
  const rawTokens = tokenize(effectiveQuery);
  const { correctedTokens, correctedTerms } = correctSpelling(rawTokens, DOMAIN_VOCABULARY);
  const domainTokens = correctedTokens.filter((t) => !GENERIC_NON_TOPIC_TOKENS.has(t));
  const searchBase = domainTokens.length > 0 ? domainTokens : correctedTokens;
  const correctedSentence = [normalizedQuery, ...correctedTokens].join(' ');
  const expandedTokens = expandQueryTokens(searchBase, correctedSentence);
  const topicGuess = classifyTopic(normalizedQuery, expandedTokens);

  const scoredResults: Array<{
    doc: IndexedEntry;
    chunk: IndexedChunk;
    rawScore: number;
    normalizedConfidence: number;
  }> = [];

  for (const doc of INDEXED_DOCS) {
    const titleLower = normalizeText(doc.title);
    const questionLower = normalizeText(doc.question || '');
    const altLowerList = (doc.alternativeQuestions || []).map((q) => normalizeText(q));
    const categoryLower = normalizeText(doc.category);
    const titleQuestionTokens = new Set(
      tokenize(`${doc.title} ${doc.question || ''} ${(doc.alternativeQuestions || []).join(' ')} ${doc.category}`)
    );
    const tagTokens = new Set((doc.tags || []).flatMap((t) => tokenize(t)));

    let docBonus = 0;
    if (
      normalizedQuery.length >= 6 &&
      (titleLower.includes(normalizedQuery) ||
        questionLower.includes(normalizedQuery) ||
        altLowerList.some((aq) => aq.includes(normalizedQuery)))
    ) {
      docBonus += 14;
    }
    if (topicGuess.topic && doc.category.toLowerCase() === topicGuess.topic.toLowerCase()) {
      docBonus += 22;
    }

    let domainHitCount = 0;
    const matchedBaseSet = new Set<string>();
    for (const dt of searchBase) {
      let hitHere = false;
      if (titleQuestionTokens.has(dt)) {
        docBonus += 6;
        hitHere = true;
      }
      if (tagTokens.has(dt)) {
        docBonus += 5.5;
        hitHere = true;
      }
      if (hitHere) {
        domainHitCount += 1;
        matchedBaseSet.add(dt);
      }
    }

    let expandedBonus = 0;
    for (const qt of expandedTokens) {
      if (titleQuestionTokens.has(qt)) expandedBonus += 2;
      if (tagTokens.has(qt)) expandedBonus += 2;
      if (categoryLower.includes(qt)) expandedBonus += 2;
    }
    docBonus += Math.min(12, expandedBonus);

    let bestAltBonus = 0;
    let bestAltShared = 0;
    for (const aq of altLowerList) {
      const aqTokens = tokenize(aq).filter((t) => !GENERIC_NON_TOPIC_TOKENS.has(t));
      const shared = aqTokens.filter((t) => expandedTokens.includes(t)).length;
      if (shared >= 2 && shared * 2.5 > bestAltBonus) {
        bestAltBonus = shared * 2.5;
        bestAltShared = shared;
      }
    }
    docBonus += bestAltBonus;
    domainHitCount += bestAltShared;

    if (doc.language === lang) docBonus += 2.5;
    else if (doc.language === 'multilingual') docBonus += 1.2;

    let bestChunk = doc.chunks[0] || null;
    let bestChunkScore = -1;
    for (const chunk of doc.chunks) {
      let cScore = 0;
      const lowerChunk = normalizeText(chunk.text);
      const chunkTokenSet = new Set(chunk.tokens);
      for (const dt of searchBase) {
        if (chunkTokenSet.has(dt) || (dt.length >= 4 && lowerChunk.includes(dt))) {
          cScore += 4;
          domainHitCount += 1;
          matchedBaseSet.add(dt);
        }
      }
      for (const qt of expandedTokens) {
        if (chunkTokenSet.has(qt)) cScore += 1.8;
        else if (qt.length >= 4 && lowerChunk.includes(qt)) cScore += 0.9;
      }
      if (cScore > bestChunkScore) {
        bestChunkScore = cScore;
        bestChunk = chunk;
      }
    }

    const rawScore = docBonus + Math.max(0, bestChunkScore);
    const coverage = searchBase.length > 0 ? matchedBaseSet.size / searchBase.length : 0;
    const normalizedConfidence = Number(
      Math.min(0.99, Math.max(0, (rawScore / 34) * 0.72 + coverage * 0.28)).toFixed(2)
    );

    if (bestChunk && rawScore >= 5.5 && (domainHitCount > 0 || bestChunkScore >= 5)) {
      scoredResults.push({ doc, chunk: bestChunk, rawScore, normalizedConfidence });
    }
  }

  scoredResults.sort((a, b) => b.rawScore - a.rawScore);
  const topKb = scoredResults.slice(0, 4);

  const mpResult = matchProducts(effectiveQuery, marketplace?.products || [], slots);
  const matchedProducts = mpResult.matched.map(mapPublicProduct);
  const clarifyingQuestions = detectClarifyingQuestions(cleanMessage, slots, lang);

  const citations: TariroCitation[] = topKb.slice(0, 3).map((r) => ({
    docId: r.doc.id,
    title: r.doc.title,
    category: r.doc.category,
    excerpt: r.chunk.text.replace(/[#*`•]/g, '').slice(0, 180) + (r.chunk.text.length > 180 ? '...' : ''),
    sourceOrganization: r.doc.sourceOrganization,
    reviewedAt: r.doc.reviewedAt,
    confidenceScore: r.normalizedConfidence
  }));

  const replyParts: string[] = [];
  let topic = topicGuess.topic || 'General Agriculture';
  let confidenceScore = 0;
  let confidenceBand: 'high' | 'moderate' | 'low' = 'low';
  let lowConfidence = false;
  const followUpSet = new Set<string>();

  const primaryMatch = topKb[0];
  if (mpResult.isMarketplaceIntent && (!primaryMatch || mpResult.isCategoryBrowse)) {
    topic = 'FarmBridge Marketplace';
    confidenceScore = 0.88;
    confidenceBand = 'high';
    if (mpResult.isCategoryBrowse && mpResult.categoriesSummary.length > 0) {
      replyParts.push(`Active FarmBridge categories currently include: **${mpResult.categoriesSummary.join(', ')}**.`);
    }
    if (matchedProducts.length > 0) {
      replyParts.push(labels.liveListingsHeader);
      for (const prod of matchedProducts) {
        replyParts.push(
          `• **${prod.name}** — $${prod.price.toFixed(2)}/${prod.unit} (${prod.quantityAvailable} ${prod.unit} available) from ${prod.farmName} in ${prod.city}, ${prod.province}.`
        );
      }
      replyParts.push('Tap any listing card below to view full details or add it to your cart.');
    } else {
      replyParts.push(labels.noMatchingProduct);
    }
    if (marketplace?.sellers && marketplace.sellers.length > 0) {
      const sample = marketplace.sellers
        .slice(0, 3)
        .map((s) => `${s.farmerProfile?.farmName || s.name} (${s.location?.city || 'Zimbabwe'})`)
        .join(', ');
      replyParts.push(`Verified active producers include: ${sample}.`);
    }
    followUpSet.add('How do buyers place an order and upload Proof of Payment on FarmBridge?');
    followUpSet.add('Which crops suit my Natural Region in Zimbabwe?');
  } else if (primaryMatch) {
    topic = primaryMatch.doc.category;
    confidenceScore = primaryMatch.normalizedConfidence;
    confidenceBand = confidenceScore >= 0.55 ? 'high' : 'moderate';
    const activeLabels = [slots.activeCrop, slots.activeLivestock, slots.activeRegion].filter(Boolean);
    if (usedHistoryContext && activeLabels.length > 0) {
      replyParts.push(`_Continuing with context: **${activeLabels.join(' · ')}**_`);
    }
    if (confidenceBand === 'moderate' && clarifyingQuestions.length > 0) {
      replyParts.push(
        `Here is verified guidance on **${primaryMatch.doc.title}** (partial match — share a bit more detail if you need tailored specifics):`
      );
    } else {
      replyParts.push(`## ${primaryMatch.doc.title}`);
    }
    const primaryBody =
      primaryMatch.doc.content && primaryMatch.doc.content.length <= 2400
        ? primaryMatch.doc.content
        : primaryMatch.chunk.text;
    replyParts.push(primaryBody);

    if (topKb.length > 1 && topKb[1].rawScore >= primaryMatch.rawScore * 0.62) {
      const secondary = topKb[1];
      const snippet = secondary.chunk.text.replace(/[#*`]/g, '').slice(0, 240);
      replyParts.push(
        `\n${labels.relatedPrefix}\n• **${secondary.doc.title}**: ${snippet}${secondary.chunk.text.length > 240 ? '...' : ''}`
      );
    }
    if (primaryMatch.doc.sourceOrganization || primaryMatch.doc.reviewedAt) {
      replyParts.push(
        `_${labels.sourceFooterPrefix}: ${primaryMatch.doc.sourceOrganization || 'FarmBridge Agronomy Library'}${primaryMatch.doc.reviewedAt ? ` · Reviewed ${primaryMatch.doc.reviewedAt}` : ''}_`
      );
    }
    if (matchedProducts.length > 0 && (mpResult.isMarketplaceIntent || usedHistoryContext)) {
      replyParts.push(`\n${labels.liveListingsHeader}`);
      for (const prod of matchedProducts.slice(0, 3)) {
        replyParts.push(
          `• **${prod.name}** — $${prod.price.toFixed(2)}/${prod.unit} (${prod.quantityAvailable} ${prod.unit} available) at ${prod.farmName}, ${prod.city}.`
        );
      }
    }
    if (clarifyingQuestions.length > 0) {
      replyParts.push(`\n**${labels.clarifyHeader}**\n${clarifyingQuestions.map((q) => `• ${q}`).join('\n')}`);
    }
    for (const fq of primaryMatch.doc.followUpQuestions || []) followUpSet.add(fq);
    if (topKb[1]?.doc.question) followUpSet.add(topKb[1].doc.question);
  } else {
    lowConfidence = true;
    confidenceScore = 0.12;
    confidenceBand = 'low';
    topic = 'Knowledge Gap';
    const availableCategories = Array.from(new Set(INDEXED_DOCS.map((d) => d.category)));
    replyParts.push(labels.unavailableReply);
    if (availableCategories.length > 0) {
      replyParts.push(`\n**${labels.availableTopicsHeader}**\n• ${availableCategories.slice(0, 14).join('\n• ')}`);
    }
    labels.defaultFollowUps.forEach((f) => followUpSet.add(f));
  }

  return {
    interactionId,
    reply: replyParts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim(),
    language: lang,
    topic,
    citations,
    matchedProducts: matchedProducts.slice(0, 4),
    followUpQuestions: Array.from(followUpSet)
      .filter((q) => q.toLowerCase() !== cleanMessage.toLowerCase())
      .slice(0, 3),
    confidenceScore,
    confidenceBand,
    needsClarification: clarifyingQuestions.length > 0,
    correctedTerms,
    lowConfidence,
    unansweredLogged: false,
    knowledgeDocsSearched: INDEXED_DOCS.length
  };
}

export { TARIRO_SEED_VERSION };
