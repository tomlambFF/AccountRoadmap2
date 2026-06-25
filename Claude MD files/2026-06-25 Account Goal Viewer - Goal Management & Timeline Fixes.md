# Account Goal Viewer — Goal Management & Timeline Fixes
**Date:** 2026-06-25  
**Component:** `accountGoalViewer` LWC + `goalRecordModal` LWC + `AccountGoalController` Apex

---

## Overview

This session extended the `accountGoalViewer` component with full account goal lifecycle management (create, edit, activate draft goals) across four distinct UI scenarios, and fixed a timeline canvas clipping issue.

---

## Changes Made

### 1. Section Label + Add Button — Single Line Layout

**File:** `force-app/main/default/lwc/accountGoalViewer/accountGoalViewer.css`

Ensured the "Add enhancement" label and button appear on the same line inside the drawer by treating the row as a flex container:

```css
.seclbl-row .seclbl {
    flex-wrap: nowrap;
    flex: 1;
    min-width: 0;
}
.seclbl-row lightning-button {
    display: inline-block;
    flex-shrink: 0;
}
```

---

### 2. Four-Scenario Goal Management

The component now handles four distinct states when an account is selected:

| Scenario | Condition | UI |
|---|---|---|
| 1 | No goals at all | "No active Account Goal" message + **Add Goal** button |
| 2 | Draft goals exist, none active | "No active Account Goal" message + **Add Goal** button + draft goal picker |
| 3 | Goals exist, none active or draft | "No active Account Goal" message + **Add Goal** button only |
| 4 | Active goal exists | Full roadmap view + pencil edit icon next to vision text |

---

### 3. New Apex Method — `getDraftGoals`

**File:** `force-app/main/default/classes/AccountGoalController.cls`

Added an inner class and method to return draft goals for an account:

```apex
public class DraftGoalInfo {
    @AuraEnabled public String id;
    @AuraEnabled public String name;
}

@AuraEnabled(cacheable=true)
public static List<DraftGoalInfo> getDraftGoals(Id accountId) {
    List<DraftGoalInfo> result = new List<DraftGoalInfo>();
    for (Account_Goal__c g : [
        SELECT Id, Name FROM Account_Goal__c
        WHERE Account__c = :accountId AND Status__c = 'Draft'
        ORDER BY Name ASC
    ]) {
        DraftGoalInfo info = new DraftGoalInfo();
        info.id   = g.Id;
        info.name = g.Name;
        result.add(info);
    }
    return result;
}
```

---

### 4. Draft Goals Wire + Getters in JS

**File:** `force-app/main/default/lwc/accountGoalViewer/accountGoalViewer.js`

```js
import getDraftGoals from '@salesforce/apex/AccountGoalController.getDraftGoals';

_draftGoals = [];
_wiredDraftGoalsResult = {};

@wire(getDraftGoals, { accountId: '$_accountId' })
wiredDraftGoals(result) {
    this._wiredDraftGoalsResult = result;
    if (result.data !== undefined) this._draftGoals = result.data ?? [];
}

get hasDraftGoals() { return this.noGoal && this._draftGoals.length > 0; }
get draftGoalOptions() {
    return this._draftGoals.map(g => ({ label: g.name, value: g.id }));
}
```

Event handlers added:

```js
async handleDraftGoalChange(event) {
    const goalId = event.detail.value;
    if (!goalId) return;
    const result = await GoalRecordModal.open({ size: 'small', mode: 'edit-goal', recordId: goalId });
    if (result === 'saved') {
        await Promise.all([
            refreshApex(this._wiredGoalResult),
            refreshApex(this._wiredDraftGoalsResult),
        ]);
    }
}

async handleCreateGoal() {
    const result = await GoalRecordModal.open({ size: 'small', mode: 'create-goal', accountId: this._accountId });
    if (result === 'saved') await refreshApex(this._wiredGoalResult);
}

async handleEditGoal() {
    const result = await GoalRecordModal.open({ size: 'small', mode: 'edit-goal', recordId: this._data.goalId });
    if (result === 'saved') await refreshApex(this._wiredGoalResult);
}
```

---

### 5. No-Goal State HTML (Scenarios 1, 2, 3)

**File:** `force-app/main/default/lwc/accountGoalViewer/accountGoalViewer.html`

```html
<template lwc:elseif={noGoal}>
    <div class="state-msg">
        <div>
            <p class="state-msg-text">No active Account Goal found for this account.</p>
            <div class="state-action">
                <template lwc:if={hasDraftGoals}>
                    <div class="state-draft-row">
                        <lightning-button label="Add Goal" icon-name="utility:add" icon-position="left" onclick={handleCreateGoal}></lightning-button>
                        <span class="state-or">or select one of the following:</span>
                        <lightning-combobox
                            name="draftGoal"
                            label="Draft goal"
                            variant="label-hidden"
                            placeholder="Select a draft goal…"
                            options={draftGoalOptions}
                            onchange={handleDraftGoalChange}>
                        </lightning-combobox>
                    </div>
                </template>
                <template lwc:else>
                    <lightning-button label="Add Goal" icon-name="utility:add" icon-position="left" onclick={handleCreateGoal}></lightning-button>
                </template>
            </div>
        </div>
    </div>
</template>
```

CSS for draft row layout (web components need explicit `display: inline-block` to participate in flex):

