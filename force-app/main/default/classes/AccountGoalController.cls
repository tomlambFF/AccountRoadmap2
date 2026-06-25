public with sharing class AccountGoalController {

    public class DraftGoalInfo {
        @AuraEnabled public String id;
        @AuraEnabled public String name;
    }

    public class GoalData {
        @AuraEnabled public String goalId;
        @AuraEnabled public String goalName;
        @AuraEnabled public String vision;
        @AuraEnabled public Integer horizonMonths;
        @AuraEnabled public Date startDate;
        @AuraEnabled public List<WorkstreamData> workstreams;
    }

    public class WorkstreamData {
        @AuraEnabled public String id;
        @AuraEnabled public String name;
        @AuraEnabled public String subtitle;
        @AuraEnabled public String color;
        @AuraEnabled public String icon;
        @AuraEnabled public Integer sortOrder;
        @AuraEnabled public List<MilestoneData> milestones;
    }

    public class MilestoneData {
        @AuraEnabled public String id;
        @AuraEnabled public String name;
        @AuraEnabled public Integer targetMonth;
        @AuraEnabled public String status;
        @AuraEnabled public String summary;
        @AuraEnabled public List<EnhancementData> enhancements;
    }

    public class EnhancementData {
        @AuraEnabled public String id;
        @AuraEnabled public String name;
        @AuraEnabled public String status;
        @AuraEnabled public String description;
        @AuraEnabled public String businessOutcome;
        @AuraEnabled public String salesforceProducts;
        @AuraEnabled public String salesforceFeatures;
        @AuraEnabled public String effort;
        @AuraEnabled public String timing;
        @AuraEnabled public String dependencies;
    }

    /**
     * Returns the active Account Goal for the given account, with workstreams,
     * milestones, and enhancements nested. Returns null if no active goal exists.
     * Four separate queries avoid the 2-level subquery limit in SOQL.
     * The equivalent REST-accessible queries are defined as Named Query API metadata
     * under force-app/main/default/apiNamedQueries/.
     */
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

    @AuraEnabled
    public static void markComplete(Id recordId) {
        String typeName = recordId.getSObjectType().getDescribe().getName();
        if (typeName == 'Milestone__c') {
            update new Milestone__c(Id = recordId, Status__c = 'Complete');
        } else if (typeName == 'Enhancement__c') {
            update new Enhancement__c(Id = recordId, Status__c = 'Complete');
        } else {
            throw new AuraHandledException('Cannot mark complete: unsupported type ' + typeName);
        }
    }

    @AuraEnabled(cacheable=true)
    public static GoalData getActiveGoal(Id accountId) {
        List<Account_Goal__c> goals = [
            SELECT Id, Name, Vision__c, Horizon_Months__c, Start_Date__c
            FROM Account_Goal__c
            WHERE Account__c = :accountId
            AND Status__c = 'Active'
            ORDER BY CreatedDate DESC
            LIMIT 1
        ];
        if (goals.isEmpty()) return null;

        Account_Goal__c goal = goals[0];

        GoalData data = new GoalData();
        data.goalId        = goal.Id;
        data.goalName      = goal.Name;
        data.vision        = goal.Vision__c;
        data.horizonMonths = goal.Horizon_Months__c != null ? (Integer) goal.Horizon_Months__c : 36;
        data.startDate     = goal.Start_Date__c;

        List<WorkstreamData> workstreamList = new List<WorkstreamData>();
        Map<Id, WorkstreamData> workstreamMap = new Map<Id, WorkstreamData>();

        for (Workstream__c ws : [
            SELECT Id, Name, Subtitle__c, Color__c, Icon__c, Sort_Order__c
            FROM Workstream__c
            WHERE Account_Goal__c = :goal.Id
            ORDER BY Sort_Order__c ASC NULLS LAST, Name ASC
        ]) {
            WorkstreamData wd = new WorkstreamData();
            wd.id         = ws.Id;
            wd.name       = ws.Name;
            wd.subtitle   = ws.Subtitle__c;
            wd.color      = ws.Color__c;
            wd.icon       = ws.Icon__c;
            wd.sortOrder  = ws.Sort_Order__c != null ? (Integer) ws.Sort_Order__c : null;
            wd.milestones = new List<MilestoneData>();
            workstreamMap.put(ws.Id, wd);
            workstreamList.add(wd);
        }

        data.workstreams = workstreamList;
        if (workstreamMap.isEmpty()) return data;

        Map<Id, MilestoneData> milestoneMap = new Map<Id, MilestoneData>();

        for (Milestone__c m : [
            SELECT Id, Name, Target_Month__c, Status__c, Summary__c, Workstream__c
            FROM Milestone__c
            WHERE Workstream__c IN :workstreamMap.keySet()
            ORDER BY Target_Month__c ASC
        ]) {
            MilestoneData md = new MilestoneData();
            md.id           = m.Id;
            md.name         = m.Name;
            md.targetMonth  = m.Target_Month__c != null ? (Integer) m.Target_Month__c : 0;
            md.status       = m.Status__c;
            md.summary      = m.Summary__c;
            md.enhancements = new List<EnhancementData>();
            milestoneMap.put(m.Id, md);
            workstreamMap.get(m.Workstream__c).milestones.add(md);
        }

        if (milestoneMap.isEmpty()) return data;

        for (Enhancement__c e : [
            SELECT Id, Name, Milestone__c, Status__c, Description__c, Business_Outcome__c,
                   Salesforce_Products__c, Salesforce_Features__c, Effort__c, Timing__c, Dependencies__c
            FROM Enhancement__c
            WHERE Milestone__c IN :milestoneMap.keySet()
            ORDER BY Name ASC
        ]) {
            EnhancementData ed = new EnhancementData();
            ed.id                 = e.Id;
            ed.name               = e.Name;
            ed.status             = e.Status__c;
            ed.description        = e.Description__c;
            ed.businessOutcome    = e.Business_Outcome__c;
            ed.salesforceProducts = e.Salesforce_Products__c;
            ed.salesforceFeatures = e.Salesforce_Features__c;
            ed.effort             = e.Effort__c;
            ed.timing             = e.Timing__c;
            ed.dependencies       = e.Dependencies__c;
            milestoneMap.get(e.Milestone__c).enhancements.add(ed);
        }

        return data;
    }
}
