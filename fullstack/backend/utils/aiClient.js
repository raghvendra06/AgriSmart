import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({
  path: path.resolve(__dirname, '../../agri-smart-react/agent/.env'),
  override: false,
  quiet: true,
});

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const AI_API_KEY = process.env.AI_API_KEY || process.env.OPENAI_API_KEY || GEMINI_API_KEY || '';
const USING_GEMINI = Boolean(GEMINI_API_KEY) && !process.env.AI_API_KEY && !process.env.OPENAI_API_KEY;
const AI_API_URL = process.env.AI_API_URL || process.env.OPENAI_API_URL || (
  USING_GEMINI
    ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
    : 'https://api.openai.com/v1/chat/completions'
);
const AI_MODEL = process.env.AI_MODEL || (USING_GEMINI ? 'gemini-2.5-flash-lite' : 'gpt-3.5-turbo');
const CHATBOT_AGENT_URL = process.env.CHATBOT_AGENT_URL || 'http://localhost:8081/api/chat';
const AGENT_TIMEOUT_MS = Number(process.env.CHATBOT_AGENT_TIMEOUT_MS || 1200);
let aiDisabledUntil = 0;

const appTopics = [
  {
    title: 'Direct crop marketplace',
    keywords: ['marketplace', 'market', 'buy', 'buying', 'buyer', 'purchase', 'crop detail', 'order', 'price', 'quality'],
    visitor: 'Browse approved crop listings and compare crop, price, stock, quality, farmer, and location.',
    farmer: 'Use Marketplace to understand how buyers see approved listings and compare pricing before creating your own listing.',
    buyer: 'Use Marketplace and Crop Detail to compare crops, select quantity, view the total, and place orders.',
    admin: 'Marketplace quality depends on reviewing and approving good listings in Admin Listings.',
  },
  {
    title: 'Farmer listings',
    keywords: ['listing', 'listings', 'sell', 'selling', 'my listings', 'upi', 'quantity', 'approve listing'],
    visitor: 'Farmers can register and create listings after email OTP verification.',
    farmer: 'Open My Listings to add crop name, quantity, price per quintal, UPI ID, quality rating, and description. Listings go live after admin approval.',
    buyer: 'Buyers only see approved listings in the marketplace.',
    admin: 'Open Admin Listings to check crop details, quantity, price, farmer, and description before approval.',
  },
  {
    title: 'AI soil scanner',
    keywords: ['soil', 'scanner', 'scan', 'analysis', 'soil type', 'recommendation', 'ai results'],
    visitor: 'The soil scanner is available after farmer login.',
    farmer: 'Open AI Soil Scanner, upload a clear JPG or PNG soil photo, run analysis, then check AI Results for soil type, confidence, and crop recommendations.',
    buyer: 'The scanner helps farmers plan better crops and improve listing quality.',
    admin: 'Soil scanning is a farmer feature and does not need admin approval.',
  },
  {
    title: 'Government schemes',
    keywords: ['scheme', 'subsidy', 'yojana', 'loan', 'insurance', 'kcc', 'pm-kisan', 'pmfby', 'irrigation', 'drip', 'machinery'],
    visitor: 'AgriSmart explains useful farmer schemes in simple language.',
    farmer: 'Open Government Schemes for income support, insurance, KCC loans, irrigation, machinery, soil health, organic farming, storage, FPOs, and innovation support.',
    buyer: 'Scheme guidance is mainly for farmers, but it explains how farmers can improve production and reduce risk.',
    admin: 'Scheme guidance is informational and does not require admin approval.',
  },
  {
    title: 'Orders and delivery tracking',
    keywords: ['track', 'tracking', 'delivery', 'status', 'dispatch', 'received', 'farmer orders', 'buyer orders'],
    visitor: 'Orders require buyer login.',
    farmer: 'Open Farmer Orders to see buyer orders, contact details, amount, status, and dispatch actions.',
    buyer: 'Open Buyer Orders to track order id, crop, farmer, quantity, amount, date, and delivery status.',
    admin: 'Admins can use admin tools to review transaction activity where available.',
  },
  {
    title: 'Dashboards and admin moderation',
    keywords: ['dashboard', 'admin', 'users', 'profile', 'notification', 'approve', 'reject', 'review'],
    visitor: 'Register or log in to reach the correct role-based dashboard.',
    farmer: 'Farmer Dashboard shows active listings, pending orders, revenue, recent activity, and shortcuts to listings, orders, soil scanner, marketplace, and schemes.',
    buyer: 'Buyer Dashboard shows orders, pending deliveries, total spent, and shortcuts to Marketplace and Buyer Orders.',
    admin: 'Admin Dashboard shows users, listings, pending reviews, and shortcuts to Admin Listings and Admin Users.',
  },
];

