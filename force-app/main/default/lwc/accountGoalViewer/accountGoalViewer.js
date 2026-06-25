import { LightningElement, api, wire } from 'lwc';
import { getRecord, getFieldValue } from 'lightning/uiRecordApi';
import { refreshApex } from '@salesforce/apex';
import ACCOUNT_NAME from '@salesforce/schema/Account.Name';
import getActiveGoal from '@salesforce/apex/AccountGoalController.getActiveGoal';
import getDraftGoals from '@salesforce/apex/AccountGoalController.getDraftGoals';
import markComplete from '@salesforce/apex/AccountGoalController.markComplete';
import GoalRecordModal from 'c/goalRecordModal';

const S_CLS   = { 'Not Started': 'ns', 'In Progress': 'ip', 'Complete': 'cp', 'Cancelled': 'cx' };
const S_LABEL = { 'Not Started': 'Not started', 'In Progress': 'In progress', 'Complete': 'Complete', 'Cancelled': 'Cancelled' };
const S_BADGE = { 'Not Started': 'b-ns', 'In Progress': 'b-ip', 'Complete': 'b-cp', 'Cancelled': 'b-cx' };
const FALLBACK_COLORS = ['#F66B35', '#BF90F7', '#2322C8', '#6DDFA1'];


export default class AccountGoalViewer extends LightningElement {
    _recordId             = null;
    _accountId            = null;
    _wiredGoalResult      = {};
    _wiredDraftGoalsResult= {};
    _draftGoals           = [];
    _data                 = null;
    _error           = null;
    _loading         = false;
    _accountName     = null;
    _selectedId      = null;
    _expanded        = false;
    _saving          = false;

    @api
    get recordId() { return this._recordId; }
    set recordId(val) {
        this._recordId = val;
        if (val !== this._accountId) {
            this._data    = null;
            this._error   = null;
            this._loading = !!val;
            this._accountId = val;
        }
    }

    @wire(getRecord, { recordId: '$_accountId', fields: [ACCOUNT_NAME] })
    wiredAccount({ data, error }) {
        if (data) {
            this._accountName = getFieldValue(data, ACCOUNT_NAME);
        } else if (error) {
            this._accountName = null;
        }
    }

    @wire(getDraftGoals, { accountId: '$_accountId' })
    wiredDraftGoals(result) {
        this._wiredDraftGoalsResult = result;
        if (result.data !== undefined) this._draftGoals = result.data ?? [];
    }

    @wire(getActiveGoal, { accountId: '$_accountId' })
    wiredGoal(result) {
        this._wiredGoalResult = result;
        this._loading = false;
        const { data, error } = result;
        if (data !== undefined) { this._data = data;  this._error = null; }
        else if (error)         { this._error = error; this._data = null; }
    }

    // ── State flags ────────────────────────────────────────────────────────

    get rootCls()    { return this._expanded ? 'root expanded' : 'root'; }
    get isExpanded() { return this._expanded; }
    get expandTitle(){ return this._expanded ? 'Exit full screen' : 'Full screen'; }

    get showAccountPicker() { return !this._recordId; }
    get noAccountSelected() { return !this._accountId; }
    get isLoading() { return this._loading; }
    get hasError()  { return !!this._error; }
    get hasPlan()   { return !this._loading && !this._error && !!this._data; }
    get noGoal()       { return !!this._accountId && !this._loading && !this._error && !this._data; }
    get hasDraftGoals(){ return this.noGoal && this._draftGoals.length > 0; }
    get draftGoalOptions() {
        return this._draftGoals.map(g => ({ label: g.name, value: g.id }));
    }

    // ── Header ─────────────────────────────────────────────────────────────

    get accountName()   { return this._accountName ?? ''; }
    get goalName()      { return this._data?.goalName ?? ''; }
    get visionText()    { return this._data?.vision ?? ''; }
    get horizonMonths() { return this._data?.horizonMonths ?? 36; }

    get overallProgress() {
        const all  = (this._data?.workstreams ?? [])
            .flatMap(ws => ws.milestones)
            .filter(m => m.status !== 'Cancelled');
        const done = all.filter(m => m.status === 'Complete').length;
        const pct  = all.length ? Math.round(done / all.length * 100) : 0;
        return {
            barStyle:  `width:${pct}%`,
            countText: `${done} of ${all.length} milestones complete`
        };
    }

