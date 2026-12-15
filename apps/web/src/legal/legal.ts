/**
 * The facts the Privacy and Terms page (TASK-20) states that are not copy:
 * who runs the service, the minimum age, the request-credit pack and the
 * providers' own policies. The words are in i18n (`lg.*`).
 *
 * OPERATOR comes from the operator and is never invented. While a value is
 * missing or incomplete the page shows a "to be confirmed before launch" marker, and
 * doc-3 section 1 blocks launch until all three are set.
 */
import { z } from "zod";

export interface Operator {
  /** The person or legal entity behind the service, as it should appear. */
  name: string | null;
  /** Where privacy questions, data requests and abuse reports go (an email address). */
  contact: string | null;
  /** The governing law, as a phrase that completes "governed by …", in each language. */
  governingLaw: { en: string; ja: string } | null;
}

export const OPERATOR: Operator = {
  name: null,
  contact: null,
  governingLaw: null,
};

/** Use the same checks for the release checklist and the public page. */
export function operatorDetails(op: Operator): Operator {
  const law = op.governingLaw;
  return {
    name: op.name?.trim() || null,
    contact: z.string().email().safeParse(op.contact).success ? op.contact : null,
    governingLaw: law?.en?.trim() && law.ja?.trim() ? law : null,
  };
}

export function operatorGaps(op: Operator = OPERATOR): Array<keyof Operator> {
  const details = operatorDetails(op);
  return (Object.keys(details) as Array<keyof Operator>).filter((key) => details[key] === null);
}

/** Members must be at least this old (the operator's choice, TASK-20). */
export const MIN_AGE = 18;

/**
 * The request-credit pack the terms describe (decision-4, TASK-8/9): one-time,
 * not refunded when a request is declined. The terms are on the page before
 * the flag is turned on, so turning it on needs no copy change.
 */
export const REQUEST_PACK = { usd: 5, requests: 20 } as const;

/** When the page last changed in substance. Update it with the copy. */
export const LEGAL_UPDATED = "2026-12-15";

/** Public client source. The operating repository has separate, private history. */
export const CLIENT_SOURCE_URL = "https://github.com/gabrielberger1000/katarou-web";

/** The providers' own pages. Checked on 2026-12-13; check again at launch. */
export const POLICY_LINKS = {
  anthropicTerms: "https://www.anthropic.com/legal/commercial-terms",
  anthropicRetention:
    "https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data",
  supabase: "https://supabase.com/privacy",
  cloudflareTurnstile: "https://www.cloudflare.com/turnstile-privacy-policy/",
  resend: "https://resend.com/legal/privacy-policy",
  stripe: "https://stripe.com/privacy",
} as const;