const cropProfiles = {
  wheat: {
    aliases: ['wheat', 'gehun', 'gehu'],
    notes: 'Wheat is sensitive to water stress around crown-root initiation, flowering, and grain filling.',
    risks: ['nitrogen deficiency or waterlogging', 'rust or leaf spots', 'aphids', 'lodging from excess nitrogen'],
    actions: ['avoid standing water', 'split nitrogen using local recommendations', 'watch for rust in cool humid weather'],
  },
  rice: {
    aliases: ['rice', 'paddy', 'dhan'],
    notes: 'Rice needs careful water and nutrient management, especially around tillering and panicle initiation.',
    risks: ['blast', 'bacterial leaf blight', 'stem borer', 'zinc deficiency'],
    actions: ['keep bunds strong', 'avoid excess nitrogen', 'monitor stem borer and leaf folder early'],
  },
  maize: {
    aliases: ['maize', 'corn', 'makka'],
    notes: 'Maize yield depends on plant population, nitrogen timing, and moisture during tasseling and silking.',
    risks: ['fall armyworm', 'nitrogen deficiency', 'lodging', 'poor pollination under heat or drought'],
    actions: ['keep uniform spacing', 'control weeds early', 'avoid moisture stress during flowering'],
  },
  tomato: {
    aliases: ['tomato', 'tamatar'],
    notes: 'Tomato needs steady moisture, clean seedlings, and frequent pest and disease scouting.',
    risks: ['leaf curl from whitefly-virus complex', 'early blight', 'fruit borer', 'blossom end rot'],
    actions: ['use disease-free seedlings', 'stake plants where suitable', 'mulch to stabilize moisture'],
  },
  cotton: {
    aliases: ['cotton', 'kapas'],
    notes: 'Cotton needs early weed control and careful monitoring for sucking pests and bollworms.',
    risks: ['whitefly', 'jassid', 'bollworm', 'leaf reddening from stress'],
    actions: ['avoid excess nitrogen', 'use sticky or pheromone traps where suitable', 'irrigate during flowering and boll formation if possible'],
  },
  mustard: {
    aliases: ['mustard', 'sarson'],
    notes: 'Mustard performs best with timely sowing, good drainage, and cool-season management.',
    risks: ['aphids', 'alternaria blight', 'sulfur deficiency', 'white rust'],
    actions: ['monitor aphids around flowering', 'avoid waterlogging', 'include sulfur where soil is deficient'],
  },
};

