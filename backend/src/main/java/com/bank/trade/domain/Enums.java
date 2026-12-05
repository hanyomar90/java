package com.bank.trade.domain;

/** Shared enumerations. Stored as strings so every database engine handles them the same way. */
public final class Enums {
    private Enums() {}

    public enum Product { LC, LG, IDC, OUTWARD_TRANSFER, INWARD_TRANSFER, FX }

    public enum Route { PAPSS, SWIFT, NONE }

    public enum Role {
        BRANCH_MAKER, BRANCH_CHECKER, OPS_MAKER, OPS_CHECKER, CM_MAKER, CM_CHECKER, FEES_MAKER, FEES_CHECKER
    }

    public enum Status {
        DRAFT, BLOCKED, PENDING_BRANCH_CHECKER, PENDING_OPS_MAKER, PENDING_FX, PENDING_OPS_CHECKER,
        RETURNED, CANCELLED, SUBMITTED, ACCEPTED, REJECTED, INVESTIGATION, COMPLETED,
        // inward
        EXCEPTION, CREDITED, RETURNED_TO_SENDER;

        public boolean isFinal() {
            return switch (this) {
                case BLOCKED, CANCELLED, ACCEPTED, REJECTED, COMPLETED, CREDITED, RETURNED_TO_SENDER -> true;
                default -> false;
            };
        }
    }

    public enum Action { CREATE, SUBMIT, APPROVE, RETURN, REJECT, RELEASE, SCREEN, NETWORK, FX_PRICED, FX_BOOKED, FX_REJECTED, SYSTEM }

    public enum DealStatus { REQUESTED, PRICED, BOOKED, REJECTED, CANCELLED }

    public enum FeeStatus { ACTIVE, PENDING_APPROVAL, INACTIVE, REJECTED }
}