    // ── Timeline axis ─────────────────────────────────────────────────────

    get axisLabels() {
        const h = this.horizonMonths;
        return [0, 1, 2, 3, 4].map(i => {
            const mo = Math.round(h * i / 4);
            return {
                label: mo === 0 ? '0' : `${mo}m`,
                style: `left:${(i * 25).toFixed(1)}%`
            };
        });
    }

    get todayLine() {
        const horizon = this.horizonMonths;
        let pct = 0;
        if (this._data?.startDate) {
            const start   = new Date(this._data.startDate);
            const msPerMo = 1000 * 60 * 60 * 24 * 30.4375;
            const months  = (Date.now() - start.getTime()) / msPerMo;
            const clamped = Math.min(Math.max(months, 0), horizon);
            pct = clamped / horizon * 100;
        }
        const s = pct.toFixed(2);
        return { trackStyle: `left:${s}%`, axisStyle: `left:${s}%` };
    }

    // ── Timeline rows ──────────────────────────────────────────────────────

    get timelineRows() {
        if (!this._data?.workstreams) return [];
        const horizon = this.horizonMonths;
        return this._data.workstreams.map((ws, i) => {
            const color  = ws.color || FALLBACK_COLORS[i % FALLBACK_COLORS.length];
            const active = ws.milestones.filter(m => m.status === 'Complete' || m.status === 'In Progress');
            const progPct = active.length
                ? Math.min(Math.max(...active.map(m => m.targetMonth)) / horizon * 100, 100).toFixed(1)
                : 0;
            return {
                id:             ws.id,
                name:           ws.name,
                subtitle:       ws.subtitle ?? '',
                icon:           ws.icon ?? '',
                hasIcon:        !!ws.icon,
                nameStyle:      `border-left:3px solid ${color};padding-left:8px`,
                trackBaseStyle: `background:${color}`,
                trackProgStyle: `width:${progPct}%;background:${color}`,
                milestones: ws.milestones.map((m, j) => {
                    const sc      = S_CLS[m.status] ?? 'ns';
                    const above   = j % 2 === 0;
                    const leftPct = Math.min(m.targetMonth / horizon * 100, 100).toFixed(1);
                    return {
                        id:          m.id,
                        name:        m.name,
                        targetMonth: m.targetMonth,
                        statusLabel: S_LABEL[m.status] ?? m.status,
                        above:       above,
                        below:       !above,
                        nodeCls:     `tl-node${above ? ' node-above' : ' node-below'}${m.status === 'Cancelled' ? ' cx' : ''}`,
                        nodeStyle:   `left:${leftPct}%`,
                        dotCls:      `tl-dot ${sc}`
                    };
                })
            };
        });
    }

    // ── Drawer state ───────────────────────────────────────────────────────

    get drawerOpen()   { return !!this._selectedId; }
    get overlayClass() { return this.drawerOpen ? 'overlay open' : 'overlay'; }
    get drawerClass()  { return this.drawerOpen ? 'drawer open'  : 'drawer'; }

    get _selectedWs() {
        if (!this._selectedId || !this._data?.workstreams) return null;
        return this._data.workstreams.find(ws =>
            ws.milestones.some(m => m.id === this._selectedId)
        ) ?? null;
    }

    get _selectedMs() {
        return this._selectedWs?.milestones.find(m => m.id === this._selectedId) ?? null;
    }

    get drawerHasContent()          { return !!this._selectedMs; }
    get drawerMilestone()           { return this._selectedMs; }
    get drawerMilestoneCanComplete(){ const s = this._selectedMs?.status; return s !== 'Complete' && s !== 'Cancelled'; }
    get isSaving()                  { return this._saving; }
    get drawerWsColor()     { return this._selectedWs?.color ?? '#666'; }
    get drawerWsName()      { return this._selectedWs?.name  ?? ''; }
    get drawerWsStyle()     { return `color:${this.drawerWsColor}`; }
    get drawerBadgeCls()    { return `badge ${S_BADGE[this._selectedMs?.status] ?? 'b-ns'}`; }
    get drawerStatusLabel() { return S_LABEL[this._selectedMs?.status] ?? ''; }

