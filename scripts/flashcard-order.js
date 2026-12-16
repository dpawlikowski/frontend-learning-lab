(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.FlashcardOrder = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SESSION_SIZES = ['10', '20', '30', '50', 'all'];
  const STUDY_ORDERS = ['priority', 'standard'];

  const PRIORITY_TIERS = [
    {
      tier: 1,
      name: 'Etap 1 · Fundamenty (Must-Know)',
      shortName: 'Etap 1 · Fundamenty',
      desc: 'JS core, React, TypeScript, Browser, HTTP/REST, Security i Core Web Vitals — najwyższy zwrot z czasu.'
    },
    {
      tier: 2,
      name: 'Etap 2 · Praktyka Seniora',
      shortName: 'Etap 2 · Praktyka',
      desc: 'Frontend Performance (CWV, rendering, main thread, bundle, React), Next.js/RSC, senior bugs, testy i tooling.'
    },
    {
      tier: 3,
      name: 'Etap 3 · Architektura & System Design',
      shortName: 'Etap 3 · Architektura',
      desc: 'Frontend/Fullstack System Design, case studies, cache, niezawodność, WebSockets i microfrontendy.'
    },
    {
      tier: 4,
      name: 'Etap 4 · Fullstack & Backend',
      shortName: 'Etap 4 · Fullstack',
      desc: 'Node.js runtime i streams, PostgreSQL, Redis oraz GraphQL.'
    },
    {
      tier: 5,
      name: 'Etap 5 · Specjalizacje & Rozszerzenia',
      shortName: 'Etap 5 · Specjalizacje',
      desc: 'Docker, AWS, Kafka/RabbitMQ, systemy rozproszone, animacje i AI/RAG — na deser po fundamentach.'
    }
  ];

  const TIER1_TOPICS = /^(JAVASCRIPT|MODERN JAVASCRIPT|EVENT LOOP|JAVASCRIPT MEMORY|REACT|STATE|DATA FETCHING|TANSTACK QUERY|TYPESCRIPT DEEP DIVE|TYPESCRIPT API|BROWSER|WEB API|WEB PLATFORM|HTTP|API|REST|SECURITY|AUTH I BEZPIECZEŃSTWO|BEZPIECZEŃSTWO|OBSERVABILITY|PERFORMANCE|CSS ARCHITECTURE|CSS STANDARD)/i;
  const TIER2_TOPICS = /^(FRONTEND PERFORMANCE|NEXT\.JS|SERVER COMPONENTS|ROUTING|MUTACJE|FUNDAMENTY|RENDERING|BUILD I ARCHITEKTURA|SENIOR BUGS|JS BUG|RACE CONDITIONS|BŁĘDY I DIAGNOSTYKA|FRONTEND CASE|TESTING|PLAYWRIGHT|TESTY I NARZĘDZIA|WEBPACK|BUILD|MODUŁY I PAKIETY|EDITOR|GIT BRANCHING|DESIGN SYSTEM|MODERN APIS|FRONTEND$|INTERVIEW|CODING INTERVIEW|DESIGN INTERVIEW|JOB MARKET|TYPESCRIPT ADVANCED)/i;
  const TIER3_TOPICS = /^(FRONTEND ARCHITECTURE|FRONTEND SYSTEM DESIGN|FRONTEND \+ BACKEND|SYSTEM DESIGN|DESIGN & ARCHITECTURE|ARCHITECTURE|ARCHITEKTURA|CASE STUDY|REAL-WORLD INTERVIEW|SENIOR CASE|FULLSTACK CASE|MICROFRONTENDS|SOFTWARE ENGINEERING|MIGRATION|DECISION MAKING|ENGINEERING|CACHING|CACHE|RELIABILITY|NETWORK|WEBSOCKET|POLLING|OFFLINE)/i;
  const TIER4_TOPICS = /^(NODE\.JS|NODE CASE|RUNTIME I ARCHITEKTURA|PLIKI, BUFFER|PROCESY I WSPÓŁBIEŻNOŚĆ|POSTGRESQL|DATABASE|REDIS|GRAPHQL)/i;
  const TIER5_TOPICS = /^(DOCKER|AWS|MICROSERVICES|DISTRIBUTED|KAFKA|RABBITMQ|EVENT-DRIVEN|ANIMATION|AI CODING|PROMPT|RAG)/i;
  const TIER2_DECKS = /^(JavaScript Types & Senior Bugs 2026|JavaScript Modern Built-ins & Web APIs 2026|Ultimate Senior Bugs 2026)$/i;
  const HIGH_SIGNAL_RE = /\b(event loop|microtask|closure|promise|async|await|this\b|prototype|hoisting|useeffect|usememo|usecallback|re-render|virtual dom|reconciliation|hydration|rsc|server component|cors|xss|csrf|jwt|cookie|oauth|auth|lcp|inp|cls|core web vitals|cache|idempoten|abortcontroller|race condition|typescript|generic|narrowing|unknown vs any|strict mode|memory leak|debounce|throttle|critical rendering path|reflow|repaint)\b/i;

  function normalizeSearchText(value) {
    return String(value ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('pl-PL')
      .replace(/ł/g, 'l')
      .trim();
  }

  // Card categories are very granular ("JS BUG • REGEXP", "CASE STUDY / Database"), so the
  // filter groups them by their leading topic to keep the picker short and the counts meaningful.
  function categoryTopic(category) {
    const raw = String(category ?? '').replace(/^\s*\d+\s*•\s*/, '').trim();
    const head = raw.split(/\s*[•/—–]\s*|\s+-\s+|:\s+/)[0].trim();
    return (head || raw || 'Inne').toLocaleUpperCase('pl-PL');
  }

  function filterCards(cards, options) {
    const opts = options || {};
    const categories = Array.isArray(opts.categories) ? opts.categories.filter(v => v && v !== 'all') : [];
    const status = opts.status || 'all';
    const source = opts.source || 'all';
    const sourceInfo = typeof opts.sourceInfo === 'function' ? opts.sourceInfo : function () { return null; };
    const q = normalizeSearchText(opts.search || '');
    const tokens = q.split(/\s+/).filter(Boolean);
    return (cards || []).filter(function (card) {
      if (categories.length && !categories.includes(card.category) && !categories.includes(categoryTopic(card.category))) return false;
      if (status !== 'all' && card.status !== status) return false;
      if (source !== 'all' && card.source_id !== source) return false;
      if (!q) return true;
      const info = sourceInfo(card.source_id);
      const tags = Array.isArray(card.tags) ? card.tags.join(' ') : String(card.tags || '');
      const searchable = [
        card.question, card.answer, card.example, card.takeaway, card.expanded_answer,
        card.misconception, card.watch, card.interview_focus, card.pedagogy, card.why,
        card.code_explanation, card.stuck_tip, card.category, card.source_deck, card.source_id,
        tags, info && info.title, info && info.desc
      ].join(' ');
      const normalized = normalizeSearchText(searchable);
      return tokens.every(function (token) { return normalized.includes(token); });
    });
  }

  function isNeverRepeat(entry) {
    return !!(entry && (entry.neverRepeat || entry.grade === 'mastered'));
  }

  // SM-2-inspired heuristic shared by grading and the interval preview on the grade buttons.
  // It is intentionally simple and not a claim of a validated SM-2 implementation.
  function scheduleReview(previous, grade, confidence, now) {
    const prev = previous || {};
    let reps = Number(prev.reps) || 0;
    let lapses = Number(prev.lapses) || 0;
    let ease = Math.max(1.3, Number(prev.ease) || 2.5);
    if (grade === 'mastered') {
      return { reps: reps + 1, interval: 0, ease: ease, lapses: lapses, due: null, neverRepeat: true, calibration: 'neutral' };
    }
    const quality = { again: 1, partial: 2, good: 4, easy: 5 }[grade] ?? 2;
    ease = Math.max(1.3, ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    let intervalDays;
    if (grade === 'again') { intervalDays = 0; reps = 0; lapses++; }
    else if (grade === 'partial') { intervalDays = 0.5; }
    else if (grade === 'good') { intervalDays = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(3, (Number(prev.interval) || 3) * ease); reps++; }
    else { intervalDays = reps === 0 ? 2 : reps === 1 ? 5 : Math.max(5, (Number(prev.interval) || 5) * (ease + 0.3)); reps++; }
    // High confidence + weak recall is a stronger warning than either signal alone.
    let calibration = 'neutral';
    if (confidence === 3 && (grade === 'again' || grade === 'partial')) { calibration = 'overconfident'; intervalDays = grade === 'again' ? 0 : Math.min(intervalDays, 0.25); }
    else if (confidence === 1 && (grade === 'good' || grade === 'easy')) { calibration = 'underconfident'; intervalDays = Math.min(intervalDays, grade === 'easy' ? 3 : 2); }
    else if (confidence === 2 && (grade === 'again' || grade === 'partial')) { calibration = 'uncertain'; intervalDays = Math.min(intervalDays, grade === 'again' ? 0 : 0.5); }
    const moment = Number(now) || 0;
    const due = grade === 'again' ? moment + 10 * 60 * 1000 : moment + Math.max(0.25, intervalDays) * 86400000;
    return { reps: reps, interval: intervalDays, ease: ease, lapses: lapses, due: due, neverRepeat: false, calibration: calibration };
  }

  function formatInterval(ms) {
    const minutes = Math.max(1, Math.round((Number(ms) || 0) / 60000));
    if (minutes < 60) return minutes + ' min';
    const hours = Math.round(minutes / 60);
    if (hours < 24) return hours + ' h';
    const days = Math.round(hours / 24);
    if (days < 14) return days + ' d';
    if (days < 60) return Math.round(days / 7) + ' tyg.';
    return Math.round(days / 30) + ' mies.';
  }

  function normalizeSessionSize(value) {
    const raw = String(value == null ? '10' : value).trim();
    if (SESSION_SIZES.includes(raw)) return raw;
    const count = Number(raw);
    if (!Number.isFinite(count)) return '10';
    if (count === 100) return '50';
    if (count >= 200 || count > 50) return 'all';
    if (count >= 40) return '50';
    if (count >= 25) return '30';
    if (count >= 15) return '20';
    return '10';
  }

  function effectiveSessionCount(poolLength, size) {
    const available = Math.max(0, Number(poolLength) || 0);
    if (!available) return 0;
    const normalized = normalizeSessionSize(size);
    if (normalized === 'all') return available;
    return Math.min(available, Math.max(1, Number(normalized) || 10));
  }

  function buildStudyQueue(pool, review, now, sessionSize) {
    const schedule = review || {};
    const source = (Array.isArray(pool) ? pool : []).filter(function (card) { return !isNeverRepeat(schedule[card.id]); });
    const moment = Number(now) || 0;
    const due = source
      .filter(function (card) { return schedule[card.id] && (!schedule[card.id].due || schedule[card.id].due <= moment); })
      .sort(function (a, b) { return (schedule[a.id] && schedule[a.id].due || 0) - (schedule[b.id] && schedule[b.id].due || 0); });
    const fresh = source.filter(function (card) { return !schedule[card.id] && card.status !== 'known'; });
    const fallback = source.filter(function (card) { return !due.includes(card) && !fresh.includes(card); });
    const candidates = due.concat(fresh, fallback);
    const buckets = new Map();
    candidates.forEach(function (card, index) {
      const key = card.category || 'Inne';
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push({ c: card, i: index });
    });
    const ordered = [];
    let lastCategory = '';
    while (ordered.length < candidates.length) {
      let choices = [...buckets.entries()].filter(function (entry) { return entry[1].length && entry[0] !== lastCategory; });
      if (!choices.length) choices = [...buckets.entries()].filter(function (entry) { return entry[1].length; });
      choices.sort(function (a, b) { return a[1][0].i - b[1][0].i; });
      const chosen = choices[0];
      if (!chosen) break;
      ordered.push(chosen[1].shift().c);
      lastCategory = chosen[0];
    }
    return ordered.slice(0, effectiveSessionCount(ordered.length, sessionSize));
  }

  function normalizeStudyOrder(value) {
    return STUDY_ORDERS.includes(value) ? value : 'priority';
  }

  function cardPriority(card) {
    const c = card || {};
    const topic = categoryTopic(c.category);
    const deck = String(c.source_deck || '');
    const kind = String(c.kind || 'concept').toLowerCase();
    let tier = 5;
    if (TIER1_TOPICS.test(topic)) tier = 1;
    else if (TIER2_TOPICS.test(topic)) tier = 2;
    else if (TIER3_TOPICS.test(topic)) tier = 3;
    else if (TIER4_TOPICS.test(topic)) tier = 4;
    else if (TIER5_TOPICS.test(topic)) tier = 5;

    if (tier === 1 && (TIER2_DECKS.test(deck) || kind === 'bug' || kind === 'pitfall' || kind === 'bug-case' || kind === 'advanced')) {
      tier = 2;
    }

    let score = (6 - tier) * 100;
    const kindBonus = {
      concept: 24,
      'modern-js': 20,
      interview: 18,
      pattern: 14,
      architecture: 12,
      'case-study': 10,
      case: 10,
      pitfall: 8,
      bug: 8,
      'bug-case': 6,
      advanced: 4
    }[kind] || 10;
    score += kindBonus;
    if (/Recruitment Core|Security 2026|Security Masterclass 2026|REST • API Design|Interview Playbook/i.test(deck)) score += 12;
    if (HIGH_SIGNAL_RE.test((c.question || '') + ' ' + (c.category || ''))) score += 18;
    if (c.example && String(c.example).trim()) score += 4;
    if (c.misconception && String(c.misconception).trim()) score += 4;
    const meta = PRIORITY_TIERS[tier - 1] || PRIORITY_TIERS[4];
    return { tier: tier, score: score, name: meta.name, shortName: meta.shortName };
  }

  function interleaveByTopicPriority(list, priorityMap) {
    const buckets = new Map();
    const sorted = list.slice().sort(function (a, b) {
      const pa = priorityMap.get(a.id) || cardPriority(a);
      const pb = priorityMap.get(b.id) || cardPriority(b);
      return pa.tier - pb.tier || pb.score - pa.score || String(a.id).localeCompare(String(b.id));
    });
    sorted.forEach(function (card) {
      const key = categoryTopic(card.category);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(card);
    });
    const ordered = [];
    const usedCount = new Map();
    let lastTopic = '';
    while (ordered.length < sorted.length) {
      let choices = [...buckets.entries()].filter(function (entry) { return entry[1].length && entry[0] !== lastTopic; });
      if (!choices.length) choices = [...buckets.entries()].filter(function (entry) { return entry[1].length; });
      choices.sort(function (a, b) {
        const ua = usedCount.get(a[0]) || 0;
        const ub = usedCount.get(b[0]) || 0;
        if (ua !== ub) return ua - ub;
        const pa = priorityMap.get(a[1][0].id) || cardPriority(a[1][0]);
        const pb = priorityMap.get(b[1][0].id) || cardPriority(b[1][0]);
        return pb.score - pa.score || String(a[1][0].id).localeCompare(String(b[1][0].id));
      });
      const chosen = choices[0];
      if (!chosen) break;
      ordered.push(chosen[1].shift());
      usedCount.set(chosen[0], (usedCount.get(chosen[0]) || 0) + 1);
      lastTopic = chosen[0];
    }
    return ordered;
  }

  function buildPriorityQueue(pool, review, now, sessionSize, tierFilter) {
    const schedule = review || {};
    const moment = Number(now) || 0;
    const wantedTier = Number(tierFilter);
    const priorityMap = new Map();
    const eligible = (Array.isArray(pool) ? pool : []).filter(function (card) {
      if (isNeverRepeat(schedule[card.id])) return false;
      const p = cardPriority(card);
      priorityMap.set(card.id, p);
      if (wantedTier >= 1 && wantedTier <= 5 && p.tier !== wantedTier) return false;
      return true;
    });

    const due = eligible
      .filter(function (card) { return schedule[card.id] && (!schedule[card.id].due || schedule[card.id].due <= moment); })
      .sort(function (a, b) {
        const da = (schedule[a.id] && schedule[a.id].due) || 0;
        const db = (schedule[b.id] && schedule[b.id].due) || 0;
        if (da !== db) return da - db;
        const pa = priorityMap.get(a.id), pb = priorityMap.get(b.id);
        return pa.tier - pb.tier || pb.score - pa.score;
      });
    const dueSet = new Set(due.map(function (c) { return c.id; }));

    const fresh = eligible.filter(function (card) { return !dueSet.has(card.id) && !schedule[card.id] && card.status !== 'known'; });
    const freshSet = new Set(fresh.map(function (c) { return c.id; }));
    const fallback = eligible.filter(function (card) { return !dueSet.has(card.id) && !freshSet.has(card.id); });

    function orderByTier(list) {
      const out = [];
      for (let t = 1; t <= 5; t++) {
        const inTier = list.filter(function (c) { return priorityMap.get(c.id).tier === t; });
        if (inTier.length) out.push.apply(out, interleaveByTopicPriority(inTier, priorityMap));
      }
      return out;
    }

    const ordered = due.concat(orderByTier(fresh), orderByTier(fallback));
    return ordered.slice(0, effectiveSessionCount(ordered.length, sessionSize));
  }

  function summarizeLearningPath(pool, review, now) {
    const schedule = review || {};
    const moment = Number(now) || 0;
    const tiers = PRIORITY_TIERS.map(function (meta) {
      return {
        tier: meta.tier,
        name: meta.name,
        shortName: meta.shortName,
        desc: meta.desc,
        total: 0,
        mastered: 0,
        known: 0,
        due: 0,
        remaining: 0,
        pct: 0
      };
    });
    (Array.isArray(pool) ? pool : []).forEach(function (card) {
      const p = cardPriority(card);
      const bucket = tiers[p.tier - 1];
      if (!bucket) return;
      bucket.total++;
      const entry = schedule[card.id];
      if (isNeverRepeat(entry)) {
        bucket.mastered++;
        bucket.known++;
      } else {
        bucket.remaining++;
        if (card.status === 'known') bucket.known++;
        if (entry && (!entry.due || entry.due <= moment)) bucket.due++;
      }
    });
    tiers.forEach(function (bucket) {
      bucket.pct = bucket.total ? Math.round((bucket.known / bucket.total) * 100) : 100;
    });
    const active = tiers.find(function (b) { return b.remaining > 0 && b.known < b.total; }) || tiers.find(function (b) { return b.remaining > 0; }) || tiers[0];
    return { tiers: tiers, recommendedTier: active ? active.tier : 1 };
  }

  function streakMultiplier(streakDays) {
    const days = Math.max(0, Math.floor(Number(streakDays) || 0));
    if (days <= 1) return 1;
    return Math.min(2, Number((1 + (days - 1) * 0.1).toFixed(1)));
  }

  return {
    SESSION_SIZES: SESSION_SIZES,
    STUDY_ORDERS: STUDY_ORDERS,
    PRIORITY_TIERS: PRIORITY_TIERS,
    normalizeSearchText: normalizeSearchText,
    categoryTopic: categoryTopic,
    isNeverRepeat: isNeverRepeat,
    scheduleReview: scheduleReview,
    formatInterval: formatInterval,
    streakMultiplier: streakMultiplier,
    filterCards: filterCards,
    normalizeSessionSize: normalizeSessionSize,
    normalizeStudyOrder: normalizeStudyOrder,
    effectiveSessionCount: effectiveSessionCount,
    cardPriority: cardPriority,
    buildStudyQueue: buildStudyQueue,
    buildPriorityQueue: buildPriorityQueue,
    summarizeLearningPath: summarizeLearningPath
  };
});
