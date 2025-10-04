const User = require('../models/User');
const Expense = require('../models/Expense');

class ApprovalWorkflowService {
  /**
   * Determine the appropriate approval workflow for an expense
   */
  static async determineWorkflow(expense, company) {
    const amount = expense.amount;
    
    // Find the appropriate workflow based on amount threshold
    const workflow = company.settings.approvalWorkflows
      .sort((a, b) => b.amountThreshold - a.amountThreshold)
      .find(w => amount >= w.amountThreshold);

    if (!workflow) {
      // Use default approval flow
      return this.createDefaultWorkflow(expense, company);
    }

    return this.createWorkflowFromConfig(expense, workflow);
  }

  /**
   * Create a default workflow (manager -> admin)
   */
  static async createDefaultWorkflow(expense, company) {
    const approvers = [];
    let step = 1;

    // Add manager if exists
    if (expense.employee.manager) {
      approvers.push({
        step: step++,
        approver: expense.employee.manager,
        role: 'manager',
        status: 'pending',
        action: undefined
      });
    }

    // Add admin
    const admin = await User.findOne({ 
      company: company._id, 
      role: 'admin',
      isActive: true 
    });

    if (admin) {
      approvers.push({
        step: step,
        approver: admin._id,
        role: 'admin',
        status: 'pending',
        action: undefined
      });
    }

    return {
      workflowId: 'default',
      currentStep: 1,
      totalSteps: approvers.length,
      approvers
    };
  }

  /**
   * Create workflow from company configuration
   */
  static async createWorkflowFromConfig(expense, workflowConfig) {
    const approvers = [];
    const employee = expense.employee;

    for (const approverConfig of workflowConfig.approvers) {
      let approver = null;

      switch (approverConfig.role) {
        case 'manager':
          approver = employee.manager;
          break;
        case 'finance':
          approver = await User.findOne({ 
            company: employee.company, 
            role: 'finance',
            isActive: true 
          });
          break;
        case 'director':
          approver = await User.findOne({ 
            company: employee.company, 
            role: 'director',
            isActive: true 
          });
          break;
        case 'admin':
          approver = await User.findOne({ 
            company: employee.company, 
            role: 'admin',
            isActive: true 
          });
          break;
        case 'specific':
          approver = approverConfig.specificUser;
          break;
      }

      if (approver) {
        approvers.push({
          step: approverConfig.step,
          approver: approver._id || approver,
          role: approverConfig.role,
          status: 'pending',
          action: undefined
        });
      }
    }

    return {
      workflowId: workflowConfig._id?.toString() || 'custom',
      currentStep: 1,
      totalSteps: approvers.length,
      approvers,
      workflowType: workflowConfig.workflowType,
      conditionalRules: workflowConfig.conditionalRules
    };
  }

  /**
   * Process approval action and determine next steps
   */
  static async processApproval(expense, approverId, action, comment) {
    const workflow = expense.approvalWorkflow;
    const approverIndex = workflow.approvers.findIndex(
      a => a.approver.toString() === approverId.toString() && a.step === workflow.currentStep
    );

    if (approverIndex === -1) {
      throw new Error('Approver not found in current step');
    }

    const approver = workflow.approvers[approverIndex];
    approver.status = action;
    approver.action = action;
    approver.comment = comment;
    approver.timestamp = new Date();

    // Add to approval history
    expense.approvalHistory.push({
      approver: approverId,
      action,
      comment,
      timestamp: new Date()
    });

    if (action === 'rejected') {
      expense.status = 'rejected';
      expense.currentApprover = null;
      return { status: 'rejected', message: 'Expense rejected' };
    }

    // Check if this is a conditional workflow
    if (workflow.workflowType === 'conditional' || workflow.workflowType === 'hybrid') {
      return await this.processConditionalApproval(expense, workflow);
    }

    // Sequential workflow - move to next step
    return await this.processSequentialApproval(expense, workflow);
  }