const schemeCatalog = [
  {
    name: 'PMKSY and micro irrigation subsidy',
    need: 'irrigation and water saving',
    keywords: ['irrigation', 'drip', 'sprinkler', 'water', 'borewell', 'pump'],
    why: 'farmers who want drip or sprinkler systems and better water efficiency',
    documents: 'land records, Aadhaar, bank account, supplier quotation, and crop details',
    next: 'Contact the district agriculture or horticulture office before buying equipment.',
  },
  {
    name: 'Kisan Credit Card and Agriculture Infrastructure Fund',
    need: 'loan or working capital',
    keywords: ['loan', 'credit', 'kcc', 'working capital', 'money', 'interest', 'finance'],
    why: 'farmers who need affordable credit for seeds, fertilizer, equipment, or farm infrastructure',
    documents: 'Aadhaar, bank account, land papers, crop details, photo, and existing loan details if any',
    next: 'Visit your bank branch or the KCC channel used in your state.',
  },
  {
    name: 'PMFBY crop insurance',
    need: 'crop loss protection',
    keywords: ['insurance', 'crop loss', 'weather', 'rain', 'flood', 'drought', 'damage', 'risk'],
    why: 'farmers worried about crop loss from weather, pests, or natural disasters',
    documents: 'land or crop details, bank account, Aadhaar, sowing details, and loan details if applicable',
    next: 'Ask your bank, CSC, or agriculture office about the current season enrollment window.',
  },
  {
    name: 'Soil Health Card',
    need: 'soil testing and fertilizer advice',
    keywords: ['soil test', 'soil health', 'fertilizer', 'nutrient', 'low yield', 'compost'],
    why: 'farmers who need soil testing, nutrient advice, or balanced fertilizer planning',
    documents: 'farm location, land details, soil sample information, and Aadhaar if requested locally',
    next: 'Ask the local agriculture office or soil testing lab about sample collection.',
  },
  {
    name: 'SMAM and Custom Hiring Centers',
    need: 'farm machinery',
    keywords: ['machinery', 'tractor', 'harvester', 'equipment', 'tools', 'custom hiring'],
    why: 'farmers who need machinery subsidy or lower-cost equipment rental',
    documents: 'Aadhaar, land records, bank account, equipment quotation, and category certificate if applicable',
    next: 'Check your state agriculture department portal for machinery subsidy windows.',
  },
  {
    name: 'PM-KISAN and state income support',
    need: 'income support',
    keywords: ['income', 'cash', 'pm-kisan', 'small farmer', 'money support'],
    why: 'farmers who mainly need basic income support for household or farm expenses',
    documents: 'Aadhaar, bank account, land records, and mobile number',
    next: 'Check PM-KISAN status on the official portal or ask the local agriculture office about state support.',
  },
];

const intentKeywords = {
  cropPlanning: ['what crop', 'which crop', 'crops grow', 'crop grow', 'grow in', 'plant in', 'sow in', 'cultivate', 'month crop', 'season crop'],
  pest: ['pest', 'insect', 'aphid', 'borer', 'whitefly', 'jassid', 'mites', 'armyworm', 'thrips'],
  disease: ['disease', 'fungus', 'blight', 'rust', 'rot', 'spot', 'mildew', 'virus', 'wilt'],
  nutrient: ['fertilizer', 'nutrient', 'nitrogen', 'phosphorus', 'potassium', 'npk', 'urea', 'dap', 'compost', 'deficiency'],
  irrigation: ['irrigation', 'water', 'watering', 'drip', 'sprinkler', 'moisture', 'drought', 'waterlogging'],
  sowing: ['sowing', 'seed', 'germination', 'variety', 'spacing', 'nursery', 'transplant'],
  yield: ['yield', 'production', 'increase', 'profit', 'low yield', 'productivity'],
  harvestStorage: ['harvest', 'storage', 'store', 'drying', 'post harvest'],
  weed: ['weed', 'weeds', 'herbicide'],
};

const monthAliases = {
  january: ['january', 'jan'],
  february: ['february', 'feb'],
  march: ['march', 'mar'],
  april: ['april', 'apr'],
  may: ['may'],
  june: ['june', 'jun'],
  july: ['july', 'jul'],
  august: ['august', 'aug'],
  september: ['september', 'sep', 'sept'],
  october: ['october', 'oct'],
  november: ['november', 'nov'],
  december: ['december', 'dec'],
};

