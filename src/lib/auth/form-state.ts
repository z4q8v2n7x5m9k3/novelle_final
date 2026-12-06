/** Shape returned by auth Server Functions to their useActionState forms. */
export type FormState = {
  error?: string;
  message?: string;
  fieldErrors?: Partial<Record<string, string>>;
  /** Echoed back so the form keeps what the user typed (never passwords). */
  values?: Partial<Record<string, string>>;
};

export const INITIAL_FORM_STATE: FormState = {};