    get drawerMeta() {
        const m = this._selectedMs;
        if (!m) return '';
        const n = m.enhancements.length;
        return `Target month ${m.targetMonth} · ${n} enhancement${n !== 1 ? 's' : ''}`;
    }

    get drawerEnhProgress() {
        const m = this._selectedMs;
        if (!m) return { barStyle: 'width:0%', text: '' };
        const active = m.enhancements.filter(e => e.status !== 'Cancelled');
        const done   = active.filter(e => e.status === 'Complete').length;
        const pct    = active.length ? Math.round(done / active.length * 100) : 0;
        return { barStyle: `width:${pct}%`, text: `${done} / ${active.length} enhancements complete` };
    }

    get drawerEnhancements() {
        const m = this._selectedMs;
        if (!m) return [];
        return m.enhancements.map(e => {
            const tags = e.salesforceProducts
                ? e.salesforceProducts.split(';').map(p => ({ label: p.trim() }))
                : [];
            return {
                id:              e.id,
                name:            e.name,
                statusLabel:     S_LABEL[e.status] ?? e.status,
                badgeCls:        `badge-sm ${S_BADGE[e.status] ?? 'b-ns'}`,
                description:     e.description,
                businessOutcome: e.businessOutcome,
                features:        e.salesforceFeatures,
                effort:          e.effort,
                timing:          e.timing,
                dependencies:    e.dependencies,
                productTags:     tags,
                hasProductTags:  tags.length > 0,
                hasFeatures:     !!e.salesforceFeatures,
                hasDependencies: !!e.dependencies,
                canComplete:     e.status !== 'Complete' && e.status !== 'Cancelled',
                enhCls:          `enh${e.status === 'Cancelled' ? ' cx' : ''}`
            };
        });
    }

    // ── Event handlers ─────────────────────────────────────────────────────

    handleAccountSelect(event) {
        const id = event.detail.recordId;
        if (id !== this._accountId) {
            this._data      = null;
            this._error     = null;
            this._loading   = !!id;
            this._selectedId = null;
            this._accountId = id;
        }
    }

    handleNodeClick(event) {
        this._selectedId = event.currentTarget.dataset.id;
    }

    toggleExpand() {
        this._expanded = !this._expanded;
    }

    closeDrawer() {
        this._selectedId = null;
    }

    handleKeyDown(event) {
        if (event.key === 'Escape') {
            if (this._expanded) { this._expanded = false; return; }
            this.closeDrawer();
        }
    }

    async handleDraftGoalChange(event) {
        const goalId = event.detail.value;
        if (!goalId) return;
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'edit-goal',
            recordId: goalId,
        });
        if (result === 'saved') {
            await Promise.all([
                refreshApex(this._wiredGoalResult),
                refreshApex(this._wiredDraftGoalsResult),
            ]);
        }
    }

    async handleCreateGoal() {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'create-goal',
            accountId: this._accountId,
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleEditGoal() {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'edit-goal',
            recordId: this._data.goalId,
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleAddWorkstream() {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'create-workstream',
            goalId: this._data.goalId,
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleEditWorkstream(event) {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'edit-workstream',
            recordId: event.currentTarget.dataset.id,
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleAddMilestone() {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'create-milestone',
            workstreams: this._data.workstreams.map(ws => ({ id: ws.id, name: ws.name })),
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleEditMilestone() {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'edit-milestone',
            recordId: this._selectedId,
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleAddEnhancement() {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'create-enhancement',
            milestoneId: this._selectedId,
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleEditEnhancement(event) {
        const result = await GoalRecordModal.open({
            size: 'small',
            mode: 'edit-enhancement',
            recordId: event.currentTarget.dataset.id,
        });
        if (result === 'saved') await refreshApex(this._wiredGoalResult);
    }

    async handleMarkMilestoneComplete() {
        await this._saveComplete(this._selectedId);
    }

    async handleMarkEnhancementComplete(event) {
        await this._saveComplete(event.currentTarget.dataset.id);
    }

    async _saveComplete(recordId) {
        if (this._saving) return;
        this._saving = true;
        try {
            await markComplete({ recordId });
            await refreshApex(this._wiredGoalResult);
        } catch (e) {
            console.error('markComplete failed', e);
        } finally {
            this._saving = false;
        }
    }
}