const cropCalendar = {
  may: {
    season: 'May is mostly pre-kharif / early kharif preparation time in India. Crop choice depends strongly on irrigation and first monsoon rains.',
    irrigated: ['paddy nursery', 'maize', 'cotton', 'sugarcane', 'vegetables like okra, brinjal, chilli, cucumber, bottle gourd, bitter gourd'],
    rainfed: ['wait for dependable monsoon before sowing soybean, groundnut, pigeon pea, maize, bajra, jowar, and pulses'],
    avoid: ['wheat and mustard as new sowing crops because they are rabi/winter crops'],
    tips: ['choose heat-tolerant varieties', 'prepare field and drainage before monsoon', 'arrange certified seed early', 'do soil testing before fertilizer planning'],
  },
  june: {
    season: 'June is kharif sowing time in many Indian regions once monsoon moisture is dependable.',
    irrigated: ['paddy nursery/transplanting', 'maize', 'cotton', 'sugarcane', 'vegetables'],
    rainfed: ['soybean', 'groundnut', 'maize', 'bajra', 'jowar', 'pigeon pea', 'green gram', 'black gram'],
    avoid: ['late sowing without enough soil moisture'],
    tips: ['sow after good soaking rain', 'keep drainage ready', 'use seed treatment'],
  },
  july: {
    season: 'July is active kharif sowing/transplanting season in many areas.',
    irrigated: ['paddy transplanting', 'maize', 'vegetables', 'fodder crops'],
    rainfed: ['soybean', 'groundnut', 'bajra', 'jowar', 'pulses, if still within local sowing window'],
    avoid: ['waterlogging-sensitive crops in poorly drained fields'],
    tips: ['control weeds early', 'watch for seedling pests', 'keep drainage open'],
  },
  october: {
    season: 'October is rabi preparation and sowing time in many regions after kharif harvest.',
    irrigated: ['wheat preparation', 'mustard', 'potato', 'chickpea', 'peas', 'onion nursery'],
    rainfed: ['mustard', 'chickpea, lentil, barley where suitable'],
    avoid: ['kharif crops that need monsoon rainfall'],
    tips: ['use residual soil moisture wisely', 'prepare seedbed early', 'choose short-duration varieties if delayed'],
  },
  november: {
    season: 'November is a major rabi sowing month.',
    irrigated: ['wheat', 'mustard', 'potato', 'chickpea', 'peas', 'garlic', 'onion'],
    rainfed: ['mustard', 'chickpea', 'lentil, barley depending on soil moisture'],
    avoid: ['heat-loving kharif crops in most northern regions'],
    tips: ['sow wheat on time', 'maintain proper spacing', 'irrigate after sowing where needed'],
  },
};

const symptomKeywords = {
  yellowing: ['yellow', 'yellowing', 'pale', 'chlorosis'],
  leafCurl: ['curl', 'curling', 'twist', 'leaf curl'],
  spots: ['spot', 'spots', 'lesion'],
  wilting: ['wilt', 'wilting', 'droop', 'drying'],
  holes: ['hole', 'holes', 'eaten', 'chewed'],
  rotting: ['rot', 'rotting', 'soft smell'],
};

