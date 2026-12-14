/* Dark Factory Control Room — Spec-Driven Animated Loop
 * Defaults to live cluster telemetry (/api/rollout/status, /api/signup/stats,
 * /api/agent/events + SSE stream, /api/sandbox/active + /log) with an opt-in
 * interactive Simulation Loop for conference walkthroughs and offline previews. */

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

    const SIM_STAGES = [
        {
            id: 'healthy',
            label: '1. Healthy Baseline',
            narrative: 'v1.stable serving 100% traffic — signup conversion steady at 42.4% (SLO >= 30%).',
            state: {
                version: 'v1.0.0', rolloutPhase: 'Healthy', canaryWeight: 0, stableWeight: 100,
                stablePods: 10, canaryPods: 0, httpOkStable: 99.1, httpOkCanary: 99.2,
                convStable: 42.4, convCanary: 42.4, attemptsStable: 1420, completedStable: 602,
                activeNode: 'gateway', statusText: 'Production steady on v1.stable — all HTTP & signup SLOs green', statusKind: 'ok',
                grader: { sufficient: 0.98, contradicted: 0.02, failureMode: 'healthy', supported: 0.98, action: 'promote' },
                decision: { verdict: 'HEALTHY', headline: 'Production steady on v1.stable', detail: 'All HTTP and Prometheus business SLOs green.' },
                sandbox: { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false
            }
        },
        {
            id: 'canary-10',
            label: '2. 10% Canary (Thin Sample)',
            narrative: 'v5.silent-signup enters at 10%. System One sees thin sample (P=0.03) -> gather_more_evidence.',
            state: {
                version: 'v5.0.0', rolloutPhase: 'Progressing', canaryWeight: 10, stableWeight: 90,
                stablePods: 10, canaryPods: 1, httpOkStable: 99.0, httpOkCanary: 99.4,
                convStable: 41.8, convCanary: 14.2, attemptsStable: 1890, completedStable: 790,
                activeNode: 'grader', statusText: 'System One grading 10% canary sample — P(sufficient)=0.03, expanding to 60%', statusKind: 'busy',
                grader: { sufficient: 0.03, contradicted: 0.50, failureMode: 'business_regression', supported: 0.15, action: 'gather_more_evidence' },
                decision: { verdict: 'GATHER MORE EVIDENCE', headline: 'Early canary sample below confidence floor', detail: 'HTTP 200 clean, logs spotless. Expanding to 60% before acting — no premature repair.' },
                sandbox: { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false
            }
        },
        {
            id: 'canary-60-breach',
            label: '3. 60% Breach & Rollback',
            narrative: 'At 60% weight, canary conversion drops to 13.4% vs 41.2% (z=-12.58) despite HTTP 200 -> Rollback + Repair.',
            state: {
                version: 'v5.0.0', rolloutPhase: 'Degraded', canaryWeight: 60, stableWeight: 40,
                stablePods: 10, canaryPods: 6, httpOkStable: 99.0, httpOkCanary: 99.1,
                convStable: 41.2, convCanary: 13.4, attemptsStable: 2410, completedStable: 993,
                activeNode: 'router', statusText: 'Rollback triggered — canary conversion 13.4% < 30% SLO despite HTTP 200; dispatching A2A repair', statusKind: 'alert',
                grader: { sufficient: 0.97, contradicted: 0.42, failureMode: 'business_regression', supported: 0.78, action: 'repair' },
                decision: { verdict: 'ROLLBACK + REPAIR', headline: 'Silent signup regression caught in Prometheus', detail: 'Canary 13.4% vs Stable 41.2% (SLO >= 30%, z=-12.58). HTTP 200 & logs clean.' },
                sandbox: { active: true, step: 1, attempt: 1, budget: 3, file: 'SignupService.java', tests: 'Cloning repository...', prUrl: null, prLabel: null },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false
            }
        },
        {
            id: 'sandbox-repair',
            label: '4. Sandbox Repair',
            narrative: 'Traffic reverted to 100% Stable. Agent Sandbox patches STRICT_ALPHA_EMAIL in SignupService.java & passes 22/22 tests.',
            state: {
                version: 'v1.0.0', rolloutPhase: 'Degraded', canaryWeight: 0, stableWeight: 100,
                stablePods: 10, canaryPods: 0, httpOkStable: 99.1, httpOkCanary: 99.1,
                convStable: 41.9, convCanary: 13.4, attemptsStable: 2840, completedStable: 1190,
                activeNode: 'sandbox', statusText: 'Agent Sandbox patching SignupService.java & verifying offline ./mvnw test', statusKind: 'busy',
                grader: { sufficient: 0.97, contradicted: 0.42, failureMode: 'business_regression', supported: 0.78, action: 'repair' },
                decision: { verdict: 'SANDBOX REPAIRING', headline: 'Patching SignupService.confirmRegistration', detail: 'Removed overly strict regex blocking dotted/hyphenated/+ emails; offline tests green.' },
                sandbox: { active: true, step: 3, attempt: 1, budget: 3, file: 'SignupService.java', tests: '22/22 passed (9.6s)', prUrl: 'https://github.com/cloud-native-dark-factory/dark-factory-dashboard/pull/324', prLabel: 'PR #324' },
                ci: { active: false, status: 'idle', holdouts: '' },
                pausedGate: false
            }
        },
        {
            id: 'ci-preview',
            label: '5. CI Preview + Holdouts',
            narrative: 'PR #324 triggers ephemeral preview-pr-324 + sealed holdout bundle -> POST /verify returns promote -> auto-merge.',
            state: {
                version: 'v1.0.0', rolloutPhase: 'Healthy', canaryWeight: 0, stableWeight: 100,
                stablePods: 10, canaryPods: 0, httpOkStable: 99.2, httpOkCanary: 99.5,
                convStable: 42.1, convCanary: 42.6, attemptsStable: 3120, completedStable: 1314,
                activeNode: 'ci', statusText: 'CI Preview (Argo / Tekton) verified 4/4 sealed holdouts via POST /verify -> auto-merging', statusKind: 'busy',
                grader: { sufficient: 0.96, contradicted: 0.04, failureMode: 'healthy', supported: 0.96, action: 'promote' },
                decision: { verdict: 'CI VERIFIED', headline: 'Preview + sealed holdouts passed (4/4)', detail: 'PR #324 auto-merged; GitOps rollout.yaml updated to verified image.' },
                sandbox: { active: false, step: 4, attempt: 1, budget: 3, file: 'SignupService.java', tests: '22/22 passed', prUrl: 'https://github.com/cloud-native-dark-factory/dark-factory-dashboard/pull/324', prLabel: 'PR #324' },
                ci: { active: true, status: 'passed', holdouts: '4/4 invariants passed (redacted)' },
                pausedGate: false
            }
        },
        {
            id: 'recovery-promote',
            label: '6. Recovery Promoted',
            narrative: 'Fixed build promotes through 10% -> 60% -> 100% with signup conversion restored to 42.8% (SLO >= 30%).',
            state: {
                version: 'v5.0.1-fix', rolloutPhase: 'Healthy', canaryWeight: 100, stableWeight: 0,
                stablePods: 0, canaryPods: 10, httpOkStable: 99.1, httpOkCanary: 99.3,
                convStable: 42.1, convCanary: 42.8, attemptsStable: 3120, completedStable: 1314,
                activeNode: 'gitops', statusText: 'Recovery release promoted to 100% — signup conversion restored to 42.8%', statusKind: 'ok',
                grader: { sufficient: 0.99, contradicted: 0.02, failureMode: 'healthy', supported: 0.98, action: 'promote' },
                decision: { verdict: 'PROMOTED 100%', headline: 'Recovery release verified & promoted', detail: 'Signup conversion recovered to 42.8% with zero human clicks.' },
                sandbox: { active: false, step: 4, attempt: 1, budget: 3, file: 'SignupService.java', tests: '22/22 passed', prUrl: 'https://github.com/cloud-native-dark-factory/dark-factory-dashboard/pull/324', prLabel: 'PR #324' },
                ci: { active: false, status: 'passed', holdouts: '4/4 invariants passed' },
                pausedGate: false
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
        grader:     { x: 720, y: 462, w: 138, h: 64, title: 'System One',        sub: 'Ollaya 2B CPU',     colorKey: '--canary' },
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
            activeNode: 'gateway',
            statusText: 'Watching production rollout & Prometheus signup funnel',
            statusKind: 'ok',
            grader: { sufficient: null, contradicted: null, failureMode: 'healthy', supported: null, action: 'standby' },
            decision: { verdict: 'WAITING', headline: 'Connected to cluster', detail: 'Rollout status and agent activity will appear here as traffic flows.' },
            sandbox: { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null },
            ci: { active: false, status: 'idle', holdouts: '' },
            pausedGate: false
        };
    }

    let mode = 'live';
    let userForcedMode = false;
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

    function setBusyStatus(text, kind) {
        liveState.statusText = text;
        liveState.statusKind = kind || 'busy';
        if (kind === 'busy' || kind === 'alert') {
            if (!activityStartedAt) activityStartedAt = Date.now();
        } else {
            activityStartedAt = null;
        }
    }

    // === Live backend wiring ===
    function parseNumber(text) {
        if (!text) return null;
        const m = String(text).match(/-?\d+(\.\d+)?/);
        return m ? parseFloat(m[0]) : null;
    }

    function applyAgentEvent(ev) {
        if (!ev || !ev.type) return;
        const msg = ev.message || '';
        const det = ev.details || '';

        if (ev.type === 'ANALYSIS_START') {
            liveState.activeNode = 'collectors';
            liveState.decision.verdict = 'ANALYZING';
            liveState.decision.headline = 'Canary analysis started';
            liveState.decision.detail = 'Gathering pod logs, rollout status, /q/metrics, and Prometheus business metrics.';
            setBusyStatus('4x Collectors gathering logs, rollout status & Thanos business metrics', 'busy');
        } else if (ev.type === 'AGENT_START') {
            if (msg.includes('Analyzing')) {
                liveState.activeNode = 'llm';
                setBusyStatus('Analysis LLM evaluating diagnostic & Prometheus evidence', 'busy');
            } else {
                liveState.activeNode = 'collectors';
                setBusyStatus(msg, 'busy');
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
            } catch (e) {
                // ignore malformed JSON
            }
        } else if (ev.type === 'ANALYSIS_SUMMARY') {
            liveState.activeNode = 'grader';
            const clean = msg.replace(/^\[[^\]]+\]\s*/, '');
            liveState.decision.headline = clean;
            setBusyStatus('System One decision model grading analysis evidence', 'busy');
        } else if (ev.type === 'ANALYSIS_INSIGHT') {
            liveState.decision.detail = det || msg;
        } else if (ev.type === 'QUALITY_CHECK') {
            liveState.activeNode = 'grader';
            const scoreMatch = msg.match(/(\d+)\/100/);
            if (scoreMatch) liveState.grader.supported = Number(scoreMatch[1]) / 100;
        } else if (ev.type === 'MODEL_ESCALATION') {
            liveState.activeNode = 'llm';
            setBusyStatus('Escalated to second-opinion model after System One dispute', 'busy');
        } else if (ev.type === 'PAUSE_GATE') {
            liveState.pausedGate = true;
            liveState.activeNode = 'router';
            setBusyStatus('Human Pause Gate active — rollout held for review', 'alert');
        } else if (ev.type === 'HUMAN_ACTION') {
            liveState.pausedGate = false;
            setBusyStatus(msg, 'ok');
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
                liveState.decision.verdict = 'ROLLBACK + REPAIR';
                liveState.sandbox.attempt = Math.min(liveState.sandbox.budget, liveState.sandbox.attempt + 1);
                setBusyStatus('Policy Gate routed repair — rolling back & delegating over A2A', 'alert');
            } else if (act === 'gather_more_evidence') {
                liveState.decision.verdict = 'GATHER MORE EVIDENCE';
                setBusyStatus('Thin canary sample — gathering more evidence before deciding', 'busy');
            } else if (act === 'stop') {
                liveState.decision.verdict = 'STOPPED';
                setBusyStatus('Automated repair stopped (operational failure or budget exhausted)', 'alert');
            } else {
                liveState.decision.verdict = msg.toLowerCase().includes('rollback') ? 'ROLLBACK' : 'PROMOTE';
                setBusyStatus('Decision complete: ' + msg, 'ok');
            }
        } else if (ev.type === 'REMEDIATION') {
            if (msg.toLowerCase().includes('triggered')) {
                liveState.activeNode = 'sandbox';
                liveState.sandbox.active = true;
                liveState.sandbox.step = Math.max(1, liveState.sandbox.step);
                liveState.sandbox.file = det || 'Inspecting repository';
                setBusyStatus('Agent Sandbox launched via A2A', 'busy');
            } else {
                liveState.sandbox.active = false;
                const urlM = det.match(/https:\/\/github\.com\/\S+/);
                if (urlM) {
                    liveState.sandbox.prUrl = urlM[0];
                    const numM = urlM[0].match(/\/(pull|issues)\/(\d+)/);
                    liveState.sandbox.prLabel = numM ? (numM[1] === 'pull' ? 'PR #' : 'Issue #') + numM[2] : 'Artifact';
                    liveState.sandbox.step = 4;
                    liveState.activeNode = urlM[0].includes('/pull/') ? 'ci' : 'sandbox';
                    setBusyStatus('Sandbox finished — opened ' + liveState.sandbox.prLabel, 'ok');
                } else {
                    setBusyStatus('Remediation: ' + msg, 'ok');
                }
            }
        }
        if (mode === 'live') refreshUI();
    }

    function enterSimMode(reasonPill) {
        mode = 'sim';
        simPlaying = true;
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
                liveState.sandbox = { active: false, step: 0, attempt: 0, budget: 3, file: '', tests: '', prUrl: null, prLabel: null };
                activeSandboxName = null;
                sandboxNextLine = 0;
            }
            if (roll.podHash) lastPodHash = roll.podHash;
            liveState.rolloutPhase = roll.phase || 'Unknown';
            liveState.canaryWeight = typeof roll.canaryWeight === 'number' ? roll.canaryWeight : 0;
            liveState.stableWeight = typeof roll.stableWeight === 'number' ? roll.stableWeight : (100 - liveState.canaryWeight);
            liveState.stablePods = Number(roll.stablePods || 0);
            liveState.canaryPods = Number(roll.canaryPods || 0);
            if (roll.phase === 'Healthy' && liveState.canaryWeight === 0 && !liveState.sandbox.active && liveState.grader.action === 'standby') {
                liveState.decision.verdict = 'HEALTHY';
                liveState.decision.headline = 'Production healthy on stable fleet';
                setBusyStatus('Production steady — watching rollout & Prometheus signup funnel', 'ok');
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

        if (sb && sb.name) {
            if (activeSandboxName !== sb.name) {
                activeSandboxName = sb.name;
                sandboxNextLine = 0;
                liveState.sandbox.step = 1;
            }
            const running = sb.phase === 'Running' || sb.phase === 'Pending';
            liveState.sandbox.active = running;
            if (running) liveState.activeNode = 'sandbox';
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
                            setBusyStatus('Agent Sandbox patching ' + (liveState.sandbox.file || 'source files'), 'busy');
                        } else if (txt.includes('mvnw') || txt.includes('test')) {
                            liveState.sandbox.step = Math.max(liveState.sandbox.step, 3);
                            liveState.sandbox.tests = 'Running ./mvnw test';
                            setBusyStatus('Agent Sandbox verifying fix with ./mvnw test', 'busy');
                        } else if (txt.includes('pull/') || txt.includes('pr:')) {
                            liveState.sandbox.step = 4;
                        }
                    });
                    if (typeof logData.next === 'number') sandboxNextLine = logData.next;
                }
            } catch (e) {
                // ignore transient sandbox log errors
            }
        }

        refreshUI();
    }

    async function initLiveStream() {
        try {
            const initial = await fetch('/api/agent/events').then(r => r.ok ? r.json() : []);
            if (Array.isArray(initial)) initial.forEach(applyAgentEvent);
        } catch (e) {
            // agent may be unreachable locally
        }
        try {
            const es = new EventSource('/api/agent/events/stream');
            es.onmessage = (e) => {
                try { applyAgentEvent(JSON.parse(e.data)); } catch (_) {}
            };
        } catch (e) {
            // ignore if SSE unavailable
        }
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
                setSimStage(Number(btn.dataset.idx));
                startSimAutoPlay();
            });
        });
    }

    function setSimStage(idx) {
        simStageIdx = ((idx % SIM_STAGES.length) + SIM_STAGES.length) % SIM_STAGES.length;
        activityStartedAt = SIM_STAGES[simStageIdx].state.statusKind === 'ok' ? null : Date.now();
        state = structuredClone(SIM_STAGES[simStageIdx].state);
        document.querySelectorAll('.stage-chip').forEach((c, i) => c.classList.toggle('active', i === simStageIdx));
        document.getElementById('stageNarrative').textContent = SIM_STAGES[simStageIdx].narrative;
        refreshUI();
    }

    function startSimAutoPlay() {
        if (simTimer) clearInterval(simTimer);
        if (mode !== 'sim' || !simPlaying) return;
        simTimer = setInterval(() => setSimStage(simStageIdx + 1), 6500);
    }

    // === Graph & Popover ===
    function nodeColor(id) {
        if (id === 'canary' && state.canaryPods > 0 && state.convCanary !== null && state.convCanary < 30) {
            return cssVar('--bad');
        }
        if (id === 'router') {
            const act = state.grader.action;
            if (act === 'repair' || act === 'stop') return cssVar('--repair');
            if (act === 'gather_more_evidence') return cssVar('--warn');
            return cssVar('--ok');
        }
        return cssVar(NODES[id].colorKey);
    }

    function edgePath(e) {
        if (e.pts) {
            return 'M ' + e.pts.map(p => p[0] + ' ' + p[1]).join(' L ');
        }
        const a = NODES[e.from], b = NODES[e.to];
        const mx = (a.x + b.x) / 2;
        return `M ${a.x} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y}, ${b.x} ${b.y}`;
    }

    function pointOnEdge(e, t) {
        if (e.pts) {
            const segs = [];
            let total = 0;
            for (let i = 0; i < e.pts.length - 1; i++) {
                const dx = e.pts[i + 1][0] - e.pts[i][0];
                const dy = e.pts[i + 1][1] - e.pts[i][1];
                const len = Math.hypot(dx, dy);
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
        if (e.kind === 'spec') return true;
        if (e.kind === 'ci') return state.sandbox.step >= 3 || state.ci.active;
        if (e.kind === 'promote') return state.ci.active || state.ci.status === 'passed';
        if (e.kind === 'deploy') return state.canaryWeight > 0 || state.stablePods > 0;
        if (e.kind === 'stable') return state.stableWeight > 0;
        if (e.kind === 'canary') return state.canaryWeight > 0;
        if (e.kind === 'repair') return state.grader.action === 'repair' || state.sandbox.active;
        if (e.kind === 'agent') return ['collectors', 'llm', 'grader', 'router'].includes(state.activeNode) || state.grader.action !== 'standby';
        return true;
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
        if (top + 175 > rect.height - 38) top = Math.max(10, rect.height - 215);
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
        NODES.router.sub = state.grader.action;

        let out = `
            <defs>
                <filter id="dfGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="4" result="b"/>
                    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
                </filter>
            </defs>
            <text x="18" y="26" fill="${soft}" font-family="Chakra Petch" font-size="11.5" font-weight="600" letter-spacing="2">1. SPEC &rarr; CODING SANDBOX &rarr; CI PREVIEW (ARGO / TEKTON) &rarr; GITOPS</text>
            <line x1="16" y1="194" x2="984" y2="194" stroke="${line}" stroke-dasharray="4 6" opacity="0.5"/>
            <text x="18" y="268" fill="${soft}" font-family="Chakra Petch" font-size="11.5" font-weight="600" letter-spacing="2">2. PROGRESSIVE DELIVERY &amp; SYSTEM ONE ANALYSIS</text>
        `;

        EDGES.forEach(e => {
            const on = isEdgeActive(e);
            const col = edgeColor(e);
            const d = edgePath(e);
            out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${on ? 2.4 : 1.2}" opacity="${on ? 0.42 : 0.14}"/>`;
            if (on) {
                out += `<path d="${d}" fill="none" stroke="${col}" stroke-width="2.4" stroke-dasharray="8 10" style="animation: dashFlow 1.2s linear infinite" opacity="0.88"/>`;
            }
        });

        if (state.grader.action === 'repair' || state.sandbox.active) {
            out += `<rect x="526" y="233" width="184" height="24" rx="12" fill="${cardBg}" stroke="${repairCol}" stroke-width="1.5"/>`;
            out += `<text x="618" y="249" text-anchor="middle" fill="${repairCol}" font-family="IBM Plex Mono" font-size="10.5" font-weight="700">&larr; A2A REPAIR LOOP</text>`;
        }

        Object.entries(NODES).forEach(([id, n]) => {
            const col = nodeColor(id);
            const isActive = state.activeNode === id
                || (id === 'sandbox' && state.sandbox.active)
                || (id === 'ci' && state.ci.active);
            const isSel = activePopNode === id;
            const x = n.x - n.w / 2, y = n.y - n.h / 2;

            out += `<g data-node="${id}" style="cursor:pointer">`;
            if (isActive) {
                out += `<rect x="${x - 5}" y="${y - 5}" width="${n.w + 10}" height="${n.h + 10}" rx="14" fill="none" stroke="${col}" stroke-width="2" opacity="0.65" filter="url(#dfGlow)"/>`;
            }
            out += `<rect x="${x}" y="${y}" width="${n.w}" height="${n.h}" rx="11" fill="${cardBg}" stroke="${isSel || isActive ? col : line}" stroke-width="${isSel || isActive ? 2.2 : 1.2}"/>`;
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

    function refreshUI() {
        document.getElementById('versionPill').textContent = state.version;
        const phasePill = document.getElementById('rolloutPhasePill');
        phasePill.textContent = state.rolloutPhase;
        phasePill.className = 'df-pill ' + (state.rolloutPhase === 'Healthy' ? 'badge-ok' : state.rolloutPhase === 'Degraded' ? 'badge-bad' : 'badge-info');

        const ap = document.getElementById('actionPill');
        const act = state.grader.action || 'standby';
        ap.textContent = act.toUpperCase();
        ap.className = 'df-pill ' + (act === 'repair' || act === 'stop' ? 'badge-repair' : act === 'gather_more_evidence' ? 'badge-warn' : act === 'promote' ? 'badge-ok' : '');

        const vEl = document.getElementById('decisionVerdict');
        vEl.textContent = state.decision.verdict;
        vEl.style.color = (act === 'repair' || act === 'stop') ? 'var(--bad)' : act === 'gather_more_evidence' ? 'var(--warn)' : 'var(--ok)';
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

        const gateCard = document.getElementById('gateCard');
        const gatePill = document.getElementById('gatePill');
        gateCard.classList.toggle('held', !!state.pausedGate);
        gatePill.textContent = state.pausedGate ? 'HELD' : 'AUTO';
        gatePill.className = 'df-pill ' + (state.pausedGate ? 'badge-warn' : 'badge-ok');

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

        const dot = document.getElementById('statusDot');
        dot.className = 'df-status-dot' + (state.statusKind === 'busy' ? ' busy' : state.statusKind === 'alert' ? ' alert' : '');
        document.getElementById('statusText').textContent = state.statusText;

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
        // 1. Live user signup particles on Gateway -> Stable/Canary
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
        // 2. Active control-loop pulses on analysis, repair, and CI edges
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

        // Live elapsed timer on status bar
        const timerEl = document.getElementById('statusTimer');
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
            statusEl.textContent = `Simulated ${action.toUpperCase()} sent (exit Simulation to control a live Rollout).`;
            return;
        }
        statusEl.textContent = `Sending ${action}...`;
        try {
            const resp = await fetch('/api/rollout/' + action, { method: 'POST' });
            statusEl.textContent = resp.ok ? `Rollout ${action} accepted.` : `Rollout ${action} failed (HTTP ${resp.status}).`;
        } catch (e) {
            statusEl.textContent = `Could not reach /api/rollout/${action}.`;
        }
    }
    document.getElementById('promoteBtn').addEventListener('click', () => sendGate('promote'));
    document.getElementById('abortBtn').addEventListener('click', () => sendGate('abort'));

    simBtn.addEventListener('click', () => {
        userForcedMode = true;
        if (mode === 'live') {
            enterSimMode('SIMULATION');
        } else {
            enterLiveMode();
        }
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
