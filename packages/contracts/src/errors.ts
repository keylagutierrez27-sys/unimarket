export interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string[]>;
    requestId: string;
    verificationToken?: string;
  };
}
