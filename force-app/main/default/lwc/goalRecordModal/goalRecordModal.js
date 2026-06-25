import { api } from 'lwc';
import LightningModal from 'lightning/modal';

const OBJECT_MAP = {
    'create-goal':        'Account_Goal__c',
    'edit-goal':          'Account_Goal__c',
    'create-workstream':  'Workstream__c',
    'edit-workstream':    'Workstream__c',
    'create-milestone':   'Milestone__c',
    'edit-milestone':     'Milestone__c',
    'create-enhancement': 'Enhancement__c',
    'edit-enhancement':   'Enhancement__c',
};

const TITLE_MAP = {
    'create-goal':        'New Goal',
    'edit-goal':          'Edit Goal',
    'create-workstream':  'New Workstream',
    'edit-workstream':    'Edit Workstream',
    'create-milestone':   'New Milestone',
    'edit-milestone':     'Edit Milestone',
    'create-enhancement': 'New Enhancement',
    'edit-enhancement':   'Edit Enhancement',
};

export default class GoalRecordModal extends LightningModal {
    @api mode          = '';
    @api recordId;
    @api goalId;
    @api accountId;
    @api workstreams   = [];
    @api milestoneId;

    _selectedWorkstreamId = null;
    _saving               = false;

    // ── Derived state ──────────────────────────────────────────────────────

    get modalTitle()          { return TITLE_MAP[this.mode] ?? 'Record'; }
    get objectApiName()       { return OBJECT_MAP[this.mode]; }
    get isGoal()              { return this.mode.includes('goal'); }
    get isCreateGoal()        { return this.mode === 'create-goal'; }
    get isWorkstream()        { return this.mode.includes('workstream'); }
    get isMilestone()         { return this.mode.includes('milestone'); }
    get isEnhancement()       { return this.mode.includes('enhancement'); }
    get isEditMode()          { return this.mode.startsWith('edit'); }
    get defaultGoalStatus()   { return this.isCreateGoal ? 'Active' : null; }
    get showWorkstreamPicker(){ return this.mode === 'create-milestone'; }
    get isSaving()            { return this._saving; }
    get selectedWorkstreamId(){ return this._selectedWorkstreamId; }

    get workstreamOptions() {
        return (this.workstreams ?? []).map(ws => ({ label: ws.name, value: ws.id }));
    }

    // ── Handlers ───────────────────────────────────────────────────────────

    handleWorkstreamChange(event) {
        this._selectedWorkstreamId = event.detail.value;
    }

    handleSave() {
        if (this.showWorkstreamPicker) {
            const valid = this.template.querySelector('lightning-combobox').reportValidity();
            if (!valid) return;
        }
        this.template.querySelector('lightning-record-edit-form').submit();
    }

    handleSubmit(event) {
        event.preventDefault();
        this._saving = true;
        const fields = { ...event.detail.fields };
        if (this.mode === 'create-goal')        { fields.Account__c = this.accountId; fields.Status__c = 'Active'; }
        if (this.mode === 'create-workstream')  fields.Account_Goal__c = this.goalId;
        if (this.mode === 'create-milestone')   fields.Workstream__c   = this._selectedWorkstreamId;
        if (this.mode === 'create-enhancement') fields.Milestone__c    = this.milestoneId;
        event.target.submit(fields);
    }

    handleSuccess() {
        this._saving = false;
        this.close('saved');
    }

    handleError() {
        this._saving = false;
    }

    handleCancel() {
        this.close();
    }
}
