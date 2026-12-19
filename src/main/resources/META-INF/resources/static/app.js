/* Dark Factory Control Room — Spec-Driven Animated Loop
 * Live cluster telemetry with clear stage indicator, pulsing active node,
 * on-demand Human Pause Gate modal (only shown when human action is required),
 * and automatic Demo Mode when no Kubernetes cluster is connected. */

(function () {
    const svg = document.getElementById('graphSvg');
    const stageEl = document.getElementById('graphStage');
    const canvas = document.getElementById('graphParticles');
    const ctx = canvas.getContext('2d');
    const popover = document.getElementById('nodePopover');
    const popTitle = document.getElementById('popTitle');
    const popBody = document.getElementById('popBody');
    const simBtn = document.getElementById('simulateBtn');
    const ppBtn = document.getElementById('playPauseBtn');
    const stageBar = document.getElementById('simStagebar');
    const modePill = document.getElementById('modePill');
    const pauseModal = document.getElementById('pauseModal');
    const reviewAlertBtn = document.getElementById('reviewAlertBtn');

    const PHASE_ORDER = ['steady', 'canary', 'analyze', 'repair', 'ci'];

    const SIM_STAGES = [
        {
            id: 'healthy',
            label: '1. Steady',
            narrative: 'v1.stable serving 100% traffic — signup conversion steady at 42.4% (SLO >= 30%).',
            state: {
                version: 'v1.0.0', rolloutPhase: 'Healthy', canaryWeight: 0, stableWeight: 100,
                stablePods: 10, canaryPods: 0, httpOkStable: 99.1, httpOkCanary: 99.2,
                convStable: 42.4, convCanary: 42.4, attemptsStable: 1420, completedStable: 602,
                activeNode: 'stable', stagePhase: 'steady',
                nowKicker: 'STAGE 1 · PRODUCTION STEADY',
                nowHeadline: 'v1.stable serving 100% traffic — HTTP 99.1% & signup conversion 42.4%',
                statusKind: 'ok',
                grader: { sufficient: 0.98, contradicted: 0.02, failureMode: 'healthy', supported: 0.98, action: 'promote' },
                decision: { verdict: 'HEALTHY', headline: 'Production steady on v1.stable', detail: 'All HTTP and Prometheus business SLOs green.' },
                sandbox: { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false, pauseReason: ''
            }
        },
        {
            id: 'canary-10',
            label: '2. 10% Canary',
            narrative: 'v5.silent-signup enters at 10%. Decision model sees thin sample (P=0.03) -> gather_more_evidence.',
            state: {
                version: 'v5.0.0', rolloutPhase: 'Progressing', canaryWeight: 10, stableWeight: 90,
                stablePods: 10, canaryPods: 1, httpOkStable: 99.0, httpOkCanary: 99.4,
                convStable: 41.8, convCanary: 14.2, attemptsStable: 1890, completedStable: 790,
                activeNode: 'grader', stagePhase: 'canary',
                nowKicker: 'STAGE 2 · 10% CANARY CHECK',
                nowHeadline: 'Sample too thin (P=0.03) — gathering more evidence at 60% without premature repair',
                statusKind: 'busy',
                grader: { sufficient: 0.03, contradicted: 0.50, failureMode: 'business_regression', supported: 0.15, action: 'gather_more_evidence' },
                decision: { verdict: 'GATHER MORE EVIDENCE', headline: 'Early canary sample below confidence floor', detail: 'HTTP 200 clean, logs spotless. Expanding to 60% before acting.' },
                sandbox: { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false, pauseReason: ''
            }
        },
        {
            id: 'canary-60-breach',
            label: '3. 60% Breach',
            narrative: 'At 60% weight, canary conversion drops to 13.4% vs 41.2% (z=-12.58) despite HTTP 200 -> Rollback + Repair.',
            state: {
                version: 'v5.0.0', rolloutPhase: 'Degraded', canaryWeight: 60, stableWeight: 40,
                stablePods: 10, canaryPods: 6, httpOkStable: 99.0, httpOkCanary: 99.1,
                convStable: 41.2, convCanary: 13.4, attemptsStable: 2410, completedStable: 993,
                activeNode: 'router', stagePhase: 'analyze',
                nowKicker: 'STAGE 3 · SILENT REGRESSION CAUGHT -> ROLLBACK',
                nowHeadline: 'Canary conversion dropped to 13.4% (< 30% SLO) despite HTTP 200 — routing A2A repair',
                statusKind: 'alert',
                grader: { sufficient: 0.97, contradicted: 0.42, failureMode: 'business_regression', supported: 0.78, action: 'repair' },
                decision: { verdict: 'ROLLBACK + REPAIR', headline: 'Silent signup regression caught in Prometheus', detail: 'Canary 13.4% vs Stable 41.2% (SLO >= 30%, z=-12.58). HTTP 200 & logs clean.' },
                sandbox: { active: true, step: 1, attempt: 1, budget: 3, file: 'SignupService.java', tests: 'Cloning repository...', prUrl: null, prLabel: null },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false, pauseReason: ''
            }
        },
        {
            id: 'sandbox-repair',
            label: '4. Sandbox Fix',
            narrative: 'Traffic reverted to 100% Stable. Agent Sandbox patches STRICT_ALPHA_EMAIL in SignupService.java & passes 22/22 tests.',
            state: {
                version: 'v1.0.0', rolloutPhase: 'Degraded', canaryWeight: 0, stableWeight: 100,
                stablePods: 10, canaryPods: 0, httpOkStable: 99.1, httpOkCanary: 99.1,
                convStable: 41.9, convCanary: 13.4, attemptsStable: 2840, completedStable: 1190,
                activeNode: 'sandbox', stagePhase: 'repair',
                nowKicker: 'STAGE 4 · AUTONOMOUS SANDBOX REPAIR',
                nowHeadline: 'Isolated Agent Sandbox patching SignupService.java & verifying offline ./mvnw test',
                statusKind: 'repair',
                grader: { sufficient: 0.97, contradicted: 0.42, failureMode: 'business_regression', supported: 0.78, action: 'repair' },
                decision: { verdict: 'SANDBOX REPAIRING', headline: 'Patching SignupService.confirmRegistration', detail: 'Removed overly strict regex blocking dotted/hyphenated/+ emails; offline tests green.' },
                sandbox: { active: true, step: 3, attempt: 1, budget: 3, file: 'SignupService.java', tests: '22/22 passed (9.6s)', prUrl: 'https://github.com/cloud-native-dark-factory/dark-factory-dashboard/pull/324', prLabel: 'PR #324' },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false, pauseReason: ''
            }
        },
        {
            id: 'ci-preview',
            label: '5. CI Preview',
            narrative: 'PR #324 runs 2-stage CI (untrusted Jib build -> trusted preview + sealed holdouts) -> POST /verify promotes.',
            state: {
                version: 'v1.0.0', rolloutPhase: 'Healthy', canaryWeight: 0, stableWeight: 100,
                stablePods: 10, canaryPods: 0, httpOkStable: 99.2, httpOkCanary: 99.5,
                convStable: 42.1, convCanary: 42.6, attemptsStable: 3120, completedStable: 1314,
                activeNode: 'ci', stagePhase: 'ci',
                nowKicker: 'STAGE 5 · CI PREVIEW & SEALED HOLDOUTS',
                nowHeadline: 'Argo Workflows verified 4/4 sealed holdouts via POST /verify -> auto-merging PR #324',
                statusKind: 'busy',
                grader: { sufficient: 0.96, contradicted: 0.04, failureMode: 'healthy', supported: 0.96, action: 'promote' },
                decision: { verdict: 'CI VERIFIED', headline: 'Preview + sealed holdouts passed (4/4)', detail: 'PR #324 auto-merged; GitOps rollout.yaml updated to verified image.' },
                sandbox: { active: false, step: 4, attempt: 1, budget: 3, file: 'SignupService.java', tests: '22/22 passed', prUrl: 'https://github.com/cloud-native-dark-factory/dark-factory-dashboard/pull/324', prLabel: 'PR #324' },
                ci: { active: true, status: 'passed', holdouts: '4/4 invariants passed (redacted)' },
                pausedGate: false, pauseReason: ''
            }
        },
        {
            id: 'recovery-promote',
            label: '6. Promoted',
            narrative: 'Fixed build promotes through 10% -> 60% -> 100% with signup conversion restored to 42.8%.',
            state: {
                version: 'v5.0.1-fix', rolloutPhase: 'Healthy', canaryWeight: 100, stableWeight: 0,
                stablePods: 0, canaryPods: 10, httpOkStable: 99.1, httpOkCanary: 99.3,
                convStable: 42.1, convCanary: 42.8, attemptsStable: 3120, completedStable: 1314,
                activeNode: 'gitops', stagePhase: 'steady',
                nowKicker: 'RECOVERY COMPLETE · PROMOTED 100%',
                nowHeadline: 'Fixed release verified & promoted — signup conversion restored to 42.8%',
                statusKind: 'ok',
                grader: { sufficient: 0.99, contradicted: 0.02, failureMode: 'healthy', supported: 0.98, action: 'promote' },
                decision: { verdict: 'PROMOTED 100%', headline: 'Recovery release verified & promoted', detail: 'Signup conversion recovered to 42.8% with zero human clicks.' },
                sandbox: { active: false, step: 4, attempt: 1, budget: 3, file: 'SignupService.java', tests: '22/22 passed', prUrl: 'https://github.com/cloud-native-dark-factory/dark-factory-dashboard/pull/324', prLabel: 'PR #324' },
                ci: { active: false, status: 'passed', holdouts: '4/4 invariants passed' },
                pausedGate: false, pauseReason: ''
            }
        },
        {
            id: 'human-gate',
            label: '7. Pause Gate',
            narrative: 'When confidence falls below threshold, the rollout pauses and pops up the Human Review modal.',
            state: {
                version: 'v5.0.0', rolloutPhase: 'Paused', canaryWeight: 60, stableWeight: 40,
                stablePods: 10, canaryPods: 6, httpOkStable: 99.1, httpOkCanary: 98.8,
                convStable: 41.6, convCanary: 31.2, attemptsStable: 2210, completedStable: 919,
                activeNode: 'router', stagePhase: 'analyze',
                nowKicker: 'ACTION REQUIRED · HUMAN PAUSE GATE',
                nowHeadline: 'Rollout held for human review — effective confidence 41/100 below threshold 50/100',
                statusKind: 'warn',
                grader: { sufficient: 0.44, contradicted: 0.31, failureMode: 'healthy', supported: 0.39, action: 'gather_more_evidence' },
                decision: { verdict: 'HELD FOR REVIEW', headline: 'Uncertainty gate paused the rollout', detail: 'Borderline conversion (31.2% vs 30% SLO); awaiting human Promote or Abort.' },
                sandbox: { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: true,
                pauseReason: 'Analysis confidence 62/100, decision-model quality check 39/100 -> effective 41/100 below threshold 50/100.'
            }
        }
    ];

    const NODES = {
        spec:       { x: 105, y: 104, w: 148, h: 68, title: 'Spec (YAML)',       sub: 'SLO >= 30%',        colorKey: '--purple' },
        sandbox:    { x: 348, y: 104, w: 178, h: 72, title: 'Coding Sandbox',    sub: 'A2A · Agent Pod',   colorKey: '--repair' },
        ci:         { x: 618, y: 104, w: 184, h: 72, title: 'CI (Argo/Tekton)',  sub: 'Preview + Holdouts', colorKey: '--ci' },
        gitops:     { x: 878, y: 104, w: 152, h: 68, title: 'GitOps Sync',       sub: 'Argo CD',           colorKey: '--ok' },

        gateway:    { x: 105, y: 392, w: 148, h: 68, title: 'Gateway API',       sub: 'HTTPRoute',         colorKey: '--stable' },
        stable:     { x: 312, y: 312, w: 176, h: 80, title: 'Stable Fleet',      sub: '10 pods',           colorKey: '--stable', fleet: true },
        canary:     { x: 312, y: 472, w: 176, h: 80, title: 'Canary Fleet',      sub: '0 pods',            colorKey: '--canary', fleet: true },
        collectors: { x: 535, y: 392, w: 148, h: 74, title: '4x Collectors',     sub: 'Logs/K8s/Thanos',   colorKey: '--purple' },
        llm:        { x: 720, y: 320, w: 138, h: 64, title: 'Analysis LLM',      sub: 'glm-5-3',           colorKey: '--purple' },
        grader:     { x: 720, y: 462, w: 138, h: 64, title: 'Decision Model',    sub: 'Ollaya 2B CPU',     colorKey: '--canary' },
        router:     { x: 892, y: 392, w: 124, h: 74, title: 'Policy Gate',       sub: 'Java Router',       colorKey: '--ok' }
    };

    const EDGES = [
        { id: 'spec-sb',    from: 'spec',       to: 'sandbox',    kind: 'spec' },
        { id: 'sb-ci',      from: 'sandbox',    to: 'ci',         kind: 'ci' },
        { id: 'ci-git',     from: 'ci',         to: 'gitops',     kind: 'promote' },
        { id: 'git-gw',     from: 'gitops',     to: 'gateway',    kind: 'deploy', pts: [[878, 138], [878, 214], [105, 214], [105, 358]] },
        { id: 'gw-stable',  from: 'gateway',    to: 'stable',     kind: 'stable' },
        { id: 'gw-canary',  from: 'gateway',    to: 'canary',     kind: 'canary' },
        { id: 'st-col',     from: 'stable',     to: 'collectors', kind: 'data' },
        { id: 'ca-col',     from: 'canary',     to: 'collectors', kind: 'data' },
        { id: 'col-llm',    from: 'collectors', to: 'llm',        kind: 'agent' },
        { id: 'llm-grad',   from: 'llm',        to: 'grader',     kind: 'agent' },
        { id: 'grad-rtr',   from: 'grader',     to: 'router',     kind: 'agent' },
        { id: 'rtr-sb',     from: 'router',     to: 'sandbox',    kind: 'repair', pts: [[892, 355], [892, 246], [348, 246], [348, 140]] }
    ];

    function defaultLiveState() {
        return {
            version: document.getElementById('versionPill')?.textContent || 'v1.0.0',
            rolloutPhase: 'Connecting',
            canaryWeight: 0,
            stableWeight: 100,
            stablePods: 0,
            canaryPods: 0,
            httpOkStable: 100.0,
            httpOkCanary: 100.0,
            convStable: null,
            convCanary: null,
            attemptsStable: 0,
            completedStable: 0,
            activeNode: 'stable',
            stagePhase: 'steady',
            nowKicker: 'STAGE 1 · PRODUCTION STEADY',
            nowHeadline: 'Watching production rollout & Prometheus signup funnel',
            statusKind: 'ok',
            grader: { sufficient: null, contradicted: null, failureMode: 'healthy', supported: null, action: 'standby' },
            decision: { verdict: 'HEALTHY', headline: 'Connected to cluster', detail: 'Rollout status and agent activity will appear here when a canary starts.' },
            sandbox: { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null },
            ci: { active: false, status: 'idle', holdouts: '' },
            pausedGate: false,
            pauseReason: ''
        };
    }

    let mode = 'live';
    let userForcedMode = false;
    let modalDismissed = false;
    let simStageIdx = 2;
    let simPlaying = true;
    let simTimer = null;
    let liveState = defaultLiveState();
    let activePopNode = null;
    let lastPodHash = null;
    let activeSandboxName = null;
    let sandboxNextLine = 0;
    let activityStartedAt = null;
    let state = liveState;
    const particles = [];

    function cssVar(name) {
        return getComputedStyle(document.body).getPropertyValue(name).trim();
    }

    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function formatPct(val) {
        return typeof val === 'number' && !Number.isNaN(val) ? val.toFixed(1) + '%' : '—';
    }

    function setLiveStatus(kicker, headline, kind, startTimer) {
        liveState.nowKicker = kicker;
        liveState.nowHeadline = headline;
        liveState.statusKind = kind || 'ok';
        if (startTimer) {
            if (!activityStartedAt) activityStartedAt = Date.now();
        } else {
            activityStartedAt = null;
        }
    }

    function parseNumber(text) {
        if (!text) return null;
        const m = String(text).match(/-?\d+(\.\d+)?/);
        return m ? parseFloat(m[0]) : null;
    }

    // === Live backend wiring ===
    // Pass isReplay=true when hydrating historical events on initial page load so old
    // events never start a fake live elapsed timer (fixes stuck "grading... 6m" banner).
    function applyAgentEvent(ev, isReplay) {
        if (!ev || !ev.type) return;
        const msg = ev.message || '';
        const det = ev.details || '';
        const liveTick = !isReplay;

        if (ev.type === 'ANALYSIS_START') {
            liveState.activeNode = 'collectors';
            liveState.stagePhase = 'analyze';
            liveState.decision.verdict = 'ANALYZING';
            liveState.decision.headline = 'Canary analysis started';
            liveState.decision.detail = 'Gathering pod logs, rollout status, /q/metrics, and Prometheus business metrics.';
            setLiveStatus('STAGE 3 · GATHERING EVIDENCE', '4x Collectors scraping logs, rollout status & Thanos business metrics', 'busy', liveTick);
        } else if (ev.type === 'AGENT_START') {
            liveState.stagePhase = 'analyze';
            if (msg.includes('Analyzing')) {
                liveState.activeNode = 'llm';
                setLiveStatus('STAGE 3 · AI ANALYSIS', 'Analysis LLM evaluating diagnostic & Prometheus evidence', 'busy', liveTick);
            } else {
                liveState.activeNode = 'collectors';
                setLiveStatus('STAGE 3 · GATHERING EVIDENCE', msg, 'busy', liveTick);
            }
        } else if (ev.type === 'ANALYSIS_METRICS') {
            try {
                const rows = JSON.parse(det);
                rows.forEach(r => {
                    const name = (r.name || '').toLowerCase();
                    if (name.includes('signupconversion')) {
                        const c = parseNumber(r.canary), s = parseNumber(r.stable);
                        if (c !== null) liveState.convCanary = c;
                        if (s !== null) liveState.convStable = s;
                    } else if (name.includes('successrate')) {
                        const c = parseNumber(r.canary), s = parseNumber(r.stable);
                        if (c !== null) liveState.httpOkCanary = c;
                        if (s !== null) liveState.httpOkStable = s;
                    } else if (name.includes('errorrate')) {
                        const c = parseNumber(r.canary), s = parseNumber(r.stable);
                        if (c !== null && liveState.httpOkCanary === 100.0) liveState.httpOkCanary = Math.max(0, 100 - c);
                        if (s !== null && liveState.httpOkStable === 100.0) liveState.httpOkStable = Math.max(0, 100 - s);
                    }
                });
            } catch (_) {}
        } else if (ev.type === 'ANALYSIS_SUMMARY') {
            liveState.activeNode = 'grader';
            liveState.stagePhase = 'analyze';
            liveState.decision.headline = msg.replace(/^\[[^\]]+\]\s*/, '');
            setLiveStatus('STAGE 3: DECISION MODEL GRADING', 'Ollaya decision model grading analysis evidence', 'busy', liveTick);
        } else if (ev.type === 'ANALYSIS_INSIGHT') {
            const isNoIssues = /^root cause:\s*no issues\.?$/i.test(det.trim());
            liveState.decision.detail = (!isNoIssues && det) ? det : (msg || 'All HTTP and Prometheus business SLOs within thresholds.');
        } else if (ev.type === 'QUALITY_CHECK') {
            liveState.activeNode = 'grader';
            const scoreMatch = msg.match(/(\d+)\/100/);
            if (scoreMatch) liveState.grader.supported = Number(scoreMatch[1]) / 100;
        } else if (ev.type === 'MODEL_ESCALATION') {
            liveState.activeNode = 'llm';
            setLiveStatus('STAGE 3: SECOND OPINION', 'Escalated to second-opinion model after decision-model dispute', 'busy', liveTick);
        } else if (ev.type === 'PAUSE_GATE') {
            liveState.pausedGate = true;
            liveState.pauseReason = det || msg;
            modalDismissed = false;
            liveState.activeNode = 'router';
            liveState.stagePhase = 'analyze';
            setLiveStatus('ACTION REQUIRED · HUMAN PAUSE GATE', 'Rollout held for human review — choose Promote or Abort', 'warn', false);
        } else if (ev.type === 'HUMAN_ACTION') {
            liveState.pausedGate = false;
            liveState.pauseReason = '';
            setLiveStatus('HUMAN DECISION APPLIED', msg, 'ok', false);
        } else if (ev.type === 'DECISION') {
            liveState.activeNode = 'router';
            const actionM = det.match(/action=([a-z_]+)/);
            const modeM = det.match(/mode=([a-z_]+)/);
            const contM = det.match(/contradicted=([0-9.]+)/);
            const sufM = det.match(/sufficient=([0-9.]+)/);
            if (actionM) liveState.grader.action = actionM[1];
            if (modeM) liveState.grader.failureMode = modeM[1];
            if (contM) liveState.grader.contradicted = parseFloat(contM[1]);
            if (sufM) liveState.grader.sufficient = parseFloat(sufM[1]);

            const act = liveState.grader.action;
            if (act === 'repair') {
                liveState.stagePhase = 'repair';
                liveState.decision.verdict = 'ROLLBACK + REPAIR';
                if (liveTick) liveState.sandbox.attempt = Math.min(liveState.sandbox.budget, liveState.sandbox.attempt + 1);
                setLiveStatus('STAGE 3 · REGRESSION CAUGHT -> ROLLBACK', 'Policy Gate routed repair — rolling back & delegating over A2A', 'alert', liveTick);
            } else if (act === 'gather_more_evidence') {
                liveState.stagePhase = 'canary';
                liveState.decision.verdict = 'GATHER MORE EVIDENCE';
                setLiveStatus('STAGE 2 · GATHERING EVIDENCE', 'Early canary sample below confidence floor — expanding traffic before deciding', 'ok', false);
            } else if (act === 'stop') {
                liveState.stagePhase = 'analyze';
                liveState.decision.verdict = 'STOPPED';
                setLiveStatus('AUTOMATED REPAIR HALTED', 'Operational failure or repair budget exhausted — opening triage issue', 'alert', false);
            } else {
                liveState.stagePhase = 'steady';
                liveState.decision.verdict = msg.toLowerCase().includes('rollback') ? 'ROLLBACK' : 'PROMOTE';
                setLiveStatus('STAGE 3 · DECISION COMPLETE', msg, 'ok', false);
            }
        } else if (ev.type === 'REMEDIATION') {
            if (msg.toLowerCase().includes('triggered')) {
                liveState.activeNode = 'sandbox';
                liveState.stagePhase = 'repair';
                liveState.sandbox.active = liveTick;
                liveState.sandbox.step = Math.max(1, liveState.sandbox.step);
                liveState.sandbox.file = det || 'Inspecting repository';
                setLiveStatus('STAGE 4 · SANDBOX REPAIR', 'Isolated Agent Sandbox launched via A2A', 'repair', liveTick);
            } else {
                liveState.sandbox.active = false;
                const urlM = det.match(/https:\/\/github\.com\/\S+/);
                if (urlM) {
                    liveState.sandbox.prUrl = urlM[0];
                    const numM = urlM[0].match(/\/(pull|issues)\/(\d+)/);
                    liveState.sandbox.prLabel = numM ? (numM[1] === 'pull' ? 'PR #' : 'Issue #') + numM[2] : 'Artifact';
                    liveState.sandbox.step = 4;
                    liveState.activeNode = urlM[0].includes('/pull/') ? 'ci' : 'sandbox';
                    liveState.stagePhase = urlM[0].includes('/pull/') ? 'ci' : 'repair';
                    setLiveStatus('STAGE 5 · REPAIR ARTIFACT OPENED', 'Sandbox finished — opened ' + liveState.sandbox.prLabel, 'ok', false);
                } else {
                    setLiveStatus('SANDBOX FINISHED', 'Remediation: ' + msg, 'ok', false);
                }
            }
        }
        if (mode === 'live' && liveTick) refreshUI();
    }

    function enterSimMode(reasonPill) {
        mode = 'sim';
        simPlaying = true;
        modalDismissed = false;
        simBtn.textContent = 'Switch to Live';
        simBtn.classList.add('sim-active');
        ppBtn.style.display = '';
        ppBtn.textContent = 'Pause';
        stageBar.style.display = 'flex';
        modePill.textContent = reasonPill || 'SIMULATION';
        modePill.className = 'df-pill badge-repair';
        buildSimChips();
        setSimStage(2);
        startSimAutoPlay();
    }

    function enterLiveMode() {
        mode = 'live';
        modalDismissed = false;
        if (simTimer) clearInterval(simTimer);
        simBtn.textContent = 'Simulate Loop';
        simBtn.classList.remove('sim-active');
        ppBtn.style.display = 'none';
        stageBar.style.display = 'none';
        modePill.textContent = 'LIVE';
        modePill.className = 'df-pill badge-ok';
        state = liveState;
        refreshUI();
        pollRolloutAndStats();
    }

    async function pollRolloutAndStats() {
        if (mode !== 'live') return;
        const [roll, stats, sb] = await Promise.all([
            fetch('/api/rollout/status').then(r => r.ok ? r.json() : null).catch(() => null),
            fetch('/api/signup/stats').then(r => r.ok ? r.json() : null).catch(() => null),
            fetch('/api/sandbox/active').then(r => r.ok ? r.json() : null).catch(() => null)
        ]);

        const clusterUnavailable = !roll || roll.phase === 'Error' || roll.phase === 'NotFound';
        if (clusterUnavailable && !userForcedMode) {
            enterSimMode('DEMO · NO CLUSTER');
            return;
        }

        if (roll) {
            if (roll.podHash && lastPodHash && roll.podHash !== lastPodHash) {
                liveState.grader = { sufficient: null, contradicted: null, failureMode: 'healthy', supported: null, action: 'standby' };
                liveState.pausedGate = false;
                liveState.pauseReason = '';
                modalDismissed = false;
                liveState.sandbox = { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null };
                activeSandboxName = null;
                sandboxNextLine = 0;
                activityStartedAt = null;
            }
            if (roll.podHash) lastPodHash = roll.podHash;
            liveState.rolloutPhase = roll.phase || 'Unknown';
            liveState.canaryWeight = typeof roll.canaryWeight === 'number' ? roll.canaryWeight : 0;
            liveState.stableWeight = typeof roll.stableWeight === 'number' ? roll.stableWeight : (100 - liveState.canaryWeight);
            liveState.stablePods = Number(roll.stablePods || 0);
            liveState.canaryPods = Number(roll.canaryPods || 0);

            if (roll.phase !== 'Paused') {
                liveState.pausedGate = false;
            }
        }

        if (stats) {
            liveState.version = 'v' + (stats.version || '1.0.0');
            liveState.attemptsStable = Number(stats.attempts || 0);
            liveState.completedStable = Number(stats.completed || 0);
            if (liveState.convStable === null || liveState.canaryWeight === 0) {
                liveState.convStable = Number(stats.conversionRatePct || 0);
            }
        }

        let sandboxRunning = false;
        if (sb && sb.name) {
            if (activeSandboxName !== sb.name) {
                activeSandboxName = sb.name;
                sandboxNextLine = 0;
                liveState.sandbox.step = 1;
            }
            sandboxRunning = sb.phase === 'Running' || sb.phase === 'Pending';
            liveState.sandbox.active = sandboxRunning;
            if (sandboxRunning) {
                liveState.activeNode = 'sandbox';
                liveState.stagePhase = 'repair';
            }
            try {
                const logData = await fetch(`/api/sandbox/${encodeURIComponent(sb.name)}/log?after=${sandboxNextLine}`)
                    .then(r => r.ok ? r.json() : null);
                if (logData && Array.isArray(logData.lines)) {
                    logData.lines.forEach(line => {
                        const txt = (line.text || '').toLowerCase();
                        if (txt.includes('edit') || txt.includes('write') || txt.includes('patch')) {
                            liveState.sandbox.step = Math.max(liveState.sandbox.step, 2);
                            const fileM = (line.text || '').match(/([A-Za-z0-9_]+\.java)/);
                            if (fileM) liveState.sandbox.file = fileM[1];
                            setLiveStatus('STAGE 4 · SANDBOX REPAIR', 'Patching ' + (liveState.sandbox.file || 'source files'), 'repair', true);
                        } else if (txt.includes('mvnw') || txt.includes('test')) {
                            liveState.sandbox.step = Math.max(liveState.sandbox.step, 3);
                            liveState.sandbox.tests = 'Running ./mvnw test';
                            setLiveStatus('STAGE 4 · VERIFYING FIX', 'Running offline ./mvnw test inside isolated sandbox', 'repair', true);
                        } else if (txt.includes('pull/') || txt.includes('pr:')) {
                            liveState.sandbox.step = 4;
                        }
                    });
                    if (typeof logData.next === 'number') sandboxNextLine = logData.next;
                }
            } catch (_) {}
        } else {
            liveState.sandbox.active = false;
        }

        // Reconcile settled production state so stale "grading... 6m" timers can never linger
        // once the rollout is Healthy at 0% canary and no sandbox is running.
        if (liveState.rolloutPhase === 'Healthy' && liveState.canaryWeight === 0 && !sandboxRunning && !liveState.pausedGate) {
            liveState.activeNode = 'stable';
            liveState.stagePhase = 'steady';
            liveState.decision.verdict = 'HEALTHY';
            const convText = liveState.convStable !== null ? ` — signup conversion ${liveState.convStable.toFixed(1)}% (SLO >= 30%)` : '';
            setLiveStatus('STAGE 1 · PRODUCTION STEADY', `Stable fleet serving 100% traffic (${liveState.stablePods} pods)${convText}`, 'ok', false);
        } else if ((liveState.rolloutPhase === 'Progressing' || liveState.rolloutPhase === 'Paused')
                && liveState.canaryWeight > 0 && !liveState.pausedGate && liveState.stagePhase === 'steady') {
            liveState.activeNode = 'canary';
            liveState.stagePhase = 'canary';
            setLiveStatus(`STAGE 2 · ${liveState.canaryWeight}% CANARY ROLLOUT`,
                `Gateway API routing ${liveState.canaryWeight}% traffic to ${liveState.canaryPods} canary pod(s)`, 'busy', true);
        }

        refreshUI();
    }

    async function initLiveStream() {
        try {
            const initial = await fetch('/api/agent/events').then(r => r.ok ? r.json() : []);
            if (Array.isArray(initial)) initial.forEach(ev => applyAgentEvent(ev, true));
        } catch (_) {}
        try {
            const es = new EventSource('/api/agent/events/stream');
            es.onmessage = (e) => {
                try { applyAgentEvent(JSON.parse(e.data), false); } catch (_) {}
            };
        } catch (_) {}
        pollRolloutAndStats();
        setInterval(pollRolloutAndStats, 2200);
    }

    // === Simulation mode ===
    function buildSimChips() {
        const chips = document.getElementById('stageChips');
        chips.innerHTML = SIM_STAGES.map((s, i) =>
            `<button type="button" class="stage-chip ${i === simStageIdx ? 'active' : ''}" data-idx="${i}">${escapeHtml(s.label)}</button>`
        ).join('');
        chips.querySelectorAll('.stage-chip').forEach(btn => {
            btn.addEventListener('click', () => {
                modalDismissed = false;
                setSimStage(Number(btn.dataset.idx));
                startSimAutoPlay();
            });
        });
    }

    function setSimStage(idx) {
        simStageIdx = ((idx % SIM_STAGES.length) + SIM_STAGES.length) % SIM_STAGES.length;
        const st = SIM_STAGES[simStageIdx].state;
        activityStartedAt = (st.statusKind === 'busy' || st.statusKind === 'repair') ? Date.now() : null;
        state = structuredClone(st);
        document.querySelectorAll('.stage-chip').forEach((c, i) => c.classList.toggle('active', i === simStageIdx));
        document.getElementById('stageNarrative').textContent = SIM_STAGES[simStageIdx].narrative;
        refreshUI();
    }

    function startSimAutoPlay() {
        if (simTimer) clearInterval(simTimer);
        if (mode !== 'sim' || !simPlaying) return;
        simTimer = setInterval(() => {
            // Pause autoplay on the interactive Human Pause Gate stage so the user can inspect the modal
            if (SIM_STAGES[simStageIdx].id === 'human-gate' && !modalDismissed) return;
            setSimStage(simStageIdx + 1);
        }, 6500);
    }

    // === Graph & Popover ===
    function nodeColor(id) {
        if (id === 'canary' && state.canaryPods > 0 && state.convCanary !== null && state.convCanary < 30) {
            return cssVar('--bad');
        }
        if (id === 'router') {
            const act = state.grader.action;
            if (state.pausedGate) return cssVar('--warn');
            if (act === 'repair' || act === 'stop') return cssVar('--repair');
            if (act === 'gather_more_evidence') return cssVar('--warn');
            return cssVar('--ok');
        }
        return cssVar(NODES[id].colorKey);
    }

    function edgePath(e) {
        if (e.pts) return 'M ' + e.pts.map(p => p[0] + ' ' + p[1]).join(' L ');
        const a = NODES[e.from], b = NODES[e.to];
        const mx = (a.x + b.x) / 2;
        return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
    }

    function pointOnEdge(e, t) {
        if (e.pts) {
            const segs = [];
            let total = 0;
            for (let i = 0; i < e.pts.length - 1; i++) {
                const len = Math.hypot(e.pts[i + 1][0] - e.pts[i][0], e.pts[i + 1][1] - e.pts[i][1]);
                segs.push({ a: e.pts[i], b: e.pts[i + 1], len });
                total += len;
            }
            let target = t * total;
            for (const s of segs) {
                if (target <= s.len || s === segs[segs.length - 1]) {
                    const u = s.len > 0 ? target / s.len : 0;
                    return { x: s.a[0] + (s.b[0] - s.a[0]) * u, y: s.a[1] + (s.b[1] - s.a[1]) * u };
                }
                target -= s.len;
            }
        }
        const a = NODES[e.from], b = NODES[e.to];
        const mx = (a.x + b.x) / 2, u = 1 - t;
        return {
            x: u*u*u*a.x + 3*u*u*t*mx + 3*u*t*t*mx + t*t*t*b.x,
            y: u*u*u*a.y + 3*u*u*t*a.y + 3*u*t*t*b.y + t*t*t*b.y
        };
    }

    function isEdgeActive(e) {
        if (e.kind === 'spec') return state.stagePhase === 'repair' || state.stagePhase === 'ci';
        if (e.kind === 'ci') return state.sandbox.step >= 3 || state.ci.active;
        if (e.kind === 'promote') return state.ci.active || state.ci.status === 'passed';
        if (e.kind === 'deploy') return state.canaryWeight > 0 || state.stablePods > 0;
        if (e.kind === 'stable') return state.stableWeight > 0;
        if (e.kind === 'canary') return state.canaryWeight > 0;
        if (e.kind === 'repair') return state.grader.action === 'repair' || state.sandbox.active;
        if (e.kind === 'agent') return state.stagePhase === 'analyze' || ['collectors', 'llm', 'grader', 'router'].includes(state.activeNode);
        if (e.kind === 'data') return state.canaryWeight > 0 || state.stagePhase === 'analyze';
        return false;
    }

    function edgeColor(e) {
        if (e.kind === 'repair') return cssVar('--repair');
        if (e.kind === 'canary') return nodeColor('canary');
        if (e.kind === 'ci') return cssVar('--ci');
        if (e.kind === 'promote' || e.kind === 'deploy') return cssVar('--ok');
        if (e.kind === 'spec' || e.kind === 'agent') return cssVar('--purple');
        return cssVar('--stable');
    }

    function nodeDetails(id) {
        return {
            spec:       [['File', 'dark-factory-spec.yaml'], ['Business SLO', 'signup_conversion >= 30%'], ['Experiment', 'streamline-trial-signup']],
            sandbox:    [['State', state.sandbox.active ? 'Running' : 'Standby'], ['Budget', `${state.sandbox.attempt}/${state.sandbox.budget}`], ['Files', state.sandbox.file || '—'], ['Tests', state.sandbox.tests || 'Offline ./mvnw test']],
            ci:         [['Runner', 'Argo Workflows / Tekton'], ['Status', state.ci.status], ['Holdouts', state.ci.holdouts || 'Mounted CI-only'], ['Oracle', 'POST /verify']],
            gitops:     [['Controller', 'Argo CD (15s poll)'], ['Version', state.version], ['Rollout', state.rolloutPhase]],
            gateway:    [['Stable', state.stableWeight + '%'], ['Canary', state.canaryWeight + '%'], ['Phase', state.rolloutPhase]],
            stable:     [['Pods', state.stablePods], ['HTTP 200', formatPct(state.httpOkStable)], ['Conversion', formatPct(state.convStable)]],
            canary:     [['Pods', state.canaryPods], ['HTTP 200', formatPct(state.httpOkCanary)], ['Conversion', formatPct(state.convCanary)]],
            collectors: [['Pattern', '@ParallelAgent (4x)'], ['Sources', 'Logs, Rollout, /q/metrics, Thanos'], ['LLM tools', '0 (deterministic)']],
            llm:        [['Model', 'glm-5-3'], ['Verdict', state.decision.verdict], ['Summary', state.decision.headline]],
            grader:     [['Model', 'dark-factory-grader (Ollaya)'], ['P(sufficient)', state.grader.sufficient != null ? state.grader.sufficient.toFixed(2) : '—'], ['P(contradicted)', state.grader.contradicted != null ? state.grader.contradicted.toFixed(2) : '—'], ['failure_mode', state.grader.failureMode]],
            router:     [['Action', state.grader.action], ['Supported', state.grader.supported != null ? Math.round(state.grader.supported * 100) + '%' : '—'], ['Policy', 'Deterministic Java']]
        }[id] || [];
    }

    function openPopover(id, clientX, clientY) {
        activePopNode = id;
        const n = NODES[id];
        if (!n) return;
        popTitle.textContent = n.title;
        popBody.innerHTML = nodeDetails(id)
            .map(([k, v]) => `<div class="df-kv"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`)
            .join('');
        const rect = stageEl.getBoundingClientRect();
        let left = clientX - rect.left + 14;
        let top = clientY - rect.top - 10;
        if (left + 270 > rect.width) left = Math.max(10, clientX - rect.left - 274);
        if (top + 175 > rect.height - 20) top = Math.max(10, rect.height - 190);
        popover.style.left = left + 'px';
        popover.style.top = top + 'px';
        popover.classList.add('open');
    }

    function closePopover() {
        activePopNode = null;
        popover.classList.remove('open');
    }

    document.getElementById('popClose').addEventListener('click', closePopover);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePopover(); });
    stageEl.addEventListener('click', (e) => {
        if (!e.target.closest('g[data-node]') && !e.target.closest('#nodePopover')) closePopover();
    });

    function renderFleetPills(x, y, httpPct, convPct, active) {
        const okCol = cssVar('--ok');
        const badCol = cssVar('--bad');
        const soft = cssVar('--text-soft');
        const convBreach = active && convPct !== null && convPct < 30;
        const convCol = !active || convPct === null ? soft : (convBreach ? badCol : okCol);
        const httpLabel = active ? `HTTP ${Math.round(httpPct)}%` : 'HTTP —';
        const convLabel = active && convPct !== null ? `Conv ${convPct.toFixed(1)}%` : 'Conv —';
        return `
            <rect x="${x + 12}" y="${y + 49}" width="72" height="20" rx="5" fill="${active ? 'rgba(34,197,94,0.14)' : 'rgba(148,179,224,0.1)'}" stroke="${active ? okCol : soft}" stroke-width="1"/>
            <text x="${x + 48}" y="${y + 62.5}" text-anchor="middle" fill="${active ? okCol : soft}" font-family="IBM Plex Mono" font-size="9.5" font-weight="700">${httpLabel}</text>
            <rect x="${x + 90}" y="${y + 49}" width="74" height="20" rx="5" fill="${convBreach ? 'rgba(244,63,94,0.18)' : (active ? 'rgba(34,197,94,0.14)' : 'rgba(148,179,224,0.1)')}" stroke="${convCol}" stroke-width="1"/>
            <text x="${x + 127}" y="${y + 62.5}" text-anchor="middle" fill="${convCol}" font-family="IBM Plex Mono" font-size="9.5" font-weight="700">${convLabel}</text>
        `;
    }

    function renderGraph() {
        const text = cssVar('--text');
        const soft = cssVar('--text-soft');
        const cardBg = cssVar('--bg-card');
        const line = cssVar('--line-strong');
        const repairCol = cssVar('--repair');

        NODES.stable.sub = `${state.stablePods} pods · ${state.stableWeight}%`;
        NODES.canary.sub = state.canaryPods > 0 ? `${state.canaryPods} pods · ${state.canaryWeight}%` : '0 pods (standby)';
        NODES.router.sub = state.pausedGate ? 'HELD FOR REVIEW' : state.grader.action;

        let out = `
            <defs>
                <filter id="dfGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="5" result="b"/>
                    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
            </defs>
            <text x="18" y="26" fill="${soft}" font-family="Chakra Petch" font-size="11.5" font-weight="600" letter-spacing="2">1. SPEC &rarr; CODING SANDBOX &rarr; CI PREVIEW (ARGO / TEKTON) &rarr; GITOPS</text>
            <line x1="16" y1="194" x2="984" y2="194" stroke="${line}" stroke-dasharray="4 6" opacity="0.5"/>
            <text x="18" y="268" fill="${soft}" font-family="Chakra Petch" font-size="11.5" font-weight="600" letter-spacing="2">2. PROGRESSIVE DELIVERY &amp; DECISION MODEL ANALYSIS</text>
        `;

        EDGES.forEach(e => {
            const on = isEdgeActive(e);
            const col = edgeColor(e);
            const d = edgePath(e);
            out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${on ? 2.5 : 1.1}" opacity="${on ? 0.42 : 0.12}"/>`;
            if (on) {
                out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.5" stroke-dasharray="8 10" style="animation: dashFlow 1.15s linear infinite" opacity="0.9"/>`;
            }
        });

        if (state.grader.action === 'repair' || state.sandbox.active) {
            out += `<rect x="526" y="233" width="184" height="24" rx="12" fill="${cardBg}" stroke="${repairCol}" stroke-width="1.5"/>`;
            out += `<text x="618" y="249" text-anchor="middle" fill="${repairCol}" font-family="IBM Plex Mono" font-size="10.5" font-weight="700">&larr; A2A REPAIR LOOP</text>`;
        }

        Object.entries(NODES).forEach(([id, n]) => {
            const col = nodeColor(id);
            const isPrimary = state.activeNode === id
                || (id === 'sandbox' && state.sandbox.active)
                || (id === 'ci' && state.ci.active);
            const isInvolved = isPrimary
                || (id === 'gateway' && (state.stableWeight > 0 || state.canaryWeight > 0))
                || (id === 'stable' && state.stableWeight > 0)
                || (id === 'canary' && state.canaryWeight > 0);
            const isSel = activePopNode === id;
            const x = n.x - n.w / 2, y = n.y - n.h / 2;

            out += `<g data-node="${id}" style="cursor:pointer" opacity="${isInvolved || isSel ? 1 : 0.52}">`;
            if (isPrimary) {
                out += `<rect class="df-node-pulse" x="${x - 6}" y="${y - 6}" width="${n.w + 12}" height="${n.h + 12}" rx="15" fill="none" stroke="${col}" filter="url(#dfGlow)"/>`;
                out += `<rect x="${x + n.w - 52}" y="${y - 11}" width="50" height="17" rx="8" fill="${col}"/>`;
                out += `<text x="${x + n.w - 27}" y="${y + 1}" text-anchor="middle" fill="#06101c" font-family="IBM Plex Mono" font-size="8.8" font-weight="700">NOW</text>`;
            }
            out += `<rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="11" fill="${cardBg}" stroke="${isSel || isPrimary ? col : line}" stroke-width="${isSel || isPrimary ? 2.4 : 1.2}"/>`;
            out += `<circle cx="${x + 14}" cy="${y + 18}" r="4.5" fill="${col}"/>`;
            out += `<text x="${x + 25}" y="${y + 22}" fill="${text}" font-family="Chakra Petch" font-size="12.5" font-weight="700">${escapeHtml(n.title)}</text>`;
            out += `<text x="${x + 14}" y="${y + 41}" fill="${soft}" font-family="IBM Plex Mono" font-size="10.2">${escapeHtml(n.sub)}</text>`;
            if (n.fleet) {
                if (id === 'stable') out += renderFleetPills(x, y, state.httpOkStable, state.convStable, state.stablePods > 0 || state.stableWeight > 0);
                if (id === 'canary') out += renderFleetPills(x, y, state.httpOkCanary, state.convCanary, state.canaryPods > 0 || state.canaryWeight > 0);
            }
            out += `</g>`;
        });

        svg.innerHTML = out;
        svg.querySelectorAll('g[data-node]').forEach(g => {
            g.addEventListener('click', (ev) => {
                ev.stopPropagation();
                openPopover(g.dataset.node, ev.clientX, ev.clientY);
                renderGraph();
            });
        });

        if (activePopNode) {
            popBody.innerHTML = nodeDetails(activePopNode)
                .map(([k, v]) => `<div class="df-kv"><span>${escapeHtml(k)}</span><strong>${escapeHtml(v)}</strong></div>`)
                .join('');
        }
    }

    function ringSvg(label, value, color) {
        const hasVal = typeof value === 'number' && !Number.isNaN(value);
        const pct = hasVal ? Math.max(0, Math.min(1, value)) : 0;
        const r = 22, c = 2 * Math.PI * r;
        const offset = c * (1 - pct);
        return `
            <div class="df-ring-item">
                <svg width="56" height="56" viewBox="0 0 56 56">
                    <circle cx="28" cy="28" r="${r}" fill="none" stroke="rgba(148,179,224,0.18)" stroke-width="5.5"/>
                    <circle cx="28" cy="28" r="${r}" fill="none" stroke="${hasVal ? color : 'transparent'}" stroke-width="5.5"
                        stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
                        transform="rotate(-90 28 28)"/>
                    <text x="28" y="32" text-anchor="middle" fill="${cssVar('--text')}" font-family="IBM Plex Mono" font-size="10.5" font-weight="700">${hasVal ? Math.round(pct * 100) + '%' : '—'}</text>
                </svg>
                <span class="df-ring-label">${label}</span>
            </div>
        `;
    }

    function updateStepper() {
        const currentIdx = Math.max(0, PHASE_ORDER.indexOf(state.stagePhase || 'steady'));
        const nowBar = document.getElementById('nowBar');
        const nowDot = document.getElementById('nowDot');
        nowBar.className = 'df-nowbar ' + (state.statusKind || 'ok');
        nowDot.className = 'df-now-dot ' + (state.statusKind || 'ok');
        document.getElementById('nowStageLabel').textContent = state.nowKicker || 'CURRENT STAGE';
        document.getElementById('nowHeadline').textContent = state.nowHeadline || '';

        document.querySelectorAll('#phaseStepper .df-step').forEach(el => {
            const idx = PHASE_ORDER.indexOf(el.dataset.phase);
            el.className = 'df-step';
            if (idx < currentIdx) {
                el.classList.add('done');
            } else if (idx === currentIdx) {
                el.classList.add('active');
                if (state.statusKind === 'alert') el.classList.add('alert');
                else if (state.statusKind === 'repair') el.classList.add('repair');
            }
        });
    }

    function updatePauseModal() {
        const held = !!state.pausedGate;
        reviewAlertBtn.style.display = held ? '' : 'none';
        const gatePill = document.getElementById('gatePill');
        const gateNote = document.getElementById('gateNote');
        gatePill.textContent = held ? 'REVIEW NEEDED' : 'AUTONOMOUS';
        gatePill.className = 'df-pill ' + (held ? 'badge-warn' : 'badge-ok');
        gateNote.textContent = held
            ? 'Rollout paused at uncertainty gate — click "Human Review Required" to Promote or Abort.'
            : 'No human action needed. A review prompt pops up automatically if confidence falls below threshold.';

        if (held && !modalDismissed) {
            document.getElementById('pauseModalReason').textContent =
                state.pauseReason || 'Effective confidence fell below threshold. Review the canary evidence and decide.';
            document.getElementById('pauseModalMetrics').innerHTML = `
                <div class="df-modal-metric"><span>Canary Weight</span><strong>${state.canaryWeight}%</strong></div>
                <div class="df-modal-metric"><span>Canary Conv</span><strong>${formatPct(state.convCanary)}</strong></div>
                <div class="df-modal-metric"><span>Decision Model</span><strong>${state.grader.supported != null ? Math.round(state.grader.supported * 100) + '%' : '—'}</strong></div>
            `;
            pauseModal.style.display = 'flex';
        } else {
            pauseModal.style.display = 'none';
        }
    }

    function refreshUI() {
        document.getElementById('versionPill').textContent = state.version;
        const phasePill = document.getElementById('rolloutPhasePill');
        phasePill.textContent = state.rolloutPhase;
        phasePill.className = 'df-pill ' + (state.rolloutPhase === 'Healthy' ? 'badge-ok' : state.rolloutPhase === 'Degraded' ? 'badge-bad' : state.rolloutPhase === 'Paused' ? 'badge-warn' : 'badge-info');

        const ap = document.getElementById('actionPill');
        const act = state.grader.action || 'standby';
        ap.textContent = act.toUpperCase();
        ap.className = 'df-pill ' + (act === 'repair' || act === 'stop' ? 'badge-repair' : act === 'gather_more_evidence' ? 'badge-warn' : act === 'promote' ? 'badge-ok' : '');

        const vEl = document.getElementById('decisionVerdict');
        vEl.textContent = state.decision.verdict;
        vEl.style.color = (act === 'repair' || act === 'stop') ? 'var(--bad)' : (act === 'gather_more_evidence' || state.pausedGate) ? 'var(--warn)' : 'var(--ok)';
        document.getElementById('decisionDetail').textContent = state.decision.detail;

        const mp = document.getElementById('failureModePill');
        mp.textContent = state.grader.failureMode;
        mp.className = 'df-pill ' + (state.grader.failureMode === 'healthy' ? 'badge-ok' : 'badge-bad');

        document.getElementById('graderRings').innerHTML =
            ringSvg('Sufficient', state.grader.sufficient, (state.grader.sufficient ?? 0) >= 0.5 ? cssVar('--ok') : cssVar('--warn')) +
            ringSvg('Supported', state.grader.supported, (state.grader.supported ?? 0) >= 0.5 ? cssVar('--canary') : cssVar('--bad')) +
            ringSvg('Contradict', state.grader.contradicted, (state.grader.contradicted ?? 0) >= 0.5 ? cssVar('--bad') : cssVar('--stable'));

        const attemptPill = document.getElementById('attemptPill');
        attemptPill.textContent = `attempt ${state.sandbox.attempt}/${state.sandbox.budget}`;
        attemptPill.className = 'df-pill ' + (state.sandbox.attempt >= state.sandbox.budget ? 'badge-bad' : state.sandbox.attempt > 0 ? 'badge-warn' : '');

        const prPill = document.getElementById('prPill');
        prPill.textContent = state.sandbox.prLabel || (state.sandbox.active ? 'RUNNING' : 'IDLE');
        prPill.className = 'df-pill ' + (state.sandbox.prLabel ? 'badge-ok' : state.sandbox.active ? 'badge-repair' : '');

        document.getElementById('sandboxInfo').textContent = state.sandbox.file
            ? `${state.sandbox.file}${state.sandbox.tests ? ' — ' + state.sandbox.tests : ''}`
            : 'Standing by — triggers only on verified code or business defects.';

        document.querySelectorAll('#repairSteps .df-rstep').forEach(el => {
            const s = Number(el.dataset.s);
            el.classList.toggle('done', state.sandbox.step > s || (state.sandbox.step === 4 && s === 4));
            el.classList.toggle('active', state.sandbox.active && state.sandbox.step === s);
        });

        const linkItems = [
            {
                label: state.sandbox.prLabel ? `Active ${state.sandbox.prLabel}` : 'App Pull Requests',
                meta: 'GitHub ->',
                href: state.sandbox.prUrl || 'https://github.com/cloud-native-dark-factory/dark-factory-dashboard/pulls'
            },
            {
                label: 'GitOps Manifests',
                meta: 'Argo CD ->',
                href: 'https://github.com/cloud-native-dark-factory/dark-factory-gitops'
            },
            {
                label: 'Trial Signup Storefront',
                meta: '/ ->',
                href: '/'
            }
        ];
        document.getElementById('factoryLinks').innerHTML = linkItems.map(l => `
            <a class="df-link-row" href="${escapeHtml(l.href)}" target="${l.href.startsWith('http') ? '_blank' : '_self'}" rel="noopener">
                <span>${escapeHtml(l.label)}</span>
                <span class="df-link-meta">${escapeHtml(l.meta)}</span>
            </a>
        `).join('');

        updateStepper();
        updatePauseModal();
        renderGraph();
    }

    // === Particle & Pulse Canvas Engine ===
    function resize() {
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width * devicePixelRatio;
        canvas.height = rect.height * devicePixelRatio;
        ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();

    function spawnParticles() {
        if (Math.random() < 0.42) {
            const toCanary = Math.random() * 100 < state.canaryWeight;
            const edge = EDGES.find(e => e.id === (toCanary ? 'gw-canary' : 'gw-stable'));
            const conv = toCanary ? (state.convCanary ?? 42) : (state.convStable ?? 42);
            const dropped = toCanary && state.convCanary !== null && state.convCanary < 30 && Math.random() < 0.7;
            const ok = !dropped && (Math.random() * 100 < conv);
            particles.push({
                edge, t: 0, speed: 0.01 + Math.random() * 0.006,
                color: dropped ? cssVar('--bad') : ok ? cssVar('--ok') : cssVar('--text-dim'),
                r: dropped ? 4.2 : ok ? 3.5 : 2.5
            });
        }
        if (Math.random() < 0.14) {
            const loopEdges = EDGES.filter(e => !['gw-stable', 'gw-canary', 'spec-sb'].includes(e.id) && isEdgeActive(e));
            if (loopEdges.length) {
                const edge = loopEdges[Math.floor(Math.random() * loopEdges.length)];
                particles.push({
                    edge, t: 0, speed: edge.pts ? 0.0065 : 0.011,
                    color: edgeColor(edge),
                    r: 3.6
                });
            }
        }
    }

    function tick() {
        const rect = canvas.getBoundingClientRect();
        ctx.clearRect(0, 0, rect.width, rect.height);
        spawnParticles();

        const scale = Math.min(rect.width / 1000, rect.height / 580);
        const ox = (rect.width - 1000 * scale) / 2;
        const oy = (rect.height - 580 * scale) / 2;

        for (let i = particles.length - 1; i >= 0; i--) {
            const p = particles[i];
            p.t += p.speed;
            if (p.t >= 1) { particles.splice(i, 1); continue; }
            const pt = pointOnEdge(p.edge, p.t);
            ctx.beginPath();
            ctx.fillStyle = p.color;
            ctx.shadowColor = p.color;
            ctx.shadowBlur = document.body.classList.contains('light-mode') ? 3 : 8;
            ctx.arc(ox + pt.x * scale, oy + pt.y * scale, p.r, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.shadowBlur = 0;

        const timerEl = document.getElementById('nowTimer');
        if (timerEl) {
            if (activityStartedAt) {
                const secs = Math.floor((Date.now() - activityStartedAt) / 1000);
                timerEl.textContent = secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
            } else {
                timerEl.textContent = '';
            }
        }

        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);

    // === Controls ===
    async function sendGate(action) {
        const statusEl = document.getElementById('gateStatus');
        if (mode === 'sim') {
            statusEl.textContent = `Simulated ${action.toUpperCase()} applied.`;
            state.pausedGate = false;
            setTimeout(() => { statusEl.textContent = ''; refreshUI(); }, 800);
            return;
        }
        statusEl.textContent = `Sending ${action}...`;
        try {
            const resp = await fetch('/api/rollout/' + action, { method: 'POST' });
            if (resp.ok) {
                statusEl.textContent = `Rollout ${action} accepted.`;
                liveState.pausedGate = false;
                setTimeout(() => { statusEl.textContent = ''; refreshUI(); }, 700);
            } else {
                statusEl.textContent = `Rollout ${action} failed (HTTP ${resp.status}).`;
            }
        } catch (_) {
            statusEl.textContent = `Could not reach /api/rollout/${action}.`;
        }
    }
    document.getElementById('promoteBtn').addEventListener('click', () => sendGate('promote'));
    document.getElementById('abortBtn').addEventListener('click', () => sendGate('abort'));
    document.getElementById('dismissModalBtn').addEventListener('click', () => {
        modalDismissed = true;
        updatePauseModal();
    });
    reviewAlertBtn.addEventListener('click', () => {
        modalDismissed = false;
        updatePauseModal();
    });

    simBtn.addEventListener('click', () => {
        userForcedMode = true;
        if (mode === 'live') enterSimMode('SIMULATION');
        else enterLiveMode();
    });

    ppBtn.addEventListener('click', () => {
        simPlaying = !simPlaying;
        ppBtn.textContent = simPlaying ? 'Pause' : 'Play';
        if (simPlaying) startSimAutoPlay(); else if (simTimer) clearInterval(simTimer);
    });

    const themeBtn = document.getElementById('themeBtn');
    if (localStorage.getItem('df-theme') === 'light') {
        document.body.classList.add('light-mode');
        themeBtn.textContent = 'Dark Mode';
    }
    themeBtn.addEventListener('click', () => {
        const light = document.body.classList.toggle('light-mode');
        localStorage.setItem('df-theme', light ? 'light' : 'dark');
        themeBtn.textContent = light ? 'Dark Mode' : 'Light Mode';
        refreshUI();
    });

    refreshUI();
    initLiveStream();
})();