```css
.state-msg-text { margin: 0 0 12px; color: var(--ff-navy-40); font-size: 14px; }
.state-action lightning-button { display: inline-block; }
.state-draft-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.state-draft-row lightning-button,
.state-draft-row lightning-combobox { display: inline-block; }
.state-or { font-size: 13px; color: var(--ff-navy-40); white-space: nowrap; }
```

---

### 6. Pencil Edit Button Next to Vision Text (Scenario 4)

**File:** `force-app/main/default/lwc/accountGoalViewer/accountGoalViewer.html`

Vision text wrapped in a flex row with the pencil button:

```html
<div class="vision-row">
    <p class="vision">{visionText}</p>
    <button class="pencil-btn pencil-btn-light" onclick={handleEditGoal} title="Edit goal">
        <!-- pencil SVG -->
    </button>
</div>
```

CSS:

```css
.vision-row { display: flex; align-items: flex-start; gap: 6px; }
.vision-row .vision { flex: 1; }
```

---

### 7. Goal Fields in `goalRecordModal`

**File:** `force-app/main/default/lwc/goalRecordModal/goalRecordModal.js`

- Added `'create-goal'` and `'edit-goal'` to `OBJECT_MAP` and `TITLE_MAP`
- Added `@api accountId`
- Added getters: `get isGoal()`, `get isCreateGoal()`
- `handleSubmit` injects `Account__c` and `Status__c = 'Active'` for create mode

**File:** `force-app/main/default/lwc/goalRecordModal/goalRecordModal.html`

Fields shown in the form:
- `Name`, `Vision__c`, `Start_Date__c`, `Horizon_Months__c`
- `Status__c` shown in **both create and edit mode** — defaults to `'Active'` in create mode via the `defaultGoalStatus` getter
- Hidden `Account__c` field (create mode only) — required to keep the UI API happy when injecting via `event.target.submit(fields)`

```html
<template lwc:if={isGoal}>
    <template lwc:if={isCreateGoal}>
        <lightning-input-field field-name="Account__c" value={accountId} class="hidden-field"></lightning-input-field>
    </template>
    <lightning-input-field field-name="Name"></lightning-input-field>
    <lightning-input-field field-name="Vision__c"></lightning-input-field>
    <lightning-input-field field-name="Start_Date__c"></lightning-input-field>
    <lightning-input-field field-name="Horizon_Months__c"></lightning-input-field>
    <lightning-input-field field-name="Status__c" value={defaultGoalStatus}></lightning-input-field>
</template>
```

Getter added to JS to drive the default:

```js
get defaultGoalStatus() { return this.isCreateGoal ? 'Active' : null; }
```

In edit mode the getter returns `null`, so `lightning-input-field` loads the record's stored value. In create mode it returns `'Active'`, pre-selecting that picklist option for the user (who can still change it before saving).

**File:** `force-app/main/default/lwc/goalRecordModal/goalRecordModal.css`

```css
.hidden-field { display: none; }
.btn-cancel { display: inline-block; margin-right: 8px; }
```

> **Key lesson:** For `lightning-record-edit-form` in create mode, required lookup fields (`Account__c`) must be present in the DOM (even hidden) — injecting them only via `event.target.submit(fields)` causes the UI API to reject the submission. The hidden field approach registers the field with the form while keeping it invisible.

---

### 8. Apex Test Class — `getDraftGoals` Coverage

**File:** `force-app/main/default/classes/AccountGoalControllerTest.cls`

Three new test methods added (all reuse the existing `@TestSetup` data which already included an 'Account With Draft Goal' account):

```apex
@isTest
static void testGetDraftGoals_returnsDraftGoals() { ... }

@isTest
static void testGetDraftGoals_noGoalReturnsEmpty() { ... }

@isTest
static void testGetDraftGoals_activeGoalNotReturned() { ... }
```

The `@TestSetup` data structure:
- `Test Account` → active `Account_Goal__c` (Status: Active) + workstream + milestones + enhancements
- `Account Without Goal` → no goals
- `Account With Draft Goal` → one `Account_Goal__c` (Status: Draft)

---

### 9. Timeline Canvas Padding — Prevent Marker Clipping

**File:** `force-app/main/default/lwc/accountGoalViewer/accountGoalViewer.css`

Added `padding: 0 8px` to both the milestone track area and the time axis track:

```css
.tl-track-area {
    flex: 1;
    position: relative;
    min-height: 170px;
    padding: 0 8px;
}

.tl-axis-track {
    flex: 1;
    position: relative;
    height: 28px;
    padding: 0 8px;
}
```

> **Why this works:** `position: absolute` children with percentage `left` values are positioned relative to the parent's *padding box*. Adding `padding: 0 8px` shifts the effective range inward by 8px on each side, so a milestone at `left: 100%` (the horizon) has 8px of breathing room before the container edge. No JS or percentage adjustments needed.

---

## Technical Notes

- `lightning-button` and `lightning-combobox` are web components that default to `display: inline` — must explicitly set `display: inline-block` in CSS to participate correctly as flex items.
- `lightning-record-picker` cannot filter by picklist field values, so a `lightning-combobox` populated from a dedicated Apex wire method is used for the draft goal picker instead.
- New goal `Status__c` is visible in both create and edit mode. In create mode the field pre-populates with `'Active'` via the `defaultGoalStatus` getter; `handleSubmit` also injects `Status__c = 'Active'` as a safety net so the value is always set on submission.
