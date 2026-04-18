import type { Cc98Claim, GroupConfig, GroupControlAction } from "../types";

export interface GroupControlPlan {
  recommendedAction: GroupControlAction;
  summary: string;
}

export interface GroupControlAdapter {
  buildPlan(claim: Cc98Claim, group: GroupConfig | null): GroupControlPlan;
}

class ManualGroupControlAdapter implements GroupControlAdapter {
  buildPlan(claim: Cc98Claim, group: GroupConfig | null): GroupControlPlan {
    const groupName = group?.name ?? claim.groupKey;

    if (claim.status === "expired" || claim.status === "rejected") {
      return {
        recommendedAction: "pending_remove",
        summary: `建议在 ${groupName} 中继续限制或清退该成员，直到管理员确认是否允许再次发起绑定。`,
      };
    }

    if (claim.status === "matched" || claim.status === "enforcement_pending") {
      return {
        recommendedAction: claim.enforcementStatus === "pending_remove"
          ? "pending_remove"
          : "pending_release",
        summary: `该成员已经完成 CC98 绑定认领，建议按群规在 ${groupName} 中解除限制或完成放行。`,
      };
    }

    if (claim.status === "enforcement_done") {
      return {
        recommendedAction: "done",
        summary: `这条记录的群控动作已经完成，通常不需要再对 ${groupName} 做额外处理。`,
      };
    }

    return {
      recommendedAction: "pending_limit",
      summary: `该成员尚未完成认领，建议在 ${groupName} 中继续保持限制状态。`,
    };
  }
}

export function getGroupControlAdapter(): GroupControlAdapter {
  return new ManualGroupControlAdapter();
}