const hasTerm = (message, term) => {
  const normalized = String(term || '').toLowerCase().trim();
  if (!normalized) return false;
  if (/^[a-z0-9][a-z0-9 ]*[a-z0-9]?$/.test(normalized)) {
    return new RegExp(`(^|[^a-z0-9])${normalized.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(message);
  }
  return message.includes(normalized);
};

const hasAny = (message, terms) => terms.some((term) => hasTerm(message, term));

const detectCrop = (message) => {
  for (const [name, profile] of Object.entries(cropProfiles)) {
    if (hasAny(message, profile.aliases)) return { name, ...profile };
  }
  return null;
};

const detectMonth = (message) => {
  for (const [month, aliases] of Object.entries(monthAliases)) {
    if (hasAny(message, aliases)) return month;
  }
  return null;
};

const findMatches = (message, groups) =>
  Object.entries(groups)
    .filter(([, terms]) => hasAny(message, terms))
    .map(([name]) => name);

const inferGoal = (message) => {
  if (hasAny(message, ['hello', 'hi', 'hey', 'namaste']) && message.trim().split(/\s+/).length <= 3) return 'greet';
  if (hasAny(message, ['why', 'reason', 'cause'])) return 'explain cause';
  if (hasAny(message, ['how to', 'how do i', 'steps', 'process'])) return 'give steps';
  if (hasAny(message, ['best', 'which', 'recommend', 'suggest'])) return 'recommend';
  if (hasAny(message, ['problem', 'issue', 'not working', 'failed', 'error'])) return 'troubleshoot';
  if (hasAny(message, ['describe', 'description', 'what is', 'explain'])) return 'explain';
  return 'answer';
};

const scoreSchemes = (message) =>
  schemeCatalog
    .map((scheme) => {
      let score = scheme.keywords.filter((keyword) => hasTerm(message, keyword)).length;
      if (hasTerm(message, scheme.need)) score += 2;
      return { score, scheme };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

const analyzePrompt = (rawMessage, appContext = {}) => {
  const message = String(rawMessage || '').toLowerCase();
  const role = appContext?.role || 'visitor';
  const page = appContext?.currentPageLabel || appContext?.currentPage || 'AgriSmart';
  const location = appContext?.userLocation || '';
  const crop = detectCrop(message);
  const month = detectMonth(message);
  const intents = findMatches(message, intentKeywords);
  const symptoms = findMatches(message, symptomKeywords);
  const appMatches = appTopics.filter((topic) => hasAny(message, topic.keywords));
  const schemeMatches = scoreSchemes(message);
  const isGreeting = inferGoal(message) === 'greet';
  const asksScheme = hasAny(message, ['scheme', 'subsidy', 'yojana', 'government support', 'government scheme', 'kcc', 'pm-kisan', 'pmfby']);
  const asksApp = hasAny(message, ['agrismart', 'app', 'website', 'feature', 'dashboard', 'profile', 'notification', 'register', 'login']) || appMatches.length > 0;
  const asksAgriculture = Boolean(crop) || Boolean(month) || intents.length > 0 || symptoms.length > 0 || hasAny(message, ['crop', 'crops', 'grow', 'growing', 'farm', 'farming', 'agriculture', 'field', 'plant', 'sow', 'sowing', 'cultivate', 'month']);

  let domain = 'general';
  if (isGreeting) domain = 'greeting';
  else if (asksScheme) domain = 'scheme';
  else if (asksApp) domain = 'app';
  else if (asksAgriculture) domain = 'agriculture';
  else if (schemeMatches.length > 0) domain = 'scheme';

  const missing = [];
  if (domain === 'agriculture') {
    if (!crop && !month && !intents.includes('cropPlanning')) missing.push('crop name');
    if (!location && (month || intents.includes('cropPlanning'))) missing.push('location/state');
    if (symptoms.length === 0 && hasAny(message, ['problem', 'disease', 'pest', 'yellow', 'dry', 'spot'])) missing.push('clear symptoms');
  }
  if (domain === 'scheme' && schemeMatches.length === 0) missing.push('main need');
  if (domain === 'app' && appMatches.length === 0) missing.push('specific app feature');

  return {
    domain,
    goal: inferGoal(message),
    role,
    page,
    location,
    language: appContext?.language || 'en',
    crop,
    month,
    intents,
    symptoms,
    appMatches,
    schemeMatches,
    missing,
  };
};

const formatAnalysisForModel = (analysis) => [
  `domain: ${analysis.domain}`,
  `goal: ${analysis.goal}`,
  `role/page: ${analysis.role} on ${analysis.page}`,
  `location: ${analysis.location || 'not provided'}`,
  `crop: ${analysis.crop?.name || 'not provided'}`,
  `month: ${analysis.month || 'not provided'}`,
  `intents: ${analysis.intents.join(', ') || 'none'}`,
  `symptoms: ${analysis.symptoms.join(', ') || 'none'}`,
  `app topics: ${analysis.appMatches.map((topic) => topic.title).join(', ') || 'none'}`,
  `scheme matches: ${analysis.schemeMatches.map((item) => item.scheme.name).join(', ') || 'none'}`,
  `missing: ${analysis.missing.join(', ') || 'none'}`,
].join('\n');

const buildGreeting = (analysis) =>
  `Hello! I am the AgriSmart Assistant. You are on ${analysis.page} as ${analysis.role}.\n\n` +
  'Ask me about AgriSmart features, crop listings, orders, soil scanner, government schemes, or any farming question like pests, yellow leaves, irrigation, fertilizer, sowing, harvest, or storage.';

const buildAppAnswer = (analysis) => {
  const role = ['visitor', 'farmer', 'buyer', 'admin'].includes(analysis.role) ? analysis.role : 'visitor';
  const topics = analysis.appMatches.length > 0 ? analysis.appMatches : appTopics;
  const wantsOverview = analysis.appMatches.length === 0 || hasAny(`${analysis.goal}`, ['explain']);

  if (wantsOverview) {
    return (
      `I analyzed your question as an AgriSmart app/features question. You are on ${analysis.page} as ${role}.\n\n` +
      'AgriSmart is a farm-to-market platform for farmers, buyers, and admins. It helps farmers sell crops directly, buyers discover and order produce, and admins keep listings trustworthy.\n\n' +
      '**Main features:**\n' +
      '- Direct Marketplace for crop discovery and buying.\n' +
      '- Farmer Listings for selling crops with quantity, price, UPI ID, quality, and description.\n' +
      '- AI Soil Scanner for soil type, confidence, and crop recommendations.\n' +
      '- Government Schemes guidance for loans, insurance, irrigation, machinery, soil health, storage, and FPO support.\n' +
      '- Orders and Dashboards for buyer tracking, farmer dispatch, and admin moderation.'
    );
  }

  return (
    `I analyzed your question as: ${analysis.goal}. Relevant AgriSmart area: ${topics.map((topic) => topic.title).join(', ')}.\n\n` +
    topics.slice(0, 3).map((topic) => `- **${topic.title}:** ${topic[role] || topic.visitor}`).join('\n') +
    '\n\nFor private live data like exact order status or profile details, open the matching page because the chatbot cannot directly read private records.'
  );
};

const buildSchemeAnswer = (analysis) => {
  if (analysis.schemeMatches.length === 0) {
    return (
      'I analyzed your question as a government scheme question, but I need your main requirement first.\n\n' +
      'Tell me whether you need loan/KCC, crop insurance, irrigation/drip, machinery, soil testing, storage/market access, FPO support, or income support.'
    );
  }

  const primary = analysis.schemeMatches[0].scheme;
  const second = analysis.schemeMatches[1]?.scheme;
  const locationNote = analysis.location ? ` Since your location is ${analysis.location}, also check state-specific rules.` : '';
  return (
    `I analyzed your need as: ${primary.need}.\n\n` +
    `Best fit: **${primary.name}**\n` +
    `Why: It fits ${primary.why}.\n` +
    `Documents to keep ready: ${primary.documents}.\n` +
    `Next step: ${primary.next}${locationNote}\n` +
    (second ? `\nSecond option: **${second.name}**, if your need is also about ${second.need}.\n` : '') +
    '\nConfirm final eligibility, dates, and subsidy amount with the official portal or local agriculture office.'
  );
};

const buildCropPlanningAnswer = (analysis) => {
  const month = analysis.month || 'may';
  const calendar = cropCalendar[month];

  if (!calendar) {
    return (
      `I analyzed this as a crop-planning question for ${month}.\n\n` +
      'Crop choice depends on your state, irrigation, soil type, and rainfall. In India, use this rule of thumb:\n' +
      '- Kharif/monsoon crops: rice, maize, soybean, cotton, groundnut, bajra, jowar, pulses.\n' +
      '- Rabi/winter crops: wheat, mustard, chickpea, potato, peas.\n' +
      '- Summer/irrigated vegetables: okra, chilli, brinjal, cucumber, gourds, and fodder crops.\n\n' +
      'Tell me your state/district and whether you have irrigation, and I can narrow this down.'
    );
  }

  const locationText = analysis.location ? ` for ${analysis.location}` : ' in India';
  return (
    `I analyzed this as a seasonal crop-planning question for ${month[0].toUpperCase() + month.slice(1)}${locationText}.\n\n` +
    `${calendar.season}\n\n` +
    '**Good options if irrigation is available:**\n' +
    calendar.irrigated.map((crop) => `- ${crop}`).join('\n') +
    '\n\n**Good options for rainfed fields:**\n' +
    calendar.rainfed.map((crop) => `- ${crop}`).join('\n') +
    '\n\n**Avoid / be careful:**\n' +
    calendar.avoid.map((item) => `- ${item}`).join('\n') +
    '\n\n**Before sowing:**\n' +
    calendar.tips.map((tip) => `- ${tip}`).join('\n') +
    (analysis.location ? '' : '\n\nFor a sharper answer, tell me your state/district and whether your field is irrigated or rainfed.')
  );
};

const buildAgricultureAnswer = (analysis) => {
  if (analysis.month || analysis.intents.includes('cropPlanning')) {
    return buildCropPlanningAnswer(analysis);
  }

  const cropLabel = analysis.crop?.name ? analysis.crop.name[0].toUpperCase() + analysis.crop.name.slice(1) : 'your crop';
  const likely = analysis.intents.length > 0 ? analysis.intents.join(', ') : (analysis.symptoms.length > 0 ? 'disease or nutrient stress' : 'general crop management');
  const checks = [];
  const actions = [];

  if (analysis.symptoms.includes('yellowing') || analysis.intents.includes('nutrient')) {
    checks.push('Check whether yellowing starts on older leaves or newer leaves.');
    checks.push('Check whether soil is too wet, too dry, compacted, or root-damaged.');
    actions.push('Use a soil test or Soil Health Card before deciding fertilizer dose.');
    actions.push('Improve organic matter with FYM/compost and avoid adding extra urea blindly.');
  }
  if (analysis.intents.includes('pest') || analysis.symptoms.includes('holes') || analysis.symptoms.includes('leafCurl')) {
    checks.push('Inspect the underside of leaves for insects, eggs, sticky honeydew, holes, or curled leaves.');
    actions.push('Use traps where suitable and remove heavily affected leaves or fruits.');
    actions.push('Before chemical spray, confirm the pest and follow product label plus local agriculture officer guidance.');
  }
  if (analysis.intents.includes('disease') || analysis.symptoms.includes('spots') || analysis.symptoms.includes('wilting') || analysis.symptoms.includes('rotting')) {
    checks.push('Observe spot color, powdery growth, wilting pattern, and stem/root condition.');
    actions.push('Remove diseased parts, improve airflow, and avoid overhead irrigation where possible.');
    actions.push('Do not choose fungicide or pesticide dose until the disease is confirmed.');
  }
  if (analysis.intents.includes('irrigation')) {
    checks.push('Check soil moisture 5-7 cm below the surface: dry, moist, or waterlogged.');
    actions.push('Irrigate morning/evening, avoid standing water, and keep drainage open.');
  }
  if (analysis.intents.includes('yield')) {
    actions.push('Control weeds early because they steal nutrients and moisture.');
    actions.push('Avoid water and nutrient stress during critical growth stages.');
  }
  if (analysis.crop) {
    actions.push(...analysis.crop.actions);
  }
  if (checks.length === 0) {
    checks.push('Note crop stage, recent weather, soil moisture, and whether symptoms are patchy or field-wide.');
  }
  if (actions.length === 0) {
    actions.push('Share crop name, location, stage, and symptoms for a sharper diagnosis.');
    actions.push('Use local recommendations for exact fertilizer or pesticide dose.');
  }

  return (
    `I analyzed this as an agriculture question about ${cropLabel}.\n` +
    `Likely area: ${likely}.\n` +
    (analysis.crop ? `Crop context: ${analysis.crop.notes}\nCommon risks: ${analysis.crop.risks.join('; ')}.\n` : '') +
    '\n**What to check today:**\n' +
    [...new Set(checks)].map((item) => `- ${item}`).join('\n') +
    '\n\n**Practical next steps:**\n' +
    [...new Set(actions)].map((item) => `- ${item}`).join('\n') +
    (analysis.missing.length > 0 ? `\n\nFor a more exact answer, add: ${analysis.missing.join(', ')}.` : '')
  );
};

const buildLocalResponse = (message, appContext) => {
  const analysis = analyzePrompt(message, appContext);
  if (analysis.domain === 'greeting') return buildGreeting(analysis);
  if (analysis.domain === 'app') return buildAppAnswer(analysis);
  if (analysis.domain === 'scheme') return buildSchemeAnswer(analysis);
  if (analysis.domain === 'agriculture') return buildAgricultureAnswer(analysis);
  return (
    `I analyzed your message as a general question, but I need one more detail to answer well.\n\n` +
    'Please tell me whether you mean an AgriSmart app feature, a crop problem, a government scheme, soil scanner, marketplace/listing, or order tracking.'
  );
};

const isVagueFollowUp = (message) => {
  const normalized = String(message || '').toLowerCase().trim();
  if (!normalized) return false;
  return (
    normalized.length < 45 &&
    hasAny(normalized, [
      'that',
      'this',
      'it',
      'answer that',
      'general question',
      'tell me',
      'explain',
      'more',
      'yes',
      'ok',
    ])
  );
};

const getLastUserMessage = (conversationHistory = []) => {
  const lastUser = [...conversationHistory]
    .reverse()
    .find((entry) => entry?.role === 'user' && String(entry?.content || '').trim());
  return lastUser?.content?.trim() || '';
};

const getEffectiveMessage = (message, conversationHistory = []) => {
  const lastUserMessage = getLastUserMessage(conversationHistory);
  if (!lastUserMessage || !isVagueFollowUp(message)) return message;
  return `${lastUserMessage}\n\nFollow-up clarification: ${message}`;
};

const tryAgentServer = async ({ message, conversationHistory, appContext }) => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AGENT_TIMEOUT_MS);

  try {
    const response = await fetch(CHATBOT_AGENT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ message, conversationHistory, appContext }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data.reply?.trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
};

const SYSTEM_PROMPT = `You are the AgriSmart Assistant. Always analyze the user prompt before answering. Help with AgriSmart app workflows and practical agriculture questions. Give direct, logical, safe answers. Do not return API-key setup text to users. Do not invent private live account data or exact pesticide dosage.`;

export const fetchApi = async ({ message, conversationHistory = [], appContext }) => {
  const effectiveMessage = getEffectiveMessage(message, conversationHistory);
  const agentReply = await tryAgentServer({ message: effectiveMessage, conversationHistory, appContext });
  if (agentReply) return agentReply;

  const analysis = analyzePrompt(effectiveMessage, appContext);

  if (!AI_API_KEY || Date.now() < aiDisabledUntil) {
    return buildLocalResponse(effectiveMessage, appContext);
  }

  try {
    const contextInfo = appContext
      ? `\n\nCurrent user context:\n- Role: ${appContext.role || 'visitor'}\n- Page: ${appContext.currentPageLabel || 'Unknown'}\n- Language: ${appContext.language || 'en'}`
      : '';

    const messages = [
      {
        role: 'system',
        content: `${SYSTEM_PROMPT}${contextInfo}\n\nPrompt analysis:\n${formatAnalysisForModel(analysis)}`,
      },
      ...conversationHistory.slice(-10),
      { role: 'user', content: effectiveMessage },
    ];

    const response = await fetch(AI_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({ model: AI_MODEL, messages, max_tokens: 650, temperature: 0.55 }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('AI API error:', errorText);
      if (response.status === 429) {
        aiDisabledUntil = Date.now() + 60_000;
      }
      return buildLocalResponse(effectiveMessage, appContext);
    }

    const data = await response.json();
    return data.choices?.[0]?.message?.content?.trim() || buildLocalResponse(effectiveMessage, appContext);
  } catch (error) {
    console.error('AI fetch error:', error);
    return buildLocalResponse(effectiveMessage, appContext);
  }
};
