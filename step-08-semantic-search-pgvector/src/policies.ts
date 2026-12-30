export type PolicyDocument = { documentId: string; title: string; rules: string[] };

export const POLICY_COMPANIES: Record<string, PolicyDocument[]> = {
  "demo-stockroom": [
    { documentId: "discounts", title: "Discount policy", rules: ["New customers may receive up to 10 percent off their first order.", "Managers may approve a discount up to 20 percent for a repeat customer."] },
    { documentId: "returns", title: "Returns policy", rules: ["Unopened items may be returned within 30 days with the order reference.", "Opened equipment may be returned within 14 days only when it is defective."] },
    { documentId: "credit-terms", title: "Credit terms", rules: ["Approved business customers receive net 30 payment terms.", "Overdue accounts must be reviewed before another credit order is accepted."] },
  ],
  "enterprise-verification": [
    { documentId: "discounts", title: "Discount policy", rules: ["New customers may receive up to 15 percent off their first order.", "Managers may approve a discount up to 30 percent for a repeat customer."] },
    { documentId: "returns", title: "Returns policy", rules: ["Unopened items may be returned within 45 days with the order reference.", "Opened equipment may be returned within 21 days only when it is defective."] },
    { documentId: "credit-terms", title: "Credit terms", rules: ["Approved enterprise customers receive net 45 payment terms.", "Overdue accounts must be reviewed before another credit order is accepted."] },
  ],
};
