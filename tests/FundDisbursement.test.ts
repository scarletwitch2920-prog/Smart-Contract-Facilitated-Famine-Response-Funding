import { describe, it, expect, beforeEach } from "vitest";
import { buffCV, stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_PROPOSAL_ID = 101;
const ERR_INVALID_MILESTONE = 102;
const ERR_FUNDS_INSUFFICIENT = 103;
const ERR_PROOF_INVALID = 104;
const ERR_DISBURSEMENT_FAILED = 105;
const ERR_PROPOSAL_NOT_APPROVED = 106;
const ERR_MILESTONE_NOT_DUE = 107;
const ERR_ORACLE_NOT_VERIFIED = 108;
const ERR_AUDIT_FAILED = 109;
const ERR_INVALID_AMOUNT = 110;
const ERR_INVALID_RECIPIENT = 111;
const ERR_LOCK_FAILED = 112;
const ERR_REVERT_FAILED = 113;
const ERR_MAX_MILESTONES_EXCEEDED = 114;
const ERR_INVALID_TRIGGER = 115;
const ERR_INVALID_PERCENTAGE = 116;
const ERR_INVALID_TIMESTAMP = 117;
const ERR_INVALID_STATUS = 118;
const ERR_INVALID_ORACLE_DATA = 119;
const ERR_INVALID_POOL = 120;
const ERR_INVALID_AUDIT = 121;
const ERR_INVALID_UPDATE = 122;
const ERR_MAX_PROPOSALS_EXCEEDED = 123;
const ERR_INVALID_GRACE_PERIOD = 124;
const ERR_INVALID_PENALTY = 125;

interface Proposal {
  recipient: string;
  totalAmount: number;
  milestones: number;
  approved: boolean;
  timestamp: number;
  status: boolean;
  currentMilestone: number;
  lockedAmount: number;
  disbursedAmount: number;
}

interface Milestone {
  amount: number;
  proofHash: Uint8Array;
  dueBlock: number;
  verified: boolean;
  percentage: number;
  triggerType: string;
  oracleData: Uint8Array | null;
}

interface Disbursement {
  proposalId: number;
  milestoneId: number;
  amount: number;
  timestamp: number;
  recipient: string;
}

interface ProposalUpdate {
  updateTimestamp: number;
  updater: string;
  newStatus: boolean;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class FundDisbursementMock {
  state: {
    nextMilestoneId: number;
    maxMilestones: number;
    disbursementFee: number;
    oracleContract: string | null;
    poolContract: string | null;
    auditContract: string | null;
    gracePeriod: number;
    penaltyRate: number;
    proposals: Map<number, Proposal>;
    milestones: Map<string, Milestone>;
    disbursements: Map<number, Disbursement>;
    proposalUpdates: Map<number, ProposalUpdate>;
  } = {
    nextMilestoneId: 0,
    maxMilestones: 10,
    disbursementFee: 100,
    oracleContract: null,
    poolContract: null,
    auditContract: null,
    gracePeriod: 144,
    penaltyRate: 5,
    proposals: new Map(),
    milestones: new Map(),
    disbursements: new Map(),
    proposalUpdates: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  transfers: Array<{ amount: number; from: string; to: string }> = [];
  logs: Array<{ proposalId: number; milestoneId: number; amount: number; sender: string }> = [];
  oracleVerifications: Array<Uint8Array> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextMilestoneId: 0,
      maxMilestones: 10,
      disbursementFee: 100,
      oracleContract: null,
      poolContract: null,
      auditContract: null,
      gracePeriod: 144,
      penaltyRate: 5,
      proposals: new Map(),
      milestones: new Map(),
      disbursements: new Map(),
      proposalUpdates: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.transfers = [];
    this.logs = [];
    this.oracleVerifications = [];
  }

  setOracleContract(contract: string): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.oracleContract = contract;
    return { ok: true, value: true };
  }

  setPoolContract(contract: string): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.poolContract = contract;
    return { ok: true, value: true };
  }

  setAuditContract(contract: string): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.auditContract = contract;
    return { ok: true, value: true };
  }

  setGracePeriod(period: number): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (period > 720) return { ok: false, value: ERR_INVALID_GRACE_PERIOD };
    this.state.gracePeriod = period;
    return { ok: true, value: true };
  }

  setPenaltyRate(rate: number): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (rate > 10) return { ok: false, value: ERR_INVALID_PENALTY };
    this.state.penaltyRate = rate;
    return { ok: true, value: true };
  }

  setMaxMilestones(max: number): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (max <= 0) return { ok: false, value: ERR_INVALID_UPDATE };
    this.state.maxMilestones = max;
    return { ok: true, value: true };
  }

  setDisbursementFee(fee: number): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (fee < 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    this.state.disbursementFee = fee;
    return { ok: true, value: true };
  }

  initProposal(recipient: string, totalAmount: number, milestones: number): Result<number> {
    if (recipient === this.caller) return { ok: false, value: ERR_INVALID_RECIPIENT };
    if (totalAmount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (milestones > this.state.maxMilestones) return { ok: false, value: ERR_MAX_MILESTONES_EXCEEDED };
    const id = this.state.proposals.size;
    this.state.proposals.set(id, {
      recipient,
      totalAmount,
      milestones,
      approved: false,
      timestamp: this.blockHeight,
      status: true,
      currentMilestone: 0,
      lockedAmount: 0,
      disbursedAmount: 0,
    });
    return { ok: true, value: id };
  }

  approveProposal(proposalId: number): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL_ID };
    if (proposal.approved) return { ok: false, value: ERR_PROPOSAL_NOT_APPROVED };
    proposal.approved = true;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: true };
  }

  addMilestone(
    proposalId: number,
    amount: number,
    dueBlock: number,
    percentage: number,
    triggerType: string,
    oracleData: Uint8Array | null
  ): Result<number> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL_ID };
    if (this.caller !== proposal.recipient) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (dueBlock < this.blockHeight) return { ok: false, value: ERR_INVALID_TIMESTAMP };
    if (percentage <= 0 || percentage > 100) return { ok: false, value: ERR_INVALID_PERCENTAGE };
    if (!["time", "oracle", "manual"].includes(triggerType)) return { ok: false, value: ERR_INVALID_TRIGGER };
    if (oracleData && oracleData.length === 0) return { ok: false, value: ERR_INVALID_ORACLE_DATA };
    if (this.state.nextMilestoneId >= this.state.maxMilestones) return { ok: false, value: ERR_MAX_MILESTONES_EXCEEDED };
    const key = `${proposalId}-${this.state.nextMilestoneId}`;
    const proofHash = new Uint8Array(32); // Mock hash
    this.state.milestones.set(key, {
      amount,
      proofHash,
      dueBlock,
      verified: false,
      percentage,
      triggerType,
      oracleData,
    });
    const id = this.state.nextMilestoneId++;
    return { ok: true, value: id };
  }

  lockFunds(proposalId: number, amount: number): Result<boolean> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL_ID };
    if (!proposal.approved) return { ok: false, value: ERR_PROPOSAL_NOT_APPROVED };
    if (!proposal.status) return { ok: false, value: ERR_INVALID_STATUS };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (proposal.lockedAmount < amount) return { ok: false, value: ERR_FUNDS_INSUFFICIENT };
    proposal.lockedAmount += amount;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: true };
  }

  disburseFunds(proposalId: number, milestoneId: number, proof: Uint8Array): Result<number> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL_ID };
    const key = `${proposalId}-${milestoneId}`;
    const milestone = this.state.milestones.get(key);
    if (!milestone) return { ok: false, value: ERR_INVALID_MILESTONE };
    if (!proposal.approved) return { ok: false, value: ERR_PROPOSAL_NOT_APPROVED };
    if (this.blockHeight < milestone.dueBlock) return { ok: false, value: ERR_MILESTONE_NOT_DUE };
    if (proposal.currentMilestone !== milestoneId) return { ok: false, value: ERR_INVALID_MILESTONE };
    if (!this.verifyProof(milestone.proofHash, proof)) return { ok: false, value: ERR_PROOF_INVALID };
    const amount = milestone.amount;
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (!this.state.poolContract) return { ok: false, value: ERR_INVALID_POOL };
    this.transfers.push({ amount, from: this.caller, to: proposal.recipient });
    if (!this.state.auditContract) return { ok: false, value: ERR_INVALID_AUDIT };
    this.logs.push({ proposalId, milestoneId, amount, sender: this.caller });
    milestone.verified = true;
    this.state.milestones.set(key, milestone);
    proposal.disbursedAmount += amount;
    proposal.currentMilestone += 1;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: amount };
  }

  verifyMilestone(proposalId: number, milestoneId: number, oracleData: Uint8Array | null): Result<boolean> {
    const key = `${proposalId}-${milestoneId}`;
    const milestone = this.state.milestones.get(key);
    if (!milestone) return { ok: false, value: ERR_INVALID_MILESTONE };
    if (milestone.triggerType !== "oracle") return { ok: false, value: ERR_INVALID_TRIGGER };
    if (oracleData && oracleData.length === 0) return { ok: false, value: ERR_INVALID_ORACLE_DATA };
    if (!this.state.oracleContract) return { ok: false, value: ERR_ORACLE_NOT_VERIFIED };
    if (oracleData) this.oracleVerifications.push(oracleData);
    milestone.verified = true;
    this.state.milestones.set(key, milestone);
    return { ok: true, value: true };
  }

  revertFunds(proposalId: number): Result<number> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL_ID };
    if (this.caller !== proposal.recipient) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (proposal.lockedAmount <= proposal.disbursedAmount) return { ok: false, value: ERR_FUNDS_INSUFFICIENT };
    const remaining = proposal.lockedAmount - proposal.disbursedAmount;
    if (!this.state.poolContract) return { ok: false, value: ERR_INVALID_POOL };
    this.transfers.push({ amount: remaining, from: proposal.recipient, to: this.caller });
    proposal.status = false;
    proposal.lockedAmount = 0;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: remaining };
  }

  updateProposalStatus(proposalId: number, newStatus: boolean): Result<boolean> {
    if (this.caller !== "ST1TEST") return { ok: false, value: ERR_NOT_AUTHORIZED };
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL_ID };
    proposal.status = newStatus;
    this.state.proposals.set(proposalId, proposal);
    this.state.proposalUpdates.set(proposalId, {
      updateTimestamp: this.blockHeight,
      updater: this.caller,
      newStatus,
    });
    return { ok: true, value: true };
  }

  getProposal(id: number): Proposal | null {
    return this.state.proposals.get(id) || null;
  }

  getMilestone(proposalId: number, milestoneId: number): Milestone | null {
    const key = `${proposalId}-${milestoneId}`;
    return this.state.milestones.get(key) || null;
  }

  getNextMilestoneId(): Result<number> {
    return { ok: true, value: this.state.nextMilestoneId };
  }

  isProposalApproved(id: number): Result<boolean> {
    const proposal = this.state.proposals.get(id);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL_ID };
    return { ok: true, value: proposal.approved };
  }

  private verifyProof(expected: Uint8Array, provided: Uint8Array): boolean {
    return expected.every((byte, i) => byte === provided[i]);
  }
}

