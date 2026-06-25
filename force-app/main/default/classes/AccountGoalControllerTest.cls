@isTest
private class AccountGoalControllerTest {

    @TestSetup
    static void makeData() {
        // Three accounts covering every test scenario
        Account accWithGoal  = new Account(Name = 'Test Account');
        Account accNoGoal    = new Account(Name = 'Account Without Goal');
        Account accDraftGoal = new Account(Name = 'Account With Draft Goal');
        insert new List<Account>{ accWithGoal, accNoGoal, accDraftGoal };

        // Active goal + draft goal (no goal for accNoGoal by design)
        Account_Goal__c goal = new Account_Goal__c(
            Name             = 'Test Goal',
            Account__c       = accWithGoal.Id,
            Vision__c        = 'A connected revenue platform.',
            Horizon_Months__c = 36,
            Status__c        = 'Active'
        );
        Account_Goal__c draft = new Account_Goal__c(
            Name             = 'Draft Goal',
            Account__c       = accDraftGoal.Id,
            Vision__c        = 'Draft vision.',
            Horizon_Months__c = 36,
            Status__c        = 'Draft'
        );
        insert new List<Account_Goal__c>{ goal, draft };

        Workstream__c ws = new Workstream__c(
            Name             = 'Platform & Foundations',
            Account_Goal__c  = goal.Id,
            Subtitle__c      = 'Architecture · data · governance',
            Color__c         = '#F66B35',
            Sort_Order__c    = 1
        );
        insert ws;

        // Two milestones: one complete, one pending (used by markComplete test)
        Milestone__c msComplete = new Milestone__c(
            Name           = 'Trusted data foundation',
            Workstream__c  = ws.Id,
            Target_Month__c = 3,
            Status__c      = 'Complete',
            Summary__c     = 'Clean, governed data leadership can rely on.'
        );
        Milestone__c msPending = new Milestone__c(
            Name           = 'Pending milestone',
            Workstream__c  = ws.Id,
            Target_Month__c = 6,
            Status__c      = 'In Progress'
        );
        insert new List<Milestone__c>{ msComplete, msPending };

        // Two enhancements: one complete (on complete milestone), one pending (on pending milestone)
        Enhancement__c enhComplete = new Enhancement__c(
            Name                  = 'Data quality remediation',
            Milestone__c          = msComplete.Id,
            Status__c             = 'Complete',
            Description__c        = 'De-duplicate accounts & contacts.',
            Business_Outcome__c   = '95%+ field completeness.',
            Salesforce_Products__c = 'Sales Cloud',
            Effort__c             = 'M · ~20 days',
            Timing__c             = 'Q1',
            Dependencies__c       = 'None'
        );
        Enhancement__c enhPending = new Enhancement__c(
            Name         = 'Pending enhancement',
            Milestone__c = msPending.Id,
            Status__c    = 'Not Started'
        );
        insert new List<Enhancement__c>{ enhComplete, enhPending };
    }

    @isTest
    static void testGetActiveGoal_returnsGoalWithChildren() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Test Account' LIMIT 1];

        Test.startTest();
        AccountGoalController.GoalData data = AccountGoalController.getActiveGoal(acc.Id);
        Test.stopTest();

        System.assertNotEquals(null, data, 'Should return a goal');
        System.assertEquals('Test Goal', data.goalName, 'Goal name should match');
        System.assertEquals(36, data.horizonMonths, 'Horizon should match');
        System.assertEquals(1, data.workstreams.size(), 'Should have one workstream');
        System.assertEquals('Platform & Foundations', data.workstreams[0].name, 'Workstream name should match');
        System.assertEquals('#F66B35', data.workstreams[0].color, 'Workstream colour should match');
        System.assertEquals(2, data.workstreams[0].milestones.size(), 'Should have two milestones');
        System.assertEquals(1, data.workstreams[0].milestones[0].enhancements.size(), 'First milestone should have one enhancement');
        System.assertEquals(1, data.workstreams[0].milestones[1].enhancements.size(), 'Second milestone should have one enhancement');
    }

    @isTest
    static void testGetActiveGoal_noGoalReturnsNull() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Account Without Goal' LIMIT 1];

        Test.startTest();
        AccountGoalController.GoalData data = AccountGoalController.getActiveGoal(acc.Id);
        Test.stopTest();

        System.assertEquals(null, data, 'Should return null when no active goal exists');
    }

    @isTest
    static void testGetActiveGoal_draftGoalNotReturned() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Account With Draft Goal' LIMIT 1];

        Test.startTest();
        AccountGoalController.GoalData data = AccountGoalController.getActiveGoal(acc.Id);
        Test.stopTest();

        System.assertEquals(null, data, 'Draft goal should not be returned');
    }

    @isTest
    static void testGetDraftGoals_returnsDraftGoals() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Account With Draft Goal' LIMIT 1];

        Test.startTest();
        List<AccountGoalController.DraftGoalInfo> drafts = AccountGoalController.getDraftGoals(acc.Id);
        Test.stopTest();

        System.assertEquals(1, drafts.size(), 'Should return one draft goal');
        System.assertEquals('Draft Goal', drafts[0].name, 'Draft goal name should match');
        System.assertNotEquals(null, drafts[0].id, 'Draft goal id should be populated');
    }

    @isTest
    static void testGetDraftGoals_noGoalReturnsEmpty() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Account Without Goal' LIMIT 1];

        Test.startTest();
        List<AccountGoalController.DraftGoalInfo> drafts = AccountGoalController.getDraftGoals(acc.Id);
        Test.stopTest();

        System.assertEquals(0, drafts.size(), 'Should return empty list when no goals exist');
    }

    @isTest
    static void testGetDraftGoals_activeGoalNotReturned() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Test Account' LIMIT 1];

        Test.startTest();
        List<AccountGoalController.DraftGoalInfo> drafts = AccountGoalController.getDraftGoals(acc.Id);
        Test.stopTest();

        System.assertEquals(0, drafts.size(), 'Active goal should not appear in draft list');
    }

    @isTest
    static void testMarkComplete_milestone() {
        Milestone__c ms = [SELECT Id FROM Milestone__c WHERE Name = 'Pending milestone' LIMIT 1];

        Test.startTest();
        AccountGoalController.markComplete(ms.Id);
        Test.stopTest();

        Milestone__c updated = [SELECT Status__c FROM Milestone__c WHERE Id = :ms.Id];
        System.assertEquals('Complete', updated.Status__c, 'Milestone should be marked complete');
    }

    @isTest
    static void testMarkComplete_enhancement() {
        Enhancement__c enh = [SELECT Id FROM Enhancement__c WHERE Name = 'Pending enhancement' LIMIT 1];

        Test.startTest();
        AccountGoalController.markComplete(enh.Id);
        Test.stopTest();

        Enhancement__c updated = [SELECT Status__c FROM Enhancement__c WHERE Id = :enh.Id];
        System.assertEquals('Complete', updated.Status__c, 'Enhancement should be marked complete');
    }

    @isTest
    static void testMarkComplete_unsupportedTypeThrows() {
        Account acc = [SELECT Id FROM Account WHERE Name = 'Test Account' LIMIT 1];

        Test.startTest();
        try {
            AccountGoalController.markComplete(acc.Id);
            System.assert(false, 'Expected an AuraHandledException to be thrown');
        } catch (AuraHandledException ex) {
            System.assert(ex.getMessage() != null, 'Exception message should be populated');
        }
        Test.stopTest();
    }
}
