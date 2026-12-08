import { useCallback, useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/PageHeader';
import { addActivity, type FarmState } from '@/lib/farmState';
import { useFarmState } from '@/lib/useFarmState';
import { saveAdvisorExchange } from '@/lib/cloudSync';
import { trackCloudWrite } from '@/lib/cloudSyncStatus';
import { calculatePestRisk, calculateHealth, optimizeResources, estimateYield, makeSmartPlan } from '@/lib/farmEngine';
import { Bot, Send, Sprout, Bug, Droplets, CloudRain, Loader2, RefreshCw } from 'lucide-react';
import type { CropAnalysisResult } from '@/types';
import { useLiveFarmWeather } from '@/lib/useLiveFarmWeather';
import { NearbyAgriStores } from '@/components/NearbyAgriStores';
import type { AccountType } from '@/types';
import { LocalizedContent, translateText, useLanguage } from '@/agrismart/i18n';

interface Props { accountType?: AccountType; cropAnalysis?: CropAnalysisResult | null; initialQuestion?: string; onInitialQuestionUsed?: () => void; }
type Message={role:'user'|'assistant';text:string;at:number;question?:string};

function normalizeQuestion(question:string) {
  return question.toLowerCase()
    .replace(/నీరు|నీటిపారుదల/g, ' water ')
    .replace(/వాతావరణం/g, ' weather ')
    .replace(/ఉష్ణోగ్రత/g, ' temperature ')
    .replace(/తేమ/g, ' humidity ')
    .replace(/వర్షం/g, ' rain ')
    .replace(/ప్రాంతం/g, ' location ')
    .replace(/పురుగుమందు|చీడపీడల మందు/g, ' pesticide ')
    .replace(/చీడపీడలు?/g, ' pest ')
    .replace(/స్ప్రే/g, ' spray ')
    .replace(/రసాయనం/g, ' chemical ')
    .replace(/ఎరువు/g, ' fertilizer ')
    .replace(/పంట/g, ' crop ')
    .replace(/మొక్కలు?|తోట/g, ' plant ')
    .replace(/వ్యాధి|రోగం/g, ' disease ')
    .replace(/ఫోటో|చిత్రం/g, ' image ')
    .replace(/ప్రణాళిక/g, ' plan ')
    .replace(/ఈరోజు|నేడు/g, ' today ')
    .replace(/దిగుబడి/g, ' yield ')
    .replace(/ఆఫిడ్స్/g, ' aphid ')
    .replace(/తెల్ల ఈగలు/g, ' whitefly ')
    .replace(/తొలిచే పురుగు/g, ' borer ')
    .replace(/కీటకం|పురుగు/g, ' insect ')
    .replace(/సేంద్రీయ/g, ' organic ')
    .replace(/సహజ/g, ' natural ');
}

function asksAboutPesticides(question:string) {
  return /\b(pesticide|insecticide|spray|chemical|fungicide|herbicide|medicine)\b|which product/i.test(normalizeQuestion(question));
}

function answerTelugu(question:string,farm:FarmState,analysis:CropAnalysisResult|null,accountType:AccountType) {
  const q=normalizeQuestion(question);
  const crop=translateText(farm.inputs.crop,'తెలుగు');
  const stage=translateText(farm.inputs.growthStage,'తెలుగు');
  const soil=translateText(farm.inputs.soilType,'తెలుగు');
  if(accountType==='gardener') {
    const plants=farm.gardenPlants.map(plant=>`${plant.name} (ప్రతి ${plant.wateringIntervalDays} రోజులకు నీటి రిమైండర్)`);
    const gardenContext=plants.length?plants.join(', '):'ఇంకా తోటలో మొక్కలు చేర్చలేదు';
    if(asksAboutPesticides(question)) return `${gardenContext} కోసం, ముందుగా ఏ మొక్కకు ఏ చీడపీడ లేదా వ్యాధి ఉందో గుర్తించండి. ఆకుల రెండు వైపులా పరిశీలించి, సమస్యను గుర్తించే వరకు స్ప్రే చేయవద్దు. చికిత్స అవసరమైతే ఆ మొక్క, నిర్ధారించిన సమస్యకు లేబుల్ చేసిన ఉత్పత్తినే వాడి, లేబుల్ మరియు స్థానిక సూచనలు పాటించండి. ఈ ప్రశ్న ఆధారంగా నిర్దిష్ట రసాయనం లేదా మోతాదును సురక్షితంగా సూచించలేను.`;
    if(q.includes('water')) return `మీ తోటకు భద్రపరచిన నీటి రిమైండర్‌లు: ${gardenContext}. ఇవి ప్రతి మొక్కను తనిఖీ చేయమనే సూచనలు మాత్రమే; నేల తేమ కొలతలు కావు. మొక్క రకం, కుండ పరిమాణం, వేడి మరియు కాలానికి అనుగుణంగా నేల, నీరు బయటకు వెళ్లే విధానాన్ని తనిఖీ చేయండి.`;
    if(/\b(pest|insect|aphid|whitefly|mite|borer|disease|fung|mildew|blight|yellow|wilting|leaf|symptom)\b/.test(q)) return `${gardenContext} కోసం మొక్కను పూర్తిగా, ఆకుల రెండు వైపులా పరిశీలించండి. సమస్య ఎప్పుడు మొదలైంది, ఎంత వేగంగా వ్యాపిస్తోంది, ఇటీవల నీరు పోయడం లేదా వాతావరణంలో మార్పులు ఉన్నాయా గమనించండి. చికిత్సకు ముందు స్పష్టమైన ఫోటో తీసి సమస్యను నిర్ధారించండి; గుర్తించే వరకు పురుగుమందు వాడవద్దు.`;
    return `${gardenContext} గురించి సాధారణ మొక్కల సంరక్షణ సూచనలు ఇవ్వగలను. మొక్క పేరు, మీరు గమనించిన లక్షణాలు, అవి ఎప్పుడు మొదలయ్యాయి, ఇటీవల చేసిన సంరక్షణ వివరాలు చెప్పండి. వచనం ఆధారంగా వ్యాధిని నిర్ధారించలేను లేదా పురుగుమందును సూచించలేను.`;
  }
  const weather=farm.profileConfigured?farm.weather:null;
  const pest=weather?calculatePestRisk(farm.inputs.crop,farm.inputs.growthStage,weather):null;
  const analysisMatchesCrop = analysis?.crop.toLowerCase() === farm.inputs.crop.toLowerCase();
  const analysisConditionAvailable = analysisMatchesCrop && analysis?.conditionModelAvailable !== false;
  const health=weather?calculateHealth(farm.inputs,weather,analysisConditionAvailable?analysis?.pestDisease:null,analysisConditionAvailable?analysis?.confidence??0:0):null;
  const resources=weather&&pest?optimizeResources(farm.inputs,weather,pest.score):null;
  const yieldEstimate=weather&&health!==null?estimateYield(farm.inputs,weather,health):null;
  if(q.includes('weather')||q.includes('temperature')||q.includes('humidity')||q.includes('rain')||q.includes('location')) {
    return weather
      ? `ప్రస్తుత వ్యవసాయ వాతావరణం${weather.resolvedLocation ? ` (${weather.resolvedLocation})` : ''}: ${weather.temperature.toFixed(1)}°C, తేమ ${weather.humidity}%, వర్షపాతం ${weather.precipitation.toFixed(1)} మి.మీ., గాలి వేగం ${weather.windSpeed.toFixed(1)} కి.మీ./గం. ఇది వాతావరణ సేవ నుంచి వచ్చిన సమాచారం; సెన్సార్ కొలత కాదు.`
      : 'ఈ వ్యవసాయానికి ప్రస్తుత వాతావరణ సమాచారం లేదు. GPSతో ప్రత్యక్ష సమాచారాన్ని నవీకరించండి లేదా వ్యవసాయ వివరాల్లో మీ ప్రాంతాన్ని నమోదు చేయండి.';
  }
  if(asksAboutPesticides(question)) return `${crop}లో ముందుగా చీడపీడ లేదా వ్యాధిని నిర్ధారించండి. అనేక మొక్కలను, ఆకుల అడుగు భాగాన్ని పరిశీలించండి. సాధ్యమైనప్పుడు దెబ్బతిన్న భాగాలను తొలగించడం, కలుపు మరియు పంట అవశేషాలను నిర్వహించడం, మేలు చేసే కీటకాలను కాపాడడం వంటి సమగ్ర చీడపీడల నిర్వహణ పద్ధతులతో ప్రారంభించండి. చికిత్స అవసరమైతే మీ ప్రాంతంలో ఆ పంట, నిర్ధారించిన సమస్యకు అనుమతించిన ఉత్పత్తినే వాడి లేబుల్‌లోని మోతాదు, వేచి ఉండే సమయం, రక్షణ సూచనలు పాటించండి. లేబుల్ అనుమతించకపోతే ఉత్పత్తులను కలపవద్దు. ఈ ప్రశ్న ఆధారంగా నిర్దిష్ట రసాయనం లేదా మోతాదును సూచించలేను.`;
  if(q.includes('organic')||q.includes('natural')) return `${crop} కోసం పొలాన్ని క్రమం తప్పకుండా పరిశీలించడం, పంట అవశేషాలను నిర్వహించడం, సమతుల్య ఎరువు, సాధ్యమైనప్పుడు పంట మార్పిడి, మేలు చేసే కీటకాల సంరక్షణతో ప్రారంభించండి. వేప లేదా జీవ ఉత్పత్తులు కొన్ని చీడపీడలకు ఉపయోగపడవచ్చు; ప్రభావం పంట, సమస్యపై ఆధారపడి ఉంటుంది. ముందుగా సమస్యను నిర్ధారించి, ఉత్పత్తి లేబుల్ పాటించండి. “సేంద్రీయ” అంటే హానిలేనిదని కాదు.`;
  if(q.includes('fertiliz')||q.includes('urea')||q.includes('nutrient')) return `${crop}కు ఎరువు అవసరం పంట దశ, నేల పరీక్ష, లక్ష్య దిగుబడి, స్థానిక సూచనలపై ఆధారపడి ఉంటుంది. తాజా నేల పరీక్ష మరియు మీ జిల్లాకు వర్తించే వ్యవసాయ శాఖ/KVK సూచనలను ఉపయోగించండి. ఆకుల రంగు ఆధారంగా మాత్రమే యూరియా లేదా సూక్ష్మపోషకాలు వేయవద్దు.`;
  if(q.includes('water')) return weather&&resources
    ? `${crop} పంట ${stage}లో ఉన్నప్పుడు, నియమాల ఆధారిత అంచనా ${farm.inputs.areaHectares} హెక్టార్లకు రోజుకు సుమారు ${resources.totalWaterLDay.toLocaleString()} లీటర్లు. ప్రస్తుత వర్షపాతం ${weather.precipitation.toFixed(1)} మి.మీ. ఇది నేల తేమ కొలత కాదు; నీరు పెట్టే ముందు పొలం తేమ, స్థానిక నీటిపారుదల సూచనలు తనిఖీ చేయండి.`
    : 'వాతావరణ సమాచారం లోడ్ కాలేదు కాబట్టి ప్రస్తుత నీటి అంచనా లెక్కించలేను. ముందుగా వ్యవసాయ ప్రాంతాన్ని నమోదు చేసి వాతావరణాన్ని నవీకరించండి.';
  if(q.includes('aphid')||q.includes('whitefly')||q.includes('borer')||q.includes('mite')) return `${crop}లో చీడపీడలను తనిఖీ చేయడానికి పొలంలోని వేర్వేరు చోట్ల కనీసం 10 మొక్కలను, కొత్త ఆకుల అడుగు భాగంతో సహా పరిశీలించండి. లక్షణాలు ఇతర కారణాలతో గందరగోళం కావచ్చు; దగ్గరగా ఫోటోలు తీసి స్థానిక KVK/వ్యవసాయ అధికారితో నిర్ధారించండి. చీడపీడ, పంటను నిర్ధారించే వరకు స్ప్రే చేయవద్దు; పరాగసంపర్క కీటకాలు, మేలు చేసే కీటకాలను కాపాడండి.`;
  if(q.includes('pest')||q.includes('insect')) return pest
    ? `ప్రస్తుత నియమాల ఆధారిత చీడపీడ ప్రమాదం ${translateText(pest.level,'తెలుగు')} స్థాయిలో ఉంది (${pest.score}/100). పరిశీలిస్తున్న చీడపీడ: ${translateText(pest.pest,'తెలుగు')}. ప్రధాన అంశాలు: ${pest.factors.map(factor=>translateText(factor,'తెలుగు')).join(', ') || 'సాధారణ పంట ప్రమాదం'}. ఇది ప్రమాద సూచన మాత్రమే; చీడపీడ ఉందని నిర్ధారణ కాదు. చికిత్సకు ముందు పొలంలోని పలు చోట్ల, ఆకుల రెండు వైపులా పరిశీలించండి.`
    : 'వాతావరణ సమాచారం లోడ్ కాలేదు కాబట్టి ప్రస్తుత చీడపీడ ప్రమాద అంచనా అందుబాటులో లేదు. ప్రాంతాన్ని నమోదు చేసి వాతావరణాన్ని నవీకరించండి.';
  if(q.includes('disease')||q.includes('image')) {
    if(!analysis) return 'ఇంకా పంట చిత్రాన్ని విశ్లేషించలేదు. పంట చిత్ర విశ్లేషణను తెరిచి, స్పష్టమైన ఆకు ఫోటోను అప్‌లోడ్ చేసి నమూనాను నడపండి.';
    if(analysis.conditionModelAvailable===false) return `తాజా ${translateText(analysis.crop,'తెలుగు')} చిత్రానికి సరిపడే వ్యాధి నమూనా అందుబాటులో లేకపోవడంతో పంట పరిస్థితి విశ్లేషణ జరగలేదు. ఇది వ్యాధి నిర్ధారణ కాదు; స్థానిక వ్యవసాయ విస్తరణ అధికారితో లక్షణాలను నిర్ధారించండి.`;
    return `తాజా ${translateText(analysis.crop,'తెలుగు')} చిత్ర పరిశీలనలో “${analysis.pestDisease}” వచ్చింది; నమూనా స్కోరు ${analysis.confidence}%. ఇది ధృవీకరించిన పొలం నిర్ధారణ కాదు. చికిత్సకు ముందు స్థానికంగా నిర్ధారించండి.`;
  }
  if(q.includes('plan')||q.includes('today')) return weather
    ? `${crop} పంట ${stage}లో ప్రస్తుత వాతావరణం ఆధారంగా ఈరోజు నియమాల ప్రకారం ప్రణాళిక సిద్ధం చేయవచ్చు. ఇవి ప్రణాళిక అంచనాలు మాత్రమే; పొలంలో కొలిచిన అవసరాలు కావు.`
    : 'ప్రత్యక్ష వాతావరణం అందుబాటులోకి వచ్చి, ఎంచుకున్న పంటకు ప్రణాళిక ప్రొఫైల్ ఉన్న తర్వాత ప్రస్తుత ప్రణాళికను రూపొందించగలను.';
  if(q.includes('yield')||q.includes('production')) return yieldEstimate!==null
    ? `ప్రస్తుత నియమాల ఆధారిత దిగుబడి అంచనా ${farm.inputs.areaHectares} హెక్టార్లకు సుమారు ${yieldEstimate} టన్నులు. ఇది స్థిర పంట ప్రొఫైళ్ల ఆధారంగా చేసిన ప్రణాళిక అంచనా మాత్రమే; హామీ కాదు.`
    : 'వాతావరణ సమాచారం లోడ్ కాలేదు కాబట్టి దిగుబడి అంచనా అందుబాటులో లేదు.';
  if(q.includes('crop')||q.includes('plant')) return `మీ ప్రస్తుత పంట ${crop}. మీ నేల రకం (${soil}), pH (${farm.inputs.soilPh}), ప్రస్తుత వాతావరణం ఆధారంగా ప్రత్యామ్నాయ పంటలను పంట సిఫార్సు పేజీలో క్రమబద్ధీకరించవచ్చు.`;
  return `ప్రస్తుత వ్యవసాయ వివరాలు: ${crop}, ${stage} దశ, ${soil} నేల, pH ${farm.inputs.soilPh}.${weather&&health!==null&&pest?` వాతావరణం ${weather.temperature.toFixed(1)}°C, తేమ ${weather.humidity}%; పంట ఆరోగ్య అంచనా ${health}%, చీడపీడ ప్రమాద అంచనా ${pest.score}/100.`:' వాతావరణ సమాచారం ఇంకా లోడ్ కాలేదు.'} నీరు, చీడపీడలు, వ్యాధి పరిశీలన, పంట ఎంపిక లేదా దిగుబడి గురించి అడగండి.`;
}

function answer(question:string,farm:FarmState,analysis:CropAnalysisResult|null,accountType:AccountType,language:'English'|'తెలుగు') {
  if(language==='తెలుగు') return answerTelugu(question,farm,analysis,accountType);
  question=normalizeQuestion(question);
  if(accountType==='gardener') {
    const plants=farm.gardenPlants.map(plant=>`${plant.name} (watering reminder every ${plant.wateringIntervalDays} days)`);
    const gardenContext=plants.length?plants.join(', '):'no plants have been added to your garden yet';
    const q=question.toLowerCase();
    if(asksAboutPesticides(question)) return `For ${gardenContext}, first confirm which plant and pest or disease is involved. Inspect several leaves, including their undersides, and avoid spraying until the problem is identified. If treatment is needed, use only a product labelled for that plant and confirmed target, and follow its label and local guidance exactly. I cannot safely recommend a specific chemical or dose from this question alone.`;
    if(q.includes('water')||q.includes('irrigat')) return `Your saved garden watering reminders are: ${gardenContext}. These are prompts to check each plant, not soil-moisture measurements. Check the growing medium and drainage, and adjust for the plant species, pot size, heat, and season; avoid leaving roots waterlogged.`;
    if(/\b(pest|insect|aphid|whitefly|mite|borer|disease|fung|mildew|blight|yellow|wilting|leaf|symptom)\b/.test(q)) return `For ${gardenContext}, inspect the whole plant and both sides of several leaves. Note when the change began, how quickly it is spreading, and recent watering or weather changes. Similar symptoms can have different causes, so take a clear photo and confirm before treating; avoid pesticide use until the issue is identified.`;
    return `I can offer general plant-care guidance for ${gardenContext}. Tell me the plant name, what you observe, when it started, and recent watering or care changes. I cannot confirm a diagnosis or prescribe pesticide from text alone.`;
  }
  const weather=farm.profileConfigured?farm.weather:null;
  const pest=weather?calculatePestRisk(farm.inputs.crop,farm.inputs.growthStage,weather):null;
  const analysisMatchesCrop = analysis?.crop.toLowerCase() === farm.inputs.crop.toLowerCase();
  const analysisConditionAvailable = analysisMatchesCrop && analysis?.conditionModelAvailable !== false;
  const health=weather?calculateHealth(farm.inputs,weather,analysisConditionAvailable?analysis?.pestDisease:null,analysisConditionAvailable?analysis?.confidence??0:0):null;
  const res=weather&&pest?optimizeResources(farm.inputs,weather,pest.score):null;
  const yieldEstimate=weather&&health!==null?estimateYield(farm.inputs,weather,health):null;
  const q=question.toLowerCase();
  if(q.includes('weather')||q.includes('temperature')||q.includes('humidity')||q.includes('rain')||q.includes('location')) {
    return weather
      ? `Current farm weather${weather.resolvedLocation ? ` near ${weather.resolvedLocation}` : ''}: ${weather.temperature.toFixed(1)}°C, ${weather.humidity}% humidity, ${weather.precipitation.toFixed(1)} mm current precipitation, ${weather.windSpeed.toFixed(1)} km/h wind, ${weather.condition}. Provider observation: ${new Date(weather.observationTime).toLocaleString()}. This is gridded forecast-provider data, not a sensor reading.`
      : 'No current weather is saved for this farm. Use Refresh live context and allow GPS, or save your village/district in Farm Details first.';
  }
  if(q.includes('pesticide')||q.includes('insecticide')||q.includes('spray')||q.includes('chemical')||q.includes('fungicide')||q.includes('herbicide')||q.includes('medicine')||q.includes('which product')) {
    const crop = String(farm.inputs.crop || 'your crop');
    const pestName = q.includes('aphid') ? 'aphids' : q.includes('whitefly') ? 'whiteflies' : q.includes('borer') ? 'borers' : q.includes('mite') ? 'mites' : q.includes('fung')||q.includes('mildew')||q.includes('blight') ? 'a possible fungal disease' : q.includes('weed')||q.includes('herbicide') ? 'weeds' : 'the pest or disease you have observed';
    return `Pesticide guidance for ${crop}: first confirm the pest/disease (${pestName}) by checking several plants and the underside of leaves. Use integrated pest management first: remove badly affected plant parts where appropriate, manage weeds and crop residues, avoid excess nitrogen, and protect beneficial insects. If treatment is needed, choose only a product registered for ${crop} and the confirmed target in your area; follow the product label exactly for dose, water volume, waiting period before harvest, re-entry interval and protective equipment. Never mix products unless the label permits it, and do not spray in strong wind or near water. I cannot safely prescribe a chemical or dose from this question alone. Tell me the crop, visible symptoms/pest, crop stage and location—or upload a clear photo—and I can help narrow down what to verify with your local agriculture officer/KVK.`;
  }
  if(q.includes('organic')||q.includes('natural')) return `For ${farm.inputs.crop}, start with integrated pest management: regular scouting, field sanitation, balanced fertilizer, crop rotation where feasible, and conserving beneficial insects. Neem-based or biological products may be options for some pests, but effectiveness and registration vary by crop and target. Confirm the pest first and follow the product label; “organic” does not automatically mean harmless.`;
  if(q.includes('fertiliz')||q.includes('urea')||q.includes('nutrient')) return `Fertilizer needs for ${farm.inputs.crop} depend on crop stage, soil test, yield goal and local recommendations. Use a recent soil-test result and the agriculture department/KVK schedule for your district; avoid adding urea or micronutrients based only on leaf colour. If you share the soil-test N-P-K values and crop stage, I can help interpret them.`;
  if(q.includes('water')||q.includes('irrigat')) return weather&&res?`For ${farm.inputs.crop} at the ${farm.inputs.growthStage} stage, the rule-based planning estimate is about ${res.totalWaterLDay.toLocaleString()} L/day for ${farm.inputs.areaHectares} ha. Current rainfall is ${weather.precipitation.toFixed(1)} mm. This is not a soil-moisture measurement; check field moisture and crop-specific local irrigation guidance before watering.`:'Weather is not loaded, so I cannot calculate a current water estimate. Add your farm location and refresh weather first.';
  if(q.includes('aphid')||q.includes('whitefly')||q.includes('borer')||q.includes('mite')) return `To check for the pest you mentioned in ${farm.inputs.crop}, inspect at least 10 plants from different parts of the field, including the underside of young leaves. Aphids are usually small soft-bodied insects clustered on new growth and may leave sticky honeydew; whiteflies fly up when foliage is disturbed; borers may leave holes, frass or dead-heart symptoms depending on crop. These signs can be confused with other causes, so take close photos and ask a local KVK/agriculture officer to confirm. Avoid spraying until the pest and crop are confirmed; protect pollinators and beneficial insects.`;
  if(q.includes('pest')||q.includes('insect')) return pest?`Current rule-based pest pressure is ${pest.level} at ${pest.score}/100. The model is watching for ${pest.pest}. Main factors: ${pest.factors.join(', ') || 'baseline crop pressure'}. This is a risk signal, not confirmation of infestation. Scout several locations in the field and check both sides of leaves before selecting any treatment.`:'Weather is not loaded, so a current pest-risk estimate is unavailable. Add your farm location and refresh weather first.';
  if(q.includes('disease')||q.includes('photo')||q.includes('image')) {
    if(!analysis) return 'No crop image has been analyzed yet. Open Crop Image Analysis, capture/upload a clear leaf photo, and run the model.';
    if(analysis.conditionModelAvailable===false) {
      const detections=analysis.pestDetectionError?` Visible-insect screening was unavailable: ${analysis.pestDetectionError}.`:analysis.pestDetections?.length?` The visible-insect detector found ${analysis.pestDetections.map(item=>`${item.label} (${Math.round(item.confidence*100)}% model score)`).join(', ')}.`:' No insect from the detector’s 12 classes was identified; this does not prove insects are absent.';
      return `The latest ${analysis.crop} image did not receive crop-condition analysis because no matching disease model is available.${detections} This is not a disease diagnosis; confirm symptoms with a local agriculture extension officer.`;
    }
    return `The latest image screening for ${analysis.crop} returned “${analysis.pestDisease}” with a ${analysis.confidence}% model score. ${analysisMatchesCrop?'This matches the currently selected crop.':'This image result is for a different crop than the farm profile, so it was not used in farm-health estimates.'} It is not a validated field diagnosis; confirm locally before treatment.`;
  }
  if(q.includes('plan')||q.includes('today')) {
    const plan = weather ? makeSmartPlan(farm.inputs, weather, health ?? 90) : null;
    return plan && weather
      ? `Today's rule-based plan for ${farm.inputs.crop} at ${farm.inputs.growthStage}, based on weather observed ${new Date(weather.observationTime).toLocaleString()}: ${plan.actions.join(' ')} These are planning estimates, not measured field requirements.`
      : 'I cannot prepare a current plan until live weather is loaded and the selected crop has a supported planning profile.';
  }
  if(q.includes('yield')||q.includes('production')) return yieldEstimate!==null?`The current rule-based yield estimate is about ${yieldEstimate} tonnes for ${farm.inputs.areaHectares} ha. It is a planning estimate from fixed crop profiles, not a guaranteed yield forecast.`:'Weather is not loaded, so a yield estimate is unavailable.';
  if(q.includes('crop')||q.includes('plant')) return `Your current crop is ${farm.inputs.crop}. The Crop Recommendation page can rank alternative crops from your soil type (${farm.inputs.soilType}), pH (${farm.inputs.soilPh}) and live weather.`;
  return `Current farm context: ${farm.inputs.crop}, ${farm.inputs.growthStage} stage, ${farm.inputs.soilType} soil, pH ${farm.inputs.soilPh}.${weather&&health!==null&&pest?` Weather is ${weather.temperature.toFixed(1)}°C and ${weather.humidity}% humidity; crop-health heuristic ${health}%, pest-risk heuristic ${pest.score}/100.`:' Weather has not been loaded.'} Ask about water, pests, disease screening, crop choice or yield.`;
}

export function AIAdvisorPage({accountType='farmer',cropAnalysis=null,initialQuestion='',onInitialQuestionUsed}:Props){
 const farm=useFarmState(); const {language}=useLanguage(); const {refresh,refreshing, error:weatherError}=useLiveFarmWeather(); const analysis=cropAnalysis??farm.analysis; const [messages,setMessages]=useState<Message[]>([]); const [input,setInput]=useState(''); const [showNearbyStores,setShowNearbyStores]=useState(false); const ref=useRef<HTMLDivElement>(null);
 const isGardener=accountType==='gardener';
 useEffect(()=>{ref.current?.scrollTo({top:ref.current.scrollHeight,behavior:'smooth'})},[messages]);
 const send=useCallback((text=input.trim())=>{if(!text)return; setInput('');setShowNearbyStores(asksAboutPesticides(text));const result=answer(text,farm,analysis,accountType,language);setMessages(m=>[...m,{role:'user',text,at:Date.now()},{role:'assistant',text:result,at:Date.now(),question:text}]);addActivity({type:'plan',title:'Advisor question answered',detail:text});trackCloudWrite(saveAdvisorExchange(text,result),'Advisor history cloud save');},[input,farm,analysis,accountType,language]);
 const sentInitialQuestion=useRef('');
 useEffect(()=>{if(!initialQuestion||sentInitialQuestion.current===initialQuestion)return;sentInitialQuestion.current=initialQuestion;send(initialQuestion);onInitialQuestionUsed?.();},[initialQuestion,onInitialQuestionUsed,send]);
 const quick=isGardener?['How should I water my plants?','How can I check for pests?','What should I do about yellow leaves?','When should I use a pesticide?']:['How much water should I use?','What pesticide safety steps should I follow?','How can I identify aphids?','What fertilizer should I use?','What is my pest risk?','Analyze my disease result'];
 const emptyMessage=isGardener?'Ask about your saved plants, watering reminders, symptoms, or pest safety. Answers use general plant-care guidance and do not diagnose or prescribe chemicals.':language==='తెలుగు'?`మీ ప్రస్తుత ${farm.inputs.crop} పంట, వాతావరణం, నీటి అంచనా, చీడపీడ ప్రమాద కారకాలు, చిత్ర పరిశీలన లేదా నేటి ప్రణాళిక గురించి అడగండి. సమాధానాలు మీ ప్రస్తుత వ్యవసాయ వివరాలు, భద్రపరచిన వాతావరణ సమాచారం ఆధారంగా ఉంటాయి.`:`Ask about your current ${farm.inputs.crop} crop, weather, water estimate, pest-risk factors, image screening, or today's plan. Answers are computed from the current farm profile and saved live-weather observation.`;
 const weather=farm.profileConfigured?farm.weather:null; const pest=weather?calculatePestRisk(farm.inputs.crop,farm.inputs.growthStage,weather):null; const resources=weather&&pest?optimizeResources(farm.inputs,weather,pest.score):null; const hasProfileCoordinates=typeof farm.profile.latitude==='number'&&Number.isFinite(farm.profile.latitude)&&typeof farm.profile.longitude==='number'&&Number.isFinite(farm.profile.longitude); const hasLocation=Boolean(hasProfileCoordinates||farm.profile.locationName.trim()); const storeLatitude=hasProfileCoordinates?farm.profile.latitude:farm.weather?.latitude; const storeLongitude=hasProfileCoordinates?farm.profile.longitude:farm.weather?.longitude; const storeLocationLabel=farm.profile.locationName||farm.weather?.resolvedLocation; const summary=isGardener?[[Sprout,`${farm.gardenPlants.length} tracked`,'Garden plants'],[Droplets,`${farm.gardenPlants.filter(plant=>plant.lastWateredAt).length} logged`,'Watering histories'],[Bug,`${farm.gardenPlants.filter(plant=>plant.lastPestTreatmentAt).length} logged`,'Treatment histories'],[CloudRain,'Not connected','Live garden weather']]:[[Sprout,farm.inputs.crop,'Crop'],[CloudRain,weather?`${weather.temperature.toFixed(1)}°C`:'Unavailable','Weather'],[Bug,pest?`${pest.score}/100`:'Unavailable','Pest-risk heuristic'],[Droplets,resources?`${resources.totalWaterLDay.toLocaleString()} L`:'Unavailable','Water estimate']]; return <LocalizedContent><div className="space-y-6"><PageHeader title={isGardener?'Garden Advisor':'Live Farm Advisor'} subtitle={isGardener?'General plant-care guidance based on your saved garden list':'Answers use your saved crop, field stage, latest image screening, and refreshed weather'} icon={<Bot size={22}/>} action={isGardener?undefined:<button onClick={()=>void refresh(!hasLocation)} disabled={refreshing} className="btn-secondary flex items-center gap-2">{refreshing?<Loader2 size={16} className="animate-spin"/>:<RefreshCw size={16}/>} {hasLocation?'Refresh live context':'Use GPS for live context'}</button>}/>
 {!isGardener&&weatherError&&<p role="alert" className="rounded-xl border border-warning-100 bg-warning-50 p-3 text-sm text-warning-700">{weatherError}</p>}
 <div className="grid lg:grid-cols-4 gap-4">{summary.map(([Icon,value,label])=>{const I=Icon as typeof Bot;return <div key={label as string} className="card p-4"><I size={18} className="text-primary-600"/><p className="text-xs text-neutral-400 mt-2">{label as string}</p><p className="font-bold mt-1">{value as string}</p></div>})}</div>
 <div className="card overflow-hidden"><div ref={ref} className="h-[430px] overflow-y-auto p-5 space-y-4">{messages.length===0&&<div className="rounded-xl bg-neutral-50 p-4 text-sm text-neutral-600">{emptyMessage}</div>}{messages.map((m,i)=><div key={i} className={`flex ${m.role==='user'?'justify-end':''}`}><div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${m.role==='user'?'bg-primary-600 text-white':'bg-neutral-100 text-neutral-700'}`}>{m.role==='assistant'&&m.question?answer(m.question,farm,analysis,accountType,language):m.text}</div></div>)}</div><div className="border-t border-neutral-200 p-4"><div className="mb-3 flex flex-wrap gap-2">{quick.map(q=><button key={q} onClick={()=>send(q)} className="rounded-full border border-neutral-200 px-3 py-1.5 text-xs hover:bg-neutral-50">{q}</button>)}</div><div className="flex gap-2"><input value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')send()}} className="input-field flex-1" placeholder={isGardener?'Ask about your garden…':'Ask about your farm…'} aria-label={isGardener?'Ask the garden advisor':'Ask the live farm advisor'}/><button onClick={()=>send()} disabled={!input.trim()} className="btn-primary px-4" aria-label="Send question"><Send size={18}/></button></div></div></div>
 {showNearbyStores&&<NearbyAgriStores latitude={storeLatitude} longitude={storeLongitude} locationLabel={storeLocationLabel}/>}
 <p className="text-xs text-neutral-400">{isGardener?'This provides general deterministic plant-care guidance from your garden list, not a confirmed diagnosis or pesticide prescription.': 'This is a live, deterministic farm-rules advisor, not a generative LLM. It refreshes weather from Open-Meteo and recalculates answers from your saved crop and field data. It cannot identify an exact pest from text or prescribe a chemical; confirm treatment with your local KVK/agriculture officer and product label.'}</p></div></LocalizedContent>;
}
