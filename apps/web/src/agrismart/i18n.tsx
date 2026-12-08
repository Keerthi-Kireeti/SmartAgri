import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactElement,
  type ReactNode,
} from 'react';

export type AppLanguage = 'English' | 'తెలుగు';

const LANGUAGE_KEY = 'agrismart-language';
const LANGUAGE_EVENT = 'agrismart-language-change';

function subscribeToLanguage(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === LANGUAGE_KEY || event.key === null) onChange();
  };
  window.addEventListener('storage', onStorage);
  window.addEventListener(LANGUAGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(LANGUAGE_EVENT, onChange);
  };
}

function getLanguageSnapshot(): AppLanguage {
  return window.localStorage.getItem(LANGUAGE_KEY) === 'తెలుగు' ? 'తెలుగు' : 'English';
}

function getServerLanguageSnapshot(): AppLanguage {
  return 'English';
}

const teluguCopy: Record<string, string> = {
  'Home': 'హోమ్',
  'Menu': 'మెనూ',
  'Sign Out': 'సైన్ అవుట్',
  'Dashboard': 'డాష్‌బోర్డ్',
  'My Garden': 'నా తోట',
  'Farmer & Farm Details': 'రైతు & వ్యవసాయ వివరాలు',
  'Crop Recommendation': 'పంట సిఫార్సు',
  'Crop Image Analysis': 'పంట చిత్ర విశ్లేషణ',
  'Pest Detection': 'చీడపీడల గుర్తింపు',
  'Resource Optimization': 'వనరుల వినియోగ ప్రణాళిక',
  'Farm Map': 'వ్యవసాయ క్షేత్ర పటం',
  'AI Farm Advisor': 'AI వ్యవసాయ సలహాదారు',
  'Analytics': 'విశ్లేషణలు',
  'AI Smart Farming Plan': 'AI స్మార్ట్ వ్యవసాయ ప్రణాళిక',
  'Language': 'భాష',
  'Welcome back,': 'తిరిగి స్వాగతం,',
  'Cloud configured': 'క్లౌడ్ ఏర్పాటు పూర్తయింది',
  'Local mode': 'స్థానిక మోడ్',
  'Finding location…': 'ప్రాంతాన్ని కనుగొంటోంది…',
  'Use my GPS': 'నా GPS ఉపయోగించండి',
  'Updating': 'నవీకరిస్తోంది',
  'Refresh weather': 'వాతావరణాన్ని మళ్లీ పొందండి',
  'Temperature': 'ఉష్ణోగ్రత',
  'Humidity': 'తేమ',
  'Rainfall': 'వర్షపాతం',
  'Wind': 'గాలి',
  'Current Crop': 'ప్రస్తుత పంట',
  'Not set': 'సెట్ చేయలేదు',
  'Farm Health': 'పంట ఆరోగ్యం',
  'Farm Intelligence': 'వ్యవసాయ సమాచారం',
  'Rule-based estimates from saved inputs and current weather': 'భద్రపరచిన వివరాలు, ప్రస్తుత వాతావరణం ఆధారంగా నియమాల ప్రకారం అంచనాలు',
  'Crop health estimate': 'పంట ఆరోగ్య అంచనా',
  'Pest-risk estimate': 'చీడపీడల ప్రమాద అంచనా',
  'Yield estimate': 'దిగుబడి అంచనా',
  'tonnes · heuristic only': 'టన్నులు · అంచనా మాత్రమే',
  'Today’s resources': 'నేటి వనరులు',
  'Water estimate': 'నీటి అంచనా',
  'Fertilizer estimate': 'ఎరువు అంచనా',
  'Pest-control planning': 'చీడపీడల నియంత్రణ ప్రణాళిక',
  'Quick actions': 'త్వరిత చర్యలు',
  'Use soil + weather to rank crops': 'నేల, వాతావరణంతో పంటలను క్రమబద్ధీకరించండి',
  'Analyze a fresh field photo': 'కొత్త పొలం చిత్రాన్ని విశ్లేషించండి',
  'Calculate current pest pressure': 'ప్రస్తుత చీడపీడల ఒత్తిడిని లెక్కించండి',
  'Generate today’s farm plan': 'నేటి వ్యవసాయ ప్రణాళికను రూపొందించండి',
  'Open': 'తెరవండి',
  'Weather forecast': 'వాతావరణ సూచన',
  'Open-Meteo · checked every five minutes while this page is open': 'Open-Meteo · ఈ పేజీ తెరిచి ఉన్నప్పుడు ప్రతి ఐదు నిమిషాలకు తనిఖీ చేస్తుంది',
  'Weather loaded': 'వాతావరణ సమాచారం అందింది',
  'Unavailable': 'అందుబాటులో లేదు',
  'Use GPS or save a farm location to load the forecast.': 'సూచన పొందేందుకు GPS ఉపయోగించండి లేదా వ్యవసాయ ప్రాంతాన్ని భద్రపరచండి.',
  'Enter real farm information. Recommendations use these saved values.': 'వాస్తవ వ్యవసాయ వివరాలను నమోదు చేయండి. సిఫార్సులు ఈ భద్రపరచిన విలువలను ఉపయోగిస్తాయి.',
  'Farmer information': 'రైతు సమాచారం',
  'Farmer full name': 'రైతు పూర్తి పేరు',
  'Enter farmer name': 'రైతు పేరును నమోదు చేయండి',
  'Farm name': 'వ్యవసాయ క్షేత్రం పేరు',
  'Village / Mandal / District': 'గ్రామం / మండలం / జిల్లా',
  'Farm area (hectares)': 'వ్యవసాయ విస్తీర్ణం (హెక్టార్లు)',
  'Field and crop information': 'పొలం మరియు పంట సమాచారం',
  'Current crop': 'ప్రస్తుత పంట',
  'Growth stage': 'పెరుగుదల దశ',
  'Soil type': 'నేల రకం',
  'Soil pH': 'నేల pH',
  'Tip: use a recent soil-test report for soil pH. Do not guess if you need precise fertilizer recommendations.': 'నేల pH కోసం ఇటీవలి నేల పరీక్ష నివేదికను ఉపయోగించండి. ఖచ్చితమైన ఎరువు సిఫార్సుల కోసం ఊహించి నమోదు చేయవద్దు.',
  'Data storage': 'డేటా నిల్వ',
  'Save farm details': 'వ్యవసాయ వివరాలను భద్రపరచండి',
  'Keep personal plants, watering schedules and treatment history together.': 'మీ మొక్కలు, నీరు పోసే షెడ్యూళ్లు, చికిత్స చరిత్రను ఒకచోట ఉంచండి.',
  'Add a plant': 'మొక్కను జోడించండి',
  'Plant name': 'మొక్క పేరు',
  'Watering interval (days)': 'నీరు పోసే విరామం (రోజులు)',
  'Add plant': 'మొక్కను జోడించండి',
  'Your garden is ready to set up': 'మీ తోటను సిద్ధం చేయండి',
  'Add a plant to start tracking watering and care history.': 'నీరు పోసిన వివరాలు, సంరక్షణ చరిత్రను నమోదు చేయడానికి మొక్కను జోడించండి.',
  'Watering due': 'నీరు పోయాల్సిన సమయం',
  'On schedule': 'షెడ్యూల్ ప్రకారం ఉంది',
  'No watering logged yet': 'ఇంకా నీరు పోసిన వివరాలు లేవు',
  'No pest treatment logged': 'చీడపీడల చికిత్స వివరాలు లేవు',
  'Log watering': 'నీరు పోసినట్లు నమోదు చేయండి',
  'Log treatment': 'చికిత్సను నమోదు చేయండి',
  'Ask about your garden': 'మీ తోట గురించి అడగండి',
  'Ask Garden Advisor': 'తోట సలహాదారుని అడగండి',
  'Open reminders': 'రిమైండర్‌లను తెరవండి',
  'Ask about a pest': 'చీడపీడల గురించి అడగండి',
  'Reminders & Alerts': 'రిమైండర్‌లు & హెచ్చరికలు',
  'Enable browser alerts': 'బ్రౌజర్ హెచ్చరికలను ప్రారంభించండి',
  'Refresh': 'మళ్లీ లోడ్ చేయండి',
  'Active alerts': 'క్రియాశీల హెచ్చరికలు',
  'Due reminders': 'గడువు వచ్చిన రిమైండర్‌లు',
  'Days since last pest treatment': 'చివరి చీడపీడల చికిత్స తర్వాత రోజులు',
  'Schedule a care reminder': 'సంరక్షణ రిమైండర్‌ను షెడ్యూల్ చేయండి',
  'Reminder': 'రిమైండర్',
  'Type': 'రకం',
  'Due date and time': 'గడువు తేదీ, సమయం',
  'Repeat every (days) · watering only': 'ప్రతి (రోజులకు) పునరావృతం · నీరు పోయడానికి మాత్రమే',
  'No repeat': 'పునరావృతం వద్దు',
  'One-time reminder': 'ఒక్కసారి రిమైండర్',
  'Watering / inspection': 'నీరు పోయడం / తనిఖీ',
  'Pest-treatment follow-up': 'చీడపీడల చికిత్స తదుపరి తనిఖీ',
  'Save reminder': 'రిమైండర్‌ను భద్రపరచండి',
  'Your scheduled reminders': 'మీ షెడ్యూల్ చేసిన రిమైండర్‌లు',
  'No active risk alerts': 'ప్రస్తుతం ప్రమాద హెచ్చరికలు లేవు',
  'Dismiss': 'తొలగించండి',
  'Proactive Pest Detection': 'ముందస్తు చీడపీడల గుర్తింపు',
  'Farm Analytics': 'వ్యవసాయ విశ్లేషణలు',
  'Live metrics and your saved activity history': 'ప్రస్తుత కొలతలు, భద్రపరచిన కార్యకలాపాల చరిత్ర',
  'Image-model confidence': 'చిత్ర నమూనా విశ్వసనీయత',
  'No historical image-analysis confidence measurements yet.': 'చిత్ర విశ్లేషణ విశ్వసనీయతకు సంబంధించిన పాత కొలతలు ఇంకా లేవు.',
  'Crop-specific Farm Plan': 'పంటకు అనుగుణమైన వ్యవసాయ ప్రణాళిక',
  'Email address': 'ఇమెయిల్ చిరునామా',
  'Password': 'పాస్‌వర్డ్',
  'Confirm password': 'పాస్‌వర్డ్‌ను నిర్ధారించండి',
  'Forgot password?': 'పాస్‌వర్డ్ మర్చిపోయారా?',
  'Sign in': 'సైన్ ఇన్',
  'Create account': 'ఖాతా సృష్టించండి',
  'Reset your password': 'మీ పాస్‌వర్డ్‌ను రీసెట్ చేయండి',
  'Choose a new password': 'కొత్త పాస్‌వర్డ్‌ను ఎంచుకోండి',
  'Send reset link': 'రీసెట్ లింక్ పంపండి',
  'Update password': 'పాస్‌వర్డ్‌ను నవీకరించండి',
  'Back to login': 'లాగిన్‌కు తిరిగి వెళ్లండి',
  'At least 8 characters': 'కనీసం 8 అక్షరాలు',
  'Enter password again': 'పాస్‌వర్డ్‌ను మళ్లీ నమోదు చేయండి',
  'Enter a valid email address.': 'చెల్లుబాటు అయ్యే ఇమెయిల్ చిరునామాను నమోదు చేయండి.',
  'Use at least 8 characters for your password.': 'పాస్‌వర్డ్‌లో కనీసం 8 అక్షరాలు ఉపయోగించండి.',
  'Your passwords do not match.': 'మీ పాస్‌వర్డ్‌లు సరిపోలడం లేదు.',
  'Please wait…': 'దయచేసి వేచి ఉండండి…',
  'The future of growing': 'వ్యవసాయ భవిష్యత్తు',
  'is within reach.': 'ఇప్పుడు మీకు చేరువలో ఉంది.',
  'Get practical crop and garden guidance, track care routines, and ask questions in the way that works for you.': 'పంటలు, తోటల సంరక్షణకు ఉపయోగకరమైన సూచనలు పొందండి, సంరక్షణ వివరాలను నమోదు చేయండి, మీకు అనుకూలంగా ప్రశ్నలు అడగండి.',
  'Personalized crop and plant care workspaces': 'మీకు అనుగుణమైన పంట, మొక్కల సంరక్షణ స్థలాలు',
  'Photo screening and early-warning signals': 'చిత్ర పరిశీలన, ముందస్తు హెచ్చరికలు',
  'Saved reminders and care history': 'భద్రపరచిన రిమైండర్‌లు, సంరక్షణ చరిత్ర',
  'Email and password authentication with Supabase.': 'Supabase ద్వారా ఇమెయిల్, పాస్‌వర్డ్ ధృవీకరణ.',
  'Farmer Login': 'రైతు లాగిన్',
  'Get Started': 'ప్రారంభించండి',
  'AI-Powered Precision Agriculture': 'AI ఆధారిత ఖచ్చితమైన వ్యవసాయం',
  'Smarter Farming': 'మెరుగైన వ్యవసాయం',
  'Decisions with AI': 'AI తో నిర్ణయాలు',
  'Make smarter farming decisions using AI, crop images, weather and environmental intelligence.': 'AI, పంట చిత్రాలు, వాతావరణం, పర్యావరణ సమాచారంతో మెరుగైన వ్యవసాయ నిర్ణయాలు తీసుకోండి.',
  'New Farmer Registration': 'కొత్త రైతు నమోదు',
  'View Platform': 'వేదికను చూడండి',
  'No physical sensors required': 'భౌతిక సెన్సార్లు అవసరం లేదు',
  'Camera + weather + farm data': 'కెమెరా + వాతావరణం + వ్యవసాయ డేటా',
  'Your Farm': 'మీ వ్యవసాయ క్షేత్రం',
  'Configure your farm after registration': 'నమోదు తర్వాత మీ వ్యవసాయ క్షేత్రాన్ని ఏర్పాటు చేయండి',
  'Decision Support': 'నిర్ణయ సహాయం',
  'Weather & Forecast': 'వాతావరణం & సూచన',
  'Crop Image Screening': 'పంట చిత్ర పరిశీలన',
  'Weather Horizon': 'వాతావరణ కాలపరిమితి',
  'Farm History Storage': 'వ్యవసాయ చరిత్ర నిల్వ',
  'Core Features': 'ముఖ్య లక్షణాలు',
  'Everything Your Farm Needs': 'మీ వ్యవసాయానికి అవసరమైన ప్రతిదీ',
  'Four powerful AI tools designed to help you make better farming decisions.': 'మెరుగైన వ్యవసాయ నిర్ణయాలకు తోడ్పడే నాలుగు శక్తివంతమైన AI సాధనాలు.',
  'How It Works': 'ఇది ఎలా పనిచేస్తుంది',
  'From data to decisions in three simple steps.': 'మూడు సులభమైన దశల్లో డేటా నుంచి నిర్ణయాల వరకు.',
  'Connect Your Farm': 'మీ వ్యవసాయ క్షేత్రాన్ని అనుసంధానించండి',
  'Add your fields, crops, and soil data. AgriSmart AI integrates with satellite imagery, weather data, and crop photos.': 'మీ పొలాలు, పంటలు, నేల వివరాలను జోడించండి. AgriSmart AI ఉపగ్రహ చిత్రాలు, వాతావరణ డేటా, పంట ఫోటాలను అనుసంధానిస్తుంది.',
  'AI Analyzes & Detects': 'AI విశ్లేషించి గుర్తిస్తుంది',
  'Our models analyze soil health, detect pests from images, and monitor crop conditions in real-time.': 'మా నమూనాలు నేల ఆరోగ్యాన్ని విశ్లేషిస్తాయి, చిత్రాల ద్వారా చీడపీడలను గుర్తిస్తాయి, పంట పరిస్థితులను తక్షణమే పర్యవేక్షిస్తాయి.',
  'Act on Insights': 'సమాచారం ఆధారంగా చర్య తీసుకోండి',
  'Get personalized recommendations, automated alerts, and a full-season farming plan — all backed by data.': 'డేటా ఆధారిత వ్యక్తిగత సిఫార్సులు, ఆటోమేటిక్ హెచ్చరికలు, పూర్తి సీజన్ వ్యవసాయ ప్రణాళిక పొందండి.',
  'Ready to Transform Your Farm?': 'మీ వ్యవసాయాన్ని మెరుగుపరచడానికి సిద్ధంగా ఉన్నారా?',
  'Join thousands of farmers using AgriSmart AI to increase yields, reduce costs, and farm smarter.': 'దిగుబడిని పెంచడానికి, ఖర్చులను తగ్గించడానికి, మెరుగ్గా వ్యవసాయం చేయడానికి AgriSmart AI ఉపయోగిస్తున్న వేలాది మంది రైతులతో చేరండి.',
  'Features': 'లక్షణాలు',
  'Decision-support platform • Verify agronomic decisions locally': 'నిర్ణయ సహాయక వేదిక • వ్యవసాయ నిర్ణయాలను స్థానికంగా నిర్ధారించండి',
  'Create farmer account': 'రైతు ఖాతా సృష్టించండి',
  'Create gardener account': 'తోటమాలి ఖాతా సృష్టించండి',
  'Create a private account for your farm data.': 'మీ వ్యవసాయ డేటా కోసం వ్యక్తిగత ఖాతాను సృష్టించండి.',
  'Create a private account for your garden data.': 'మీ తోట డేటా కోసం వ్యక్తిగత ఖాతాను సృష్టించండి.',
  'Sign in to your farm account with your email and password.': 'మీ ఇమెయిల్, పాస్‌వర్డ్‌తో వ్యవసాయ ఖాతాలోకి ప్రవేశించండి.',
  'Sign in to your garden account with your email and password.': 'మీ ఇమెయిల్, పాస్‌వర్డ్‌తో తోట ఖాతాలోకి ప్రవేశించండి.',
  'Supabase is not configured. Account access is unavailable until the app environment is connected.': 'Supabase ఏర్పాటు కాలేదు. యాప్ వాతావరణాన్ని అనుసంధానించే వరకు ఖాతా అందుబాటులో ఉండదు.',
  'Use the same email address as your existing account to access its saved farm or garden data.': 'భద్రపరచిన వ్యవసాయ లేదా తోట డేటాను పొందేందుకు మీ ఖాతాలోని అదే ఇమెయిల్ చిరునామాను ఉపయోగించండి.',
  'Your name': 'మీ పేరు',
  'Farmer name': 'రైతు పేరు',
  'Garden name': 'తోట పేరు',
  'Enter an email address you can access.': 'మీరు ఉపయోగించగల ఇమెయిల్ చిరునామాను నమోదు చేయండి.',
  'Account created. You can now sign in with your password.': 'ఖాతా సృష్టించబడింది. ఇప్పుడు మీ పాస్‌వర్డ్‌తో సైన్ ఇన్ చేయండి.',
  'If an account exists for that email, a password reset link has been sent.': 'ఆ ఇమెయిల్‌కు ఖాతా ఉంటే, పాస్‌వర్డ్ రీసెట్ లింక్ పంపబడింది.',
  'Your password has been updated. You can now sign in.': 'మీ పాస్‌వర్డ్ నవీకరించబడింది. ఇప్పుడు సైన్ ఇన్ చేయవచ్చు.',
  'Supabase is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to apps/web/.env.local to enable accounts.': 'Supabase ఏర్పాటు కాలేదు. ఖాతాలను ప్రారంభించడానికి apps/web/.env.local లో NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY జోడించండి.',
  'Enter your name before creating an account.': 'ఖాతా సృష్టించే ముందు మీ పేరును నమోదు చేయండి.',
  'Self Gardener': 'స్వయం తోటమాలి',
  'Switch to Farmer portal': 'రైతు విభాగానికి మారండి',
  'Switch to Self Gardener portal': 'స్వయం తోటమాలి విభాగానికి మారండి',
  'Already have an account? Login': 'ఇప్పటికే ఖాతా ఉందా? లాగిన్ చేయండి',
  'Continue in local demo mode': 'స్థానిక డెమో మోడ్‌లో కొనసాగండి',
  'Local testing only. This keeps data in this browser.': 'స్థానిక పరీక్ష కోసం మాత్రమే. డేటా ఈ బ్రౌజర్‌లోనే ఉంటుంది.',
  'Your account uses email and password sign-in.': 'మీ ఖాతాలో ఇమెయిల్, పాస్‌వర్డ్‌తో సైన్ ఇన్ చేయవచ్చు.',
  'Supabase connection required for account access.': 'ఖాతా ఉపయోగించడానికి Supabase అనుసంధానం అవసరం.',
  '← Back to home': '← హోమ్‌కు తిరిగి వెళ్లండి',
  'Search fields, crops...': 'పొలాలు, పంటలను వెతకండి...',
  'Open alerts': 'హెచ్చరికలను తెరవండి',
  'Live weather': 'ప్రస్తుత వాతావరణం',
  'Select a crop': 'పంటను ఎంచుకోండి',
  'Field Parameters': 'పొలం వివరాలు',
  'Live Engine': 'ప్రస్తుత గణన',
  'Farm Area': 'వ్యవసాయ విస్తీర్ణం',
  'Live Weather': 'ప్రస్తుత వాతావరణం',
  'Not loaded': 'ఇంకా పొందలేదు',
  'Use location below': 'క్రింద ప్రాంతాన్ని ఉపయోగించండి',
  'Use My Live Weather': 'ప్రస్తుత వాతావరణాన్ని ఉపయోగించండి',
  'Calculate Recommendations': 'సిఫార్సులను లెక్కించండి',
  'City, village, or district': 'నగరం, గ్రామం లేదా జిల్లా',
  'Farm location': 'వ్యవసాయ ప్రాంతం',
  'Loading weather…': 'వాతావరణాన్ని పొందుతోంది…',
  'Use this location': 'ఈ ప్రాంతాన్ని ఉపయోగించండి',
  'Recommended Crops': 'సిఫార్సు చేసిన పంటలు',
  'Calculated from current inputs': 'ప్రస్తుత వివరాల ఆధారంగా లెక్కించబడింది',
  'Suitability': 'అనుకూలత',
  'Calculated Recommendation': 'లెక్కించిన సిఫార్సు',
  'Crop photograph': 'పంట ఫోటో',
  'Use a clear, close-up, well-lit leaf image': 'స్పష్టమైన, దగ్గరగా తీసిన, మంచి వెలుతురు ఉన్న ఆకు చిత్రాన్ని ఉపయోగించండి',
  'Crop shown in photo': 'ఫోటోలోని పంట',
  'Choose the crop in the photo; the farm profile is not used to guess it.': 'ఫోటోలోని పంటను ఎంచుకోండి; వ్యవసాయ ప్రొఫైల్ ఆధారంగా ఊహించము.',
  'Capture photo': 'ఫోటో తీయండి',
  'Retake': 'మళ్లీ తీయండి',
  'Run again': 'మళ్లీ నడపండి',
  'Start with a crop photo': 'పంట ఫోటోతో ప్రారంభించండి',
  'Camera requires permission and a secure browser context.': 'కెమెరాకు అనుమతి, సురక్షిత బ్రౌజర్ అవసరం.',
  'Open camera': 'కెమెరాను తెరవండి',
  'Upload image': 'చిత్రాన్ని అప్‌లోడ్ చేయండి',
  'Choose another image': 'మరో చిత్రాన్ని ఎంచుకోండి',
  'Analysis result': 'విశ్లేషణ ఫలితం',
  'Results appear after the selected crop model runs': 'ఎంచుకున్న పంట నమూనా నడిచిన తర్వాత ఫలితాలు కనిపిస్తాయి',
  'No saved analyses yet.': 'ఇంకా విశ్లేషణలు భద్రపరచలేదు.',
  'Ask about this crop image': 'ఈ పంట చిత్రం గురించి అడగండి',
  'Analyze pest risk': 'చీడపీడల ప్రమాదాన్ని విశ్లేషించండి',
  'Risk factors': 'ప్రమాద కారకాలు',
  'Farm details are required': 'వ్యవసాయ వివరాలు అవసరం',
  'Live weather is required': 'ప్రస్తుత వాతావరణం అవసరం',
  'Calculated risk': 'లెక్కించిన ప్రమాదం',
  'Rule-based score': 'నియమాల ఆధారిత స్కోరు',
  'Latest crop-image context (unverified)': 'తాజా పంట చిత్రం సమాచారం (ధృవీకరించలేదు)',
  'Locating': 'ప్రాంతాన్ని గుర్తిస్తోంది',
  'Use my location': 'నా ప్రాంతాన్ని ఉపయోగించండి',
  'Expand map': 'పటాన్ని విస్తరించండి',
  'Exit expanded map': 'విస్తరించిన పటాన్ని మూసివేయండి',
  'Close expanded map': 'విస్తరించిన పటాన్ని మూసివేయండి',
  'Schematic irrigation / drainage corridor': 'సాధారణ నీటిపారుదల / డ్రైనేజీ మార్గం',
  'GPS saved': 'GPS భద్రపరచబడింది',
  'Image-analysis history': 'చిత్ర విశ్లేషణ చరిత్ర',
  'Stored in your AgriSmart farm history': 'మీ AgriSmart వ్యవసాయ చరిత్రలో భద్రపరచబడింది',
  'Farm activity timeline': 'వ్యవసాయ కార్యకలాపాల కాలక్రమం',
  'Your actions will appear here as you use the platform.': 'వేదికను ఉపయోగించినప్పుడు మీ చర్యలు ఇక్కడ కనిపిస్తాయి.',
  'Crop for this plan': 'ఈ ప్రణాళికకు పంట',
  'Use GPS': 'GPS ఉపయోగించండి',
  'Save plan': 'ప్రణాళికను భద్రపరచండి',
  'Export': 'ఎగుమతి చేయండి',
  'Rules-based estimate': 'నియమాల ఆధారిత అంచనా',
  'Send question': 'ప్రశ్న పంపండి',
  'Refresh live context': 'ప్రస్తుత సమాచారాన్ని నవీకరించండి',
  'Use GPS for live context': 'ప్రస్తుత సమాచారం కోసం GPS ఉపయోగించండి',
  'Pest-risk heuristic': 'చీడపీడల ప్రమాద అంచనా',
  'Garden Advisor': 'తోట సలహాదారు',
  'Live Farm Advisor': 'ప్రస్తుత వ్యవసాయ సలహాదారు',
  'Garden plants': 'తోట మొక్కలు',
  'Watering histories': 'నీరు పోసిన చరిత్ర',
  'Treatment histories': 'చికిత్స చరిత్ర',
  'No current weather is saved for this farm. Use Refresh live context and allow GPS, or save your village/district in Farm Details first.': 'ఈ వ్యవసాయ క్షేత్రానికి ప్రస్తుత వాతావరణం భద్రపరచలేదు. ప్రస్తుత సమాచారాన్ని నవీకరించి GPS అనుమతించండి లేదా ముందుగా గ్రామం/జిల్లాను నమోదు చేయండి.',
  'Replies are currently English-only.': 'ప్రస్తుతం సమాధానాలు ఆంగ్లంలో మాత్రమే అందుబాటులో ఉన్నాయి.',
  'My Farm': 'నా వ్యవసాయ క్షేత్రం',
  'Self Gardener Login': 'స్వయం తోటమాలి లాగిన్',
  'Account created. Check your email to verify your address before logging in.': 'ఖాతా సృష్టించబడింది. లాగిన్‌కు ముందు మీ ఇమెయిల్‌ను ధృవీకరించండి.',
  'Email confirmation is still enabled in Supabase. Disable it in the hosted Auth settings to use password-only signup.': 'Supabaseలో ఇమెయిల్ నిర్ధారణ ఇంకా ప్రారంభించబడింది. పాస్‌వర్డ్‌తో మాత్రమే నమోదు కోసం హోస్టెడ్ Auth సెట్టింగ్‌లలో దాన్ని నిలిపివేయండి.',
  'That email or password was not accepted.': 'ఆ ఇమెయిల్ లేదా పాస్‌వర్డ్ ఆమోదించబడలేదు.',
  'An account with that email already exists. Try logging in.': 'ఆ ఇమెయిల్‌తో ఇప్పటికే ఖాతా ఉంది. లాగిన్ ప్రయత్నించండి.',
  'Too many attempts. Please wait a moment and try again.': 'చాలా ప్రయత్నాలు జరిగాయి. కొద్దిసేపు వేచి మళ్లీ ప్రయత్నించండి.',
  'We couldn’t complete that account request. Please try again.': 'ఖాతా అభ్యర్థనను పూర్తి చేయలేకపోయాము. మళ్లీ ప్రయత్నించండి.',
  'Enter a valid farm area and soil pH between 3 and 10.': 'చెల్లుబాటు అయ్యే వ్యవసాయ విస్తీర్ణం, 3 నుంచి 10 మధ్య నేల pH నమోదు చేయండి.',
  'No farm location is saved. Use my GPS or enter your farm location in Farmer & Farm Details.': 'వ్యవసాయ ప్రాంతం భద్రపరచలేదు. నా GPS ఉపయోగించండి లేదా రైతు & వ్యవసాయ వివరాల్లో ప్రాంతాన్ని నమోదు చేయండి.',
  'Unable to refresh weather. Check your location permission and internet connection.': 'వాతావరణాన్ని నవీకరించలేకపోయాము. ప్రాంత అనుమతి, ఇంటర్నెట్ అనుసంధానాన్ని తనిఖీ చేయండి.',
  'Weather is unavailable, so weather-based alerts are not calculated. Add a location and refresh weather from the dashboard.': 'వాతావరణం అందుబాటులో లేదు కాబట్టి వాతావరణ హెచ్చరికలు లెక్కించబడవు. డాష్‌బోర్డ్‌లో ప్రాంతాన్ని జోడించి వాతావరణాన్ని నవీకరించండి.',
  'Your question': 'మీ ప్రశ్న',
  'Speech language': 'మాట్లాడే భాష',
  'Stop voice recording': 'వాయిస్ రికార్డింగ్ ఆపండి',
  'Transcribing voice input': 'వాయిస్ ఇన్‌పుట్‌ను లిప్యంతరీకరిస్తోంది',
  'Start voice input': 'వాయిస్ ఇన్‌పుట్ ప్రారంభించండి',
  'Recording on this device. Tap Stop speaking when finished (up to 30 seconds).': 'ఈ పరికరంలో రికార్డింగ్ జరుగుతోంది. పూర్తయ్యాక మాట్లాడటం ఆపండి నొక్కండి (గరిష్ఠంగా 30 సెకన్లు).',
  'Sending audio to the Python speech service and transcribing… The first request may take longer while its model downloads.': 'ఆడియోను Python స్పీచ్ సేవకు పంపి లిప్యంతరీకరిస్తోంది… నమూనా డౌన్‌లోడ్ కావడంతో మొదటి అభ్యర్థనకు ఎక్కువ సమయం పట్టవచ్చు.',
  'Audio is sent to the configured Python faster-whisper service; in local development this runs on your computer. The service removes temporary audio after transcription.': 'ఆడియోను ఏర్పాటు చేసిన Python faster-whisper సేవకు పంపుతారు; స్థానిక అభివృద్ధిలో ఇది మీ కంప్యూటర్‌లో నడుస్తుంది. లిప్యంతరీకరణ తర్వాత సేవ తాత్కాలిక ఆడియోను తొలగిస్తుంది.',
  'Recording. Speak now; tap the microphone icon again to stop.': 'రికార్డింగ్ జరుగుతోంది. ఇప్పుడు మాట్లాడండి; ఆపడానికి మైక్రోఫోన్ చిహ్నాన్ని మళ్లీ నొక్కండి.',
  'Microphone input level': 'మైక్రోఫోన్ ఇన్‌పుట్ స్థాయి',
  'Microphone input detected': 'మైక్రోఫోన్ ఇన్‌పుట్ గుర్తించబడింది',
  'Speak to test the microphone': 'మైక్రోఫోన్‌ను పరీక్షించడానికి మాట్లాడండి',
  'Checking microphone input…': 'మైక్రోఫోన్ ఇన్‌పుట్‌ను తనిఖీ చేస్తోంది…',
  'No audio was recorded. Tap the microphone and try again.': 'ఆడియో రికార్డ్ కాలేదు. మైక్రోఫోన్‌ను నొక్కి మళ్లీ ప్రయత్నించండి.',
  'Audio recording is not supported in this browser. You can type your question instead.': 'ఈ బ్రౌజర్‌లో ఆడియో రికార్డింగ్‌కు మద్దతు లేదు. బదులుగా మీ ప్రశ్నను టైప్ చేయండి.',
  'No microphone input was detected. Check that the correct microphone is selected, unmuted, and allowed in browser settings.': 'మైక్రోఫోన్ ఇన్‌పుట్ గుర్తించబడలేదు. సరైన మైక్రోఫోన్ ఎంచుకుని, మ్యూట్ నిలిపి, బ్రౌజర్ సెట్టింగ్‌లలో అనుమతించండి.',
  'No speech was recognized. Speak for a few seconds, keep the microphone close, and confirm the selected speech language.': 'మాట గుర్తించబడలేదు. కొన్ని సెకన్లు మాట్లాడండి, మైక్రోఫోన్ దగ్గరగా ఉంచండి, ఎంచుకున్న భాషను నిర్ధారించండి.',
  'Microphone access is blocked. Allow microphone access for this site, then try again.': 'మైక్రోఫోన్ అనుమతి నిరోధించబడింది. ఈ సైట్‌కు మైక్రోఫోన్ అనుమతించి మళ్లీ ప్రయత్నించండి.',
  'No microphone was found. Connect a microphone or type your question instead.': 'మైక్రోఫోన్ కనుగొనబడలేదు. మైక్రోఫోన్‌ను అనుసంధానించండి లేదా ప్రశ్నను టైప్ చేయండి.',
  'AI Crop Recommendation': 'AI పంట సిఫార్సు',
  'Get personalized crop suggestions based on soil composition, climate data, and historical yield patterns.': 'నేల స్వభావం, వాతావరణ డేటా, గత దిగుబడి ఆధారంగా వ్యక్తిగత పంట సూచనలు పొందండి.',
  'Upload field photos for instant AI-powered disease detection and crop health assessment.': 'AI ఆధారిత వ్యాధి గుర్తింపు, పంట ఆరోగ్య అంచనా కోసం పొలం ఫోటోలను అప్‌లోడ్ చేయండి.',
  'Identify pests early with AI image recognition and receive targeted treatment recommendations.': 'AI చిత్ర గుర్తింపుతో చీడపీడలను ముందుగా గుర్తించి, తగిన చికిత్స సూచనలు పొందండి.',
  'Optimize water, fertilizer, and energy allocation across all fields with smart AI insights.': 'స్మార్ట్ AI సూచనలతో అన్ని పొలాల్లో నీరు, ఎరువు, శక్తి వినియోగాన్ని మెరుగుపరచండి.',
  'Rule-based risk estimates from crop stage and observed weather': 'పంట దశ, గమనించిన వాతావరణం ఆధారంగా నియమాల ప్రకారం ప్రమాద అంచనా',
  'A field-zone view driven by your farm area, crop health, risk and weather': 'వ్యవసాయ విస్తీర్ణం, పంట ఆరోగ్యం, ప్రమాదం, వాతావరణం ఆధారంగా పొల ప్రాంతాల వీక్షణ',
  'Rule-based planning from farm inputs and observed weather': 'వ్యవసాయ వివరాలు, గమనించిన వాతావరణం ఆధారంగా నియమాల ప్రకారం ప్రణాళిక',
  'Dynamic crop suitability from farmer inputs and live weather': 'రైతు వివరాలు, ప్రస్తుత వాతావరణం ఆధారంగా పంట అనుకూలత',
  'Track watering, record treatments and review risk alerts based on your saved information.': 'నీరు పోసిన వివరాలను నమోదు చేయండి, చికిత్సలను నమోదు చేయండి, భద్రపరచిన సమాచారంతో ప్రమాద హెచ్చరికలను సమీక్షించండి.',
  'Plan actions recalculate from the selected crop, growth stage, saved farm inputs, and current weather': 'ఎంచుకున్న పంట, పెరుగుదల దశ, భద్రపరచిన వివరాలు, ప్రస్తుత వాతావరణం ఆధారంగా చర్యల ప్రణాళిక మళ్లీ లెక్కించబడుతుంది',
  'Select the crop, then upload or capture a photo for browser-side crop-condition classification and visible-insect detection': 'పంటను ఎంచుకుని, బ్రౌజర్‌లో పంట పరిస్థితి వర్గీకరణ, కనిపించే కీటకాల గుర్తింపు కోసం ఫోటో అప్‌లోడ్ చేయండి లేదా తీయండి',
  'Farmer profile updated': 'రైతు ప్రొఫైల్ నవీకరించబడింది',
  'Please enter farmer name, farm name and village/location.': 'రైతు పేరు, వ్యవసాయ క్షేత్రం పేరు, గ్రామం/ప్రాంతాన్ని నమోదు చేయండి.',
  'Choose a crop with a published profile before saving. Unsupported crops are not assigned another crop’s estimates.': 'భద్రపరచే ముందు వివరాలు ఉన్న పంటను ఎంచుకోండి. మద్దతు లేని పంటకు మరో పంట అంచనాలు వర్తింపజేయము.',
  'Saved on this device. Cloud profile synchronization is running if you are signed in.': 'ఈ పరికరంలో భద్రపరచబడింది. సైన్ ఇన్ చేసి ఉంటే క్లౌడ్ ప్రొఫైల్ సమకాలీకరణ జరుగుతోంది.',
  'Farm details saved locally; your profile name synced to Supabase.': 'వ్యవసాయ వివరాలు స్థానికంగా భద్రపరచబడ్డాయి; మీ ప్రొఫైల్ పేరు Supabaseతో సమకాలీకరించబడింది.',
  'Farm details saved locally. Sign in to enable cross-device cloud sync.': 'వ్యవసాయ వివరాలు స్థానికంగా భద్రపరచబడ్డాయి. ఇతర పరికరాల్లో సమకాలీకరించడానికి సైన్ ఇన్ చేయండి.',
  'Saved locally, but cloud profile sync failed:': 'స్థానికంగా భద్రపరచబడింది, కానీ క్లౌడ్ ప్రొఫైల్ సమకాలీకరణ విఫలమైంది:',
  'Saved on this device. Configure Supabase and sign in to enable cross-device storage.': 'ఈ పరికరంలో భద్రపరచబడింది. ఇతర పరికరాల్లో నిల్వ కోసం Supabase ఏర్పాటు చేసి సైన్ ఇన్ చేయండి.',
  'English': 'English',
  'తెలుగు': 'తెలుగు',
};