  /**
   * Process conditional approval rules
   */
  static async processConditionalApproval(expense, workflow) {
    const rules = workflow.conditionalRules;
    const approvedCount = workflow.approvers.filter(a => a.action === 'approved').length;
    const totalApprovers = workflow.approvers.length;

    // Calculate percentage approved
    const percentageApproved = (approvedCount / totalApprovers) * 100;
    workflow.conditionalApproval.percentageApproved = percentageApproved;

    // Check specific approver rule
    if (rules.specificApproverRule?.enabled) {
      const specificApprover = workflow.approvers.find(a => 
        a.role === rules.specificApproverRule.approverRole && a.action === 'approved'
      );
      workflow.conditionalApproval.specificApproverApproved = !!specificApprover;
    }

    // Check hybrid conditions
    if (rules.hybridRule?.enabled) {
      const percentageMet = rules.percentageRule?.enabled && 
        percentageApproved >= rules.percentageRule.percentage;
      const specificMet = rules.specificApproverRule?.enabled && 
        workflow.conditionalApproval.specificApproverApproved;

      if (rules.hybridRule.logic === 'OR') {
        workflow.conditionalApproval.hybridConditionMet = percentageMet || specificMet;
      } else {
        workflow.conditionalApproval.hybridConditionMet = percentageMet && specificMet;
      }
    }

    // Check if approval conditions are met
    let isApproved = false;

    if (rules.percentageRule?.enabled && percentageApproved >= rules.percentageRule.percentage) {
      isApproved = true;
    }

    if (rules.specificApproverRule?.enabled && workflow.conditionalApproval.specificApproverApproved) {
      isApproved = true;
    }

    if (rules.hybridRule?.enabled && workflow.conditionalApproval.hybridConditionMet) {
      isApproved = true;
    }

    if (isApproved) {
      expense.status = 'approved';
      expense.currentApprover = null;
      return { status: 'approved', message: 'Expense approved by conditional rules' };
    }

    // Check if all approvers have responded
    const allResponded = workflow.approvers.every(a => a.action !== null);
    if (allResponded && !isApproved) {
      expense.status = 'rejected';
      expense.currentApprover = null;
      return { status: 'rejected', message: 'Expense rejected - conditions not met' };
    }

    expense.status = 'partially_approved';
    return { status: 'partially_approved', message: 'Waiting for more approvals' };
  }

  /**
   * Process sequential approval workflow
   */
  static async processSequentialApproval(expense, workflow) {
    // Move to next step
    workflow.currentStep++;

    if (workflow.currentStep > workflow.totalSteps) {
      // All steps completed
      expense.status = 'approved';
      expense.currentApprover = null;
      return { status: 'approved', message: 'Expense approved by all approvers' };
    }

    // Set next approver
    const nextApprover = workflow.approvers.find(a => a.step === workflow.currentStep);
    if (nextApprover) {
      expense.currentApprover = nextApprover.approver;
      expense.status = 'pending';
    } else {
      expense.status = 'approved';
      expense.currentApprover = null;
    }

    return { 
      status: 'pending', 
      message: `Moved to step ${workflow.currentStep} of ${workflow.totalSteps}`,
      nextApprover: nextApprover?.approver
    };
  }

  /**
   * Get workflow progress for display
   */
  static getWorkflowProgress(expense) {
    const workflow = expense.approvalWorkflow;
    if (!workflow) return null;

    return {
      currentStep: workflow.currentStep,
      totalSteps: workflow.totalSteps,
      progress: (workflow.currentStep - 1) / workflow.totalSteps * 100,
      approvers: workflow.approvers.map(a => ({
        step: a.step,
        role: a.role,
        status: a.status,
        action: a.action,
        comment: a.comment,
        timestamp: a.timestamp
      })),
      conditionalApproval: workflow.conditionalApproval
    };
  }
}

module.exports = ApprovalWorkflowService;
