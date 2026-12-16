# AgriSmart

FarmWiseAI (also branded as AgriSmart AI in the application) is a farming decision-support web application. It combines farm profiles, weather data, transparent crop and resource rules, and optional crop-photo screening. It is a development-stage product: estimates are not measurements, model scores are not calibrated probabilities, and the app does not provide confirmed diagnoses or pesticide prescriptions.

This README describes the implementation currently in this repository. Where an unfinished or demonstration path exists, it is identified as such rather than presented as a production service.

## Contents

- [Technology at a glance](#technology-at-a-glance)
- [Repository layout](#repository-layout)
- [Application architecture and data flows](#application-architecture-and-data-flows)
- [Farm rules and recommendations](#farm-rules-and-recommendations)
- [Weather integration](#weather-integration)
- [Crop image and insect screening](#crop-image-and-insect-screening)
- [Supabase data, authentication, and security](#supabase-data-authentication-and-security)
- [Local development](#local-development)
- [Configuration](#configuration)
- [Database setup](#database-setup)
- [Tests and quality checks](#tests-and-quality-checks)
- [Deployment notes](#deployment-notes)
- [Known limitations and responsible use](#known-limitations-and-responsible-use)

## Technology at a glance

| Area | Technology | Use in this project |
| --- | --- | --- |
| Web framework | Next.js 16 App Router | Web application, layouts, pages, API route handlers, production build |
| UI | React 19, TypeScript 5.9 | Client-side AgriSmart experience, typed data models, accessible interactive controls |
| Styling | Tailwind CSS 4, PostCSS, project CSS | Responsive layout, reusable agricultural color palette, component styling |
| Browser UI libraries | Lucide React, Framer Motion, Recharts | Icons, interface animation, charts |
| Forms and validation | React Hook Form, Zod, `@hookform/resolvers` | Form state and schema-based validation in the web client; Zod also validates server inputs |
| Client data utilities | `clsx`, `tailwind-merge`, `class-variance-authority` | Conditional and composable utility classes |
| Cloud platform | Supabase Auth, PostgreSQL, Storage, Realtime | Optional sign-in, user-owned data, private crop-image bucket, live farm-state updates |
| Weather source | Open-Meteo Forecast and Geocoding APIs | Current conditions, seven-day forecast, location lookup; no API key is configured by default |
| Browser machine learning | ONNX Runtime Web (WebAssembly) | Runs image classifiers and the insect detector in the browser |
| Speech recognition | Python FastAPI and faster-whisper | Transcribes English, Hindi, and Telugu recordings through a server-side speech service |
| Model training | Python, PyTorch/Torchvision, scikit-learn, Ultralytics YOLO, ONNX | Image-model training, held-out evaluation, export, and parity checks |
| Package/workspace management | pnpm 10.12.1 via Corepack | JavaScript dependencies and the `apps/*` / `packages/*` workspace |
| Tests and linting | Vitest, pytest, ESLint, TypeScript | Web unit tests, Python pipeline tests, lint, and type checking |

The web package manifest is the source of truth for JavaScript dependencies; `pnpm-lock.yaml` pins the resolved dependency graph. ML training dependencies are listed separately in [`ml/requirements-gpu.txt`](./ml/requirements-gpu.txt). PyTorch/Torchvision installation is selected separately to match the developer's CPU or CUDA environment.

## Repository layout

```text
apps/
  web/
    public/
      models/                 Published ONNX models and model metadata
      images/                 Locally served application imagery
    src/
      app/                    Next.js App Router pages, layouts, and API routes
      agrismart/              Main client-side AgriSmart screens, rules, and state
      components/             Shared UI and workspace components
      lib/                    Supabase, weather, crop rules, and model inference
    package.json
backend/
  speech/                     faster-whisper API and focused tests
  repositories/               Documented future server-side persistence boundary
  services/                   Documented future business-logic/provider boundary
  validators/                 Documented future shared request-validation boundary
  tests/                      Documented location for backend service/API tests
packages/
  contracts/                  Documented shared API-contract boundary
supabase/
  migrations/                 Versioned PostgreSQL schema, RLS, grants, and Realtime
  seed.sql                    Demonstration crop-catalog rows
ml/
  data/                       Dataset acquisition and audit documentation/scripts
  tests/                      Python training/acquisition pipeline tests
  tools/                      Dataset/image audit utilities
  train.py                    Reusable MobileNetV3 classifier pipeline
  train_kaggle.py             Kaggle classifier and YOLO insect-detector pipeline
  train_rice.py               RiceLeafDiseaseBD classifier pipeline
  inference.py                Python ONNX inference helper
docs/                          Architecture, model readiness, and image attribution
```

`backend/speech/` contains the Python speech-recognition service. Other backend directories and `packages/contracts/` remain boundary documentation rather than a separately deployed general-purpose backend or published shared-contract package. The web API routes and business logic live in `apps/web/src`. The repository includes both an App Router workspace UI and the AgriSmart client-side application; their exact responsibilities and current integrations are described below.

## Application architecture and data flows

### Web application

- `apps/web/src/app/layout.tsx` provides the root document and loads the AgriSmart entry component.
- `apps/web/src/components/agrismart-entry.tsx` dynamically imports `agrismart/App` with server-side rendering disabled and maps URL paths to screen identifiers.
- `apps/web/src/agrismart/App.tsx` owns the interactive screen routing, auth-state checks, shell navigation, and farm-state hydration for the main client UI.
- `apps/web/src/agrismart/pages/` contains the dashboard, farm profile, crop planner, image analysis, pest screen, resource planner, map, advisor, alerts, analytics, and smart-plan screens.
- `apps/web/src/app/api/` contains server route handlers for weather, crop recommendations, and speech-to-text. App Router page/component code also exists under `src/app` and `src/components`.
- `apps/web/src/types.ts` and `src/agrismart/types.ts` define client-facing TypeScript data shapes. Supabase-generated/manual database typing lives in `src/lib/supabase/database.types.ts`.

The main AgriSmart screens are client-rendered. Image models run on the client; the production crop-recommendation and weather API paths authenticate on the server and use the signed-in Supabase session. Weather is also fetched directly from Open-Meteo by the AgriSmart browser screens. These are separate implementation paths, not a single shared weather service.

### Local state and cloud sync

`src/lib/farmState.ts` defines the persisted `FarmState` shape: farm profile, crop/soil/growth inputs, latest weather and image result, analysis history, activity history, and dismissed alerts.

1. The browser reads and writes this state in `localStorage` under `agrismart-live-state-v2`.
2. Same-tab consumers refresh from a custom `agrismart:farm-state` event; other tabs use the browser `storage` event.
3. If Supabase is configured and a user is signed in, writes are also queued to `farm_states`. A serialized promise queue keeps whole-state writes ordered.
4. Cloud state intentionally omits the latest image data URL and stores a compact history without image bytes.
5. On sign-in, the app loads the user's cloud state and hydrates local state. Supabase Realtime listens for changes to that user's `farm_states` row.
6. Cloud write and Realtime statuses are surfaced through `cloudSyncStatus.ts`; failed writes are logged and represented as errors rather than marked synced.

Analysis and activity entries are additionally recorded in `crop_analyses` and `activities`. If cloud configuration is absent, browser state still works locally; it is not durable across browser storage clearing or device changes.

### Auth and UI routes

The AgriSmart client routes include `/`, `/login`, `/signup`, `/dashboard`, `/farm-profile`, `/crop-recommendation`, `/crop-image-analysis`, `/pest-detection`, `/resource-optimization`, `/farm-map`, `/ai-advisor`, `/alerts`, `/analytics`, and `/smart-plan`. The entry component also maps aliases such as `/farms`, `/onboarding`, `/irrigation`, and `/fertilizer` to screens.

`src/proxy.ts` refreshes and checks Supabase Auth when configured, redirects signed-out users from protected URL prefixes to `/login`, and redirects signed-in users away from login/signup. When Supabase environment variables are missing, the proxy does not claim that authentication is active. The AgriSmart UI also checks the browser Supabase session and requests login for private screens.

### Server API routes

| Route | Request | Behavior |
| --- | --- | --- |
| `GET /api/weather?farmId=<uuid>` | Authenticated Supabase session and farm id | Checks farm ownership and coordinates; fetches and normalizes Open-Meteo data; saves a `weather_snapshots` record; on provider failure, returns the latest authorized snapshot marked stale when available. |
| `POST /api/recommendations` | JSON: `farmId`, optional `soilType`, `season`, `waterAvailability` | Authenticates, checks farm ownership, optionally fetches weather, validates the effective inputs, loads `crop_catalog.rule_data`, evaluates and stores ranked results plus the input/source snapshot. |
| `POST /api/speech-to-text` | Multipart audio recording and selected language | Validates the request, requires a signed-in Supabase user outside development, then forwards audio to the configured Python speech service. |

The routes return explicit HTTP errors for missing configuration, unauthenticated requests, invalid farm data, unavailable catalog data, and provider failures. The separate browser-side crop screen calls `recommendCrops()` directly; the server endpoint is used by the App Router recommendation component.

### Speech transcription

The browser records audio with `MediaRecorder` and sends it to the Next.js `/api/speech-to-text` route. That route forwards the recording to `backend/speech/app.py`, which uses faster-whisper's multilingual `small` model with CPU `int8` inference and voice-activity filtering. English, Hindi, and Telugu are supported. The first transcription downloads the model to the Python service's local cache; audio is not sent to Hugging Face. The service processes a temporary file and removes it after transcription.

In local development, the Python service runs on the same computer. In production, recordings are sent to the server configured by `SPEECH_RECOGNITION_URL`; deploy the Python service on a private network and configure `SPEECH_SERVICE_TOKEN` on both services. Do not expose the Python endpoint publicly without access controls.

## Farm rules and recommendations

There are two related but distinct crop-recommendation implementations:

1. **AgriSmart browser planner — `src/agrismart/lib/farmEngine.ts`:** deterministic profiles for Paddy, Maize, Tomato, Potato, Groundnut, Cotton, Chilli, and Soybean. `recommendCrops()` scores soil pH, temperature, annualized rainfall proxy, and soil type using fixed weights (30%, 25%, 20%, and 25%). Results are sorted by score and include a short explanation. The “confidence” label in this screen is a suitability heuristic, not a statistical confidence interval.
2. **Server planner — `src/lib/crop-engine.ts`:** reads crop-specific rules from `crop_catalog.rule_data`. It starts at 50 and applies bounded score adjustments for soil, season, water, temperature, and rainfall. Each result includes reasons, limitations, missing-data fields, and a source reference; final scores are clamped to 0–100. The stored engine version is `phase4-rules-v1`.

The browser farm engine also provides:

- `calculatePestRisk()`: a bounded heuristic based on humidity, temperature, recent precipitation, wind, crop, and growth stage. Its result represents scouting pressure, not a confirmed infestation.
- `calculateHealth()`: a coarse crop-health score based on crop-profile pH and temperature ranges, weather conditions, and (when applicable) image-screening result.
- `estimateYield()`: fixed per-crop yield baselines adjusted by simple stress multipliers and farm area; it is not a forecast trained on farm outcomes.
- `optimizeResources()`: water, fertilizer, and pest-control planning quantities adjusted for crop profile, crop stage, rainfall, soil pH, and risk. The pest-control quantity is not a product recommendation or safe application rate.
- `makeSmartPlan()`: turns those calculations into a short action list, with local guidance and scouting cautions.

The server recommendation path uses the farm's current temperature and sum of the next seven forecast precipitation values when available. Missing weather is represented as missing data and returned with a warning; the rules do not invent provider readings. Catalog references and rule provenance should be reviewed before using the scores for real planting decisions.

## Weather integration

`src/agrismart/lib/liveWeather.ts` is the browser path. It can:

- request geolocation via the browser Geolocation API, or resolve a typed village/city/district using Open-Meteo Geocoding;
- request current conditions and up to seven forecast days from Open-Meteo;
- validate coordinates and required current-weather fields;
- map WMO weather codes into display labels; and
- store the resulting response and fetch/observation timestamps in local farm state.

`src/lib/weather.ts` is the server path. It validates coordinates with Zod, queries the Open-Meteo Forecast API for current weather plus a seven-day forecast, validates the provider response shape, normalizes units and fields, uses Next.js revalidation for ten minutes, and times out requests after eight seconds. `WEATHER_API_BASE_URL` can override the default API base URL.

The server weather route saves successful snapshots and can fall back to the latest owner-authorized snapshot on provider failure. Browser-side weather requests instead report an error to the UI; they do not call that snapshot route. Open-Meteo responses are gridded forecast-provider data, not readings from farm sensors.

## Crop image and insect screening

`src/lib/plantDiseaseModel.ts` loads ONNX models and runs inference with `onnxruntime-web` using its WebAssembly execution provider. Model sessions and labels are cached in module-level promises; failed loads clear the cached promise so a later attempt can retry. The runtime is configured for one WASM thread and SIMD. Its WASM runtime binaries are loaded from the pinned ONNX Runtime Web CDN URL.

### Model routing and supported labels

| Selected crop | Condition classifier | Coverage and caution |
| --- | --- | --- |
| Paddy / Rice | RiceLeafDiseaseBD v3 MobileNetV3-Small | Healthy, blast, brown spot, leaf smut, rice tungro, sheath blight. Experimental; below the project's screening gates. |
| Cashew, Cassava, Maize, Tomato | Kaggle crop-condition MobileNetV3-Small | 22 dataset folders across those four crops; some labels describe pest conditions rather than diseases. |
| Potato, Bell pepper | PlantVillage MobileNetV3 model loaded from Hugging Face | 15 PlantVillage classes. Publisher-reported accuracy has not been independently reproduced for this app. |
| Other crops | No condition classifier | The app may still run the generic visible-insect detector, but it does not diagnose a crop disease. |

The shared Kaggle YOLOv8n detector screens for 12 visible insect classes (ants, bees, beetles, caterpillars, earthworms, earwigs, grasshoppers, moths, slugs, snails, wasps, and weevils). It is not crop-specific and does not detect every pest. A result with no boxes does not establish that a plant is pest-free.

### Browser inference steps

1. The image screen accepts a file up to 15 MB, or captures a photo using `getUserMedia()` with the environment-facing camera preference.
2. The image is read as a browser data URL. Crop-condition models receive a float32 RGB tensor shaped `[1, 3, 224, 224]`, normalized using ImageNet channel means `[0.485, 0.456, 0.406]` and standard deviations `[0.229, 0.224, 0.225]`.
3. The PlantVillage path resizes the shorter side to 256 px and center-crops to 224 px. Kaggle and rice paths resize directly to 224 × 224.
4. The selected classifier emits logits. The client applies softmax and ranks the top five labels. If the classifier's top crop differs from the crop selected by the user, the result is shown as requiring expert review rather than silently treating that class as a diagnosis.
5. The insect image is letterboxed to the detector metadata's 640 × 640 input size using a grey background and RGB values in `[0, 1]`. The `[1, detections, 6]` output is interpreted as `xyxy, score, class`; coordinates are mapped back through the letterbox geometry, invalid/low-score detections are excluded, then up to 20 detections are returned in descending score order.
6. The disease and insect pipelines run concurrently. Insect-detector failure is reported separately so a usable condition-classifier result can still be displayed. Crop-image history and farm state store summary results rather than the photo bytes.

The PlantVillage model has external model and label URLs; the first inference requires network access. The Kaggle and rice ONNX files are served from `apps/web/public/models/`. Runtime model artifacts and their label/metadata files must be kept in sync.

### Current recorded model evaluation

These are dataset held-out results, not estimates of real-world field accuracy:

- **Kaggle MobileNetV3-Small:** macro-F1 0.8848 on 3,625 test images across 22 labels (about 89.35% accuracy as recorded in `ml/README.md`).
- **RiceLeafDiseaseBD v3 MobileNetV3-Small:** 50.00% accuracy and 0.3596 macro-F1 on 1,964 date-held-out test images. The publish gates are macro-F1 ≥ 0.60 and recall ≥ 0.50 for every class; this candidate failed and was explicitly published as `experimental_low_quality`.
- **AgroPest-12 YOLOv8n:** test precision 76.51%, recall 66.38%, mAP@0.50 71.81%, mAP@0.50:0.95 41.43%.
- **PlantVillage model:** publisher-reported test accuracy 99.77%; the repository does not independently reproduce or verify this score.

Training details, data sources, split strategies, provenance/legal concerns, per-class results, and commands are documented in [`ml/README.md`](./ml/README.md), [`ml/data/dataset_registry.md`](./ml/data/dataset_registry.md), and [`docs/pest-model-readiness.md`](./docs/pest-model-readiness.md).

## Supabase data, authentication, and security

### Configuration and client boundaries

- `src/lib/supabase/config.ts` creates a typed browser client from the public Supabase URL and anon key only when both are present.
- `src/lib/supabase/server.ts` creates a cookie-aware server client for App Router requests and route handlers.
- `src/proxy.ts` refreshes/checks the signed-in session for protected paths.
- `src/lib/supabase/repository.ts` contains browser-side repository operations for profiles, farms, recommendations, logs, image reports, advisor history, and notifications.
- The service-role client helper in `config.ts` reads `SUPABASE_SERVICE_ROLE_KEY` and must remain server-only. Never prefix this secret with `NEXT_PUBLIC_` or expose it to browser code.

### Database and ownership

The versioned migrations create and secure:

- `profiles`, `farms`, and `farm_fields`;
- public-read crop catalog rows with JSON rule data;
- recommendation records, pest/image reports, irrigation and fertilizer logs, and weather snapshots;
- advisor conversations/messages and notifications; and
- the AgriSmart `farm_states`, `crop_analyses`, and `activities` tables.

User-owned rows are protected with PostgreSQL Row Level Security policies tied to `auth.uid()`, including parent-farm and parent-conversation ownership checks. The `crop-images` Storage bucket is private; its object path is scoped by the signed-in user's UUID. The farm-state migration adds `farm_states` to the Supabase Realtime publication. Later migrations add explicit grants for cloud state, advisor history, and profile access.

Use the SQL migration files as the source of truth. See [`supabase/migrations/README.md`](./supabase/migrations/README.md) for CLI operations and the warning about reconciling migration history after manually applying SQL in the dashboard.

Some data flows are intentionally distinct: the repository's `savePestReport()` uploads a private image and creates a pending report record, while the AgriSmart browser inference path currently saves analysis summaries and does not upload the analyzed image. Do not infer server-side model processing from the presence of the storage schema.

## Local development

### Requirements

- Node.js 20.9 or newer.
- Corepack and pnpm 10.12.1 (pinned in the root package manifest).
- Python 3.11–3.13 for the speech service, ML training, and Python tests.
- A Supabase project/local Supabase stack for cloud authentication and persistence; the UI can start without it.

### Install and start the web app

From the repository root in PowerShell:

```powershell
corepack enable
corepack prepare pnpm@10.12.1 --activate
corepack pnpm install
```

Create `apps/web/.env.local` for web configuration (see [Configuration](#configuration)), then start the development server:

```powershell
corepack pnpm dev
```

Open `http://localhost:3000`. To run other web commands:

```powershell
corepack pnpm build
corepack pnpm lint
corepack pnpm typecheck
corepack pnpm test
```

The root scripts forward these commands to the `@farmwise/web` workspace package.

### Run the Python speech service

In a second PowerShell terminal, create an isolated Python 3.12 environment and start the service:

```powershell
py -3.12 -m venv .venv-speech
.\.venv-speech\Scripts\python.exe -m pip install -r backend\speech\requirements.txt
.\.venv-speech\Scripts\python.exe -m uvicorn backend.speech.app:app --host 127.0.0.1 --port 8000
```

The web app uses `http://127.0.0.1:8000/transcribe` by default. The `small` model is loaded on the first transcription and may take longer while its weights are downloaded. Override `WHISPER_MODEL` with `base` if lower latency is more important than accuracy.

### Run the ML pipeline

Install PyTorch/Torchvision for the target CPU/CUDA environment using the official PyTorch installation selector, then install the remaining dependencies:

```powershell
python -m pip install -r ml/requirements-gpu.txt
$env:FARMWISE_DATA_DIR = 'S:\FarmWiseAI-vision-data'
```

Dataset archives and training runs should remain outside the repository. For acquisition, evaluation, and publishing commands, use [`ml/README.md`](./ml/README.md). In particular, publish only reviewed ONNX artifacts and metadata into `apps/web/public/models/`; the scripts refuse to overwrite existing files unless `--overwrite` is explicitly supplied.

## Configuration

Set variables in `apps/web/.env.local` (do not commit this file):

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<supabase-anon-key>

# Optional: server-side URL override for the Open-Meteo Forecast API.
# WEATHER_API_BASE_URL=https://api.open-meteo.com/v1

# Optional server-only Google Places API key for nearby agricultural stores.
# Enable Places API (New) and restrict this key to the server and Places API.
# GOOGLE_MAPS_API_KEY=<server-side-google-maps-api-key>

# Required for generated AI Advisor responses; keep this key server-only.
# GEMINI_API_KEY=<server-side-google-ai-api-key>
# GEMINI_MODEL=gemini-3.5-flash-lite

# Optional server-only Python speech-service settings.
# SPEECH_RECOGNITION_URL=http://127.0.0.1:8000/transcribe
# SPEECH_SERVICE_TOKEN=<same-private-token-configured-on-the-speech-service>

# Optional, server-only; only configure if a server-side operation needs elevated access.
# SUPABASE_SERVICE_ROLE_KEY=<service-role-key>
```

`NEXT_PUBLIC_` variables are embedded into browser-facing code and must contain only public project settings. Supabase RLS is still required; an anon key is not a substitute for authorization policies. The service-role key bypasses ordinary RLS and must never be exposed to the client.

Nearby store searches use Google Places API (New) when `GOOGLE_MAPS_API_KEY` is configured, then fall back to OpenStreetMap if Google returns no matches or is unavailable. Without the key, searches use OpenStreetMap only. Google place results are requested at search time and are not cached.

When Supabase values are omitted, cloud operations cannot run. Keep this state explicit: local demo behavior is not a successful cloud sign-in or cloud save. Open-Meteo's standard public endpoints require no API key. Browser weather and first-time model loading require network access.

## Database setup

Install/use the Supabase CLI, then link and apply migrations from the repository root:

```powershell
supabase login
supabase link --project-ref <project-ref>
supabase db push
```

To run Supabase locally, start the local stack and apply migrations according to the Supabase CLI workflow. `supabase db reset` is destructive: use it only for an isolated local/test database, never production. The repository's `supabase/config.toml` configures PostgreSQL major version 17, local API/DB/Studio ports, Realtime, Storage, Auth, and `supabase/seed.sql`.

After applying migrations, configure the Supabase Auth site URL and redirect allowlist for localhost, preview, and production URLs. Review signup confirmation and password-recovery redirect templates for the app's `/reset-password` route before enabling those flows.

## Tests and quality checks

Web checks:

```powershell
corepack pnpm --filter @farmwise/web test
corepack pnpm --filter @farmwise/web lint
corepack pnpm --filter @farmwise/web typecheck
corepack pnpm --filter @farmwise/web build
```

Vitest tests cover the weather normalizer, deterministic crop rules, farm-state/Realtime behavior, cloud-sync status, demonstration service helpers, and model-label/model-output helpers. Python tests live in `ml/tests/` and use pytest:

```powershell
python -m pytest ml/tests
```

Speech-service unit tests use the standard library:

```powershell
.\.venv-speech\Scripts\python.exe -m unittest backend.speech.tests.test_app
```

The ML smoke test verifies model construction, tensor shape, ONNX export, ONNX Runtime execution, and numerical parity using random inputs and `weights=None`. It is an engineering smoke test, not a dataset evaluation:

```powershell
python ml/train.py --config ml/config.example.json --smoke --run-dir ml/runs/smoke
```

## Deployment notes

- Deploy the Next.js web app with `apps/web` as the application root when the platform supports monorepo root-directory configuration.
- Deploy `backend/speech/` as a separate Python 3.11–3.13 service, set `SPEECH_RECOGNITION_URL` on the web app, and configure the same `SPEECH_SERVICE_TOKEN` on both services. Keep the speech service private to the web server.
- Set Supabase public environment values separately for development, preview, and production. Keep service-role credentials server-only.
- Apply all pending migrations before enabling cloud farms, history, advisor records, or Realtime updates.
- Add each deployed origin to Supabase Auth's site URL and redirect allowlist.
- Verify RLS policies and private bucket policies using separate test users; do not rely only on frontend route guards.
- Ensure model ONNX files, labels, metadata, model versions, and preprocessing settings are deployed as one compatible set.
- Review all model and dataset license requirements before distributing or commercially operating the application. Ultralytics YOLOv8 is AGPL-3.0; see the ML documentation for details.

## Known limitations and responsible use

- Crop suitability, yield, crop health, pest risk, water, fertilizer, and smart-plan values are deterministic heuristics or fixed-profile estimates; they are not calibrated forecasts, sensors, or agronomic prescriptions.
- The AI Advisor uses Google Gemini for contextual, conversational responses. Configure `GEMINI_API_KEY` server-side; the question and farm/image screening details are sent to Google, but the photo is not. It does not provide confirmed diagnoses or chemical dose recommendations.
- Image classifier softmax scores are uncalibrated. Crop mismatch is handled cautiously, but general unknown-image, poor-image, and non-plant rejection has not been validated.
- The rice model has poor held-out results and is explicitly experimental. It lacks bacterial leaf blight and was collected in a limited Bangladesh context. Other model results also need independent field validation.
- The insect detector covers only 12 visible insect labels. No detections do not mean no pest is present.
- The only image-linked pesticide active-ingredient candidate is *Bacillus thuringiensis* var. *kurstaki* for susceptible caterpillar larvae; broad detector labels are not confirmed species. Always verify the current India product label for both crop and pest before use. Other broad classes do not receive a guessed chemical recommendation.
- Open-Meteo weather is forecast-provider data, not in-field sensor data. Browser and server weather paths have different caching and stale-data behavior.
- Demo seed/catalog content and frontend sample states are not authoritative agronomic advice.
- Dataset licensing, image provenance, geographic generalization, calibration, supported-device latency, and upload/privacy handling require further review before production claims.

Use results as prompts for inspection and discussion with local agricultural experts. Do not use the app alone to decide whether to apply pesticides or other crop treatments.

## Further documentation

- [Architecture and implementation notes](./docs/architecture.md)
- [Image-model readiness and deployment gates](./docs/pest-model-readiness.md)
- [ML training and inference pipelines](./ml/README.md)
- [Dataset registry](./ml/data/dataset_registry.md)
- [Dataset coverage matrix](./ml/data/coverage_matrix.md)
- [Dataset acquisition instructions](./ml/data/acquisition.md)
- [Image credits](./docs/image-credits.md)
- [Supabase migration instructions](./supabase/migrations/README.md)