const context = createContext<{
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  t: (text: string) => string;
}>({
  language: 'English',
  setLanguage: () => undefined,
  t: (text) => text,
});

export function LanguageProvider({ children }: { children: ReactNode }) {
  const language = useSyncExternalStore(subscribeToLanguage, getLanguageSnapshot, getServerLanguageSnapshot);

  const setLanguage = useCallback((next: AppLanguage) => {
    window.localStorage.setItem(LANGUAGE_KEY, next);
    window.dispatchEvent(new Event(LANGUAGE_EVENT));
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === 'తెలుగు' ? 'te' : 'en';
  }, [language]);

  const t = useCallback((text: string) => translateText(text, language), [language]);

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);
  return <context.Provider value={value}>{children}</context.Provider>;
}

export function useLanguage() {
  return useContext(context);
}

export function translateText(text: string, language: AppLanguage) {
  if (language === 'English') return text;
  const trimmed = text.trim();
  const exact = teluguCopy[trimmed];
  if (exact) return text.replace(trimmed, exact);
  if (trimmed.startsWith('Welcome back, ')) {
    return text.replace(trimmed, `తిరిగి స్వాగతం, ${trimmed.slice('Welcome back, '.length)}`);
  }
  return text;
}

const textProps = new Set(['alt', 'description', 'hint', 'label', 'message', 'placeholder', 'submitLabel', 'subtitle', 'text', 'title', 'tooltip', 'aria-label']);