describe("FundDisbursement", () => {
  let contract: FundDisbursementMock;

  beforeEach(() => {
    contract = new FundDisbursementMock();
    contract.reset();
  });

  it("initializes a proposal successfully", () => {
    const result = contract.initProposal("ST2RECIP", 1000, 3);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const proposal = contract.getProposal(0);
    expect(proposal?.recipient).toBe("ST2RECIP");
    expect(proposal?.totalAmount).toBe(1000);
    expect(proposal?.milestones).toBe(3);
    expect(proposal?.approved).toBe(false);
    expect(proposal?.status).toBe(true);
    expect(proposal?.currentMilestone).toBe(0);
    expect(proposal?.lockedAmount).toBe(0);
    expect(proposal?.disbursedAmount).toBe(0);
  });

  it("rejects invalid recipient in initProposal", () => {
    const result = contract.initProposal("ST1TEST", 1000, 3);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_RECIPIENT);
  });

  it("approves a proposal successfully", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    const result = contract.approveProposal(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(0);
    expect(proposal?.approved).toBe(true);
  });

  it("rejects approval by unauthorized caller", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.caller = "ST3FAKE";
    const result = contract.approveProposal(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("adds a milestone successfully", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.caller = "ST2RECIP";
    const result = contract.addMilestone(0, 300, 100, 30, "time", null);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const milestone = contract.getMilestone(0, 0);
    expect(milestone?.amount).toBe(300);
    expect(milestone?.dueBlock).toBe(100);
    expect(milestone?.verified).toBe(false);
    expect(milestone?.percentage).toBe(30);
    expect(milestone?.triggerType).toBe("time");
    expect(milestone?.oracleData).toBe(null);
  });

  it("rejects adding milestone by unauthorized caller", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    const result = contract.addMilestone(0, 300, 100, 30, "time", null);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("locks funds successfully", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.approveProposal(0);
    const proposal = contract.getProposal(0)!;
    proposal.lockedAmount = 500;
    contract.state.proposals.set(0, proposal);
    const result = contract.lockFunds(0, 200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const updated = contract.getProposal(0);
    expect(updated?.lockedAmount).toBe(700);
  });

  it("rejects locking funds for unapproved proposal", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    const result = contract.lockFunds(0, 200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PROPOSAL_NOT_APPROVED);
  });

  it("disburses funds successfully", () => {
    contract.setPoolContract("STPOOL");
    contract.setAuditContract("STAUDIT");
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.approveProposal(0);
    contract.caller = "ST2RECIP";
    contract.addMilestone(0, 300, 100, 30, "time", null);
    contract.caller = "ST1TEST";
    const proposal = contract.getProposal(0)!;
    proposal.lockedAmount = 1000;
    proposal.currentMilestone = 0;
    contract.state.proposals.set(0, proposal);
    contract.blockHeight = 100;
    const proof = new Uint8Array(32); // Mock matching proof
    const result = contract.disburseFunds(0, 0, proof);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(300);
    const updated = contract.getProposal(0);
    expect(updated?.disbursedAmount).toBe(300);
    expect(updated?.currentMilestone).toBe(1);
    const milestone = contract.getMilestone(0, 0);
    expect(milestone?.verified).toBe(true);
    expect(contract.transfers).toEqual([{ amount: 300, from: "ST1TEST", to: "ST2RECIP" }]);
    expect(contract.logs).toEqual([{ proposalId: 0, milestoneId: 0, amount: 300, sender: "ST1TEST" }]);
  });

  it("rejects disbursement for invalid proof", () => {
    contract.setPoolContract("STPOOL");
    contract.setAuditContract("STAUDIT");
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.approveProposal(0);
    contract.caller = "ST2RECIP";
    contract.addMilestone(0, 300, 100, 30, "time", null);
    contract.caller = "ST1TEST";
    const proposal = contract.getProposal(0)!;
    proposal.lockedAmount = 1000;
    proposal.currentMilestone = 0;
    contract.state.proposals.set(0, proposal);
    contract.blockHeight = 100;
    const proof = new Uint8Array(32).fill(1); // Mismatching proof
    const result = contract.disburseFunds(0, 0, proof);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PROOF_INVALID);
  });

  it("verifies milestone with oracle successfully", () => {
    contract.setOracleContract("STORACLE");
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.caller = "ST2RECIP";
    const oracleData = new Uint8Array([1, 2, 3]);
    contract.addMilestone(0, 300, 100, 30, "oracle", oracleData);
    contract.caller = "ST1TEST";
    const result = contract.verifyMilestone(0, 0, oracleData);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const milestone = contract.getMilestone(0, 0);
    expect(milestone?.verified).toBe(true);
    expect(contract.oracleVerifications).toEqual([oracleData]);
  });

  it("rejects verification without oracle contract", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.caller = "ST2RECIP";
    const oracleData = new Uint8Array([1, 2, 3]);
    contract.addMilestone(0, 300, 100, 30, "oracle", oracleData);
    contract.caller = "ST1TEST";
    const result = contract.verifyMilestone(0, 0, oracleData);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ORACLE_NOT_VERIFIED);
  });

  it("reverts funds successfully", () => {
    contract.setPoolContract("STPOOL");
    contract.initProposal("ST2RECIP", 1000, 3);
    const proposal = contract.getProposal(0)!;
    proposal.lockedAmount = 1000;
    proposal.disbursedAmount = 300;
    contract.state.proposals.set(0, proposal);
    contract.caller = "ST2RECIP";
    const result = contract.revertFunds(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(700);
    const updated = contract.getProposal(0);
    expect(updated?.status).toBe(false);
    expect(updated?.lockedAmount).toBe(0);
    expect(contract.transfers).toEqual([{ amount: 700, from: "ST2RECIP", to: "ST2RECIP" }]);
  });

  it("rejects revert by unauthorized caller", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    const proposal = contract.getProposal(0)!;
    proposal.lockedAmount = 1000;
    proposal.disbursedAmount = 300;
    contract.state.proposals.set(0, proposal);
    const result = contract.revertFunds(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("updates proposal status successfully", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    const result = contract.updateProposalStatus(0, false);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(0);
    expect(proposal?.status).toBe(false);
    const update = contract.state.proposalUpdates.get(0);
    expect(update?.newStatus).toBe(false);
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects status update by unauthorized caller", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.caller = "ST3FAKE";
    const result = contract.updateProposalStatus(0, false);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("sets grace period successfully", () => {
    const result = contract.setGracePeriod(200);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.gracePeriod).toBe(200);
  });

  it("rejects invalid grace period", () => {
    const result = contract.setGracePeriod(800);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_GRACE_PERIOD);
  });

  it("sets penalty rate successfully", () => {
    const result = contract.setPenaltyRate(8);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.penaltyRate).toBe(8);
  });

  it("rejects invalid penalty rate", () => {
    const result = contract.setPenaltyRate(15);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PENALTY);
  });

  it("gets next milestone id correctly", () => {
    const result = contract.getNextMilestoneId();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
  });

  it("checks if proposal is approved correctly", () => {
    contract.initProposal("ST2RECIP", 1000, 3);
    contract.approveProposal(0);
    const result = contract.isProposalApproved(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });

  it("rejects isProposalApproved for invalid id", () => {
    const result = contract.isProposalApproved(99);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_PROPOSAL_ID);
  });
});