function localizeNode(node: ReactNode, translate: (text: string) => string): ReactNode {
  if (typeof node === 'string') {
    const trimmed = node.trim();
    if (!trimmed) return node;
    const localized = translate(trimmed);
    return localized === trimmed ? node : node.replace(trimmed, localized);
  }
  if (Array.isArray(node)) return node.map((child) => localizeNode(child, translate));
  if (!isValidElement(node)) return node;

  const props = node.props as Record<string, unknown>;
  const nextProps: Record<string, unknown> = { ...props };
  for (const [key, value] of Object.entries(props)) {
    if (key === 'children') {
      nextProps.children = localizeNode(value as ReactNode, translate);
    } else if (textProps.has(key) && typeof value === 'string') {
      nextProps[key] = localizeNode(value, translate);
    }
  }
  return cloneElement(node as ReactElement<Record<string, unknown>>, nextProps);
}

export function LocalizedContent({ children }: { children: ReactNode }) {
  const { language, t } = useLanguage();
  const content = useMemo(() => language === 'English' ? children : localizeNode(children, t), [children, language, t]);
  return content;
}

export function LanguageSelector({ className = '' }: { className?: string }) {
  const { language, setLanguage, t } = useLanguage();
  return (
    <label className={className}>
      <span className="sr-only">{t('Language')}</span>
      <select
        aria-label={t('Language')}
        value={language}
        onChange={(event) => setLanguage(event.currentTarget.value as AppLanguage)}
        className="rounded-lg border border-neutral-200 bg-white px-2 py-2 text-sm text-neutral-700"
      >
        <option value="English">English</option>
        <option value="తెలుగు">తెలుగు</option>
      </select>
    </label>
  );
}
